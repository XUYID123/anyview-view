<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import {
  buildAgentLogStreamUrl,
  clearAgentLogs,
  executeLocalCode,
  fetchAgentHealth,
  fetchRunnerHealth,
  requestHomeworkReview,
  requestTutoringChat,
} from './api/client'
import AgentPanel from './components/AgentPanel.vue'
import CodeEditorPane from './components/CodeEditorPane.vue'
import ConsolePane from './components/ConsolePane.vue'
import { LANGUAGES, PROBLEMS } from './data/problems'

const selectedExerciseId = ref(PROBLEMS[0].exerciseId)
const language = ref('python')
const code = ref(PROBLEMS[0].starterBuggy.python)
const selectedLine = ref(null)
const sceneMode = ref('practice')
const studentIdText = ref('3124004411')
const customInput = ref(PROBLEMS[0].samples[0]?.input || '')

// Runner & Execution state
const runtimes = ref({})
const running = ref(false)
const runResult = ref(null)
const runError = ref('')

// Agent connection config
const agentConfig = reactive({
  agentUrl: localStorage.getItem('anyview_agent_url') || 'http://127.0.0.1:8000',
  internalToken: localStorage.getItem('anyview_internal_token') || '',
})
const agentHealth = ref({ ok: false, data: null })
const showSettings = ref(false)

// Agent UI state
const activeAgentTab = ref('diagnosis')
const diagnosisThreadId = ref(`web-diag-${Date.now()}`)
const diagnosisTurns = ref(0)
const diagnosing = ref(false)
const diagnosis = ref(null)
const diagnosisMeta = ref({})
const diagnosisError = ref('')

const chatThreadId = ref(`web-chat-${Date.now()}`)
const chatMessages = ref([])
const chatLoading = ref(false)
const chatError = ref('')
const deliveryMode = ref('queue')
const includeCode = ref(true)
const includeError = ref(true)

// Live Agent Step Stream state
const liveLogs = ref([])
const liveStreamConnected = ref(false)
const liveLogFile = ref('')
let logEventSource = null
let reconnectTimer = null

const latestActiveStep = computed(() => {
  for (let i = liveLogs.value.length - 1; i >= 0; i--) {
    const item = liveLogs.value[i]
    if (item.kind !== 'request') return item
  }
  return liveLogs.value[liveLogs.value.length - 1] || null
})

function formatErrorDetail(detail, fallback) {
  if (!detail) return fallback
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail.map((d) => `${(d.loc || []).join('.')}: ${d.msg}`).join('; ')
  }
  return JSON.stringify(detail)
}

function connectLogStream() {
  disconnectLogStream()
  const url = buildAgentLogStreamUrl(agentConfig, 80)
  const es = new EventSource(url)
  logEventSource = es

  es.addEventListener('connected', (ev) => {
    liveStreamConnected.value = true
    try {
      const info = JSON.parse(ev.data)
      liveLogFile.value = info.log_file || ''
    } catch {
      // ignore
    }
  })

  es.addEventListener('step', (ev) => {
    liveStreamConnected.value = true
    try {
      const step = JSON.parse(ev.data)
      if (liveLogs.value.some((x) => x.sequence === step.sequence && x.time === step.time)) return
      liveLogs.value.push(step)
      if (liveLogs.value.length > 300) {
        liveLogs.value.splice(0, liveLogs.value.length - 300)
      }
    } catch {
      // ignore
    }
  })

  es.onerror = () => {
    liveStreamConnected.value = false
    es.close()
    if (logEventSource === es) {
      logEventSource = null
      clearTimeout(reconnectTimer)
      reconnectTimer = setTimeout(connectLogStream, 3000)
    }
  }
}

function disconnectLogStream() {
  clearTimeout(reconnectTimer)
  if (logEventSource) {
    logEventSource.close()
    logEventSource = null
  }
  liveStreamConnected.value = false
}

async function handleClearLiveLogs() {
  liveLogs.value = []
  await clearAgentLogs(agentConfig).catch(() => {})
}

const currentProblem = computed(
  () => PROBLEMS.find((p) => p.exerciseId === selectedExerciseId.value) || PROBLEMS[0],
)

const currentSourcePath = computed(
  () => LANGUAGES.find((l) => l.id === language.value)?.file || 'submission',
)

const numericStudentId = computed(() => {
  const parsed = Number.parseInt(studentIdText.value.trim(), 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
})

const latestErrorOutput = computed(() => {
  if (!runResult.value) return ''
  const v = runResult.value.sandbox_feedback?.verdict
  if (v === 'compile_failed') return runResult.value.compile_output || ''
  if (v === 'runtime_error' || v === 'timeout') return runResult.value.run_output || ''
  if (runResult.value.failed_cases?.length) {
    const fc = runResult.value.failed_cases[0]
    return `用例不匹配: input=${fc.input.trim()} | expected=${fc.expected} | actual=${fc.actual}`
  }
  return ''
})

function loadStarter(kind = 'buggy') {
  const map = kind === 'passing' ? currentProblem.value.starterPassing : currentProblem.value.starterBuggy
  code.value = map[language.value] || ''
  selectedLine.value = null
  runResult.value = null
  runError.value = ''
}

watch(selectedExerciseId, () => {
  loadStarter('buggy')
  customInput.value = currentProblem.value.samples[0]?.input || ''
  diagnosis.value = null
  diagnosisMeta.value = {}
  diagnosisError.value = ''
  diagnosisTurns.value = 0
  diagnosisThreadId.value = `web-diag-${Date.now()}`
  chatMessages.value = []
  chatError.value = ''
  chatThreadId.value = `web-chat-${Date.now()}`
})

watch(language, () => {
  loadStarter('buggy')
})

async function refreshHealth() {
  try {
    const runner = await fetchRunnerHealth()
    runtimes.value = runner.runtimes || {}
  } catch {
    runtimes.value = {}
  }
  try {
    agentHealth.value = await fetchAgentHealth(agentConfig)
  } catch {
    agentHealth.value = { ok: false, data: null }
  }
}

function saveSettings() {
  localStorage.setItem('anyview_agent_url', agentConfig.agentUrl.trim())
  localStorage.setItem('anyview_internal_token', agentConfig.internalToken.trim())
  showSettings.value = false
  refreshHealth()
  connectLogStream()
}

async function runCode() {
  running.value = true
  runError.value = ''
  try {
    const { status, data } = await executeLocalCode({
      language: language.value,
      code: code.value,
      test_cases: currentProblem.value.testCases,
    })
    if (status !== 200 || !data.ok) {
      runError.value = data.error || data.detail || '本地编译运行失败'
      runResult.value = null
      return null
    }
    runResult.value = data
    return data
  } catch (err) {
    runError.value = `本地运行服务连接失败，请确认 npm run dev 已启动：${err.message}`
    return null
  } finally {
    running.value = false
  }
}

async function runCustomInput() {
  running.value = true
  runError.value = ''
  try {
    const { status, data } = await executeLocalCode({
      language: language.value,
      code: code.value,
      custom_input: customInput.value,
    })
    if (status !== 200 || !data.ok) {
      runError.value = data.error || data.detail || '自定义运行失败'
      return
    }
    runResult.value = data
  } catch (err) {
    runError.value = `运行失败：${err.message}`
  } finally {
    running.value = false
  }
}

async function diagnoseWithResult(execResult = null) {
  activeAgentTab.value = 'diagnosis'
  diagnosing.value = true
  diagnosisError.value = ''

  const r = execResult || runResult.value
  const payload = {
    thread_id: diagnosisThreadId.value,
    student_id: numericStudentId.value,
    exercise_id: currentProblem.value.exerciseId,
    question_id: currentProblem.value.questionId,
    language: language.value,
    code: code.value,
    source_path: r?.source_path || currentSourcePath.value,
    question_content: `${currentProblem.value.title}\n${currentProblem.value.description}\n输入格式：${currentProblem.value.inputFormat}\n输出格式：${currentProblem.value.outputFormat}`,
    compile_output: r?.compile_output || '',
    run_output: r?.run_output || '',
    failed_cases: r?.failed_cases || [],
    sandbox_feedback: r?.sandbox_feedback || { verdict: 'unknown' },
    scene_mode: sceneMode.value,
  }

  try {
    const { status, data, meta } = await requestHomeworkReview(payload, agentConfig)
    diagnosisMeta.value = meta
    if (data && data.status && data.hint_suggestions) {
      diagnosis.value = data
      if (status === 200) diagnosisTurns.value += 1
      if (status === 429) {
        diagnosisError.value = `触发单学生频控（HTTP 429），请 ${meta.retryAfter || 20} 秒后再试。`
      } else if (status >= 400) {
        diagnosisError.value = `AI 诊断返回状态码 HTTP ${status}（${data.error_type || 'Error'}）。`
      }
    } else {
      diagnosisError.value = formatErrorDetail(
        data?.detail,
        `诊断接口调用失败（HTTP ${status}），请检查 AI Agent 服务是否已启动。`,
      )
    }
  } catch (err) {
    diagnosisError.value = `无法请求 AI 诊断：${err.message}`
  } finally {
    diagnosing.value = false
  }
}

async function submitAndDiagnose() {
  const execResult = await runCode()
  if (execResult) {
    await diagnoseWithResult(execResult)
  }
}

function resetDiagnosisSession() {
  diagnosisThreadId.value = `web-diag-${Date.now()}`
  diagnosisTurns.value = 0
  diagnosis.value = null
  diagnosisMeta.value = {}
  diagnosisError.value = ''
}

function askAboutSelectedLine() {
  activeAgentTab.value = 'chat'
  includeCode.value = true
  if (selectedLine.value) {
    sendChat(`请帮我解释第 ${selectedLine.value} 行代码的作用，以及它可能存在什么边界或逻辑风险？`)
  }
}

async function sendChat(questionText) {
  activeAgentTab.value = 'chat'
  chatError.value = ''

  const contextTags = []
  if (includeCode.value && code.value.trim()) contextTags.push('代码')
  if (selectedLine.value && includeCode.value) contextTags.push(`L${selectedLine.value}`)
  if (includeError.value && latestErrorOutput.value) contextTags.push('报错')

  chatMessages.value.push({
    role: 'user',
    text: questionText,
    contextTags,
  })

  chatLoading.value = true
  const payload = {
    question: questionText,
    student_id: numericStudentId.value,
    exercise_id: currentProblem.value.exerciseId,
    language: language.value,
    question_content: `${currentProblem.value.title}\n${currentProblem.value.description}`,
    code: includeCode.value ? code.value : '',
    selected_line: includeCode.value ? selectedLine.value : null,
    error_output: includeError.value ? latestErrorOutput.value : '',
    scene_mode: sceneMode.value,
    delivery_mode: deliveryMode.value,
    thread_id: chatThreadId.value,
  }

  try {
    const { status, data, meta } = await requestTutoringChat(payload, agentConfig)
    if (data && data.reply_points) {
      chatMessages.value.push({ role: 'ai', data, meta, httpStatus: status })
      if (status === 429) {
        chatError.value = `触发单学生提问频控（HTTP 429），请 ${meta.retryAfter || 10} 秒后再试。`
      }
    } else {
      chatError.value = formatErrorDetail(
        data?.detail,
        `主动问答调用失败（HTTP ${status}），请确认 ai-analysis 服务已启动。`,
      )
    }
  } catch (err) {
    chatError.value = `无法请求主动问答：${err.message}`
  } finally {
    chatLoading.value = false
  }
}

function clearChat() {
  chatMessages.value = []
  chatError.value = ''
  chatThreadId.value = `web-chat-${Date.now()}`
}

onMounted(() => {
  refreshHealth()
  connectLogStream()
})

onBeforeUnmount(() => {
  disconnectLogStream()
})
</script>

<template>
  <div class="app-shell">
    <!-- Top Bar -->
    <header class="topbar">
      <div class="topbar-left">
        <div class="brand">
          <span class="brand-mark">AV</span>
          <h1 class="brand-title">Anyview Coding Workbench</h1>
        </div>
        <div class="divider-v" />
        <select
          id="problem-select"
          v-model.number="selectedExerciseId"
          class="select-control problem-select"
          aria-label="选择题目"
        >
          <option v-for="p in PROBLEMS" :key="p.exerciseId" :value="p.exerciseId">
            #{{ p.exerciseId }} · {{ p.title }}
          </option>
        </select>
      </div>

      <div class="topbar-right">
        <label class="student-chip" title="用于验证单学生频控与跨学生 Redis 缓存命中">
          <span>学号</span>
          <input id="student-id-input" v-model="studentIdText" type="text" placeholder="3124004411" />
        </label>

        <div class="segmented" title="切换练习/考试模式以测试考试全禁用红线">
          <button
            id="btn-mode-practice"
            type="button"
            :class="{ active: sceneMode === 'practice' }"
            @click="sceneMode = 'practice'"
          >
            练习模式
          </button>
          <button
            id="btn-mode-exam"
            type="button"
            :class="{ 'active-exam': sceneMode === 'exam' }"
            @click="sceneMode = 'exam'"
          >
            考试模式
          </button>
        </div>

        <button id="btn-agent-settings" class="status-btn" type="button" @click="showSettings = true">
          <span class="status-dot" :class="agentHealth.ok ? 'online' : 'offline'" />
          <span>{{ agentHealth.ok ? 'Agent 已连接' : 'Agent 未连接' }}</span>
        </button>
      </div>
    </header>

    <!-- 3-Column Coding Workbench -->
    <main class="workbench">
      <!-- Left: Problem Statement -->
      <section class="pane" aria-label="题目描述">
        <div class="pane-header">
          <div class="pane-title">
            <span>题目说明</span>
            <span class="tag tag-mono">#{{ currentProblem.exerciseId }}</span>
          </div>
          <span class="tag">{{ currentProblem.difficulty }}</span>
        </div>

        <div class="pane-body">
          <div class="problem-header">
            <div class="problem-meta">
              <span class="tag tag-accent">{{ currentProblem.catalogTag }}</span>
              <span v-for="t in currentProblem.topics" :key="t" class="tag">{{ t }}</span>
            </div>
            <h2 class="problem-heading">{{ currentProblem.title }}</h2>
          </div>

          <div class="problem-section">
            <h3>题目描述</h3>
            <p>{{ currentProblem.description }}</p>
          </div>

          <div class="problem-section">
            <h3>输入格式</h3>
            <p>{{ currentProblem.inputFormat }}</p>
          </div>

          <div class="problem-section">
            <h3>输出格式</h3>
            <p>{{ currentProblem.outputFormat }}</p>
          </div>

          <div class="problem-section">
            <h3>样例</h3>
            <div v-for="(s, idx) in currentProblem.samples" :key="idx" class="sample-block">
              <div class="sample-row">
                <div class="sample-label">样例输入 {{ idx + 1 }}</div>
                <pre class="sample-pre">{{ s.input }}</pre>
              </div>
              <div class="sample-row">
                <div class="sample-label">样例输出 {{ idx + 1 }}</div>
                <pre class="sample-pre">{{ s.output }}</pre>
              </div>
            </div>
          </div>

          <div class="problem-section">
            <h3>快速联调代码模板</h3>
            <div class="preset-row">
              <button id="btn-load-buggy" class="btn btn-sm" type="button" @click="loadStarter('buggy')">
                载入典型错误代码
              </button>
              <button id="btn-load-passing" class="btn btn-sm" type="button" @click="loadStarter('passing')">
                载入通过代码 (测 AC 短路)
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- Center: Code Editor + Local Compile/Run Output -->
      <div class="center-pane">
        <CodeEditorPane
          v-model:code="code"
          v-model:language="language"
          v-model:selected-line="selectedLine"
          :running="running"
          :diagnosing="diagnosing"
          :runtimes="runtimes"
          @run="runCode"
          @submit-diagnose="submitAndDiagnose"
          @reset="loadStarter('buggy')"
          @ask-line="askAboutSelectedLine"
        />

        <ConsolePane
          v-model:custom-input="customInput"
          :result="runResult"
          :run-error="runError"
          :running="running"
          @run-custom="runCustomInput"
        />
      </div>

      <!-- Right: AI Agent Panel -->
      <AgentPanel
        v-model:active-tab="activeAgentTab"
        v-model:delivery-mode="deliveryMode"
        v-model:include-code="includeCode"
        v-model:include-error="includeError"
        :scene-mode="sceneMode"
        :selected-line="selectedLine"
        :has-run-result="Boolean(runResult)"
        :has-error-output="Boolean(latestErrorOutput)"
        :diagnosing="diagnosing"
        :diagnosis="diagnosis"
        :diagnosis-meta="diagnosisMeta"
        :diagnosis-error="diagnosisError"
        :diagnosis-turns="diagnosisTurns"
        :chat-loading="chatLoading"
        :chat-messages="chatMessages"
        :chat-error="chatError"
        :live-logs="liveLogs"
        :live-stream-connected="liveStreamConnected"
        :live-log-file="liveLogFile"
        :latest-active-step="latestActiveStep"
        @diagnose-now="diagnoseWithResult()"
        @reset-diagnosis-session="resetDiagnosisSession"
        @send-chat="sendChat"
        @clear-chat="clearChat"
        @clear-logs="handleClearLiveLogs"
      />
    </main>

    <!-- Agent Connection Settings Modal -->
    <div v-if="showSettings" class="modal-backdrop" @click.self="showSettings = false">
      <div class="modal-card" role="dialog" aria-modal="true" aria-label="AI Agent 服务配置">
        <div class="modal-head">
          <span>AI Agent 连接设置</span>
          <button class="btn btn-ghost btn-sm" type="button" @click="showSettings = false">关闭</button>
        </div>
        <div class="modal-body">
          <div class="field-group">
            <label for="agent-url-input">ai-analysis 服务地址</label>
            <input
              id="agent-url-input"
              v-model="agentConfig.agentUrl"
              class="input-control"
              type="text"
              placeholder="http://127.0.0.1:8000"
            />
          </div>
          <div class="field-group">
            <label for="agent-token-input">X-Internal-Token（如后端未设置可留空）</label>
            <input
              id="agent-token-input"
              v-model="agentConfig.internalToken"
              class="input-control"
              type="password"
              placeholder="可选内部鉴权 Token"
            />
          </div>
          <div v-if="agentHealth.ok && agentHealth.data" class="sample-block">
            <div class="sample-row">
              <div class="sample-label">当前后端健康状态 (/api/v1/health)</div>
              <pre class="sample-pre">{{ JSON.stringify(agentHealth.data, null, 2) }}</pre>
            </div>
          </div>
          <div v-else class="alert-box" style="margin-bottom: 0">
            未检测到运行中的 ai-analysis 服务。请先在 <code>anyview-agent/ai-analysis</code> 启动：
            <code>uvicorn app.main:app --port 8000</code>
          </div>
        </div>
        <div class="modal-foot">
          <button class="btn" type="button" @click="refreshHealth">重新检测</button>
          <button id="btn-save-settings" class="btn btn-primary" type="button" @click="saveSettings">
            保存并重连
          </button>
        </div>
      </div>
    </div>
  </div>
</template>
