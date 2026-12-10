import { emptyRenewalState, type RenewalState } from '@/domain/archive-renewal'

const RENEWAL_STORAGE_KEY = 'lab-analysis-desk:archive-renewal:v1'

function cloneState(state: RenewalState): RenewalState {
  return JSON.parse(JSON.stringify(state)) as RenewalState
}

export function readRenewalState(): RenewalState {
  const fallback = emptyRenewalState()
  if (typeof window === 'undefined' || !window.localStorage) {
    return fallback
  }
  const raw = window.localStorage.getItem(RENEWAL_STORAGE_KEY)
  if (!raw) {
    return fallback
  }
  try {
    const parsed = JSON.parse(raw) as Partial<RenewalState>
    return {
      ...fallback,
      ...parsed,
      version: 1,
      manifestSeq: Number(parsed.manifestSeq) || 0,
      recordSeq: Number(parsed.recordSeq) || 0,
      manifests: Array.isArray(parsed.manifests) ? parsed.manifests : [],
      records: Array.isArray(parsed.records) ? parsed.records : [],
    }
  } catch {
    return fallback
  }
}

export function writeRenewalState(state: RenewalState): void {
  if (typeof window === 'undefined' || !window.localStorage) return
  window.localStorage.setItem(RENEWAL_STORAGE_KEY, JSON.stringify(cloneState(state)))
}

export function resetRenewalState(): RenewalState {
  const state = emptyRenewalState()
  writeRenewalState(state)
  return state
}

export function renewalStorageKey(): string {
  return RENEWAL_STORAGE_KEY
}
