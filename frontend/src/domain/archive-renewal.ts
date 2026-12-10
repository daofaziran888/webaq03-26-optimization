import type { EntryRow } from '@/data/types'

/**
 * 记录归档「到期续存 / 清单领取」领域模型。
 *
 * 这里只放可单测的纯规则：真实归档材料归一化、档期清单快照、
 * 续存受理校验、并发重复处理与清单对账追溯。持久化和浏览器下载在
 * `src/api/archive-renewal-service.ts` 中完成。
 */

export type ManifestStatus =
  | '已生成'
  | '已下载'
  | '领取中'
  | '部分续存'
  | '已完成'
  | '对账中'

export type ItemState = '待续存' | '已受理' | '已撤回阻断' | '冲突' | '已剔除'

export interface ArchiveMaterial {
  /** 稳定材料键，优先使用行 id，避免档案编号重复时串单。 */
  key: string
  rowId: number
  archiveNo: string
  /** 真实续存编号：来自归档材料，而不是前端临时生成的行号。 */
  renewalNo: string
  reportNo: string
  reportVersion: string
  reportStatus: string
  materialName: string
  materialKind: string
  materialSize: string
  checksum: string
  archivedAt: string
  retentionTerm: string
  retentionYears: number | null
  dueDate: string
  batchNo: string
  owner: string
  note: string
  raw: EntryRow
}

export interface RenewalRecord {
  /** 续存受理编号。 */
  id: string
  /** 本次受理的材料键。 */
  materialKey: string
  archiveNo: string
  renewalNo: string
  reportNo: string
  reportVersion: string
  /** 清单或登记表面上的保留期限快照。 */
  retentionTerm: string
  /** 本次受理后写入归档簿的期限。 */
  acceptedTerm: string
  /** 受理时对应的旧到期日，用于判断同一档期是否已被另一班办理。 */
  cycleDueDate: string
  batchNo: string
  manifestId?: string
  manifestNo?: string
  source: '清单领取' | '登记归档' | '对账余项'
  operator: string
  status: '已受理' | '已驳回'
  createdAt: string
  acceptedDate: string
  requestId?: string
  note?: string
}

export interface ManifestItem {
  key: string
  archiveNo: string
  renewalNo: string
  reportNo: string
  reportVersion: string
  retentionTerm: string
  dueDate: string
  batchNo: string
  materialName: string
  materialKind: string
  archivedAt: string
  state: ItemState
  selected: boolean
  blockedReason?: string
  renewalRecordId?: string
  acceptedAt?: string
  /** 生成清单时的材料快照，后续报告状态或档案期限变化都不能改写它。 */
  snapshotAt: string
}

export interface RenewalManifest {
  id: string
  manifestNo: string
  title: string
  createdAt: string
  generatedAt: string
  downloadedAt?: string
  deliveredAt?: string
  status: ManifestStatus
  horizonDays: number
  selectionSignature: string
  items: ManifestItem[]
  draftSelection?: string[]
  draftOperator?: string
  draftUpdatedAt?: string
  reconciliationReturnedAt?: string
  reconciliationNote?: string
  lastMessage?: string
}

export interface RenewalState {
  version: 1
  manifestSeq: number
  recordSeq: number
  manifests: RenewalManifest[]
  records: RenewalRecord[]
}

export interface RenewalSubmission {
  archiveNo: string
  reportNo?: string
  reportVersion: string
  retentionTerm: string
  operator?: string
  manifestId?: string
  materialKey?: string
  requestId?: string
  note?: string
}

export interface RenewalResult {
  ok: boolean
  message: string
  record?: RenewalRecord
  manifest?: RenewalManifest
}

export function emptyRenewalState(): RenewalState {
  return { version: 1, manifestSeq: 0, recordSeq: 0, manifests: [], records: [] }
}

export function compactText(value: unknown): string {
  return String(value ?? '').trim()
}

/** 把 `10年`、`10 年`、`10` 归一为可比较的期限文本。 */
export function normalizeTerm(value: unknown): string {
  const text = compactText(value).replace(/\s+/g, '')
  if (!text) return ''
  const match = text.match(/^(\d+(?:\.\d+)?)年?$/)
  if (match) {
    const years = Number(match[1])
    return Number.isInteger(years) ? `${years}年` : `${years}年`
  }
  return text
}

export function parseTermYears(value: unknown): number | null {
  const text = compactText(value)
  const match = text.match(/(\d+(?:\.\d+)?)/)
  if (!match) return null
  const years = Number(match[1])
  return Number.isFinite(years) ? years : null
}

/** 支持 `2026-12-15`、`2026/12/15`、`2026年12月15日` 与 ISO 时间。 */
export function parseDateValue(value: unknown): Date | null {
  const text = compactText(value)
  if (!text) return null
  const chinese = text.match(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?/)
  if (chinese) {
    const date = new Date(Number(chinese[1]), Number(chinese[2]) - 1, Number(chinese[3]))
    return Number.isNaN(date.getTime()) ? null : date
  }
  const slash = text.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/)
  if (slash) {
    const date = new Date(Number(slash[1]), Number(slash[2]) - 1, Number(slash[3]))
    return Number.isNaN(date.getTime()) ? null : date
  }
  const date = new Date(text)
  return Number.isNaN(date.getTime()) ? null : date
}

export function formatDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function todayDate(now: Date = new Date()): string {
  return formatDate(now)
}

export function addYears(dateValue: string, years: number): string {
  const date = parseDateValue(dateValue) ?? new Date()
  const next = new Date(date)
  next.setFullYear(next.getFullYear() + Math.round(years))
  return formatDate(next)
}

export function materialKeyFromRow(row: EntryRow): string {
  return compactText(row['材料键']) || `archive-row-${Number(row.id) || 0}`
}

export function normalizeMaterial(row: EntryRow): ArchiveMaterial {
  const archivedAt = compactText(row['归档日期']) || todayDate()
  const retentionTerm = normalizeTerm(row['保留期限'] || row['保存年限'])
  const retentionYears = parseTermYears(retentionTerm)
  const explicitDue = parseDateValue(row['到期日期'])
  const dueDate = explicitDue
    ? formatDate(explicitDue)
    : retentionYears !== null
      ? addYears(archivedAt, retentionYears)
      : archivedAt

  const archiveNo = compactText(row['档案编号']) || `ARCH-${row.id}`
  const reportVersion = compactText(row['报告版本'] || row['生效版本'])
  return {
    key: materialKeyFromRow(row),
    rowId: Number(row.id) || 0,
    archiveNo,
    renewalNo: compactText(row['续存编号']) || `XC-${archiveNo}`,
    reportNo: compactText(row['报告编号'] || row['登记编号']),
    reportVersion,
    reportStatus: compactText(row['报告状态']),
    materialName: compactText(row['材料名称']) || `${archiveNo}-归档材料.pdf`,
    materialKind: compactText(row['材料类型']) || '检测报告归档材料',
    materialSize: compactText(row['材料大小']) || '未登记大小',
    checksum: compactText(row['校验码']) || `SHA256:${String(row.id).padStart(6, '0')}-archive`,
    archivedAt,
    retentionTerm: retentionTerm || compactText(row['保存年限']),
    retentionYears,
    dueDate,
    batchNo: compactText(row['到期批次']) || `DQ-${dueDate.slice(0, 7).replace('-', '')}`,
    owner: compactText(row['负责人']) || '档案经办人',
    note: compactText(row['附注']),
    raw: row,
  }
}

export function normalizeMaterials(rows: EntryRow[]): ArchiveMaterial[] {
  return rows
    .filter((row) => row && (compactText(row['档案编号']) || Number(row.id)))
    .map(normalizeMaterial)
}

export function findReportMatch(
  reportRows: EntryRow[],
  material: Pick<ArchiveMaterial, 'reportNo' | 'reportVersion'>,
): EntryRow | undefined {
  const sameNumber = reportRows.filter(
    (row) => compactText(row['报告编号']) === material.reportNo && material.reportNo,
  )
  if (sameNumber.length === 0) return undefined
  const exactVersion = sameNumber.find((row) => {
    const version = compactText(row['报告版本'] || row['生效版本'])
    return version && version === material.reportVersion
  })
  return exactVersion ?? sameNumber.sort((a, b) => Number(b.id) - Number(a.id))[0]
}

export function isDueWithinWindow(material: ArchiveMaterial, horizonDays = 45, now: Date = new Date()): boolean {
  const due = parseDateValue(material.dueDate)
  if (!due) return false
  const limit = new Date(now)
  limit.setDate(limit.getDate() + horizonDays)
  // 已经过期但尚未续存的材料也必须进入档期清单。
  return due.getTime() <= limit.getTime()
}

export function selectionSignature(items: Pick<ManifestItem, 'key'>[]): string {
  return items.map((item) => item.key).sort().join('|')
}

export function makeManifestNo(now: Date, seq: number): string {
  const ymd = formatDate(now).replace(/-/g, '')
  return `QX-${ymd}-${String(seq).padStart(3, '0')}`
}

export function makeRecordNo(now: Date, seq: number): string {
  const ymd = formatDate(now).replace(/-/g, '')
  return `XC-SL-${ymd}-${String(seq).padStart(4, '0')}`
}

export function snapshotItem(material: ArchiveMaterial, nowIso: string): ManifestItem {
  return {
    key: material.key,
    archiveNo: material.archiveNo,
    renewalNo: material.renewalNo,
    reportNo: material.reportNo,
    reportVersion: material.reportVersion,
    retentionTerm: material.retentionTerm,
    dueDate: material.dueDate,
    batchNo: material.batchNo,
    materialName: material.materialName,
    materialKind: material.materialKind,
    archivedAt: material.archivedAt,
    state: '待续存',
    selected: true,
    snapshotAt: nowIso,
  }
}

export function latestRecordForMaterial(
  records: RenewalRecord[],
  materialKey: string,
): RenewalRecord | undefined {
  return records
    .filter((record) => record.materialKey === materialKey && record.status === '已受理')
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0]
}

export function recordForManifestItem(
  manifest: RenewalManifest,
  item: ManifestItem,
  records: RenewalRecord[],
): RenewalRecord | undefined {
  if (item.renewalRecordId) {
    return records.find((record) => record.id === item.renewalRecordId)
  }
  return latestRecordForMaterial(records, item.key)
}

export function findMaterialBySubmission(
  materials: ArchiveMaterial[],
  input: RenewalSubmission,
): ArchiveMaterial | undefined {
  if (input.materialKey) {
    const byKey = materials.find((material) => material.key === input.materialKey)
    if (byKey) return byKey
  }
  const archiveNo = compactText(input.archiveNo)
  return materials.find((material) => material.archiveNo === archiveNo)
    ?? materials.find((material) => material.renewalNo === archiveNo)
}

export function validateRenewalSubmission(
  input: RenewalSubmission,
  material: ArchiveMaterial | undefined,
  report: EntryRow | undefined,
  latest: RenewalRecord | undefined,
): string | null {
  if (!compactText(input.archiveNo)) return '请填写档案编号'
  if (!compactText(input.reportVersion)) return '请填写报告版本（签发版本）'
  if (!compactText(input.retentionTerm)) return '请填写保留期限'
  if (!material) return `归档簿中找不到档案编号或续存编号「${compactText(input.archiveNo)}」`

  const inputVersion = compactText(input.reportVersion)
  if (material.reportVersion && inputVersion !== material.reportVersion) {
    return `报告版本不一致：清单/归档材料为 ${material.reportVersion}，提交为 ${inputVersion}`
  }

  const inputTerm = normalizeTerm(input.retentionTerm)
  const listTerm = normalizeTerm(material.retentionTerm)
  if (listTerm && inputTerm !== listTerm) {
    return `保留期限不一致：清单为 ${material.retentionTerm}，提交为 ${compactText(input.retentionTerm)}`
  }

  const reportStatus = compactText(report?.status)
  if (reportStatus === '已撤回' && !latest) {
    return `报告 ${material.reportNo} ${material.reportVersion} 已撤回；该未领取材料不能作为当前可提交报告办理续存，旧归档材料仍可在档案详情中查询。`
  }

  if (latest) {
    const source = latest.manifestNo ? `清单${latest.manifestNo}` : '登记归档'
    return `该档案同一档期已由${source}续存受理（受理号 ${latest.id}），不能按原档案期限重复办理；可在原清单中对账查看。`
  }

  return null
}

export function manifestCompletion(manifest: RenewalManifest): {
  accepted: number
  pending: number
  blocked: number
  total: number
} {
  const accepted = manifest.items.filter((item) => item.state === '已受理').length
  const blocked = manifest.items.filter((item) => item.state === '已撤回阻断' || item.blockedReason).length
  const pending = manifest.items.length - accepted - blocked
  return { accepted, pending, blocked, total: manifest.items.length }
}

export function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? '' : String(value)
  const safe = /^[=+@-]/.test(text) ? `'${text}` : text
  return `"${safe.replace(/"/g, '""')}"`
}

export function manifestToCsv(manifest: RenewalManifest, records: RenewalRecord[] = []): string {
  const header = [
    '清单编号',
    '清单状态',
    '档案编号',
    '续存编号',
    '报告编号',
    '报告版本',
    '保留期限',
    '到期日期',
    '到期批次',
    '归档材料',
    '材料类型',
    '归档日期',
    '可续存',
    '阻断原因',
    '最后续存受理号',
    '最后续存来源清单',
    '受理日期',
  ]
  const lines = [header.map(csvCell).join(',')]
  for (const item of manifest.items) {
    const record = recordForManifestItem(manifest, item, records)
    const blocked = item.state === '已撤回阻断' || Boolean(item.blockedReason)
    lines.push([
      manifest.manifestNo,
      manifest.status,
      item.archiveNo,
      item.renewalNo,
      item.reportNo,
      item.reportVersion,
      item.retentionTerm,
      item.dueDate,
      item.batchNo,
      item.materialName,
      item.materialKind,
      item.archivedAt,
      blocked ? '否' : item.state === '已受理' ? '已受理' : '是',
      item.blockedReason ?? '',
      record?.id ?? item.renewalRecordId ?? '',
      record?.manifestNo ?? '',
      record?.acceptedDate ?? item.acceptedAt ?? '',
    ].map(csvCell).join(','))
  }
  return `﻿${lines.join('\n')}`
}

export function materialToText(material: ArchiveMaterial, report?: EntryRow): string {
  const reportStatus = compactText(report?.status) || material.reportStatus || '已确认'
  return [
    '实验室分析记录归档材料（本地归档副本）',
    '================================',
    `档案编号：${material.archiveNo}`,
    `续存编号：${material.renewalNo}`,
    `报告编号：${material.reportNo || '—'}`,
    `签发版本：${material.reportVersion || '—'}`,
    `报告状态：${reportStatus}`,
    `归档日期：${material.archivedAt}`,
    `保留期限：${material.retentionTerm || '—'}`,
    `续存到期日：${material.dueDate}`,
    `到期批次：${material.batchNo}`,
    `材料名称：${material.materialName}`,
    `材料类型：${material.materialKind}`,
    `材料大小：${material.materialSize}`,
    `校验码：${material.checksum}`,
    `归档负责人：${material.owner}`,
    '',
    '材料正文：',
    `本件为 ${material.reportNo || '对应报告'} ${material.reportVersion || '当前版本'} 的真实归档签发材料，`,
    `已随 ${material.archiveNo} 入归档簿，文件名 ${material.materialName}。`,
    '归档材料与报告版本一一对应；报告撤回只改变对外签发状态，不删除已经完成归档的历史材料。',
    '续存受理时应以档案编号、签发版本和清单保留期限三项一致为准，并在归档簿留下受理记录。',
    material.note ? `\n归档附注：${material.note}` : '',
    '',
  ].join('\n')
}
