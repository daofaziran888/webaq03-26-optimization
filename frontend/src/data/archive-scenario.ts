import type { EntryRow } from './types'
import { addYears, formatDate } from '@/domain/archive-renewal'

/**
 * 归档发布页的标准档期数据：
 * - 固定 282 条档案，满足 390×844 移动端完整列表核对；
 * - 最后四条是 REP-1 双版本与同一到期批两份档案的业务锚点；
 * - 前 278 条由确定性规则生成，刷新和重置后保持一致。
 */
export const ARCHIVE_RECORD_COUNT = 282

export const REP1_V1_KEY = 'archive-row-279'
export const REP1_V2_KEY = 'archive-row-280'
export const BATCH_ONE_KEY = 'archive-row-281'
export const BATCH_TWO_KEY = 'archive-row-282'

function dateFromDueAndYears(due: string, years: number): string {
  return addYears(due, -years)
}

function pad(value: number, length = 4): string {
  return String(value).padStart(length, '0')
}

function genericArchiveRow(index: number): EntryRow {
  const archiveNo = `ARCH-${pad(index)}`
  const renewalNo = `XC-${pad(index)}`
  const years = [3, 5, 10, 10, 15][index % 5]
  // 前 24 条落在 2026-12 至 2027-01 的当前续存档期；其余分布在后续年度。
  let due: Date
  if (index <= 24) {
    due = new Date(2026, 11, 11 + ((index - 1) % 21))
  } else {
    // 其余档案的到期日分布在 2028 年以后，避免混入当前 45 天续存档期。
    const year = 2028 + (index % 8)
    due = new Date(year, index % 12, 1 + (index % 27))
  }
  const dueDate = formatDate(due)
  const archivedAt = dateFromDueAndYears(dueDate, years)
  const version = `V${1 + (index % 3)}`
  const batchMonth = dueDate.slice(0, 7).replace('-', '')
  const batchNo = `DQ-${batchMonth}-${pad((index % 12) + 1, 2)}`
  const reportNo = `REP-${pad(1000 + index)}`
  const owner = ['沈档', '林归', '周续', '陈室', '赵核'][index % 5]

  return {
    id: index,
    status: '已确认',
    pending: false,
    abnormal: false,
    档案编号: archiveNo,
    续存编号: renewalNo,
    归档日期: archivedAt,
    保存年限: `${years}年`,
    保留期限: `${years}年`,
    到期日期: dueDate,
    到期批次: batchNo,
    登记编号: `DA-${pad(index)}`,
    报告编号: reportNo,
    报告版本: version,
    生效版本: version,
    负责人: owner,
    材料名称: `${archiveNo}-${reportNo}-${version}-归档检测报告.pdf`,
    材料类型: '检测报告归档材料',
    材料大小: `${128 + (index * 37) % 900} KB`,
    校验码: `SHA256:arch${pad(index, 6)}${(index * 7919).toString(16).padStart(8, '0')}`,
    材料状态: '已归档',
    附注: `真实归档材料已入库；续存编号 ${renewalNo}，到期批 ${batchNo}。`,
  }
}

function specialRows(): EntryRow[] {
  return [
    {
      id: 279,
      status: '已确认',
      pending: false,
      abnormal: false,
      档案编号: 'ARCH-REP1-V1',
      续存编号: 'XC-REP1-V1',
      归档日期: '2016-12-15',
      保存年限: '10年',
      保留期限: '10年',
      到期日期: '2026-12-15',
      到期批次: 'DQ-202612-REP1',
      登记编号: 'REP-1/V1',
      报告编号: 'REP-1',
      报告版本: 'V1',
      生效版本: 'V1',
      负责人: '林归档',
      材料名称: 'REP-1_V1_检测报告_原签发归档件.pdf',
      材料类型: '检测报告（原签发版本）',
      材料大小: '1.8 MB',
      校验码: 'SHA256:rep1-v1-original-archive-20161215',
      材料状态: '已完成归档留存',
      附注: 'REP-1 原版本材料；报告撤回不删除已完成归档的历史材料。',
    },
    {
      id: 280,
      status: '已确认',
      pending: false,
      abnormal: false,
      档案编号: 'ARCH-REP1-V2',
      续存编号: 'XC-REP1-V2',
      归档日期: '2026-12-10',
      保存年限: '10年',
      保留期限: '10年',
      到期日期: '2036-12-10',
      到期批次: 'DQ-203612-REP1',
      登记编号: 'REP-1/V2',
      报告编号: 'REP-1',
      报告版本: 'V2',
      生效版本: 'V2',
      负责人: '林归档',
      材料名称: 'REP-1_V2_更正签发报告_归档件.pdf',
      材料类型: '检测报告（同编号更正版本）',
      材料大小: '2.1 MB',
      校验码: 'SHA256:rep1-v2-corrected-archive-20261210',
      材料状态: '更正签发材料已归档',
      附注: '同一报告编号的更正签发材料；按其实际受理期限进入后续续存，不改写 V1 旧期限。',
    },
    {
      id: 281,
      status: '已确认',
      pending: false,
      abnormal: false,
      档案编号: 'ARCH-BATCH-01',
      续存编号: 'XC-BATCH-01',
      归档日期: '2016-12-20',
      保存年限: '10年',
      保留期限: '10年',
      到期日期: '2026-12-20',
      到期批次: 'DQ-202612-BATCH01',
      登记编号: 'REP-BATCH-01/V1',
      报告编号: 'REP-BATCH-01',
      报告版本: 'V1',
      生效版本: 'V1',
      负责人: '周续',
      材料名称: 'BATCH01-A-REP-BATCH-01-V1.pdf',
      材料类型: '同到期批档案（第一份）',
      材料大小: '1.4 MB',
      校验码: 'SHA256:batch01-first-archive-20161220',
      材料状态: '已归档待续存',
      附注: '与 ARCH-BATCH-02 同属 DQ-202612-BATCH01 到期批。',
    },
    {
      id: 282,
      status: '已确认',
      pending: false,
      abnormal: false,
      档案编号: 'ARCH-BATCH-02',
      续存编号: 'XC-BATCH-02',
      归档日期: '2016-12-20',
      保存年限: '10年',
      保留期限: '10年',
      到期日期: '2026-12-20',
      到期批次: 'DQ-202612-BATCH01',
      登记编号: 'REP-BATCH-02/V1',
      报告编号: 'REP-BATCH-02',
      报告版本: 'V1',
      生效版本: 'V1',
      负责人: '周续',
      材料名称: 'BATCH01-B-REP-BATCH-02-V1.pdf',
      材料类型: '同到期批档案（第二份）',
      材料大小: '1.6 MB',
      校验码: 'SHA256:batch01-second-archive-20161220',
      材料状态: '已归档待续存',
      附注: '与 ARCH-BATCH-01 同属 DQ-202612-BATCH01 到期批；另一班可能先办理第一份。',
    },
  ]
}

export function buildArchiveSeedRows(): EntryRow[] {
  const rows: EntryRow[] = []
  for (let index = 1; index <= 278; index += 1) {
    rows.push(genericArchiveRow(index))
  }
  rows.push(...specialRows())
  return rows
}

/** 检测报告种子：保留原有三条样例，并加入 REP-1 双版本与同批报告锚点。 */
export function buildReportSeedRows(): EntryRow[] {
  return [
    {
      id: 1,
      status: '草稿',
      pending: true,
      abnormal: false,
      报告编号: 'REPO-0001',
      委托单位: '检测报告样例1',
      签发日期: '2026-09-01',
      登记编号: 'REPO-0001',
      负责人: '检测报告样例1',
      生效版本: '样例版本',
      报告版本: '样例版本',
      附注: '检测报告样例1',
    },
    {
      id: 2,
      status: '待确认',
      pending: true,
      abnormal: true,
      报告编号: 'REPO-0002',
      委托单位: '检测报告样例2',
      签发日期: '2026-09-02',
      登记编号: 'REPO-0002',
      负责人: '检测报告样例2',
      生效版本: '样例版本',
      报告版本: '样例版本',
      附注: '检测报告样例2',
    },
    {
      id: 3,
      status: '已确认',
      pending: false,
      abnormal: false,
      报告编号: 'REPO-0003',
      委托单位: '检测报告样例3',
      签发日期: '2026-09-03',
      登记编号: 'REPO-0003',
      负责人: '检测报告样例3',
      生效版本: 'V1',
      报告版本: 'V1',
      附注: '检测报告样例3',
    },
    {
      id: 4,
      status: '已确认',
      pending: false,
      abnormal: false,
      报告编号: 'REP-1',
      委托单位: '北岭环境检测委托方',
      签发日期: '2016-12-15',
      登记编号: 'REP-1/V1',
      负责人: '签发员-许知',
      生效版本: 'V1',
      报告版本: 'V1',
      交付状态: '未交付',
      附注: 'REP-1 原签发版本；可在检测报告页执行撤回记录，撤回后未领取材料不得作为当前报告提交。',
    },
    {
      id: 5,
      status: '已确认',
      pending: false,
      abnormal: false,
      报告编号: 'REP-1',
      委托单位: '北岭环境检测委托方',
      签发日期: '2026-12-10',
      登记编号: 'REP-1/V2',
      负责人: '签发员-许知',
      生效版本: 'V2',
      报告版本: 'V2',
      交付状态: '未交付',
      附注: 'REP-1 同编号更正报告；对应 ARCH-REP1-V2，按 2026-12-10 受理的 10 年期限进入后续档期。',
    },
    {
      id: 6,
      status: '已确认',
      pending: false,
      abnormal: false,
      报告编号: 'REP-BATCH-01',
      委托单位: '南岸批次委托方',
      签发日期: '2016-12-20',
      登记编号: 'REP-BATCH-01/V1',
      负责人: '签发员-许知',
      生效版本: 'V1',
      报告版本: 'V1',
      交付状态: '未交付',
      附注: 'DQ-202612-BATCH01 第一份报告。',
    },
    {
      id: 7,
      status: '已确认',
      pending: false,
      abnormal: false,
      报告编号: 'REP-BATCH-02',
      委托单位: '南岸批次委托方',
      签发日期: '2016-12-20',
      登记编号: 'REP-BATCH-02/V1',
      负责人: '签发员-许知',
      生效版本: 'V1',
      报告版本: 'V1',
      交付状态: '未交付',
      附注: 'DQ-202612-BATCH01 第二份报告。',
    },
  ]
}
