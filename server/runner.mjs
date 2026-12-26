import { spawn } from 'node:child_process'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import http from 'node:http'
import { tmpdir } from 'node:os'
import path from 'node:path'

const PORT = Number(process.env.RUNNER_PORT || 3001)
const DEFAULT_AGENT_URL = (process.env.AI_ANALYSIS_URL || 'http://127.0.0.1:8000').replace(/\/+$/, '')
const DEFAULT_INTERNAL_TOKEN = process.env.AI_INTERNAL_TOKEN || ''
const MAX_BODY_BYTES = 256 * 1024
const IS_WIN = process.platform === 'win32'

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    req.on('data', (chunk) => {
      total += chunk.length
      if (total > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Request body too large'), { statusCode: 413 }))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf-8')
        resolve(text ? JSON.parse(text) : {})
      } catch {
        reject(Object.assign(new Error('Invalid JSON body'), { statusCode: 400 }))
      }
    })
    req.on('error', reject)
  })
}

function sendJson(res, statusCode, data, extraHeaders = {}) {
  const payload = JSON.stringify(data)
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  })
  res.end(payload)
}

function runProcess(command, args, { cwd, stdin = '', timeoutMs = 3000 } = {}) {
  return new Promise((resolve) => {
    const started = Date.now()
    let stdout = ''
    let stderr = ''
    let timedOut = false
    let spawnError = null

    const child = spawn(command, args, {
      cwd,
      stdio: ['pipe', 'pipe', 'pipe'],
      windowsHide: true,
    })

    const limit = 64 * 1024
    child.stdout.on('data', (chunk) => {
      if (stdout.length < limit) stdout += chunk.toString('utf-8')
    })
    child.stderr.on('data', (chunk) => {
      if (stderr.length < limit) stderr += chunk.toString('utf-8')
    })

    const timer = setTimeout(() => {
      timedOut = true
      try {
        child.kill('SIGKILL')
      } catch {
        // ignore
      }
    }, timeoutMs)

    child.on('error', (err) => {
      spawnError = err
      clearTimeout(timer)
      resolve({
        exitCode: -1,
        stdout,
        stderr: err.message,
        timedOut: false,
        durationMs: Date.now() - started,
        spawnError: err.code || err.message,
      })
    })

    child.on('close', (code, signal) => {
      clearTimeout(timer)
      if (spawnError) return
      resolve({
        exitCode: code ?? (signal ? 128 : -1),
        signal: signal || null,
        stdout,
        stderr,
        timedOut,
        durationMs: Date.now() - started,
        spawnError: null,
      })
    })

    try {
      if (stdin) child.stdin.write(stdin)
      child.stdin.end()
    } catch {
      // ignore broken pipe
    }
  })
}

async function detectPythonCommand() {
  for (const cmd of IS_WIN ? ['python', 'python3'] : ['python3', 'python']) {
    const res = await runProcess(cmd, ['--version'], { timeoutMs: 2000 })
    if (!res.spawnError && res.exitCode === 0) return cmd
  }
  return null
}

async function checkCommand(cmd, args = ['--version']) {
  const res = await runProcess(cmd, args, { timeoutMs: 2000 })
  return !res.spawnError && res.exitCode === 0
}

function extractExceptionType(output, signal) {
  if (signal === 'SIGSEGV') return 'SegmentationFault'
  if (signal === 'SIGFPE') return 'FloatingPointException'
  const match = output.match(
    /\b([A-Za-z_][A-Za-z0-9_]*(?:Error|Exception)|Segmentation fault|AddressSanitizer|StackOverflowError)\b/,
  )
  return match ? match[1] : ''
}

function normalizeOut(str) {
  return String(str ?? '')
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.trimEnd())
    .join('\n')
    .trim()
}

async function executeCode({ language, code, test_cases = [], custom_input = null, timeout_ms = 3000 }) {
  const lang = String(language || 'python').toLowerCase()
  const safeTimeout = Math.min(Math.max(Number(timeout_ms) || 3000, 500), 10000)
  const workDir = await mkdtemp(path.join(tmpdir(), 'anyview-run-'))
  const totalStart = Date.now()

  try {
    let runCmd = ''
    let runArgs = []
    let sourceFile = 'submission'
    let compileOutput = ''

    if (lang === 'python' || lang === 'py' || lang === 'python3') {
      const py = await detectPythonCommand()
      if (!py) {
        return {
          ok: false,
          error: '本机未检测到 python3 / python 解释器，请确认已安装 Python 并加入 PATH。',
        }
      }
      sourceFile = 'main.py'
      await writeFile(path.join(workDir, sourceFile), code, 'utf-8')
      // 先执行只读语法编译检查，输出标准编译反馈
      const syntaxCheck = await runProcess(py, ['-m', 'py_compile', sourceFile], {
        cwd: workDir,
        timeoutMs: 3000,
      })
      if (syntaxCheck.exitCode !== 0) {
        compileOutput = (syntaxCheck.stderr || syntaxCheck.stdout).trim()
        return {
          ok: true,
          source_path: sourceFile,
          compile_output: compileOutput,
          run_output: '',
          failed_cases: [],
          case_results: [],
          sandbox_feedback: {
            verdict: 'compile_failed',
            exception_type: extractExceptionType(compileOutput, null),
            exit_code: syntaxCheck.exitCode,
            duration_ms: Date.now() - totalStart,
            passed_tests: 0,
            total_tests: Array.isArray(test_cases) ? test_cases.length : 0,
          },
        }
      }
      runCmd = py
      runArgs = [sourceFile]
    } else if (lang === 'c') {
      sourceFile = 'main.c'
      const outBin = path.join(workDir, IS_WIN ? 'main.exe' : 'main')
      await writeFile(path.join(workDir, sourceFile), code, 'utf-8')
      const comp = await runProcess('gcc', ['-O1', '-Wall', sourceFile, '-o', outBin, '-lm'], {
        cwd: workDir,
        timeoutMs: 8000,
      })
      if (comp.spawnError) {
        return { ok: false, error: '本机未检测到 gcc 编译器，请安装 GCC 后重试。' }
      }
      compileOutput = (comp.stderr || comp.stdout).trim()
      if (comp.exitCode !== 0) {
        return {
          ok: true,
          source_path: sourceFile,
          compile_output: compileOutput,
          run_output: '',
          failed_cases: [],
          case_results: [],
          sandbox_feedback: {
            verdict: 'compile_failed',
            exception_type: 'CompileError',
            exit_code: comp.exitCode,
            duration_ms: Date.now() - totalStart,
            passed_tests: 0,
            total_tests: Array.isArray(test_cases) ? test_cases.length : 0,
          },
        }
      }
      runCmd = outBin
      runArgs = []
    } else if (lang === 'cpp' || lang === 'c++') {
      sourceFile = 'main.cpp'
      const outBin = path.join(workDir, IS_WIN ? 'main.exe' : 'main')
      await writeFile(path.join(workDir, sourceFile), code, 'utf-8')
      const comp = await runProcess('g++', ['-std=c++17', '-O1', '-Wall', sourceFile, '-o', outBin], {
        cwd: workDir,
        timeoutMs: 8000,
      })
      if (comp.spawnError) {
        return { ok: false, error: '本机未检测到 g++ 编译器，请安装 G++ 后重试。' }
      }
      compileOutput = (comp.stderr || comp.stdout).trim()
      if (comp.exitCode !== 0) {
        return {
          ok: true,
          source_path: sourceFile,
          compile_output: compileOutput,
          run_output: '',
          failed_cases: [],
          case_results: [],
          sandbox_feedback: {
            verdict: 'compile_failed',
            exception_type: 'CompileError',
            exit_code: comp.exitCode,
            duration_ms: Date.now() - totalStart,
            passed_tests: 0,
            total_tests: Array.isArray(test_cases) ? test_cases.length : 0,
          },
        }
      }
      runCmd = outBin
      runArgs = []
    } else if (lang === 'java') {
      sourceFile = 'Main.java'
      await writeFile(path.join(workDir, sourceFile), code, 'utf-8')
      const comp = await runProcess('javac', ['-encoding', 'UTF-8', sourceFile], {
        cwd: workDir,
        timeoutMs: 10000,
      })
      if (comp.spawnError) {
        return { ok: false, error: '本机未检测到 javac / JDK，请安装 JDK 后重试。' }
      }
      compileOutput = (comp.stderr || comp.stdout).trim()
      if (comp.exitCode !== 0) {
        return {
          ok: true,
          source_path: sourceFile,
          compile_output: compileOutput,
          run_output: '',
          failed_cases: [],
          case_results: [],
          sandbox_feedback: {
            verdict: 'compile_failed',
            exception_type: 'CompileError',
            exit_code: comp.exitCode,
            duration_ms: Date.now() - totalStart,
            passed_tests: 0,
            total_tests: Array.isArray(test_cases) ? test_cases.length : 0,
          },
        }
      }
      runCmd = 'java'
      runArgs = ['-Xmx128m', '-cp', workDir, 'Main']
    } else {
      return { ok: false, error: `暂不支持语言: ${lang}` }
    }

    // 自定义输入调试模式
    if (custom_input !== null && custom_input !== undefined) {
      const res = await runProcess(runCmd, runArgs, {
        cwd: workDir,
        stdin: String(custom_input),
        timeoutMs: safeTimeout,
      })
      const runOutput = res.timedOut
        ? `Time Limit Exceeded (${safeTimeout}ms)`
        : [res.stdout, res.stderr].filter(Boolean).join('\n').trim()
      return {
        ok: true,
        mode: 'custom',
        source_path: sourceFile,
        compile_output: compileOutput,
        run_output: runOutput,
        stdout: res.stdout,
        stderr: res.stderr,
        failed_cases: [],
        case_results: [],
        sandbox_feedback: {
          verdict: res.timedOut ? 'timeout' : res.exitCode !== 0 ? 'runtime_error' : 'unknown',
          exception_type: res.timedOut ? 'TimeLimitExceeded' : extractExceptionType(res.stderr, res.signal),
          exit_code: res.timedOut ? 124 : res.exitCode,
          duration_ms: res.durationMs,
          passed_tests: null,
          total_tests: null,
        },
      }
    }

    // 标准测试用例评测模式
    const caseResults = []
    const failedCases = []
    let passedCount = 0
    let verdict = 'passed'
    let exceptionType = ''
    let firstErrorOutput = ''
    let lastExitCode = 0

    for (let i = 0; i < test_cases.length; i++) {
      const tc = test_cases[i]
      const res = await runProcess(runCmd, runArgs, {
        cwd: workDir,
        stdin: String(tc.input ?? ''),
        timeoutMs: safeTimeout,
      })
      const expectedNorm = normalizeOut(tc.expected)
      const actualNorm = normalizeOut(res.stdout)
      const stderrTrim = res.stderr.trim()

      let status = 'passed'
      if (res.timedOut) {
        status = 'timeout'
        verdict = 'timeout'
        exceptionType = 'TimeLimitExceeded'
        lastExitCode = 124
        if (!firstErrorOutput) firstErrorOutput = `Time Limit Exceeded (${safeTimeout}ms) on case #${i + 1}`
        failedCases.push({
          input: String(tc.input ?? ''),
          expected: expectedNorm,
          actual: `Time Limit Exceeded (${safeTimeout}ms)`,
        })
      } else if (res.exitCode !== 0) {
        status = 'runtime_error'
        if (verdict === 'passed' || verdict === 'assertion_failed') verdict = 'runtime_error'
        const exc = extractExceptionType(stderrTrim || actualNorm, res.signal)
        if (exc && !exceptionType) exceptionType = exc
        lastExitCode = res.exitCode
        if (!firstErrorOutput) {
          firstErrorOutput = stderrTrim || `Process exited with code ${res.exitCode}${res.signal ? ` (${res.signal})` : ''}`
        }
        failedCases.push({
          input: String(tc.input ?? ''),
          expected: expectedNorm,
          actual: stderrTrim || `Runtime Error (exit ${res.exitCode})`,
        })
      } else if (actualNorm !== expectedNorm) {
        status = 'assertion_failed'
        if (verdict === 'passed') verdict = 'assertion_failed'
        failedCases.push({
          input: String(tc.input ?? ''),
          expected: expectedNorm,
          actual: actualNorm,
        })
      } else {
        passedCount += 1
      }

      caseResults.push({
        index: i + 1,
        label: tc.label || `测试点 #${i + 1}`,
        input: String(tc.input ?? ''),
        expected: expectedNorm,
        actual: res.timedOut ? `Time Limit Exceeded (${safeTimeout}ms)` : actualNorm,
        stderr: stderrTrim,
        status,
        duration_ms: res.durationMs,
      })
    }

    const totalTests = test_cases.length
    if (totalTests === 0) verdict = 'unknown'

    return {
      ok: true,
      mode: 'judge',
      source_path: sourceFile,
      compile_output: compileOutput,
      run_output: firstErrorOutput || (caseResults[0]?.actual ?? ''),
      failed_cases: failedCases,
      case_results: caseResults,
      sandbox_feedback: {
        verdict,
        exception_type: exceptionType,
        exit_code: verdict === 'passed' ? 0 : lastExitCode,
        duration_ms: Date.now() - totalStart,
        passed_tests: passedCount,
        total_tests: totalTests,
      },
    }
  } finally {
    await rm(workDir, { recursive: true, force: true }).catch(() => {})
  }
}

function resolveAgentTarget(req, urlObj = null) {
  const queryUrl = urlObj ? urlObj.searchParams.get('agent_url') : null
  const overrideUrl = req.headers['x-agent-url'] || queryUrl
  const baseUrl =
    typeof overrideUrl === 'string' && /^https?:\/\/.+/.test(overrideUrl.trim())
      ? overrideUrl.trim().replace(/\/+$/, '')
      : DEFAULT_AGENT_URL
  const queryToken = urlObj ? urlObj.searchParams.get('agent_token') : null
  const overrideToken = req.headers['x-agent-token'] || queryToken
  const token = typeof overrideToken === 'string' && overrideToken.trim() ? overrideToken.trim() : DEFAULT_INTERNAL_TOKEN
  return { baseUrl, token }
}

async function proxyStreamToAgent(req, res, urlObj, upstreamPath) {
  const { baseUrl, token } = resolveAgentTarget(req, urlObj)
  const replay = urlObj.searchParams.get('replay') || '60'
  const target = `${baseUrl}${upstreamPath}?replay=${encodeURIComponent(replay)}`
  const headers = { Accept: 'text/event-stream' }
  if (token) headers['X-Internal-Token'] = token

  const ac = new AbortController()
  req.on('close', () => ac.abort())

  try {
    const upstream = await fetch(target, {
      method: 'GET',
      headers,
      signal: ac.signal,
    })
    if (!upstream.ok || !upstream.body) {
      const text = await upstream.text().catch(() => '')
      return sendJson(res, upstream.status || 502, {
        detail: text || `实时日志流连接失败 (HTTP ${upstream.status})`,
      })
    }
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    })
    const reader = upstream.body.getReader()
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      res.write(Buffer.from(value))
    }
    res.end()
  } catch (err) {
    if (ac.signal.aborted) return
    if (!res.headersSent) {
      sendJson(res, 502, {
        detail: `无法连接 AI Agent 实时日志流 (${target}): ${err.message}`,
      })
    } else {
      res.end()
    }
  }
}

async function proxyToAgent(req, res, upstreamPath, method = 'POST') {
  const { baseUrl, token } = resolveAgentTarget(req)
  const target = `${baseUrl}${upstreamPath}`
  const headers = { Accept: 'application/json' }
  if (token) headers['X-Internal-Token'] = token

  let body
  if (method !== 'GET') {
    const json = await readJsonBody(req)
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(json)
  }

  try {
    const upstream = await fetch(target, {
      method,
      headers,
      body,
      signal: AbortSignal.timeout(35000),
    })
    const text = await upstream.text()
    const passthrough = {}
    for (const h of [
      'x-review-id',
      'x-diagnosis-tier',
      'x-diagnosis-cache',
      'x-diagnosis-degraded',
      'x-langsmith-run-id',
      'x-assistant-cache',
      'x-assistant-degraded',
      'x-agent-trace-req',
      'retry-after',
    ]) {
      const val = upstream.headers.get(h)
      if (val !== null) passthrough[h] = val
    }
    res.writeHead(upstream.status, {
      'Content-Type': upstream.headers.get('content-type') || 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...passthrough,
    })
    res.end(text)
  } catch (err) {
    sendJson(res, 502, {
      detail: `无法连接 AI Agent 服务 (${target}): ${err.message}`,
      upstream_url: target,
    })
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`)

  try {
    if (req.method === 'GET' && url.pathname === '/api/runner/health') {
      const [py, gcc, gpp, javac] = await Promise.all([
        detectPythonCommand(),
        checkCommand('gcc'),
        checkCommand('g++'),
        checkCommand('javac', ['-version']),
      ])
      return sendJson(res, 200, {
        ok: true,
        runtimes: { python: Boolean(py), c: gcc, cpp: gpp, java: javac },
        ai_analysis_url: DEFAULT_AGENT_URL,
      })
    }

    if (req.method === 'POST' && url.pathname === '/api/runner/execute') {
      const body = await readJsonBody(req)
      if (!body.code || typeof body.code !== 'string') {
        return sendJson(res, 400, { ok: false, error: '代码内容不能为空' })
      }
      const result = await executeCode(body)
      return sendJson(res, result.ok ? 200 : 422, result)
    }

    if (req.method === 'GET' && url.pathname === '/api/agent/health') {
      return await proxyToAgent(req, res, '/api/v1/health', 'GET')
    }

    if (req.method === 'POST' && url.pathname === '/api/agent/homework-reviews') {
      return await proxyToAgent(req, res, '/api/v1/homework-reviews', 'POST')
    }

    if (req.method === 'POST' && url.pathname === '/api/agent/tutoring/chat') {
      return await proxyToAgent(req, res, '/api/v1/tutoring/chat', 'POST')
    }

    if (req.method === 'GET' && url.pathname === '/api/agent/logs') {
      return await proxyToAgent(req, res, '/api/v1/observability/logs', 'GET')
    }

    if (req.method === 'POST' && url.pathname === '/api/agent/logs/clear') {
      return await proxyToAgent(req, res, '/api/v1/observability/logs/clear', 'POST')
    }

    if (req.method === 'GET' && url.pathname === '/api/agent/logs/stream') {
      return await proxyStreamToAgent(req, res, url, '/api/v1/observability/logs/stream')
    }

    sendJson(res, 404, { detail: 'Not Found' })
  } catch (err) {
    sendJson(res, err.statusCode || 500, { detail: err.message || 'Internal Server Error' })
  }
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[anyview-runner] listening on http://127.0.0.1:${PORT} -> AI Agent: ${DEFAULT_AGENT_URL}`)
})
