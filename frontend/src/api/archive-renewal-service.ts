import {
  addYears,
  findMaterialBySubmission,
  findReportMatch,
  formatDate,
  isDueWithinWindow,
  latestRecordForMaterial,
  makeManifestNo,
  makeRecordNo,
  manifestToCsv,
  materialToText,
  normalizeMaterials,
  normalizeTerm,
  parseTermYears,
  snapshotItem,
  validateRenewalSubmission,
  type ArchiveMaterial,
  type ManifestItem,
  type RenewalManifest,
  type RenewalRecord,
  type RenewalResult,
  type RenewalState,
  type RenewalSubmission,
} from '@/domain/archive-renewal'
import { listRows, saveRows } from '@/data/local-store'
import { readRenewalState, writeRenewalState } from '@/data/renewal-store'
import type { EntryRow } from '@/data/types'

function nowDate(): string {
  return formatDate(new Date())
}

function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: `${mime};charset=utf-8` })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  document.body.removeChild(anchor)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function getArchiveMaterials(): ArchiveMaterial[] {
  return normalizeMaterials(listRows('archive'))
}

export function getReportRows(): EntryRow[] {
  return listRows('report')
}

export function getRenewalState(): RenewalState {
  return readRenewalState()
}

export function getArchiveRecord(key: string): ArchiveMaterial | undefined {
  const materials = getArchiveMaterials()
  const decoded = (() => {
    try {
      return decodeURIComponent(key)
    } catch {
      return key
    }
  })()
  return materials.find(
    (material) =>
      material.key === key ||
      material.key === decoded ||
      material.archiveNo === key ||
      material.archiveNo === decoded ||
      material.renewalNo === key ||
      material.renewalNo === decoded,
  )
}

interface GenerateManifestOptions {
  horizonDays?: number
  keys?: string[]
  batchNo?: string
  title?: string
}

function decorateItem(
  item: ManifestItem,
  material: ArchiveMaterial,
  state: RenewalState,
  reportRows: EntryRow[],
): void {
  const report = findReportMatch(reportRows, material)
  const latest = latestRecordForMaterial(state.records, material.key)

  if (latest) {
    item.state = '已受理'
    item.selected = false
    item.renewalRecordId = latest.id
    item.acceptedAt = latest.acceptedDate
    item.blockedReason = undefined
    return
  }

  if (report && String(report.status) === '已撤回') {
    item.state = '已撤回阻断'
    item.selected = false
    item.blockedReason = `报告 ${material.reportNo} ${material.reportVersion} 已撤回；未领取材料不能作为当前可提交报告。`
  }
}

export function generateRenewalManifest(options: GenerateManifestOptions = {}): RenewalManifest {
  const state = readRenewalState()
  const materials = getArchiveMaterials()
  const reportRows = getReportRows()
  const horizonDays = options.horizonDays ?? 45

  let selectedMaterials: ArchiveMaterial[]
  if (options.keys && options.keys.length > 0) {
    const wanted = new Set(options.keys)
    selectedMaterials = materials.filter((material) =>
      wanted.has(material.key) || wanted.has(material.archiveNo) || wanted.has(material.renewalNo),
    )
  } else {
    selectedMaterials = materials.filter((material) => isDueWithinWindow(material, horizonDays))
    if (options.batchNo) {
      selectedMaterials = selectedMaterials.filter((material) => material.batchNo === options.batchNo)
    }
  }

  selectedMaterials.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.archiveNo.localeCompare(b.archiveNo))

  const now = new Date()
  const nowIso = now.toISOString()
  state.manifestSeq += 1
  const manifestNo = makeManifestNo(now, state.manifestSeq)
  const items = selectedMaterials.map((material) => snapshotItem(material, nowIso))
  items.forEach((item, index) => decorateItem(item, selectedMaterials[index], state, reportRows))

  const manifest: RenewalManifest = {
    id: `manifest-${Date.now()}-${state.manifestSeq}`,
    manifestNo,
    title: options.title ?? `到期续存清单（${nowDate()} 档期）`,
    createdAt: nowIso,
    generatedAt: nowIso,
    status: '已生成',
    horizonDays,
    selectionSignature: items.map((item) => item.key).sort().join('|'),
    items,
    lastMessage: `已从归档簿真实材料生成 ${items.length} 项。`,
  }

  state.manifests.push(manifest)
  writeRenewalState(state)
  return manifest
}

export function savePickupDraft(
  manifestId: string,
  draft: { selectedKeys: string[]; operator?: string; note?: string },
): RenewalManifest | undefined {
  const state = readRenewalState()
  const manifest = state.manifests.find((item) => item.id === manifestId)
  if (!manifest) return undefined
  manifest.draftSelection = [...new Set(draft.selectedKeys)]
  manifest.draftOperator = draft.operator?.trim() || manifest.draftOperator || '领取席经办人'
  manifest.draftUpdatedAt = new Date().toISOString()
  if (draft.note !== undefined) manifest.reconciliationNote = draft.note
  if (manifest.status === '已生成') manifest.status = '领取中'
  writeRenewalState(state)
  return manifest
}

export function markManifestReconciled(manifestId: string, note = ''): RenewalManifest | undefined {
  const state = readRenewalState()
  const manifest = state.manifests.find((item) => item.id === manifestId)
  if (!manifest) return undefined
  manifest.status = '对账中'
  manifest.reconciliationReturnedAt = new Date().toISOString()
  manifest.reconciliationNote = note || '原清单退回对账：逐项核对另一班已办续存记录后，再登记余项。'
  writeRenewalState(state)
  return manifest
}

function recomputeManifestStatus(manifest: RenewalManifest): void {
  const accepted = manifest.items.filter((item) => item.state === '已受理').length
  const pending = manifest.items.filter((item) => item.state === '待续存').length
  const blocked = manifest.items.filter((item) => item.state === '已撤回阻断' || Boolean(item.blockedReason)).length

  if (pending === 0) {
    manifest.status = '已完成'
    manifest.lastMessage = blocked > 0
      ? `可续存项均已受理；另有 ${blocked} 项撤回/阻断材料保留追溯。`
      : `清单 ${manifest.manifestNo} 的 ${accepted} 项材料均已续存受理。`
  } else if (accepted > 0) {
    manifest.status = '部分续存'
    manifest.lastMessage = `已受理 ${accepted} 项，剩余 ${pending} 项可继续按原清单登记；${blocked} 项阻断。`
  } else if (manifest.downloadedAt || manifest.draftSelection?.length) {
    manifest.status = '领取中'
    manifest.lastMessage = `已领取 ${manifest.items.length - blocked} 项，待续存 ${pending} 项。`
  } else {
    manifest.status = '已生成'
  }
}

export function submitRenewal(input: RenewalSubmission): RenewalResult {
  const state = readRenewalState()

  if (input.requestId) {
    const existing = state.records.find((record) => record.requestId === input.requestId)
    if (existing) {
      return { ok: true, message: `该取件请求已受理：${existing.id}`, record: existing }
    }
  }

  const materials = getArchiveMaterials()
  const material = findMaterialBySubmission(materials, input)
  const reportRows = getReportRows()
  const report = material ? findReportMatch(reportRows, material) : undefined
  const latest = material ? latestRecordForMaterial(state.records, material.key) : undefined
  const error = validateRenewalSubmission(input, material, report, latest)
  if (error || !material) {
    return { ok: false, message: error ?? '续存登记失败' }
  }

  const manifest = input.manifestId
    ? state.manifests.find((item) => item.id === input.manifestId)
    : undefined
  if (input.manifestId && !manifest) {
    return { ok: false, message: '原清单不存在或已被重置，请从归档清单入口重新领取。' }
  }

  const now = new Date()
  const acceptedDate = formatDate(now)
  const acceptedTerm = normalizeTerm(input.retentionTerm) || material.retentionTerm || '10年'
  const termYears = parseTermYears(acceptedTerm) ?? material.retentionYears ?? 10

  state.recordSeq += 1
  const recordId = makeRecordNo(now, state.recordSeq)
  const source: RenewalRecord['source'] = manifest
    ? manifest.status === '对账中'
      ? '对账余项'
      : '清单领取'
    : '登记归档'
  const record: RenewalRecord = {
    id: recordId,
    materialKey: material.key,
    archiveNo: material.archiveNo,
    renewalNo: material.renewalNo,
    reportNo: material.reportNo,
    reportVersion: material.reportVersion,
    retentionTerm: normalizeTerm(input.retentionTerm) || material.retentionTerm,
    acceptedTerm,
    cycleDueDate: material.dueDate,
    batchNo: material.batchNo,
    manifestId: manifest?.id,
    manifestNo: manifest?.manifestNo,
    source,
    operator: input.operator?.trim() || manifest?.draftOperator || '领取席经办人',
    status: '已受理' as const,
    createdAt: now.toISOString(),
    acceptedDate,
    requestId: input.requestId,
    note: input.note?.trim() || undefined,
  }
  state.records.push(record)

  // 写回归档簿：保留历史受理记录在 renewal state 中，档案行只更新当前期限和最近受理指针。
  const archiveRows = listRows('archive')
  const archiveIndex = archiveRows.findIndex((row) => Number(row.id) === material.rowId)
  if (archiveIndex >= 0) {
    const updatedRow: EntryRow = {
      ...archiveRows[archiveIndex],
      档案编号: material.archiveNo,
      续存编号: material.renewalNo,
      报告编号: material.reportNo,
      报告版本: material.reportVersion,
      生效版本: material.reportVersion || archiveRows[archiveIndex]['生效版本'],
      保存年限: acceptedTerm,
      保留期限: acceptedTerm,
      到期日期: addYears(acceptedDate, termYears),
      续存状态: '已受理',
      最近续存编号: record.id,
      最近续存日期: acceptedDate,
      status: '已确认',
      pending: false,
      abnormal: false,
    }
    saveRows(
      'archive',
      archiveRows.map((row, index) => (index === archiveIndex ? updatedRow : row)),
    )
  }

  if (manifest) {
    const item = manifest.items.find((candidate) => candidate.key === material.key)
    if (item) {
      item.state = '已受理'
      item.selected = false
      item.renewalRecordId = record.id
      item.acceptedAt = acceptedDate
      item.blockedReason = undefined
      recomputeManifestStatus(manifest)
    }
  }

  writeRenewalState(state)

  return {
    ok: true,
    message: `续存受理成功：${record.id}。${material.archiveNo}（${material.reportNo} ${material.reportVersion}）已按 ${acceptedTerm} 登记，归档簿可查。`,
    record,
    manifest,
  }
}

export function downloadManifest(manifestId?: string): RenewalManifest {
  const state = readRenewalState()
  const manifest = manifestId
    ? state.manifests.find((item) => item.id === manifestId)
    : state.manifests[state.manifests.length - 1]
  if (!manifest) {
    throw new Error('还没有可下载的续存清单，请先生成档期清单。')
  }

  manifest.downloadedAt = new Date().toISOString()
  if (manifest.status === '已生成') manifest.status = '已下载'
  manifest.lastMessage = `清单 ${manifest.manifestNo} 已导出下载；领取席可凭档案编号、报告版本和保留期限办理。`
  writeRenewalState(state)

  const csv = manifestToCsv(manifest, state.records)
  downloadTextFile(`archive-renewal-${manifest.manifestNo}.csv`, csv, 'text/csv')
  return manifest
}

export function downloadMaterial(material: ArchiveMaterial): void {
  const report = findReportMatch(getReportRows(), material)
  const content = materialToText(material, report)
  downloadTextFile(`${material.archiveNo}-归档材料.txt`, content, 'text/plain')
}

export function confirmReportDelivery(reportId: number): RenewalResult {
  const reportRows = getReportRows()
  const report = reportRows.find((row) => Number(row.id) === reportId)
  if (!report) return { ok: false, message: `没有找到报告 id=${reportId}` }

  const reportNo = String(report['报告编号'] ?? '').trim()
  const reportVersion = String(report['报告版本'] ?? report['生效版本'] ?? '').trim()
  const material = getArchiveMaterials().find(
    (candidate) =>
      candidate.reportNo === reportNo &&
      (!reportVersion || candidate.reportVersion === reportVersion),
  )
  if (!material) {
    return { ok: false, message: `报告 ${reportNo} ${reportVersion} 尚未找到对应归档材料，不能确认对外交付。` }
  }

  if (String(report.status) === '已撤回') {
    return {
      ok: false,
      message: `报告 ${reportNo} ${reportVersion} 已撤回，不能确认对外交付；其已归档材料和续存记录仍可按原版本查询。`,
    }
  }

  const state = readRenewalState()
  const record = latestRecordForMaterial(state.records, material.key)
  if (!record) {
    return {
      ok: false,
      message: `按原报告版本 ${reportVersion} 核对：归档材料 ${material.archiveNo}（续存编号 ${material.renewalNo}）尚无已受理续存记录；到期批 ${material.batchNo} 若仍有对账待办，不能将该未受理材料报为已交付。`,
    }
  }

  const updated: EntryRow = {
    ...report,
    交付状态: '已交付',
    交付续存编号: record.id,
    交付时间: new Date().toISOString(),
  }
  saveRows(
    'report',
    reportRows.map((row) => (Number(row.id) === reportId ? updated : row)),
  )

  return {
    ok: true,
    message: `报告 ${reportNo} ${reportVersion} 已按归档材料 ${material.archiveNo} 的续存受理记录 ${record.id} 确认对外交付。`,
    record,
  }
}
