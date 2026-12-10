<template>
  <section class="report-desk page" data-module="report" data-page="report-delivery">
    <header class="page-head report-head">
      <div>
        <h2>检测报告 · 签发与对外交付核对</h2>
        <p class="page-desc">按原报告编号和签发版本核对归档材料；只有对应材料已有续存受理，才能确认对外交付。撤回版本和对账待办不会被误报为已交付。</p>
      </div>
      <div class="page-actions">
        <button class="btn" data-testid="open-create" type="button" @click="openCreate">登记检测报告</button>
        <button class="btn primary" data-testid="refresh-report-desk" type="button" @click="reload">刷新归档核对</button>
      </div>
    </header>

    <div class="stat-row">
      <article class="stat-card">
        <span class="stat-label">报告签发材料</span>
        <strong class="stat-value">{{ rows.length }}</strong>
      </article>
      <article class="stat-card">
        <span class="stat-label">已确认版本</span>
        <strong class="stat-value">{{ rows.filter((row) => row.status === '已确认').length }}</strong>
      </article>
      <article class="stat-card">
        <span class="stat-label">已撤回版本</span>
        <strong class="stat-value">{{ rows.filter((row) => row.status === '已撤回').length }}</strong>
      </article>
      <article class="stat-card">
        <span class="stat-label">已确认交付</span>
        <strong class="stat-value" data-testid="delivered-count">{{ deliveredCount }}</strong>
      </article>
    </div>

    <p v-if="notice" class="report-notice" data-testid="report-notice" role="status">{{ notice }}</p>
    <p v-if="errorMessage" class="error-text report-error" data-testid="report-error">{{ errorMessage }}</p>

    <section class="report-table-card">
      <div class="table-scroll">
        <table class="data-table report-table">
          <thead>
            <tr>
              <th>报告编号 / 版本</th>
              <th>委托单位 / 签发日期</th>
              <th>报告状态</th>
              <th>按版本查到的归档材料</th>
              <th>续存受理</th>
              <th>对外交付</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in rows"
              :key="String(row.id)"
              :data-testid="`report-row-${row.id}`"
              :data-status="String(row.status)"
            >
              <td>
                <strong>{{ row['报告编号'] }}</strong>
                <span class="version-tag">{{ reportVersion(row) }}</span>
                <p class="cell-note">{{ row['附注'] }}</p>
              </td>
              <td>
                {{ row['委托单位'] }}<br />
                <span class="muted">{{ row['签发日期'] }}</span>
              </td>
              <td><span class="status-pill" :data-status="String(row.status)">{{ row.status }}</span></td>
              <td>
                <template v-if="materialFor(row)">
                  <RouterLink
                    class="link"
                    :to="`/archive/record/${encodeURIComponent(materialFor(row)!.key)}`"
                    :data-testid="`report-archive-link-${row.id}`"
                  >
                    {{ materialFor(row)!.archiveNo }}
                  </RouterLink>
                  <p class="cell-note">续存编号：{{ materialFor(row)!.renewalNo }}<br />批次：{{ materialFor(row)!.batchNo }}</p>
                </template>
                <span v-else class="muted">未找到同版本归档材料</span>
              </td>
              <td>
                <template v-if="recordFor(row)">
                  <span class="renewal-ok" data-testid="report-renewal-accepted">
                    {{ recordFor(row)!.id }}<br />{{ recordFor(row)!.acceptedDate }} · {{ recordFor(row)!.acceptedTerm }}
                  </span>
                  <p class="cell-note">来源：{{ recordFor(row)!.manifestNo || '登记归档' }}</p>
                </template>
                <span v-else class="pending-text" data-testid="report-renewal-pending">无续存受理记录</span>
              </td>
              <td>
                <span class="delivery-pill" :data-delivery="deliveryState(row).key" data-testid="report-delivery-state">
                  {{ deliveryState(row).label }}
                </span>
                <p v-if="String(row['交付续存编号'])" class="cell-note">{{ row['交付续存编号'] }}</p>
              </td>
              <td class="row-actions report-row-actions">
                <button
                  class="btn primary small"
                  :data-testid="`confirm-delivery-${row.id}`"
                  type="button"
                  @click="confirmDelivery(row)"
                >
                  确认对外交付
                </button>
                <button
                  class="link"
                  :data-testid="`action-${row.id}-签发报告`"
                  type="button"
                  @click="runAction('签发报告', row)"
                >
                  签发报告
                </button>
                <button
                  class="link"
                  :data-testid="`action-${row.id}-提交确认`"
                  type="button"
                  @click="runAction('提交确认', row)"
                >
                  提交确认
                </button>
                <button
                  class="link danger-link"
                  :data-testid="`action-${row.id}-撤回记录`"
                  type="button"
                  @click="runAction('撤回记录', row)"
                >
                  撤回记录
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <section class="delivery-rule-card" data-testid="delivery-rule-card">
      <h3>交付核对口径</h3>
      <ul>
        <li>同一报告编号存在 V1、V2 两份签发材料时，必须按「报告编号 + 签发版本」匹配归档材料，不能用新版本覆盖旧版本追溯。</li>
        <li>旧版报告即使撤回，已经完成归档的材料仍可从归档详情和原清单追到最后续存记录。</li>
        <li>撤回且未领取的材料不能作为当前可提交报告，也不能确认对外交付。</li>
        <li>同一到期批若有材料仍在对账/待续存，未受理材料不会被报为已交付。</li>
      </ul>
    </section>

    <div v-if="showCreate" class="modal-backdrop" data-testid="create-modal" @click.self="showCreate = false">
      <form class="modal" @submit.prevent="submitCreate">
        <h3>登记检测报告</h3>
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
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref } from 'vue'
import { createEntry, moduleMeta, runAction as applyAction } from '@/api/local-service'
import {
  confirmReportDelivery,
  getArchiveMaterials,
  getRenewalState,
  getReportRows,
} from '@/api/archive-renewal-service'
import { latestRecordForMaterial, type ArchiveMaterial, type RenewalRecord, type RenewalState } from '@/domain/archive-renewal'
import type { EntryRow } from '@/data/types'

const meta = moduleMeta('report')
const rows = ref<EntryRow[]>([])
const materials = ref<ArchiveMaterial[]>([])
const renewalState = ref<RenewalState>({ version: 1, manifestSeq: 0, recordSeq: 0, manifests: [], records: [] })
const notice = ref('')
const errorMessage = ref('')
const showCreate = ref(false)
const creating = ref(false)
const createValues = reactive<Record<string, string>>({})

const deliveredCount = computed(() => rows.value.filter((row) => String(row['交付状态']) === '已交付').length)

function reportVersion(row: EntryRow): string {
  return String(row['报告版本'] ?? row['生效版本'] ?? '—')
}

function materialFor(row: EntryRow): ArchiveMaterial | undefined {
  const reportNo = String(row['报告编号'] ?? '').trim()
  const version = reportVersion(row)
  return materials.value.find((material) => material.reportNo === reportNo && material.reportVersion === version)
    ?? materials.value.find((material) => material.reportNo === reportNo)
}

function recordFor(row: EntryRow): RenewalRecord | undefined {
  const material = materialFor(row)
  return material ? latestRecordForMaterial(renewalState.value.records, material.key) : undefined
}

function deliveryState(row: EntryRow): { key: string; label: string } {
  if (String(row['交付状态']) === '已交付' && String(row['交付续存编号'])) {
    return { key: 'delivered', label: '已交付' }
  }
  if (String(row.status) === '已撤回') return { key: 'withdrawn', label: '已撤回 · 不可交付' }
  if (recordFor(row)) return { key: 'accepted', label: '续存已受理 · 可确认' }
  return { key: 'pending', label: '未受理 · 不能交付' }
}

async function reload() {
  rows.value = getReportRows()
  materials.value = getArchiveMaterials()
  renewalState.value = getRenewalState()
}

function showNotice(message: string) {
  notice.value = message
  errorMessage.value = ''
}

function showError(message: string) {
  errorMessage.value = message
  notice.value = ''
}

async function confirmDelivery(row: EntryRow) {
  const result = confirmReportDelivery(Number(row.id))
  if (result.ok) {
    await reload()
    showNotice(result.message)
  } else {
    showError(result.message)
    await reload()
  }
}

async function runAction(action: string, row: EntryRow) {
  try {
    const result = await applyAction('report', Number(row.id), action)
    if (!result.ok) throw new Error(result.message)
    await reload()
    showNotice(result.message)
  } catch (error) {
    showError(error instanceof Error ? error.message : '操作失败')
  }
}

function openCreate() {
  for (const field of meta.fields) createValues[field] = ''
  showCreate.value = true
}

async function submitCreate() {
  creating.value = true
  try {
    const result = createEntry('report', createValues)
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

onMounted(() => {
  void reload()
  window.addEventListener('storage', reload)
})

onUnmounted(() => {
  window.removeEventListener('storage', reload)
})
</script>

<style scoped>
.report-head {
  align-items: flex-start;
}
.report-notice {
  margin: 0 0 12px;
  padding: 10px 12px;
  border-radius: 8px;
  background: #e3f2e8;
  border: 1px solid #b8d8c4;
  color: #17603d;
  font-size: 13px;
  line-height: 1.5;
}
.report-error {
  margin: 0 0 12px;
  padding: 10px 12px;
  border-radius: 8px;
  background: #fde2dd;
  border: 1px solid #f0c7c0;
  font-size: 13px;
  line-height: 1.5;
}
.report-table-card {
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
}
.report-table {
  min-width: 980px;
}
.version-tag {
  display: inline-block;
  margin-left: 8px;
  padding: 2px 8px;
  border-radius: 999px;
  background: #e6ede7;
  color: #344e40;
  font-size: 12px;
  font-weight: 700;
}
.cell-note {
  margin: 5px 0 0;
  color: var(--muted);
  font-size: 11px;
  line-height: 1.5;
  max-width: 260px;
}
.muted {
  color: var(--muted);
  font-size: 12px;
}
.status-pill,
.delivery-pill {
  display: inline-flex;
  border-radius: 999px;
  padding: 3px 10px;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
}
.status-pill[data-status='已确认'],
.delivery-pill[data-delivery='delivered'] {
  background: #dcf3e5;
  color: #17603d;
}
.status-pill[data-status='已撤回'],
.delivery-pill[data-delivery='withdrawn'] {
  background: #fde2dd;
  color: #b42318;
}
.status-pill[data-status='待确认'] {
  background: #fff1d6;
  color: #8a5200;
}
.delivery-pill[data-delivery='accepted'] {
  background: #e3f2e8;
  color: #17603d;
}
.delivery-pill[data-delivery='pending'] {
  background: #eef2f7;
  color: #50665e;
}
.renewal-ok {
  color: #17603d;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.5;
}
.pending-text {
  color: #8a5200;
  font-size: 12px;
}
.report-row-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 10px;
  min-width: 190px;
}
.btn.small {
  min-height: 34px;
  padding: 5px 10px;
  font-size: 12px;
}
.danger-link {
  color: #b42318;
}
.delivery-rule-card {
  margin-top: 16px;
  padding: 16px;
  background: #fff;
  border: 1px solid var(--border);
  border-radius: 12px;
}
.delivery-rule-card h3 {
  margin: 0 0 8px;
  font-size: 16px;
  color: #173c32;
}
.delivery-rule-card ul {
  margin: 0;
  padding-left: 20px;
  display: grid;
  gap: 6px;
  color: #40544b;
  font-size: 13px;
  line-height: 1.6;
}
@media (max-width: 720px) {
  .report-head {
    flex-direction: column;
  }
  .report-head .page-actions {
    width: 100%;
  }
  .report-head .btn {
    flex: 1 1 auto;
  }
}
</style>
