<template>
  <section class="archive-desk page" data-module="archive" data-page="archive-publish">
    <header class="page-head archive-page-head">
      <div>
        <h2>记录归档 · 归档发布与续存领取</h2>
        <p class="page-desc">按真实归档材料生成到期清单；下载后在领取席按档案编号、报告版本和保留期限续存，原清单可继续、可对账。</p>
      </div>
      <div class="page-actions archive-head-actions">
        <button class="btn" data-testid="open-create" type="button" @click="openCreate">登记新档案</button>
        <button class="btn" data-testid="open-renewal-dialog" type="button" @click="openBlankRenewal">按清单登记续存</button>
        <button class="btn" data-testid="export" type="button" @click="exportLedger">导出归档台账</button>
        <button class="btn primary" data-testid="export-renewal-manifest" type="button" @click="generateAndDownload">
          导出并下载续存清单
        </button>
      </div>
    </header>

    <div class="stat-row archive-stats">
      <article class="stat-card">
        <span class="stat-label">归档档案</span>
        <strong class="stat-value" data-testid="archive-total-count">{{ totalCount }}</strong>
      </article>
      <article class="stat-card">
        <span class="stat-label">45 天内到期</span>
        <strong class="stat-value">{{ dueCount }}</strong>
      </article>
      <article class="stat-card">
        <span class="stat-label">续存受理记录</span>
        <strong class="stat-value" data-testid="renewal-record-count">{{ renewalState.records.length }}</strong>
      </article>
      <article class="stat-card">
        <span class="stat-label">领取清单</span>
        <strong class="stat-value">{{ renewalState.manifests.length }}</strong>
      </article>
    </div>

    <ArchiveCheckPanel />

    <p v-if="notice" class="archive-notice" data-testid="archive-notice" role="status">{{ notice }}</p>
    <p v-if="errorMessage" class="error-text archive-error" data-testid="archive-error">{{ errorMessage }}</p>

    <section class="manifest-workspace" data-testid="manifest-workspace">
      <header class="manifest-head">
        <div>
          <h3>档期清单生成与领取</h3>
          <p>清单是生成时的材料快照；另一班受理后，刷新原清单会追到最新续存记录，不会按旧期限重复办理。</p>
        </div>
        <div class="manifest-head-actions">
          <button class="btn primary" data-testid="generate-manifest" type="button" @click="generateManifest">
            生成当前到期清单
          </button>
          <button
            v-if="currentManifest"
            class="btn"
            data-testid="download-current-manifest"
            type="button"
            @click="downloadCurrent"
          >
            下载当前清单
          </button>
        </div>
      </header>

      <div v-if="!currentManifest" class="manifest-empty" data-testid="manifest-empty">
        尚未生成续存清单。点击「生成当前到期清单」会从归档簿真实材料中筛选到期档案。
      </div>

      <article v-else class="manifest-card" :data-manifest-id="currentManifest.id" data-testid="current-manifest">
        <div class="manifest-select-row">
          <label class="manifest-select-label">
            <span>原清单入口</span>
            <select v-model="selectedManifestId" data-testid="manifest-select">
              <option v-for="item in renewalState.manifests" :key="item.id" :value="item.id">
                {{ item.manifestNo }} · {{ item.status }} · {{ item.items.length }} 项
              </option>
            </select>
          </label>
          <span class="manifest-no" data-testid="current-manifest-no">{{ currentManifest.manifestNo }}</span>
          <span class="manifest-status" :data-status="currentManifest.status">{{ currentManifest.status }}</span>
        </div>

        <p class="manifest-title">{{ currentManifest.title }}</p>
        <p class="manifest-message">{{ currentManifest.lastMessage || '清单已生成，可下载后到领取席办理。' }}</p>

        <div class="manifest-progress">
          <span>共 {{ effectiveCompletion.total }} 项</span>
          <span class="ok">已受理 {{ effectiveCompletion.accepted }}</span>
          <span>待续存 {{ effectiveCompletion.pending }}</span>
          <span v-if="effectiveCompletion.blocked" class="blocked">阻断/撤回 {{ effectiveCompletion.blocked }}</span>
        </div>

        <div class="manifest-item-list">
          <article
            v-for="item in currentManifest.items"
            :key="item.key"
            class="manifest-item"
            :class="`state-${effectiveState(item)}`"
            :data-testid="`manifest-item-${item.key}`"
          >
            <label class="manifest-check">
              <input
                type="checkbox"
                :checked="isItemSelected(currentManifest, item)"
                :disabled="effectiveState(item) !== '待续存'"
                :data-testid="`manifest-select-${item.key}`"
                @change="toggleItem(currentManifest, item.key)"
              />
              <span>选取</span>
            </label>
            <div class="manifest-item-main">
              <div class="manifest-item-title">
                <RouterLink :to="`/archive/record/${encodeURIComponent(item.key)}`" class="link renewal-link">
                  {{ item.renewalNo }}
                </RouterLink>
                <strong>{{ item.archiveNo }}</strong>
                <span class="item-state-badge" :data-state="effectiveState(item)">{{ effectiveState(item) }}</span>
              </div>
              <p class="manifest-item-meta">
                {{ item.reportNo }} / {{ item.reportVersion }} · 保留期限 {{ item.retentionTerm }} ·
                到期 {{ item.dueDate }} · 批次 {{ item.batchNo }}
              </p>
              <p class="manifest-material-name">材料：{{ item.materialName }}</p>
              <p v-if="effectiveBlockedReason(item)" class="blocked-reason" data-testid="manifest-blocked-reason">
                {{ effectiveBlockedReason(item) }}
              </p>
              <p v-else-if="recordForItem(item)" class="trace-line" data-testid="manifest-latest-record">
                最后续存：{{ recordForItem(item)?.id }}（{{ recordForItem(item)?.manifestNo || '登记归档' }}，
                {{ recordForItem(item)?.acceptedDate }}）
              </p>
            </div>
            <div class="manifest-item-actions">
              <RouterLink
                class="btn small"
                :to="`/archive/record/${encodeURIComponent(item.key)}`"
                :data-testid="`manifest-open-${item.key}`"
              >
                查看档案
              </RouterLink>
              <button
                class="btn primary small"
                :data-testid="`manifest-renew-${item.key}`"
                type="button"
                :disabled="effectiveState(item) !== '待续存'"
                @click="openRenewalByKey(item.key, currentManifest.id)"
              >
                {{ effectiveState(item) === '已受理' ? '已续存' : effectiveState(item) === '已撤回阻断' ? '已阻断' : '登记续存' }}
              </button>
            </div>
          </article>
        </div>

        <div class="manifest-footer-actions">
          <button class="btn" data-testid="save-pickup-draft" type="button" @click="saveDraft(currentManifest)">
            保存取件进度
          </button>
          <button class="btn" data-testid="resume-pickup" type="button" @click="resumeDraft(currentManifest)">
            继续同一选取范围
          </button>
          <button class="btn" data-testid="return-manifest-reconcile" type="button" @click="reconcileManifest(currentManifest)">
            退回原清单对账
          </button>
          <button class="btn primary" data-testid="register-remaining" type="button" @click="registerRemaining(currentManifest)">
            只续存余项（{{ remainingCount(currentManifest) }}）
          </button>
        </div>

        <section v-if="reconcileOpen" class="reconcile-panel" data-testid="reconcile-panel">
          <h4>
            原清单对账追溯
            <span class="reconcile-manifest-no" data-testid="reconcile-manifest-no">{{ currentManifest.manifestNo }} · {{ currentManifest.status }}</span>
          </h4>
          <p>从本清单每一行均可追到该材料最后一次续存受理；若第一项已由另一张清单办理，这里会显示来源清单和受理号。</p>
          <div class="reconcile-table-scroll">
            <table class="data-table reconcile-table">
              <thead>
                <tr>
                  <th>清单材料</th>
                  <th>档案/版本/期限</th>
                  <th>清单状态</th>
                  <th>最后续存记录</th>
                  <th>来源清单</th>
                  <th>受理日期</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="item in currentManifest.items" :key="`trace-${item.key}`">
                  <td>
                    <RouterLink :to="`/archive/record/${encodeURIComponent(item.key)}`" class="link">
                      {{ item.renewalNo }}
                    </RouterLink>
                    <br />{{ item.materialName }}
                  </td>
                  <td>{{ item.archiveNo }}<br />{{ item.reportVersion }} · {{ item.retentionTerm }} · {{ item.dueDate }}</td>
                  <td>{{ effectiveState(item) }}</td>
                  <td>{{ recordForItem(item)?.id ?? '—' }}</td>
                  <td>{{ recordForItem(item)?.manifestNo ?? '—' }}</td>
                  <td>{{ recordForItem(item)?.acceptedDate ?? '—' }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </article>
    </section>

    <section class="archive-list-section" data-testid="archive-list-section">
      <header class="list-section-head">
        <h3>归档发布簿（{{ totalCount }} 条真实档案）</h3>
        <div class="archive-filters">
          <input v-model="keyword" data-testid="archive-keyword-filter" placeholder="档案/续存编号、报告、材料" />
          <select v-model="batchFilter" data-testid="archive-batch-filter">
            <option value="">全部到期批</option>
            <option v-for="batch in batches" :key="batch" :value="batch">{{ batch }}</option>
          </select>
          <select v-model="statusFilter" data-testid="archive-status-filter">
            <option value="">全部状态</option>
            <option value="待续存">待续存</option>
            <option value="已受理">已受理</option>
            <option value="已撤回">报告已撤回</option>
            <option value="归档中">归档中</option>
          </select>
        </div>
        <div class="archive-selection-bar" data-testid="archive-selection-bar">
          <span>已选 <strong data-testid="selected-archive-count">{{ selectedArchiveKeys.size }}</strong> 份档案</span>
          <button class="btn small" data-testid="select-filtered-archives" type="button" @click="selectAllFiltered">
            全选当前筛选
          </button>
          <button class="btn small ghost" data-testid="clear-selected-archives" type="button" @click="clearArchiveSelection">
            清空选择
          </button>
          <button
            class="btn primary small"
            data-testid="generate-selected-manifest"
            type="button"
            :disabled="selectedArchiveKeys.size === 0"
            @click="generateSelectedManifest"
          >
            生成所选档案清单
          </button>
        </div>
      </header>

      <div class="archive-card-grid">
        <article
          v-for="material in filteredMaterials"
          :key="material.key"
          class="archive-card"
          :data-testid="`row-${material.rowId}`"
          :data-archive-key="material.key"
          :data-status="material.raw.status"
        >
          <div class="archive-card-top">
            <label class="archive-pick-check" :data-testid="`archive-select-label-${material.key}`">
              <input
                type="checkbox"
                :checked="selectedArchiveKeys.has(material.key)"
                :data-testid="`archive-select-${material.key}`"
                :aria-label="`选择档案 ${material.archiveNo} 生成清单`"
                @change="toggleArchiveSelection(material.key)"
              />
            </label>
            <RouterLink
              :to="`/archive/record/${encodeURIComponent(material.key)}`"
              class="link renewal-number-link"
              :data-testid="`archive-renewal-link-${material.key}`"
            >
              {{ material.renewalNo }}
            </RouterLink>
            <span class="archive-lifecycle" :data-state="lifecycle(material)">{{ lifecycle(material) }}</span>
          </div>
          <h4 class="archive-no-line">{{ material.archiveNo }}</h4>
          <dl class="archive-meta-grid">
            <div><dt>报告版本</dt><dd>{{ material.reportNo }} / {{ material.reportVersion || '—' }}</dd></div>
            <div><dt>保留期限</dt><dd>{{ material.retentionTerm || '—' }}</dd></div>
            <div><dt>归档日期</dt><dd>{{ material.archivedAt }}</dd></div>
            <div><dt>续存到期</dt><dd>{{ material.dueDate }}</dd></div>
            <div><dt>到期批次</dt><dd>{{ material.batchNo }}</dd></div>
            <div><dt>材料</dt><dd>{{ material.materialName }}</dd></div>
          </dl>
          <footer class="archive-card-actions">
            <RouterLink
              class="btn small"
              :to="`/archive/record/${encodeURIComponent(material.key)}`"
              :data-testid="`open-archive-${material.rowId}`"
            >
              打开档案
            </RouterLink>
            <button
              class="btn primary small"
              :data-testid="`action-${material.rowId}-登记归档`"
              type="button"
              @click="openRenewal(material, currentManifest && manifestContains(currentManifest, material.key) ? currentManifest : undefined)"
            >
              登记归档
            </button>
            <button
              class="link small-link"
              :data-testid="`action-${material.rowId}-提交确认`"
              type="button"
              @click="runArchiveAction('提交确认', material.raw)"
            >
              提交确认
            </button>
            <button
              class="link small-link danger-link"
              :data-testid="`action-${material.rowId}-撤回记录`"
              type="button"
              @click="runArchiveAction('撤回记录', material.raw)"
            >
              撤回记录
            </button>
            <button class="link small-link" type="button" @click="materialPreview = material">查看材料</button>
          </footer>
        </article>
      </div>
      <p v-if="!filteredMaterials.length" class="empty-state">没有符合筛选条件的归档档案。</p>
    </section>

    <section class="renewal-history-panel" data-testid="renewal-history-panel">
      <h3>本次实际领取与续存记录</h3>
      <div class="table-scroll history-table-scroll">
        <table class="data-table">
          <thead>
            <tr><th>受理号</th><th>档案/续存编号</th><th>报告版本</th><th>期限</th><th>来源清单</th><th>经办人</th><th>受理日期</th></tr>
          </thead>
          <tbody>
            <tr v-for="record in [...renewalState.records].reverse()" :key="record.id" data-testid="renewal-record-row">
              <td>{{ record.id }}</td>
              <td>{{ record.archiveNo }}<br />{{ record.renewalNo }}</td>
              <td>{{ record.reportNo }} / {{ record.reportVersion }}</td>
              <td>{{ record.acceptedTerm }}</td>
              <td>{{ record.manifestNo || '登记归档' }}</td>
              <td>{{ record.operator }}</td>
              <td>{{ record.acceptedDate }}</td>
            </tr>
            <tr v-if="!renewalState.records.length"><td colspan="7" class="empty-state">暂无续存受理记录。</td></tr>
          </tbody>
        </table>
      </div>
    </section>

    <div v-if="showCreate" class="modal-backdrop" data-testid="create-modal" @click.self="showCreate = false">
      <form class="modal" @submit.prevent="submitCreate">
        <h3>登记{{ meta.entity }}</h3>
        <label v-for="field in meta.fields" :key="field" class="create-field">
          <span>{{ field }}</span>
          <input v-model="createValues[field]" :data-testid="`create-${field}`" :required="meta.fields.slice(0, 3).includes(field)" />
        </label>
        <div class="page-actions">
          <button class="btn" type="button" @click="showCreate = false">取消</button>
          <button class="btn primary" data-testid="submit-create" type="submit" :disabled="creating">
            {{ creating ? '提交中…' : '确认登记' }}
          </button>
        </div>
      </form>
    </div>

    <div v-if="materialPreview" class="modal-backdrop material-preview-backdrop" data-testid="material-preview" @click.self="materialPreview = null">
      <section class="modal material-preview-modal" role="dialog" aria-modal="true">
        <header class="material-preview-head">
          <div>
            <h3>真实归档材料预览</h3>
            <p>{{ materialPreview.materialName }}</p>
          </div>
          <button class="modal-close" type="button" aria-label="关闭" @click="materialPreview = null">×</button>
        </header>
        <pre class="material-text">{{ materialPreviewText }}</pre>
        <div class="page-actions">
          <button class="btn" type="button" @click="downloadMaterialAction(materialPreview)">下载材料文本</button>
          <RouterLink class="btn primary" :to="`/archive/record/${encodeURIComponent(materialPreview.key)}`">打开档案详情</RouterLink>
        </div>
      </section>
    </div>

    <RenewalDialog
      v-if="renewalOpen"
      :open="renewalOpen"
      :material="renewalMaterial"
      :manifest-id="renewalManifestId"
      @close="renewalOpen = false"
      @submitted="onRenewalSubmitted"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref } from 'vue'
import ArchiveCheckPanel from '@/components/ArchiveCheckPanel.vue'
import RenewalDialog from '@/components/RenewalDialog.vue'
import { createEntry, downloadEntries, moduleMeta, runAction as applyAction } from '@/api/local-service'
import {
  downloadManifest,
  downloadMaterial,
  generateRenewalManifest,
  getArchiveMaterials,
  getRenewalState,
  getReportRows,
  markManifestReconciled,
  savePickupDraft,
} from '@/api/archive-renewal-service'
import type { EntryRow } from '@/data/types'
import {
  emptyRenewalState,
  findReportMatch,
  isDueWithinWindow,
  latestRecordForMaterial,
  materialToText,
  type ArchiveMaterial,
  type ItemState,
  type ManifestItem,
  type RenewalManifest,
  type RenewalResult,
  type RenewalState,
} from '@/domain/archive-renewal'

const meta = moduleMeta('archive')
const materials = ref<ArchiveMaterial[]>([])
const reportRows = ref<EntryRow[]>([])
const renewalState = ref<RenewalState>(emptyRenewalState())
const selectedManifestId = ref('')
const keyword = ref('')
const batchFilter = ref('')
const statusFilter = ref('')
const notice = ref('')
const errorMessage = ref('')
const reconcileOpen = ref(false)

const showCreate = ref(false)
const creating = ref(false)
const createValues = reactive<Record<string, string>>({})

const renewalOpen = ref(false)
const renewalMaterial = ref<ArchiveMaterial | null>(null)
const renewalManifestId = ref<string | undefined>(undefined)
const selection = reactive<Record<string, string[]>>({})
const materialPreview = ref<ArchiveMaterial | null>(null)
const selectedArchiveKeys = ref<Set<string>>(new Set())

const totalCount = computed(() => materials.value.length)
const dueCount = computed(() => materials.value.filter((material) => isDueWithinWindow(material, 45)).length)
const batches = computed(() => [...new Set(materials.value.map((material) => material.batchNo))].sort())
const currentManifest = computed<RenewalManifest | undefined>(() => {
  return renewalState.value.manifests.find((manifest) => manifest.id === selectedManifestId.value)
    ?? renewalState.value.manifests[renewalState.value.manifests.length - 1]
})
const effectiveCompletion = computed(() => {
  const manifest = currentManifest.value
  if (!manifest) return { accepted: 0, pending: 0, blocked: 0, total: 0 }
  const states = manifest.items.map((item) => effectiveState(item))
  return {
    total: manifest.items.length,
    accepted: states.filter((state) => state === '已受理').length,
    blocked: states.filter((state) => state === '已撤回阻断').length,
    pending: states.filter((state) => state === '待续存').length,
  }
})
const materialPreviewText = computed(() => {
  if (!materialPreview.value) return ''
  return materialToText(materialPreview.value, findReportMatch(reportRows.value, materialPreview.value))
})

const filteredMaterials = computed(() => {
  const word = keyword.value.trim().toLowerCase()
  return materials.value.filter((material) => {
    if (batchFilter.value && material.batchNo !== batchFilter.value) return false
    if (statusFilter.value && lifecycle(material) !== statusFilter.value) return false
    if (!word) return true
    const haystack = [
      material.archiveNo,
      material.renewalNo,
      material.reportNo,
      material.reportVersion,
      material.batchNo,
      material.materialName,
      material.note,
    ].join(' ').toLowerCase()
    return haystack.includes(word)
  })
})

function lifecycle(material: ArchiveMaterial): string {
  if (latestRecordForMaterial(renewalState.value.records, material.key)) return '已受理'
  const report = findReportMatch(reportRows.value, material)
  if (report && String(report.status) === '已撤回') return '已撤回'
  return isDueWithinWindow(material, 45) ? '待续存' : '归档中'
}

function recordForItem(item: ManifestItem) {
  if (item.renewalRecordId) {
    return renewalState.value.records.find((record) => record.id === item.renewalRecordId)
  }
  return latestRecordForMaterial(renewalState.value.records, item.key)
}

function reportForItem(item: ManifestItem) {
  return findReportMatch(reportRows.value, { reportNo: item.reportNo, reportVersion: item.reportVersion })
}

/**
 * 清单是快照，但同一材料可能已被另一张清单受理，或对应报告随后撤回。
 * 界面每次按最新归档/续存状态计算有效状态，避免原清单再办一次。
 */
function effectiveState(item: ManifestItem): ItemState {
  if (item.state === '已受理' || item.renewalRecordId) return '已受理'
  if (latestRecordForMaterial(renewalState.value.records, item.key)) return '已受理'
  if (item.state === '已撤回阻断' || item.blockedReason) return '已撤回阻断'
  const report = reportForItem(item)
  if (report && String(report.status) === '已撤回') return '已撤回阻断'
  return '待续存'
}

function effectiveBlockedReason(item: ManifestItem): string {
  if (item.blockedReason) return item.blockedReason
  if (effectiveState(item) === '已撤回阻断') {
    return `报告 ${item.reportNo} ${item.reportVersion} 已撤回；未领取材料不能作为当前可提交报告。旧归档材料仍可查询。`
  }
  return ''
}

function selectedKeysFor(manifest: RenewalManifest): string[] {
  return selection[manifest.id]
    ?? manifest.draftSelection
    ?? manifest.items.filter((item) => effectiveState(item) === '待续存').map((item) => item.key)
}

function isItemSelected(manifest: RenewalManifest, item: ManifestItem): boolean {
  return selectedKeysFor(manifest).includes(item.key)
}

function toggleItem(manifest: RenewalManifest, key: string) {
  const current = new Set(selectedKeysFor(manifest))
  if (current.has(key)) current.delete(key)
  else current.add(key)
  selection[manifest.id] = [...current]
}

function remainingCount(manifest: RenewalManifest): number {
  return manifest.items.filter((item) => effectiveState(item) === '待续存').length
}

function manifestContains(manifest: RenewalManifest, key: string): boolean {
  return manifest.items.some((item) => item.key === key)
}

async function reload() {
  materials.value = getArchiveMaterials()
  reportRows.value = getReportRows()
  renewalState.value = getRenewalState()
  if (!selectedManifestId.value && renewalState.value.manifests.length) {
    selectedManifestId.value = renewalState.value.manifests[renewalState.value.manifests.length - 1].id
  }
}

function showNotice(message: string) {
  notice.value = message
  errorMessage.value = ''
}

function showError(message: string) {
  errorMessage.value = message
  notice.value = ''
}

function toggleArchiveSelection(key: string) {
  const next = new Set(selectedArchiveKeys.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  selectedArchiveKeys.value = next
}

function selectAllFiltered() {
  selectedArchiveKeys.value = new Set(filteredMaterials.value.map((material) => material.key))
}

function clearArchiveSelection() {
  selectedArchiveKeys.value = new Set()
}

async function generateSelectedManifest() {
  const keys = [...selectedArchiveKeys.value]
  if (keys.length === 0) {
    showError('请先勾选需要进入清单的真实归档材料。')
    return
  }
  try {
    const manifest = generateRenewalManifest({ keys })
    selectedManifestId.value = manifest.id
    selection[manifest.id] = manifest.items.filter((item) => effectiveState(item) === '待续存').map((item) => item.key)
    await reload()
    await nextTick()
    document.querySelector('[data-testid="manifest-workspace"]')?.scrollIntoView({ block: 'start' })
    showNotice(`已按所选 ${manifest.items.length} 份真实档案生成清单 ${manifest.manifestNo}。`)
  } catch (error) {
    showError(error instanceof Error ? error.message : '所选清单生成失败')
  }
}

function generateManifest() {
  try {
    const manifest = generateRenewalManifest({ horizonDays: 45 })
    selectedManifestId.value = manifest.id
    selection[manifest.id] = manifest.items.filter((item) => effectiveState(item) === '待续存').map((item) => item.key)
    void reload()
    showNotice(`已生成清单 ${manifest.manifestNo}：${manifest.items.length} 项，其中可续存 ${manifest.items.filter((item) => effectiveState(item) === '待续存').length} 项。`)
  } catch (error) {
    showError(error instanceof Error ? error.message : '清单生成失败')
  }
}

function generateAndDownload() {
  try {
    const manifest = generateRenewalManifest({ horizonDays: 45 })
    selectedManifestId.value = manifest.id
    selection[manifest.id] = manifest.items.filter((item) => effectiveState(item) === '待续存').map((item) => item.key)
    const downloaded = downloadManifest(manifest.id)
    void reload()
    showNotice(`已从归档实际导出并下载 ${downloaded.manifestNo}.csv；领取席可按清单办理续存。`)
  } catch (error) {
    showError(error instanceof Error ? error.message : '清单导出失败')
  }
}

function downloadCurrent() {
  if (!currentManifest.value) return
  try {
    const downloaded = downloadManifest(currentManifest.value.id)
    void reload()
    showNotice(`已下载清单 ${downloaded.manifestNo}。`)
  } catch (error) {
    showError(error instanceof Error ? error.message : '下载失败')
  }
}

function exportLedger() {
  try {
    downloadEntries('archive', {})
    showNotice('已导出当前归档台账 CSV（包含全部归档字段与状态）。')
  } catch (error) {
    showError(error instanceof Error ? error.message : '台账导出失败')
  }
}

function saveDraft(manifest: RenewalManifest) {
  const saved = savePickupDraft(manifest.id, {
    selectedKeys: selectedKeysFor(manifest),
    operator: manifest.draftOperator || '领取席经办人',
  })
  if (saved) {
    void reload()
    showNotice(`取件进度已保存：清单 ${manifest.manifestNo} 的 ${selectedKeysFor(manifest).length} 个选取项可从原入口继续。`)
  }
}

function resumeDraft(manifest: RenewalManifest) {
  const draftKeys = manifest.draftSelection?.length
    ? manifest.draftSelection
    : manifest.items.filter((item) => effectiveState(item) === '待续存').map((item) => item.key)
  selection[manifest.id] = draftKeys
  savePickupDraft(manifest.id, { selectedKeys: draftKeys, operator: manifest.draftOperator })
  showNotice(`已恢复清单 ${manifest.manifestNo} 的同一选取范围（${draftKeys.length} 项）。`)
}

function reconcileManifest(manifest: RenewalManifest) {
  markManifestReconciled(manifest.id)
  reconcileOpen.value = true
  void reload()
  showNotice(`原清单 ${manifest.manifestNo} 已退回对账；请按每行最后续存记录核清已办项，再登记余项。`)
}

function registerRemaining(manifest: RenewalManifest) {
  const remaining = manifest.items.filter((item) => effectiveState(item) === '待续存')
  selection[manifest.id] = remaining.map((item) => item.key)
  savePickupDraft(manifest.id, { selectedKeys: selection[manifest.id] })
  if (!remaining.length) {
    showNotice('原清单没有待登记余项；所有材料均已有续存受理或被阻断。')
    reconcileOpen.value = true
    return
  }
  const material = materials.value.find((candidate) => candidate.key === remaining[0].key)
  if (material) openRenewal(material, manifest)
  showNotice(`已保留 ${remaining.length} 个余项；请在续存受理窗口核对第一项的档案编号、版本和期限。`)
}

function openBlankRenewal() {
  renewalMaterial.value = null
  renewalManifestId.value = undefined
  renewalOpen.value = true
}

function openRenewal(material: ArchiveMaterial | null, manifest?: RenewalManifest) {
  renewalMaterial.value = material
  renewalManifestId.value = manifest?.id
    ?? (material && currentManifest.value?.items.some((item) => item.key === material.key)
      ? currentManifest.value.id
      : undefined)
  renewalOpen.value = true
}

function openRenewalByKey(key: string, manifestId: string) {
  const material = materials.value.find((candidate) => candidate.key === key)
  const manifest = renewalState.value.manifests.find((item) => item.id === manifestId)
  if (material) openRenewal(material, manifest)
}

function onRenewalSubmitted(result: RenewalResult) {
  renewalOpen.value = false
  void reload()
  showNotice(result.message)
}

function openCreate() {
  createValues[meta.fields[0]] = ''
  for (const field of meta.fields) createValues[field] = ''
  showCreate.value = true
}

async function submitCreate() {
  creating.value = true
  errorMessage.value = ''
  try {
    const result = createEntry('archive', createValues)
    if (!result.ok) throw new Error(result.message)
    showCreate.value = false
    await reload()
    showNotice(result.message)
  } catch (error) {
    showError(error instanceof Error ? error.message : '登记失败')
  } finally {
    creating.value = false
  }
}

async function runArchiveAction(action: string, row: EntryRow) {
  try {
    const result = await applyAction('archive', Number(row.id), action)
    if (!result.ok) throw new Error(result.message)
    await reload()
    showNotice(result.message)
  } catch (error) {
    showError(error instanceof Error ? error.message : '操作失败')
  }
}

function downloadMaterialAction(material: ArchiveMaterial) {
  try {
    downloadMaterial(material)
  } catch (error) {
    showError(error instanceof Error ? error.message : '材料下载失败')
  }
}

function handleStorage(event: StorageEvent) {
  if (event.key === 'lab-analysis-desk:archive-renewal:v1' || event.key === 'lab-analysis-desk:entries') {
    void reload()
  }
}

onMounted(() => {
  void reload()
  window.addEventListener('storage', handleStorage)
})

onUnmounted(() => {
  window.removeEventListener('storage', handleStorage)
})
</script>

<style scoped>
.archive-page-head {
  align-items: flex-start;
}
.archive-head-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
}
.archive-stats {
  grid-template-columns: repeat(4, minmax(0, 1fr));
}
.archive-notice {
  margin: 0 0 12px;
  padding: 10px 12px;
  border-radius: 8px;
  background: #e3f2e8;
  border: 1px solid #b8d8c4;
  color: #17603d;
  font-size: 13px;
  line-height: 1.5;
}
.archive-error {
  margin: 0 0 12px;
  padding: 10px 12px;
  border-radius: 8px;
  background: #fde2dd;
  border: 1px solid #f0c7c0;
  font-size: 13px;
  line-height: 1.5;
}
.manifest-workspace,
.archive-list-section,
.renewal-history-panel {
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 16px;
  margin: 16px 0;
}
.manifest-head,
.list-section-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
}
.manifest-head h3,
.list-section-head h3,
.renewal-history-panel h3 {
  margin: 0 0 4px;
  font-size: 18px;
  color: #173c32;
}
.manifest-head p,
.list-section-head p {
  margin: 0;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.5;
}
.manifest-head-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  flex: 0 0 auto;
}
.manifest-empty {
  margin-top: 12px;
  padding: 22px;
  text-align: center;
  color: var(--muted);
  border: 1px dashed var(--border);
  border-radius: 10px;
  font-size: 13px;
}
.manifest-card {
  margin-top: 14px;
  border-top: 1px solid var(--border);
  padding-top: 14px;
}
.manifest-select-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}
.manifest-select-label {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  color: var(--muted);
}
.manifest-select-label select,
.archive-filters select,
.archive-filters input {
  min-height: 40px;
  border: 1px solid #9eafa4;
  border-radius: 7px;
  padding: 6px 10px;
  font: inherit;
  background: #fff;
  color: #192e27;
}
.manifest-select-label select {
  min-width: min(320px, 60vw);
}
.manifest-no {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 13px;
  font-weight: 700;
  color: #175849;
}
.manifest-status,
.item-state-badge,
.archive-lifecycle {
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  padding: 3px 10px;
  font-size: 12px;
  font-weight: 700;
  background: #e6ede7;
  color: #344e40;
  white-space: nowrap;
}
.manifest-status[data-status='已完成'],
.item-state-badge[data-state='已受理'],
.archive-lifecycle[data-state='已受理'] {
  background: #dcf3e5;
  color: #17603d;
}
.manifest-status[data-status='部分续存'],
.manifest-status[data-status='对账中'],
.item-state-badge[data-state='待续存'],
.archive-lifecycle[data-state='待续存'] {
  background: #fff1d6;
  color: #8a5200;
}
.manifest-status[data-status='已撤回阻断'],
.item-state-badge[data-state='已撤回阻断'],
.archive-lifecycle[data-state='已撤回'] {
  background: #fde2dd;
  color: #b42318;
}
.manifest-title {
  margin: 10px 0 4px;
  font-weight: 700;
}
.manifest-message {
  margin: 0 0 10px;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.5;
}
.manifest-progress {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12px;
}
.manifest-progress span {
  background: #f2f5f0;
  border-radius: 999px;
  padding: 4px 10px;
}
.manifest-progress .ok {
  background: #dcf3e5;
  color: #17603d;
}
.manifest-progress .blocked {
  background: #fde2dd;
  color: #b42318;
}
.manifest-item-list {
  display: grid;
  gap: 10px;
  margin-top: 12px;
}
.manifest-item {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  gap: 10px;
  align-items: start;
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 12px;
  background: #fbfcfb;
}
.manifest-item.state-已受理 {
  background: #f6fbf7;
  border-color: #b8d8c4;
}
.manifest-item.state-已撤回阻断 {
  background: #fff8f6;
  border-color: #f0c7c0;
}
.manifest-check {
  display: grid;
  justify-items: center;
  gap: 2px;
  font-size: 11px;
  color: var(--muted);
  padding-top: 2px;
}
.manifest-check input {
  width: 18px;
  height: 18px;
}
.manifest-item-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.renewal-link,
.renewal-number-link {
  font-family: 'IBM Plex Mono', monospace;
  font-weight: 700;
}
.manifest-item-meta,
.manifest-material-name,
.trace-line,
.blocked-reason {
  margin: 5px 0 0;
  font-size: 12px;
  line-height: 1.55;
  color: #40544b;
  overflow-wrap: anywhere;
}
.blocked-reason {
  color: #b42318;
  font-weight: 600;
}
.trace-line {
  color: #17603d;
}
.manifest-item-actions {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.btn.small {
  min-height: 34px;
  padding: 5px 10px;
  font-size: 12px;
  white-space: nowrap;
}
.manifest-footer-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 14px;
}
.reconcile-panel {
  margin-top: 14px;
  padding: 12px;
  border-radius: 10px;
  background: #f8faf7;
  border: 1px solid var(--border);
}
.reconcile-panel h4 {
  margin: 0 0 6px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.reconcile-manifest-no {
  font-family: 'IBM Plex Mono', monospace;
  font-size: 12px;
  color: #175849;
  background: #e6ede7;
  border-radius: 999px;
  padding: 3px 10px;
}
.reconcile-panel p {
  margin: 0 0 10px;
  font-size: 12px;
  color: var(--muted);
  line-height: 1.5;
}
.reconcile-table-scroll {
  overflow-x: auto;
}
.reconcile-table {
  min-width: 760px;
}
.list-section-head {
  flex-direction: column;
}
.archive-filters {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  width: 100%;
}
.archive-filters input {
  flex: 1 1 220px;
  min-width: 0;
}
.archive-selection-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  width: 100%;
  margin-top: 10px;
  padding: 10px;
  border-radius: 10px;
  background: #f2f5f0;
  border: 1px solid var(--border);
  font-size: 12px;
  color: #40544b;
}
.archive-selection-bar span {
  margin-right: auto;
}
.archive-pick-check {
  display: inline-flex;
  align-items: center;
}
.archive-pick-check input {
  width: 18px;
  height: 18px;
  margin: 0;
}
.archive-card-top {
  min-width: 0;
}
.archive-card-top .renewal-number-link {
  min-width: 0;
  flex: 1 1 auto;
}
.archive-card-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 12px;
  margin-top: 14px;
}
.archive-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 14px;
  content-visibility: auto;
  contain-intrinsic-size: auto 230px;
}
.archive-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.archive-no-line {
  margin: 0;
  font-size: 17px;
  color: #173c32;
  overflow-wrap: anywhere;
}
.archive-meta-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 12px;
  margin: 0;
}
.archive-meta-grid div {
  min-width: 0;
}
.archive-meta-grid dt {
  font-size: 11px;
  color: var(--muted);
  margin-bottom: 2px;
}
.archive-meta-grid dd {
  margin: 0;
  font-size: 12px;
  line-height: 1.45;
  overflow-wrap: anywhere;
}
.archive-card-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: auto;
  padding-top: 8px;
  border-top: 1px solid #edf1ee;
}
.small-link {
  font-size: 12px;
  min-height: 34px;
  display: inline-flex;
  align-items: center;
}
.danger-link {
  color: #b42318;
}
.material-preview-backdrop {
  z-index: 50;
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
  max-height: 52vh;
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
@media (max-width: 720px) {
  .archive-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .manifest-head,
  .manifest-item {
    grid-template-columns: 1fr;
  }
  .manifest-item {
    display: block;
  }
  .manifest-check {
    display: flex;
    justify-content: flex-start;
    margin-bottom: 8px;
  }
  .manifest-item-actions {
    flex-direction: row;
    margin-top: 10px;
  }
  .manifest-item-actions .btn {
    flex: 1;
  }
  .archive-card-grid {
    grid-template-columns: 1fr;
  }
  .archive-meta-grid {
    grid-template-columns: 1fr;
  }
  .archive-head-actions .btn {
    flex: 1 1 auto;
  }
}
</style>
