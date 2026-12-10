import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { runAction } from '@/api/local-service'
import {
  confirmReportDelivery,
  generateRenewalManifest,
  getRenewalState,
  submitRenewal,
} from '@/api/archive-renewal-service'
import { saveRows } from '@/data/local-store'
import { resetRenewalState } from '@/data/renewal-store'
import { buildArchiveSeedRows, buildReportSeedRows } from '@/data/archive-scenario'
import {
  latestRecordForMaterial,
  manifestToCsv,
  normalizeMaterials,
} from '@/domain/archive-renewal'

const NOW = new Date('2026-12-10T09:00:00+08:00')

beforeEach(() => {
  vi.setSystemTime(NOW)
  window.localStorage.clear()
  resetRenewalState()
  saveRows('archive', buildArchiveSeedRows())
  saveRows('report', buildReportSeedRows())
})

afterEach(() => {
  vi.useRealTimers()
})

describe('归档真实材料种子与归一化', () => {
  it('固定提供 282 条档案，并保留 REP-1 双版本和同到期批锚点', () => {
    const rows = buildArchiveSeedRows()
    expect(rows).toHaveLength(282)

    const materials = normalizeMaterials(rows)
    const rep1V1 = materials.find((item) => item.key === 'archive-row-279')
    const rep1V2 = materials.find((item) => item.key === 'archive-row-280')
    const batchOne = materials.find((item) => item.key === 'archive-row-281')
    const batchTwo = materials.find((item) => item.key === 'archive-row-282')

    expect(rep1V1?.renewalNo).toBe('XC-REP1-V1')
    expect(rep1V1?.reportNo).toBe('REP-1')
    expect(rep1V1?.reportVersion).toBe('V1')
    expect(rep1V1?.archivedAt).toBe('2016-12-15')
    expect(rep1V1?.dueDate).toBe('2026-12-15')
    expect(rep1V2?.dueDate).toBe('2036-12-10')
    expect(batchOne?.batchNo).toBe('DQ-202612-BATCH01')
    expect(batchTwo?.dueDate).toBe('2026-12-20')
  })

  it('默认档期只包含当前 45 天窗口内的 27 项，不包含远期更正版本', () => {
    const manifest = generateRenewalManifest({ horizonDays: 45 })
    expect(manifest.items).toHaveLength(27)
    expect(manifest.items.some((item) => item.key === 'archive-row-280')).toBe(false)
    expect(manifest.items.some((item) => item.key === 'archive-row-279')).toBe(true)
    expect(manifest.items.every((item) => item.retentionTerm === '10年' || /^\d+年$/.test(item.retentionTerm))).toBe(true)
  })
})

describe('清单领取、跨班并发与对账追溯', () => {
  it('另一班凭第二张清单办理第一份后，原清单不能重复办理，却可以继续第二份', () => {
    const original = generateRenewalManifest({ horizonDays: 45 })
    const otherShift = generateRenewalManifest({ horizonDays: 45 })

    expect(original.manifestNo).not.toBe(otherShift.manifestNo)

    const first = submitRenewal({
      archiveNo: 'ARCH-BATCH-01',
      reportNo: 'REP-BATCH-01',
      reportVersion: 'V1',
      retentionTerm: '10年',
      manifestId: otherShift.id,
      operator: '另一班-值席',
    })
    expect(first.ok).toBe(true)
    expect(first.record?.manifestNo).toBe(otherShift.manifestNo)

    const duplicate = submitRenewal({
      archiveNo: 'XC-BATCH-01',
      reportVersion: 'V1',
      retentionTerm: '10年',
      manifestId: original.id,
      operator: '原领取席',
    })
    expect(duplicate.ok).toBe(false)
    expect(duplicate.message).toContain('已由清单')
    expect(duplicate.message).toContain(otherShift.manifestNo)
    expect(duplicate.message).toContain(first.record!.id)

    const second = submitRenewal({
      archiveNo: 'ARCH-BATCH-02',
      reportNo: 'REP-BATCH-02',
      reportVersion: 'V1',
      retentionTerm: '10年',
      manifestId: original.id,
      operator: '原领取席',
    })
    expect(second.ok).toBe(true)
    expect(second.record?.manifestNo).toBe(original.manifestNo)

    const state = getRenewalState()
    const originalRefreshed = state.manifests.find((item) => item.id === original.id)!
    const otherRefreshed = state.manifests.find((item) => item.id === otherShift.id)!

    const traceOne = latestRecordForMaterial(state.records, 'archive-row-281')
    const traceTwo = latestRecordForMaterial(state.records, 'archive-row-282')
    expect(traceOne?.manifestId).toBe(otherShift.id)
    expect(traceTwo?.manifestId).toBe(original.id)

    const csv = manifestToCsv(originalRefreshed, state.records)
    expect(csv).toContain(otherShift.manifestNo)
    expect(csv).toContain(first.record!.id)
    expect(csv).toContain(second.record!.id)
    expect(otherRefreshed.items.find((item) => item.key === 'archive-row-281')?.state).toBe('已受理')
    expect(originalRefreshed.items.find((item) => item.key === 'archive-row-282')?.state).toBe('已受理')
  })

  it('档案编号、报告版本或保留期限不一致时拒绝受理', () => {
    generateRenewalManifest({ horizonDays: 45 })
    const wrongVersion = submitRenewal({
      archiveNo: 'ARCH-BATCH-02',
      reportVersion: 'V2',
      retentionTerm: '10年',
    })
    expect(wrongVersion.ok).toBe(false)
    expect(wrongVersion.message).toContain('报告版本不一致')

    const wrongTerm = submitRenewal({
      archiveNo: 'ARCH-BATCH-02',
      reportVersion: 'V1',
      retentionTerm: '5年',
    })
    expect(wrongTerm.ok).toBe(false)
    expect(wrongTerm.message).toContain('保留期限不一致')

    const missing = submitRenewal({
      archiveNo: 'ARCH-NOT-EXIST',
      reportVersion: 'V1',
      retentionTerm: '10年',
    })
    expect(missing.ok).toBe(false)
    expect(missing.message).toContain('找不到档案编号')
  })

  it('撤回后未领取的 REP-1 V1 被阻断，旧归档材料仍可查询且不能交付', () => {
    const withdrawn = runAction('report', 4, '撤回记录')
    expect(withdrawn.ok).toBe(true)

    const blocked = submitRenewal({
      archiveNo: 'ARCH-REP1-V1',
      reportNo: 'REP-1',
      reportVersion: 'V1',
      retentionTerm: '10年',
    })
    expect(blocked.ok).toBe(false)
    expect(blocked.message).toContain('已撤回')
    expect(blocked.message).toContain('旧归档材料仍可在档案详情中查询')

    const delivery = confirmReportDelivery(4)
    expect(delivery.ok).toBe(false)
    expect(delivery.message).toContain('已撤回')
  })

  it('只有对应版本已有续存受理时才允许确认报告对外交付', () => {
    const before = confirmReportDelivery(7)
    expect(before.ok).toBe(false)
    expect(before.message).toContain('尚无已受理续存记录')

    const manifest = generateRenewalManifest({ horizonDays: 45 })
    const accepted = submitRenewal({
      archiveNo: 'ARCH-BATCH-02',
      reportVersion: 'V1',
      retentionTerm: '10年',
      manifestId: manifest.id,
    })
    expect(accepted.ok).toBe(true)

    const after = confirmReportDelivery(7)
    expect(after.ok).toBe(true)
    expect(after.message).toContain('REP-BATCH-02')
    expect(after.record?.id).toBe(accepted.record?.id)

    const state = getRenewalState()
    expect(state.records).toHaveLength(1)
  })
})
