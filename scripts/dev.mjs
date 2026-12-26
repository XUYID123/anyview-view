import { spawn } from 'node:child_process'

const IS_WIN = process.platform === 'win32'
const npmCmd = IS_WIN ? 'npm.cmd' : 'npm'

const runner = spawn(process.execPath, ['server/runner.mjs'], {
  stdio: 'inherit',
  env: process.env,
})

const vite = spawn(npmCmd, ['run', 'dev:web'], {
  stdio: 'inherit',
  env: process.env,
})

function shutdown(signal) {
  runner.kill(signal)
  vite.kill(signal)
  process.exit(0)
}

process.on('SIGINT', () => shutdown('SIGINT'))
process.on('SIGTERM', () => shutdown('SIGTERM'))

runner.on('exit', (code) => {
  if (code && code !== 0) {
    vite.kill()
    process.exit(code)
  }
})

vite.on('exit', (code) => {
  runner.kill()
  process.exit(code ?? 0)
})
