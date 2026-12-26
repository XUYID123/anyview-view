<script setup>
import { computed, ref } from 'vue'

const props = defineProps({
  result: { type: Object, default: null },
  runError: { type: String, default: '' },
  running: { type: Boolean, default: false },
  customInput: { type: String, default: '' },
})

const emit = defineEmits(['update:customInput', 'run-custom'])

const activeTab = ref('cases')

const verdictLabel = computed(() => {
  const v = props.result?.sandbox_feedback?.verdict
  const map = {
    passed: '全部测试点通过 (Accepted)',
    compile_failed: '编译失败 (Compile Error)',
    assertion_failed: '答案错误 (Wrong Answer)',
    runtime_error: '运行时异常 (Runtime Error)',
    timeout: '运行超时 (Time Limit Exceeded)',
    unknown: '自定义输入运行完成',
  }
  return map[v] || '等待运行'
})

const verdictClass = computed(() => {
  const v = props.result?.sandbox_feedback?.verdict
  if (v === 'passed') return 'passed'
  if (!v || v === 'unknown') return 'neutral'
  return 'failed'
})

function caseStatusTag(status) {
  if (status === 'passed') return { text: '通过', cls: 'tag-pass' }
  if (status === 'timeout') return { text: '超时', cls: 'tag-warn' }
  if (status === 'runtime_error') return { text: '异常', cls: 'tag-fail' }
  return { text: '不匹配', cls: 'tag-fail' }
}
</script>

<template>
  <section class="pane console-pane" aria-label="编译与运行输出">
    <div class="pane-header">
      <div class="tab-strip" role="tablist">
        <button
          id="tab-console-cases"
          type="button"
          class="tab-btn"
          :class="{ active: activeTab === 'cases' }"
          @click="activeTab = 'cases'"
        >
          评测结果
        </button>
        <button
          id="tab-console-raw"
          type="button"
          class="tab-btn"
          :class="{ active: activeTab === 'raw' }"
          @click="activeTab = 'raw'"
        >
          编译 / 原始输出
        </button>
        <button
          id="tab-console-custom"
          type="button"
          class="tab-btn"
          :class="{ active: activeTab === 'custom' }"
          @click="activeTab = 'custom'"
        >
          自定义输入
        </button>
      </div>

      <span v-if="result?.sandbox_feedback?.duration_ms != null" class="tag tag-mono">
        {{ result.sandbox_feedback.duration_ms }} ms
      </span>
    </div>

    <div class="console-body">
      <div v-if="runError" class="alert-box">{{ runError }}</div>

      <!-- Tab 1: Test Cases -->
      <template v-if="activeTab === 'cases'">
        <div v-if="!result && !running" class="empty-state">
          点击「编译并运行」或按 <code>Ctrl + Enter</code> 执行本地编译与样例评测。
        </div>
        <div v-else-if="running" class="empty-state">正在编译并执行测试用例…</div>
        <template v-else-if="result">
          <div class="verdict-banner" :class="verdictClass">
            <span>{{ verdictLabel }}</span>
            <span v-if="result.sandbox_feedback?.total_tests != null" class="tag-mono">
              {{ result.sandbox_feedback.passed_tests }} / {{ result.sandbox_feedback.total_tests }}
            </span>
          </div>

          <div v-if="result.compile_output && result.sandbox_feedback?.verdict === 'compile_failed'">
            <div class="sample-label">编译器报错</div>
            <pre class="terminal-pre">{{ result.compile_output }}</pre>
          </div>

          <div v-else-if="result.mode === 'custom'">
            <div class="sample-label">标准输出 / 错误输出</div>
            <pre class="terminal-pre">{{ result.run_output || '(无输出)' }}</pre>
          </div>

          <div v-else class="cases-list">
            <div v-for="item in result.case_results" :key="item.index" class="case-item">
              <div class="case-head">
                <span>{{ item.label }}</span>
                <div style="display: flex; align-items: center; gap: 6px">
                  <span class="tag tag-mono">{{ item.duration_ms }} ms</span>
                  <span class="tag" :class="caseStatusTag(item.status).cls">
                    {{ caseStatusTag(item.status).text }}
                  </span>
                </div>
              </div>
              <div class="case-grid">
                <div class="case-cell">
                  <div class="sample-label">输入</div>
                  <pre class="sample-pre">{{ item.input.trim() || '(空)' }}</pre>
                </div>
                <div class="case-cell">
                  <div class="sample-label">期望输出</div>
                  <pre class="sample-pre">{{ item.expected }}</pre>
                </div>
                <div class="case-cell">
                  <div class="sample-label">实际输出</div>
                  <pre class="sample-pre">{{ item.actual || item.stderr || '(无输出)' }}</pre>
                </div>
              </div>
            </div>
          </div>
        </template>
      </template>

      <!-- Tab 2: Raw compile/run logs -->
      <template v-else-if="activeTab === 'raw'">
        <div v-if="!result" class="empty-state">暂无编译或运行日志。</div>
        <div v-else style="display: flex; flex-direction: column; gap: 10px">
          <div>
            <div class="sample-label">compile_output ({{ result.source_path }})</div>
            <pre class="terminal-pre">{{ result.compile_output || '(编译通过，无告警/错误输出)' }}</pre>
          </div>
          <div>
            <div class="sample-label">run_output</div>
            <pre class="terminal-pre">{{ result.run_output || '(无运行输出)' }}</pre>
          </div>
        </div>
      </template>

      <!-- Tab 3: Custom stdin -->
      <template v-else>
        <div style="display: flex; flex-direction: column; gap: 8px">
          <textarea
            id="custom-stdin-input"
            class="custom-input-area"
            :value="customInput"
            placeholder="输入自定义测试数据（stdin），例如：1 10"
            @input="emit('update:customInput', $event.target.value)"
          />
          <div style="display: flex; justify-content: flex-end">
            <button
              id="btn-run-custom"
              class="btn btn-sm btn-primary"
              type="button"
              :disabled="running"
              @click="emit('run-custom')"
            >
              使用自定义输入运行
            </button>
          </div>
          <div v-if="result?.mode === 'custom'">
            <div class="sample-label">输出 (exit={{ result.sandbox_feedback?.exit_code }})</div>
            <pre class="terminal-pre">{{ result.run_output || '(无输出)' }}</pre>
          </div>
        </div>
      </template>
    </div>
  </section>
</template>
