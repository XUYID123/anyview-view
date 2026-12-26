function agentHeaders(config = {}) {
  const headers = { 'Content-Type': 'application/json' }
  if (config.agentUrl && config.agentUrl.trim()) {
    headers['X-Agent-Url'] = config.agentUrl.trim()
  }
  if (config.internalToken && config.internalToken.trim()) {
    headers['X-Agent-Token'] = config.internalToken.trim()
  }
  return headers
}

export async function fetchRunnerHealth() {
  const res = await fetch('/api/runner/health')
  return res.json()
}

export async function executeLocalCode(payload) {
  const res = await fetch('/api/runner/execute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  const data = await res.json()
  return { status: res.status, data }
}

export async function fetchAgentHealth(config = {}) {
  const headers = {}
  if (config.agentUrl && config.agentUrl.trim()) headers['X-Agent-Url'] = config.agentUrl.trim()
  if (config.internalToken && config.internalToken.trim()) headers['X-Agent-Token'] = config.internalToken.trim()
  const res = await fetch('/api/agent/health', { headers })
  const data = await res.json().catch(() => ({}))
  return { ok: res.ok, status: res.status, data }
}

export async function requestHomeworkReview(payload, config = {}) {
  const res = await fetch('/api/agent/homework-reviews', {
    method: 'POST',
    headers: agentHeaders(config),
    body: JSON.stringify(payload),
  })
  const data = await res.json().catch(() => ({}))
  return {
    status: res.status,
    data,
    meta: {
      reviewId: res.headers.get('x-review-id') || '',
      tier: res.headers.get('x-diagnosis-tier') || '',
      cache: res.headers.get('x-diagnosis-cache') || '',
      degraded: res.headers.get('x-diagnosis-degraded') || '',
      retryAfter: res.headers.get('retry-after') || '',
    },
  }
}

export async function requestTutoringChat(payload, config = {}) {
  const res = await fetch('/api/agent/tutoring/chat', {
    method: 'POST',
    headers: agentHeaders(config),
    body: JSON.stringify(payload),
  })
  const data = await res.json().catch(() => ({}))
  return {
    status: res.status,
    data,
    meta: {
      cache: res.headers.get('x-assistant-cache') || '',
      degraded: res.headers.get('x-assistant-degraded') || '',
      retryAfter: res.headers.get('retry-after') || '',
      traceReq: res.headers.get('x-agent-trace-req') || '',
    },
  }
}

export async function clearAgentLogs(config = {}) {
  const res = await fetch('/api/agent/logs/clear', {
    method: 'POST',
    headers: agentHeaders(config),
    body: '{}',
  })
  return res.ok
}

export function buildAgentLogStreamUrl(config = {}, replay = 80) {
  const params = new URLSearchParams({ replay: String(replay) })
  if (config.agentUrl && config.agentUrl.trim()) {
    params.set('agent_url', config.agentUrl.trim())
  }
  if (config.internalToken && config.internalToken.trim()) {
    params.set('agent_token', config.internalToken.trim())
  }
  return `/api/agent/logs/stream?${params.toString()}`
}
