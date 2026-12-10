<template>
  <section class="archive-check-panel" data-testid="archive-check-panel">
    <header class="check-panel-head">
      <div>
        <h3>归档全量检查</h3>
        <p>核对归档关联、到期期限与跨模块数据流；检查入口固定在档案列表和档案详情顶部。</p>
      </div>
      <button class="btn primary check-run-btn" data-testid="cross-run-all" type="button" @click="runAll">
        执行全部检查
      </button>
    </header>

    <div class="check-quick-actions">
      <button
        v-for="action in actions"
        :key="action.label"
        class="link check-quick-btn"
        data-testid="cross-action-btn"
        type="button"
        @click="runOne(action)"
      >
        {{ action.label }}
      </button>
    </div>

    <div v-if="result" class="check-result" :class="{ failed: result.hasFailed }">
      <div class="check-result-summary">
        <strong v-if="result.hasFailed">异常 {{ failedCount }} 项</strong>
        <strong v-else>全部通过（{{ result.checks.length }} 项）</strong>
        <button class="btn ghost" data-testid="cross-clear" type="button" @click="clear">清除结果</button>
      </div>
      <ul class="check-detail-list">
        <li
          v-for="check in result.checks"
          :key="check.id"
          class="check-detail-item"
          :class="check.ok ? 'pass' : 'fail'"
        >
          <span class="check-status-tag">{{ check.ok ? '通过' : '异常' }}</span>
          <span class="check-summary-text">{{ check.summary }}</span>
          <span v-if="!check.ok" class="check-detail-text">{{ check.detail }}</span>
        </li>
      </ul>
      <button
        v-if="result.hasFailed"
        class="btn"
        data-testid="cross-apply-mark"
        type="button"
        @click="mark"
      >
        标记受影响记录
      </button>
      <p v-if="markMessage" class="check-mark-message" data-testid="cross-mark-message">{{ markMessage }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import {
  applyCrossModuleMark,
  getCrossFlowActions,
  runAllChecks,
  type CrossFlowAction,
  type CrossFlowResult,
} from '@/domain/cross-module'

const actions = ref<CrossFlowAction[]>(getCrossFlowActions())
const result = ref<CrossFlowResult | null>(null)
const markMessage = ref('')
const failedCount = computed(() => result.value?.checks.filter((check) => !check.ok).length ?? 0)

function runAll() {
  markMessage.value = ''
  result.value = runAllChecks()
}

function runOne(action: CrossFlowAction) {
  markMessage.value = ''
  result.value = action.execute()
}

function clear() {
  result.value = null
  markMessage.value = ''
}

function mark() {
  if (!result.value) return
  const markResult = applyCrossModuleMark(result.value)
  markMessage.value = `已标记 ${markResult.marked} 条受影响记录，可刷新归档簿查看。`
}
</script>

<style scoped>
.archive-check-panel {
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 14px;
  margin: 0 0 14px;
  box-shadow: 0 8px 24px rgb(22 50 40 / 6%);
}
.check-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.check-panel-head h3 {
  margin: 0;
  font-size: 16px;
  color: #173c32;
}
.check-panel-head p {
  margin: 4px 0 0;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.5;
}
.check-run-btn {
  flex: 0 0 auto;
  min-height: 44px;
  padding: 0 16px;
  white-space: nowrap;
  font-weight: 700;
}
.check-quick-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px dashed var(--border);
}
.check-quick-btn {
  font-size: 12px;
  min-height: 32px;
  text-align: left;
}
.check-result {
  margin-top: 12px;
  padding: 12px;
  border-radius: 10px;
  background: #f6f8f5;
  border: 1px solid var(--border);
}
.check-result.failed {
  background: #fff7f5;
  border-color: #f0c7c0;
}
.check-result-summary {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 14px;
}
.check-detail-list {
  list-style: none;
  margin: 10px 0;
  padding: 0;
  display: grid;
  gap: 8px;
  max-height: 320px;
  overflow: auto;
}
.check-detail-item {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 4px 8px;
  padding: 8px;
  border-radius: 8px;
  background: #fff;
  border: 1px solid var(--border);
  font-size: 12px;
  line-height: 1.5;
}
.check-detail-item.pass {
  opacity: 0.78;
}
.check-status-tag {
  border-radius: 999px;
  padding: 2px 8px;
  font-size: 11px;
  height: fit-content;
}
.pass .check-status-tag {
  background: #e3f2e8;
  color: #17603d;
}
.fail .check-status-tag {
  background: #fde2dd;
  color: #b42318;
}
.check-summary-text {
  font-weight: 600;
}
.check-detail-text {
  grid-column: 2;
  color: #7a3a31;
}
.check-mark-message {
  margin: 8px 0 0;
  font-size: 12px;
  color: #175849;
}
@media (max-width: 520px) {
  .check-panel-head {
    align-items: stretch;
    flex-direction: column;
  }
  .check-run-btn {
    width: 100%;
  }
}
</style>
