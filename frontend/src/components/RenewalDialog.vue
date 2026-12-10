<template>
  <div v-if="open" class="modal-backdrop renewal-backdrop" data-testid="renewal-dialog" @click.self="close">
    <form class="modal renewal-modal" role="dialog" aria-modal="true" aria-labelledby="renewal-title" @submit.prevent="submit">
      <header class="renewal-modal-head">
        <div>
          <h3 id="renewal-title">登记归档 · 续存受理</h3>
          <p>凭清单上的档案编号、报告版本和保留期限办理；三项必须与真实归档材料一致。</p>
        </div>
        <button class="modal-close" type="button" aria-label="关闭" data-testid="renewal-close" @click="close">×</button>
      </header>

      <div v-if="material" class="renewal-prefill" data-testid="renewal-prefill">
        <span>续存编号：<strong>{{ material.renewalNo }}</strong></span>
        <span>到期批次：{{ material.batchNo }}</span>
        <span>到期日：{{ material.dueDate }}</span>
      </div>

      <div class="renewal-form-grid">
        <label class="create-field">
          <span>档案编号 *</span>
          <input
            v-model="form.archiveNo"
            data-testid="renewal-archive-no"
            required
            placeholder="例如 ARCH-BATCH-02 或 XC-BATCH-02"
          />
        </label>
        <label class="create-field">
          <span>报告编号</span>
          <input v-model="form.reportNo" data-testid="renewal-report-no" placeholder="例如 REP-BATCH-02" />
        </label>
        <label class="create-field">
          <span>报告版本（签发版本）*</span>
          <input v-model="form.reportVersion" data-testid="renewal-report-version" required placeholder="例如 V1" />
        </label>
        <label class="create-field">
          <span>保留期限 *</span>
          <input v-model="form.retentionTerm" data-testid="renewal-retention-term" required placeholder="例如 10年" />
        </label>
        <label class="create-field">
          <span>领取经办人</span>
          <input v-model="form.operator" data-testid="renewal-operator" placeholder="领取席经办人" />
        </label>
        <label class="create-field renewal-note-field">
          <span>受理备注</span>
          <input v-model="form.note" data-testid="renewal-note" placeholder="选填，例如原清单余项登记" />
        </label>
      </div>

      <p v-if="errorMessage" class="error-text renewal-error" data-testid="renewal-error">{{ errorMessage }}</p>
      <p v-if="successMessage" class="renewal-success" data-testid="renewal-success">{{ successMessage }}</p>

      <footer class="page-actions renewal-actions">
        <button class="btn" type="button" data-testid="renewal-cancel" @click="close">取消</button>
        <button class="btn primary" data-testid="submit-renewal" type="submit" :disabled="submitting">
          {{ submitting ? '受理中…' : '确认续存受理' }}
        </button>
      </footer>
    </form>
  </div>
</template>

<script setup lang="ts">
import { reactive, ref } from 'vue'
import { submitRenewal } from '@/api/archive-renewal-service'
import type { ArchiveMaterial, RenewalResult } from '@/domain/archive-renewal'

const props = defineProps<{
  open: boolean
  material?: ArchiveMaterial | null
  manifestId?: string
}>()

const emit = defineEmits<{
  (event: 'close'): void
  (event: 'submitted', result: RenewalResult): void
}>()

const form = reactive({
  archiveNo: props.material?.archiveNo ?? '',
  reportNo: props.material?.reportNo ?? '',
  reportVersion: props.material?.reportVersion ?? '',
  retentionTerm: props.material?.retentionTerm ?? '',
  operator: '领取席经办人',
  note: '',
})
const submitting = ref(false)
const errorMessage = ref('')
const successMessage = ref('')

function close() {
  if (submitting.value) return
  emit('close')
}

async function submit() {
  errorMessage.value = ''
  successMessage.value = ''
  submitting.value = true
  try {
    const result = submitRenewal({
      archiveNo: form.archiveNo,
      reportNo: form.reportNo,
      reportVersion: form.reportVersion,
      retentionTerm: form.retentionTerm,
      operator: form.operator,
      note: form.note,
      manifestId: props.manifestId,
    })
    if (!result.ok) {
      errorMessage.value = result.message
      return
    }
    successMessage.value = result.message
    emit('submitted', result)
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '续存受理失败'
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.renewal-backdrop {
  z-index: 40;
}
.renewal-modal {
  width: min(680px, 100%);
  padding: 18px;
}
.renewal-modal-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}
.renewal-modal-head h3 {
  margin: 0 0 4px;
  font-size: 19px;
  color: #173c32;
}
.renewal-modal-head p {
  margin: 0;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.5;
}
.modal-close {
  width: 36px;
  height: 36px;
  border: 1px solid var(--border);
  border-radius: 50%;
  background: #fff;
  font-size: 20px;
  line-height: 1;
  cursor: pointer;
}
.renewal-prefill {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 14px;
  padding: 10px 12px;
  margin-bottom: 12px;
  border-radius: 8px;
  background: #eef5ef;
  border: 1px solid #cdded2;
  font-size: 12px;
  color: #344e40;
}
.renewal-form-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 12px;
}
.renewal-note-field {
  grid-column: 1 / -1;
}
.renewal-error {
  margin: 12px 0 0;
  padding: 10px;
  border-radius: 8px;
  background: #fde2dd;
  color: #b42318;
  font-size: 13px;
  line-height: 1.5;
}
.renewal-success {
  margin: 12px 0 0;
  padding: 10px;
  border-radius: 8px;
  background: #e3f2e8;
  color: #17603d;
  font-size: 13px;
  line-height: 1.5;
}
.renewal-actions {
  margin-top: 16px;
  justify-content: flex-end;
}
@media (max-width: 520px) {
  .renewal-form-grid {
    grid-template-columns: 1fr;
  }
}
</style>
