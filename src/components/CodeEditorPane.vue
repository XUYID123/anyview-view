<script setup>
import { computed, ref } from 'vue'
import { LANGUAGES } from '../data/problems'

const props = defineProps({
  code: { type: String, required: true },
  language: { type: String, required: true },
  selectedLine: { type: Number, default: null },
  running: { type: Boolean, default: false },
  diagnosing: { type: Boolean, default: false },
  runtimes: { type: Object, default: () => ({}) },
})

const emit = defineEmits([
  'update:code',
  'update:language',
  'update:selectedLine',
  'run',
  'submit-diagnose',
  'reset',
  'ask-line',
])

const gutterRef = ref(null)
const textareaRef = ref(null)

const lineCount = computed(() => Math.max(1, props.code.split('\n').length))

function syncScroll() {
  if (gutterRef.value && textareaRef.value) {
    gutterRef.value.scrollTop = textareaRef.value.scrollTop
  }
}

function toggleLine(line) {
  emit('update:selectedLine', props.selectedLine === line ? null : line)
}

function handleKeydown(event) {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault()
    emit('run')
    return
  }
  if (event.key === 'Tab') {
    event.preventDefault()
    const el = textareaRef.value
    if (!el) return
    const start = el.selectionStart
    const end = el.selectionEnd
    const next = `${props.code.slice(0, start)}    ${props.code.slice(end)}`
    emit('update:code', next)
    requestAnimationFrame(() => {
      el.selectionStart = el.selectionEnd = start + 4
    })
  }
}
</script>

<template>
  <section class="pane editor-pane" aria-label="代码编辑器">
    <div class="pane-header">
      <div class="pane-title">
        <select
          id="language-select"
          class="select-control"
          :value="language"
          aria-label="编程语言"
          @change="emit('update:language', $event.target.value)"
        >
          <option v-for="lang in LANGUAGES" :key="lang.id" :value="lang.id">
            {{ lang.label }}
            {{ runtimes[lang.id] === false ? ' (未安装)' : '' }}
          </option>
        </select>
        <button id="btn-reset-code" class="btn btn-ghost btn-sm" type="button" @click="emit('reset')">
          重置代码
        </button>
      </div>

      <div class="pane-title">
        <button
          id="btn-compile-run"
          class="btn"
          type="button"
          :disabled="running"
          title="快捷键 Ctrl/Cmd + Enter"
          @click="emit('run')"
        >
          {{ running ? '编译运行中…' : '编译并运行' }}
        </button>
        <button
          id="btn-submit-diagnose"
          class="btn btn-primary"
          type="button"
          :disabled="running || diagnosing"
          @click="emit('submit-diagnose')"
        >
          {{ diagnosing ? 'AI 诊断中…' : '提交并 AI 诊断' }}
        </button>
      </div>
    </div>

    <div class="editor-wrap">
      <div ref="gutterRef" class="line-gutter" title="点击行号可选中该行向 AI 追问">
        <div
          v-for="n in lineCount"
          :key="n"
          class="line-num"
          :class="{ selected: selectedLine === n }"
          @click="toggleLine(n)"
        >
          {{ n }}
        </div>
      </div>
      <textarea
        id="code-editor-input"
        ref="textareaRef"
        class="code-textarea"
        :value="code"
        spellcheck="false"
        autocapitalize="off"
        autocomplete="off"
        autocorrect="off"
        aria-label="源代码输入区"
        @input="emit('update:code', $event.target.value)"
        @scroll="syncScroll"
        @keydown="handleKeydown"
      />
    </div>

    <div v-if="selectedLine" class="selected-line-bar">
      <span>已选中第 <strong>{{ selectedLine }}</strong> 行（将在主动问答中自动附带行号）</span>
      <div style="display: flex; gap: 6px">
        <button id="btn-ask-selected-line" class="btn btn-sm btn-primary" type="button" @click="emit('ask-line')">
          向助手追问此行
        </button>
        <button class="btn btn-sm" type="button" @click="emit('update:selectedLine', null)">取消</button>
      </div>
    </div>
  </section>
</template>
