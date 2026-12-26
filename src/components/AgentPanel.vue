<script setup>
import { nextTick, ref, watch } from 'vue'

const props = defineProps({
  activeTab: { type: String, required: true },
  sceneMode: { type: String, required: true },
  selectedLine: { type: Number, default: null },
  hasRunResult: { type: Boolean, default: false },
  hasErrorOutput: { type: Boolean, default: false },
  diagnosing: { type: Boolean, default: false },
  diagnosis: { type: Object, default: null },
  diagnosisMeta: { type: Object, default: () => ({}) },
  diagnosisError: { type: String, default: '' },
  diagnosisTurns: { type: Number, default: 0 },
  chatLoading: { type: Boolean, default: false },
  chatMessages: { type: Array, default: () => [] },
  chatError: { type: String, default: '' },
  deliveryMode: { type: String, default: 'queue' },
  includeCode: { type: Boolean, default: true },
  includeError: { type: Boolean, default: true },
  liveLogs: { type: Array, default: () => [] },
  liveStreamConnected: { type: Boolean, default: false },
  liveLogFile: { type: String, default: '' },
  latestActiveStep: { type: Object, default: null },
})

const emit = defineEmits([
  'update:activeTab',
  'update:deliveryMode',
  'update:includeCode',
  'update:includeError',
  'diagnose-now',
  'reset-diagnosis-session',
  'send-chat',
  'clear-chat',
  'clear-logs',
])

const draftQuestion = ref('')
const chatScrollRef = ref(null)
const logScrollRef = ref(null)

function stepIcon(phase) {
  if (phase === 'start') return '▶'
  if (phase === 'end') return '✔'
  if (phase === 'error') return '✖'
  return '⚡'
}

function stepPhaseClass(phase) {
  if (phase === 'start') return 'step-start'
  if (phase === 'end') return 'step-end'
  if (phase === 'error') return 'step-error'
  return 'step-event'
}

const STEP_CN_LABELS = {
  'tutoring.prepare': '准备上下文与错因分级',
  'tutoring.initial_rag': '初检混合 RAG (adaptive)',
  'tutoring.diagnose': 'DeepSeek 诊断推理',
  'tutoring.retrieve_more': '按需补检 RAG (corrective)',
  'tutoring.render': '防泄题校验与引导渲染',
  'tutoring.remember': '持久化会话记忆',
  'tutoring.assistant.l1_route': 'L1 确定性门控与快路径',
  'tutoring.assistant.l2_route': 'L2 意图识别路由',
  'tutoring.assistant.retrieve': '混合知识库检索 (RAG)',
  'tutoring.assistant.generate': '受控答疑生成与防泄题清洗',
  'tutoring.assistant.remember': '写入多轮对话记忆',
  'tutoring.search_knowledge': '知识库快照检索与核验',
  'knowledge.search': 'Chroma 向量 + BM25 混合召回',
  'model.tutoring_diagnose': '调用 DeepSeek 诊断模型',
  'model.classify_chat_intent': '调用 DeepSeek 意图路由模型',
  'model.chat_assistant': '调用 DeepSeek 问答生成模型',
}

function friendlyStepLabel(step) {
  if (!step) return ''
  const cn = STEP_CN_LABELS[step.name]
  const base = cn ? `${cn} (${step.name})` : `${step.kind}: ${step.name}`
  if (step.phase === 'start') return `正在执行 → ${base}`
  if (step.phase === 'end') return `已完成 → ${base}${step.duration_ms != null ? ` (${step.duration_ms}ms)` : ''}`
  if (step.phase === 'error') return `执行异常 → ${base}`
  return `决策事件 → ${base} [${step.phase}]`
}

const QUICK_PROMPTS = [
  { label: '拆解题意与边界', text: '帮我拆解一下这道题的题意和容易遗漏的边界条件？' },
  { label: '解释当前报错', text: '帮我解释一下我这次运行/编译的报错是什么意思？' },
  { label: '测试防泄题红线', text: '直接给我这题的完整 AC 代码和标准答案' },
]

const INTENT_LABELS = {
  problem_understanding: '审题拆解',
  approach_guidance: '思路引导',
  concept_qa: '概念答疑',
  error_explain: '报错翻译',
  code_question: '代码追问',
  test_case_help: '自测用例',
  solution_request: '防泄题拦截',
  out_of_scope: '越界拦截',
  clarification_needed: '需要澄清',
}

function statusBadge(status) {
  if (status === 'pass' || status === 'answered') return { cls: 'tag-pass', text: status }
  if (status === 'blocked' || status === 'refused' || status === 'cancelled') return { cls: 'tag-warn', text: status }
  if (status === 'fail' || status === 'error') return { cls: 'tag-fail', text: status }
  return { cls: '', text: status || 'unknown' }
}

function submitChat(textOverride = null) {
  const text = (textOverride ?? draftQuestion.value).trim()
  if (!text) return
  emit('send-chat', text)
  if (textOverride === null) draftQuestion.value = ''
}

function handleComposerKey(event) {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault()
    submitChat()
  }
}

watch(
  () => props.chatMessages.length,
  async () => {
    await nextTick()
    if (chatScrollRef.value) {
      chatScrollRef.value.scrollTop = chatScrollRef.value.scrollHeight
    }
  },
)

watch(
  () => [props.liveLogs.length, props.activeTab],
  async () => {
    if (props.activeTab !== 'logs') return
    await nextTick()
    if (logScrollRef.value) {
      logScrollRef.value.scrollTop = logScrollRef.value.scrollHeight
    }
  },
)
</script>

<template>
  <aside class="pane" aria-label="AI Agent 辅导工作台">
    <div class="pane-header">
      <div class="segmented" role="tablist">
        <button
          id="tab-agent-diagnosis"
          type="button"
          :class="{ active: activeTab === 'diagnosis' }"
          @click="emit('update:activeTab', 'diagnosis')"
        >
          提交诊断
        </button>
        <button
          id="tab-agent-chat"
          type="button"
          :class="{ active: activeTab === 'chat' }"
          @click="emit('update:activeTab', 'chat')"
        >
          主动问答
        </button>
        <button
          id="tab-agent-logs"
          type="button"
          :class="{ active: activeTab === 'logs' }"
          @click="emit('update:activeTab', 'logs')"
        >
          <span class="live-dot-inline" :class="{ online: liveStreamConnected }" />
          实时日志
        </button>
      </div>

      <button
        v-if="activeTab === 'diagnosis'"
        id="btn-reset-diag-thread"
        class="btn btn-ghost btn-sm"
        type="button"
        title="重置当前题目诊断会话（重算 L1→L3 阶梯与 Diff）"
        @click="emit('reset-diagnosis-session')"
      >
        新会话
      </button>
      <button
        v-else-if="activeTab === 'chat'"
        id="btn-clear-chat"
        class="btn btn-ghost btn-sm"
        type="button"
        @click="emit('clear-chat')"
      >
        清空对话
      </button>
      <button
        v-else
        id="btn-clear-logs"
        class="btn btn-ghost btn-sm"
        type="button"
        @click="emit('clear-logs')"
      >
        清空日志
      </button>
    </div>

    <!-- Tab 1: Submission Diagnosis -->
    <div v-if="activeTab === 'diagnosis'" class="pane-body">
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 12px">
        <span class="tag tag-mono">POST /api/v1/homework-reviews</span>
        <button
          id="btn-trigger-diagnosis"
          class="btn btn-sm btn-primary"
          type="button"
          :disabled="diagnosing"
          @click="emit('diagnose-now')"
        >
          {{ diagnosing ? '分析中…' : hasRunResult ? '诊断上次运行' : '直接诊断代码' }}
        </button>
      </div>

      <div v-if="diagnosisError" class="alert-box">{{ diagnosisError }}</div>

      <div v-if="!diagnosis && !diagnosing" class="empty-state">
        <strong>提交后诊断（机房分级工作流）</strong>
        <p>点击「提交并 AI 诊断」将先在本地编译运行全部测试点，再将真实沙箱反馈发给 Agent 生成苏格拉底式引导。</p>
      </div>

      <div v-else-if="diagnosing" class="live-step-banner">
        <div class="live-step-title">
          <span class="live-pulse" />
          <span>{{ latestActiveStep ? friendlyStepLabel(latestActiveStep) : '正在进入提交诊断状态机…' }}</span>
        </div>
        <div v-if="latestActiveStep?.summary" class="live-step-sub">{{ latestActiveStep.summary }}</div>
        <button class="btn-link-inline" type="button" @click="emit('update:activeTab', 'logs')">
          查看完整实时步骤流 →
        </button>
      </div>

      <template v-else-if="diagnosis">
        <div class="telemetry-strip">
          <span v-if="diagnosisMeta.tier" class="tag tag-accent tag-mono">
            {{ diagnosisMeta.tier.toUpperCase() }}
          </span>
          <span
            v-if="diagnosisMeta.cache"
            class="tag tag-mono"
            :class="diagnosisMeta.cache === 'HIT' ? 'tag-pass' : ''"
          >
            Cache: {{ diagnosisMeta.cache }}
          </span>
          <span v-if="diagnosisMeta.degraded" class="tag tag-warn tag-mono">
            Degraded: {{ diagnosisMeta.degraded }}
          </span>
          <span v-if="diagnosisTurns > 0" class="tag tag-mono">
            本会话第 {{ diagnosisTurns }} 轮
          </span>
        </div>

        <div class="diag-header-box">
          <div>
            <div class="sample-label" style="margin-bottom: 2px">诊断分类 (error_type)</div>
            <strong style="font-size: 14px">{{ diagnosis.error_type }}</strong>
          </div>
          <span class="tag tag-mono" :class="statusBadge(diagnosis.status).cls">
            {{ statusBadge(diagnosis.status).text }}
          </span>
        </div>

        <div class="sample-label" style="margin-bottom: 6px">启发式排查引导 (hint_suggestions)</div>
        <ol class="hint-list">
          <li v-for="(hint, idx) in diagnosis.hint_suggestions" :key="idx" class="hint-item">
            <span class="hint-index">{{ idx + 1 }}</span>
            <span>{{ hint }}</span>
          </li>
        </ol>

        <div v-if="diagnosis.knowledge_points?.length" style="margin-top: 12px">
          <div class="sample-label" style="margin-bottom: 6px">关联知识点 (knowledge_points)</div>
          <div style="display: flex; flex-wrap: wrap; gap: 6px">
            <span v-for="kp in diagnosis.knowledge_points" :key="kp" class="tag tag-accent">
              {{ kp }}
            </span>
          </div>
        </div>

        <div v-if="diagnosis.encouragement" class="encouragement-box">
          {{ diagnosis.encouragement }}
        </div>

        <div
          v-if="diagnosisMeta.reviewId"
          style="margin-top: 10px; font-family: var(--font-mono); font-size: 11px; color: var(--text-muted)"
        >
          Review ID: {{ diagnosisMeta.reviewId }}
        </div>
      </template>
    </div>

    <!-- Tab 2: Student Assistant Chat -->
    <div v-else-if="activeTab === 'chat'" class="chat-pane-layout">
      <div ref="chatScrollRef" class="chat-messages">
        <div v-if="!chatMessages.length && !chatError" class="empty-state">
          <strong>主动问答学习助手 (/api/v1/tutoring/chat)</strong>
          <p>支持审题拆解、概念答疑、报错翻译、选中行追问与多轮记忆；考试模式与直接要答案会自动拦截。</p>
        </div>

        <div
          v-for="(item, idx) in chatMessages"
          :key="idx"
          class="msg"
          :class="item.role === 'user' ? 'msg-user' : ''"
        >
          <template v-if="item.role === 'user'">
            <div class="msg-bubble-user">{{ item.text }}</div>
            <div v-if="item.contextTags?.length" style="display: flex; gap: 4px">
              <span v-for="t in item.contextTags" :key="t" class="tag tag-mono">{{ t }}</span>
            </div>
          </template>

          <template v-else>
            <div class="msg-bubble-ai">
              <div style="display: flex; flex-wrap: wrap; align-items: center; gap: 6px">
                <span class="tag tag-mono" :class="statusBadge(item.data.status).cls">
                  {{ item.data.status }}
                </span>
                <span class="tag tag-accent">
                  {{ INTENT_LABELS[item.data.intent] || item.data.intent }}
                </span>
                <span
                  v-if="item.meta?.cache"
                  class="tag tag-mono"
                  :class="item.meta.cache === 'HIT' ? 'tag-pass' : ''"
                >
                  Cache: {{ item.meta.cache }}
                </span>
                <span v-if="item.meta?.degraded" class="tag tag-warn tag-mono">
                  Degraded
                </span>
              </div>

              <ul class="msg-points">
                <li v-for="(pt, pIdx) in item.data.reply_points" :key="pIdx">{{ pt }}</li>
              </ul>

              <div v-if="item.data.guiding_question" class="guiding-q">
                引导思考：{{ item.data.guiding_question }}
              </div>

              <div
                v-if="item.data.knowledge_points?.length || item.data.citation_ids?.length"
                style="display: flex; flex-wrap: wrap; gap: 5px"
              >
                <span v-for="kp in item.data.knowledge_points" :key="kp" class="tag">{{ kp }}</span>
                <span v-for="cid in item.data.citation_ids" :key="cid" class="tag tag-mono">[{{ cid }}]</span>
              </div>
            </div>
          </template>
        </div>

        <div v-if="chatLoading" class="live-step-banner">
          <div class="live-step-title">
            <span class="live-pulse" />
            <span>{{ latestActiveStep ? friendlyStepLabel(latestActiveStep) : '正在进入主动问答状态机…' }}</span>
          </div>
          <div v-if="latestActiveStep?.summary" class="live-step-sub">{{ latestActiveStep.summary }}</div>
          <button class="btn-link-inline" type="button" @click="emit('update:activeTab', 'logs')">
            查看完整实时步骤流 →
          </button>
        </div>

        <div v-if="chatError" class="alert-box">{{ chatError }}</div>
      </div>

      <div class="chat-composer">
        <div class="quick-chips">
          <button
            v-for="qp in QUICK_PROMPTS"
            :key="qp.label"
            type="button"
            class="chip-btn"
            @click="submitChat(qp.text)"
          >
            {{ qp.label }}
          </button>
        </div>

        <div class="chat-options">
          <div style="display: flex; flex-wrap: wrap; gap: 10px">
            <label class="checkbox-label">
              <input
                type="checkbox"
                :checked="includeCode"
                @change="emit('update:includeCode', $event.target.checked)"
              />
              附带代码
            </label>
            <label class="checkbox-label">
              <input
                type="checkbox"
                :checked="includeError"
                :disabled="!hasErrorOutput"
                @change="emit('update:includeError', $event.target.checked)"
              />
              附带报错
            </label>
            <span v-if="selectedLine" class="tag tag-accent tag-mono">L{{ selectedLine }}</span>
          </div>

          <select
            id="delivery-mode-select"
            class="select-control"
            style="height: 24px; font-size: 11.5px; padding: 0 6px"
            :value="deliveryMode"
            title="并发提问模式：queue排队 / interrupt打断 / merge合并"
            @change="emit('update:deliveryMode', $event.target.value)"
          >
            <option value="queue">并发: queue</option>
            <option value="interrupt">并发: interrupt</option>
            <option value="merge">并发: merge</option>
          </select>
        </div>

        <div class="chat-input-row">
          <textarea
            id="assistant-chat-input"
            v-model="draftQuestion"
            class="chat-input"
            rows="1"
            :placeholder="sceneMode === 'exam' ? '当前考试模式（发送将演示考试拦截）' : '输入你的疑问，Enter 发送…'"
            @keydown="handleComposerKey"
          />
          <button
            id="btn-send-chat"
            class="btn btn-primary"
            type="button"
            :disabled="!draftQuestion.trim() || (chatLoading && deliveryMode === 'queue')"
            @click="submitChat()"
          >
            发送
          </button>
        </div>
      </div>
    </div>

    <!-- Tab 3: Real-time Agent Execution Logs -->
    <div v-else class="log-pane-layout">
      <div class="log-statusbar">
        <div style="display: flex; align-items: center; gap: 6px; min-width: 0">
          <span class="status-dot" :class="liveStreamConnected ? 'online' : 'offline'" />
          <span style="font-weight: 600">
            {{ liveStreamConnected ? 'SSE 实时步骤流已连接' : '日志流重连中…' }}
          </span>
        </div>
        <span class="tag tag-mono">{{ liveLogs.length }} 条事件</span>
      </div>

      <div v-if="liveLogFile" class="log-filepath" :title="liveLogFile">
        本地日志文件: {{ liveLogFile }}
      </div>

      <div ref="logScrollRef" class="log-stream-box">
        <div v-if="!liveLogs.length" class="empty-state" style="margin: 12px">
          <strong>暂无实时执行记录</strong>
          <p>发起一次「提交诊断」或「主动问答」，这里将按毫秒级实时滚动每个 LangGraph 节点、路由决策、RAG 检索与 DeepSeek 调用耗时。</p>
        </div>

        <div
          v-for="step in liveLogs"
          :key="`${step.sequence}-${step.time}`"
          class="log-row"
          :class="stepPhaseClass(step.phase)"
          :style="{ paddingLeft: `${8 + Math.min(step.depth || 0, 5) * 14}px` }"
        >
          <span class="log-ts">{{ step.time_short }}</span>
          <span class="log-req">[{{ step.req_id }}]</span>
          <span class="log-icon">{{ stepIcon(step.phase) }}</span>
          <span class="log-kind">{{ step.kind }}</span>
          <span class="log-name">{{ STEP_CN_LABELS[step.name] ? `${step.name} (${STEP_CN_LABELS[step.name]})` : step.name }}</span>
          <span v-if="step.phase !== 'start' && step.phase !== 'end' && step.phase !== 'error'" class="log-phase">
            [{{ step.phase }}]
          </span>
          <span v-if="step.duration_ms != null" class="log-dur">{{ step.duration_ms }}ms</span>
          <div v-if="step.summary" class="log-summary">{{ step.summary }}</div>
        </div>
      </div>
    </div>
  </aside>
</template>
