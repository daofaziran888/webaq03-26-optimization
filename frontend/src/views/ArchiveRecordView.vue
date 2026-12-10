<template>
  <section class="archive-record-page page" data-testid="archive-record-page">
    <nav class="record-breadcrumb">
      <RouterLink class="link" to="/archive" data-testid="back-to-archive">← 返回归档发布簿</RouterLink>
      <span>/</span>
      <span>{{ route.params.key }}</span>
    </nav>

    <template v-if="material">
      <header class="record-hero">
        <div>
          <p class="record-eyebrow">真实续存编号</p>
          <h2 data-testid="record-renewal-no">{{ material.renewalNo }}</h2>
          <p class="record-archive-no">{{ material.archiveNo }} · {{ material.materialKind }}</p>
        </div>
        <div class="record-actions">
          <button class="btn" data-testid="record-preview-material" type="button" @click="previewOpen = true">
            查看真实归档材料
          </button>
          <button
            class="btn primary"
            data-testid="record-renew"
            type="button"
            :disabled="Boolean(latestRecord)"
            @click="renewalOpen = true"
          >
            {{ latestRecord ? '该材料已续存受理' : '登记归档（按清单续存）' }}
          </button>
        </div>
      </header>

      <ArchiveCheckPanel />

      <div v-if="report && report.status === '已撤回'" class="record-warning" data-testid="record-withdrawn-warning">
        报告 {{ material.reportNo }} {{ material.reportVersion }} 当前为「已撤回」。已完成归档的材料仍可查询；未领取的该材料不能混作当前可提交报告。
      </div>
      <div v-if="latestRecord" class="record-success" data-testid="record-latest-renewal">
        最近续存已受理：{{ latestRecord.id }}，来源 {{ latestRecord.manifestNo || '登记归档' }}，
        期限 {{ latestRecord.acceptedTerm }}，受理日期 {{ latestRecord.acceptedDate }}。
      </div>

      <div class="record-grid">
        <section class="record-card">
          <h3>归档材料</h3>
          <article class="real-material-card" data-testid="real-material-card">
            <div class="material-file-icon" aria-hidden="true">PDF</div>
            <div class="real-material-main">
              <h4 data-testid="real-material-name">{{ material.materialName }}</h4>
              <p>{{ material.materialKind }} · {{ material.materialSize }}</p>
              <p class="checksum">{{ material.checksum }}</p>
              <div class="material-card-actions">
                <button class="btn small" type="button" @click="previewOpen = true">预览材料正文</button>
                <button class="btn small" data-testid="record-download-material" type="button" @click="downloadMaterial(material)">
                  下载材料文本
                </button>
              </div>
            </div>
          </article>

          <h3 class="section-subtitle">归档与续存字段</h3>
          <dl class="record-fields">
            <div><dt>档案编号</dt><dd data-testid="record-archive-no">{{ material.archiveNo }}</dd></div>
            <div><dt>续存编号</dt><dd>{{ material.renewalNo }}</dd></div>
            <div><dt>报告编号</dt><dd>{{ material.reportNo || '—' }}</dd></div>
            <div><dt>签发版本</dt><dd>{{ material.reportVersion || '—' }}</dd></div>
            <div><dt>报告状态</dt><dd>{{ report ? String(report.status) : '归档材料独立留存' }}</dd></div>
            <div><dt>归档日期</dt><dd>{{ material.archivedAt }}</dd></div>
            <div><dt>原保留期限</dt><dd>{{ material.retentionTerm || '—' }}</dd></div>
            <div><dt>续存到期日</dt><dd>{{ material.dueDate }}</dd></div>
            <div><dt>到期批次</dt><dd>{{ material.batchNo }}</dd></div>
            <div><dt>归档负责人</dt><dd>{{ material.owner }}</dd></div>
          </dl>
          <p v-if="material.note" class="record-note">归档附注：{{ material.note }}</p>
        </section>

        <section class="record-card trace-card">
          <h3>该材料的续存轨迹</h3>
          <p class="trace-hint">原清单、另一班清单和手工登记都按材料键归集到这里。</p>
          <ol v-if="records.length" class="renewal-trace-list">
            <li v-for="record in records" :key="record.id" data-testid="record-trace-row">
              <header>
                <strong>{{ record.id }}</strong>
                <span class="trace-status">已受理</span>
              </header>
              <p>{{ record.reportNo }} / {{ record.reportVersion }} · {{ record.retentionTerm }} → {{ record.acceptedTerm }}</p>
              <p>来源：{{ record.manifestNo || '登记归档' }}（{{ record.source }}）</p>
              <p>经办人：{{ record.operator }} · {{ record.acceptedDate }}</p>
              <p v-if="record.note">备注：{{ record.note }}</p>
            </li>
          </ol>
          <div v-else class="trace-empty" data-testid="record-no-renewal">
            尚无续存受理记录。可从包含该材料的原清单继续领取，或在本页按三项信息办理登记归档。
          </div>

          <h3 class="section-subtitle">同报告版本材料</h3>
          <ul class="same-report-list">
            <li v-for="sibling in sameReportMaterials" :key="sibling.key">
              <RouterLink :to="`/archive/record/${encodeURIComponent(sibling.key)}`" class="link">
                {{ sibling.renewalNo }} · {{ sibling.archiveNo }} · {{ sibling.reportVersion }}
              </RouterLink>
            </li>
          </ul>
        </section>
      </div>
    </template>

    <div v-else class="record-not-found" data-testid="archive-record-not-found">
      <h2>找不到该归档档案</h2>
      <p>请回到归档发布簿，使用真实续存编号或档案编号打开。</p>
      <RouterLink class="btn primary" to="/archive">返回归档发布簿</RouterLink>
    </div>

    <div v-if="previewOpen && material" class="modal-backdrop" data-testid="record-material-preview" @click.self="previewOpen = false">
      <section class="modal material-preview-modal" role="dialog" aria-modal="true">
        <header class="material-preview-head">
          <div>
            <h3>真实归档材料</h3>
            <p>{{ material.materialName }}</p>
          </div>
          <button class="modal-close" type="button" aria-label="关闭" @click="previewOpen = false">×</button>
        </header>
        <pre class="material-text">{{ previewText }}</pre>
        <div class="page-actions">
          <button class="btn" type="button" @click="downloadMaterial(material)">下载材料文本</button>
          <button class="btn primary" type="button" @click="previewOpen = false">完成查看</button>
        </div>
      </section>
    </div>

    <RenewalDialog
      v-if="renewalOpen && material"
      :open="renewalOpen"
      :material="material"
      :manifest-id="activeManifestId"
      @close="renewalOpen = false"
      @submitted="onSubmitted"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import ArchiveCheckPanel from '@/components/ArchiveCheckPanel.vue'
import RenewalDialog from '@/components/RenewalDialog.vue'
import {
  downloadMaterial,
  getArchiveMaterials,
  getArchiveRecord,
  getRenewalState,
  getReportRows,
} from '@/api/archive-renewal-service'
import {
  findReportMatch,
  materialToText,
  type ArchiveMaterial,
  type RenewalRecord,
  type RenewalResult,
  type RenewalState,
} from '@/domain/archive-renewal'
import type { EntryRow } from '@/data/types'

const route = useRoute()
const key = String(route.params.key ?? '')
const material = ref<ArchiveMaterial | undefined>(getArchiveRecord(key))
const reportRows = ref<EntryRow[]>(getReportRows())
const renewalState = ref<RenewalState>(getRenewalState())
const previewOpen = ref(false)
const renewalOpen = ref(false)

const report = computed(() => material.value ? findReportMatch(reportRows.value, material.value) : undefined)
const records = computed<RenewalRecord[]>(() => {
  if (!material.value) return []
  return renewalState.value.records
    .filter((record) => record.materialKey === material.value?.key && record.status === '已受理')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
})
const latestRecord = computed(() => records.value[0])
const previewText = computed(() => material.value ? materialToText(material.value, report.value) : '')
const sameReportMaterials = computed<ArchiveMaterial[]>(() => {
  if (!material.value) return []
  return getArchiveMaterials().filter(
    (item) => item.reportNo && item.reportNo === material.value?.reportNo && item.key !== material.value?.key,
  )
})
const activeManifestId = computed<string | undefined>(() => {
  if (!material.value) return undefined
  const containing = renewalState.value.manifests.filter((manifest) =>
    manifest.items.some((item) => item.key === material.value?.key),
  )
  return containing[containing.length - 1]?.id
})

function onSubmitted(result: RenewalResult) {
  renewalOpen.value = false
  renewalState.value = getRenewalState()
  reportRows.value = getReportRows()
  material.value = getArchiveRecord(key)
  if (!result.ok) return
  // 成功提示由弹窗结果/轨迹区域展示；这里确保归档字段和轨迹立即刷新。
}
</script>

<style scoped>
.archive-record-page {
  max-width: 1180px;
  margin: 0 auto;
}
.record-breadcrumb {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  font-size: 12px;
  color: var(--muted);
  margin-bottom: 12px;
}
.record-hero {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 18px;
  margin-bottom: 14px;
}
.record-eyebrow {
  margin: 0 0 4px;
  color: var(--muted);
  font-size: 12px;
}
.record-hero h2 {
  margin: 0;
  font-family: 'IBM Plex Mono', monospace;
  font-size: clamp(22px, 4vw, 30px);
  color: #173c32;
  overflow-wrap: anywhere;
}
.record-archive-no {
  margin: 6px 0 0;
  color: #40544b;
  font-size: 13px;
}
.record-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  flex: 0 0 auto;
}
.record-warning,
.record-success {
  margin: 0 0 14px;
  padding: 12px 14px;
  border-radius: 10px;
  font-size: 13px;
  line-height: 1.6;
}
.record-warning {
  background: #fde2dd;
  border: 1px solid #f0c7c0;
  color: #b42318;
}
.record-success {
  background: #dcf3e5;
  border: 1px solid #b8d8c4;
  color: #17603d;
}
.record-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.35fr) minmax(280px, 0.9fr);
  gap: 14px;
  align-items: start;
}
.record-card {
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 16px;
}
.record-card h3 {
  margin: 0 0 12px;
  font-size: 17px;
  color: #173c32;
}
.section-subtitle {
  margin-top: 18px !important;
}
.real-material-card {
  display: flex;
  gap: 14px;
  padding: 14px;
  border-radius: 12px;
  background: #f6f8f5;
  border: 1px solid var(--border);
}
.material-file-icon {
  flex: 0 0 58px;
  height: 72px;
  display: grid;
  place-items: center;
  border-radius: 8px;
  background: #b42318;
  color: #fff;
  font-weight: 800;
  font-size: 15px;
  letter-spacing: 0.04em;
}
.real-material-main {
  min-width: 0;
}
.real-material-main h4 {
  margin: 0 0 6px;
  font-size: 15px;
  line-height: 1.45;
  overflow-wrap: anywhere;
}
.real-material-main p {
  margin: 3px 0;
  font-size: 12px;
  color: var(--muted);
}
.checksum {
  font-family: 'IBM Plex Mono', monospace;
  word-break: break-all;
}
.material-card-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 10px;
}
.btn.small {
  min-height: 34px;
  padding: 5px 10px;
  font-size: 12px;
}
.record-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 14px;
  margin: 0;
}
.record-fields dt {
  font-size: 11px;
  color: var(--muted);
  margin-bottom: 2px;
}
.record-fields dd {
  margin: 0;
  font-size: 13px;
  line-height: 1.45;
  overflow-wrap: anywhere;
}
.record-note {
  margin: 12px 0 0;
  padding: 10px;
  border-radius: 8px;
  background: #f2f5f0;
  font-size: 12px;
  line-height: 1.6;
  color: #40544b;
}
.trace-hint {
  margin: -4px 0 12px;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.5;
}
.renewal-trace-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 10px;
}
.renewal-trace-list li {
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 12px;
  background: #fbfcfb;
  font-size: 12px;
  line-height: 1.55;
}
.renewal-trace-list header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 6px;
}
.renewal-trace-list p {
  margin: 3px 0;
  overflow-wrap: anywhere;
}
.trace-status {
  border-radius: 999px;
  padding: 2px 8px;
  background: #dcf3e5;
  color: #17603d;
  font-weight: 700;
}
.trace-empty {
  padding: 14px;
  border: 1px dashed var(--border);
  border-radius: 10px;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.6;
}
.same-report-list {
  margin: 0;
  padding-left: 18px;
  display: grid;
  gap: 6px;
  font-size: 12px;
}
.record-not-found {
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 32px;
  text-align: center;
}
.record-not-found p {
  color: var(--muted);
}
.material-preview-modal {
  width: min(760px, 100%);
}
.material-preview-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.material-preview-head h3 {
  margin: 0 0 4px;
}
.material-preview-head p {
  margin: 0;
  color: var(--muted);
  font-size: 12px;
}
.modal-close {
  width: 36px;
  height: 36px;
  border: 1px solid var(--border);
  border-radius: 50%;
  background: #fff;
  font-size: 20px;
  cursor: pointer;
}
.material-text {
  max-height: 56vh;
  overflow: auto;
  margin: 12px 0;
  padding: 14px;
  border-radius: 10px;
  background: #173c32;
  color: #e8f2ea;
  font: 12px/1.7 'IBM Plex Mono', monospace;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
@media (max-width: 760px) {
  .record-hero {
    flex-direction: column;
  }
  .record-actions {
    width: 100%;
  }
  .record-actions .btn {
    flex: 1 1 auto;
  }
  .record-grid {
    grid-template-columns: 1fr;
  }
  .record-fields {
    grid-template-columns: 1fr;
  }
}
</style>
