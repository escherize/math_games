/**
 * Napkin number formatting, distractor generation, and forgiving human input
 * parsing for back-of-the-envelope system design math.
 *
 * Canonical base units per UnitKind:
 *   count   -> plain number (e.g. 50)
 *   qps     -> requests per second (e.g. 116)
 *   ms      -> milliseconds (e.g. 150, 0.0001 for 100 ns, 3000 for 3 s)
 *   bytes   -> bytes using decimal SI (1 KB = 1e3, 1 MB = 1e6, 1 GB = 1e9, 1 TB = 1e12, 1 PB = 1e15)
 *   mbps    -> megabytes per second (MB/s)
 *   percent -> percentage points (e.g. 9.6 means 9.6%)
 *   ratio   -> dimensionless multiplier (e.g. 1000 means 1,000×)
 */
import { shuffle, type Rng } from '../engine/rng'
import type { ChoiceOption, UnitKind } from './types'

/** Round to a clean human-readable number with `sig` significant figures. */
export function roundSig(n: number, sig = 2): number {
  if (n === 0 || !Number.isFinite(n)) return 0
  const mag = Math.floor(Math.log10(Math.abs(n)))
  const scale = 10 ** (sig - 1 - mag)
  return Math.round(n * scale) / scale
}

function trimNum(n: number, maxDecimals = 2): string {
  if (!Number.isFinite(n)) return '0'
  if (Math.abs(n) >= 100) return Math.round(n).toLocaleString('en-US')
  const fixed = Number(n.toFixed(maxDecimals))
  return fixed.toLocaleString('en-US', { maximumFractionDigits: maxDecimals })
}

export function formatCompact(n: number, sig = 2): string {
  const abs = Math.abs(n)
  if (abs >= 1e9) return `${trimNum(roundSig(n / 1e9, sig), 2)}B`
  if (abs >= 1e6) return `${trimNum(roundSig(n / 1e6, sig), 2)}M`
  if (abs >= 1e4) return `${trimNum(roundSig(n / 1e3, sig), 2)}K`
  if (abs >= 1e3) return `${trimNum(roundSig(n / 1e3, sig), 2)}K`
  if (abs >= 10) return trimNum(Math.round(n), 0)
  if (abs >= 1) return trimNum(roundSig(n, sig), 1)
  return trimNum(roundSig(n, sig), 2)
}

export function formatQps(qps: number, approx = true): string {
  const prefix = approx ? '~' : ''
  return `${prefix}${formatCompact(qps, 2)} req/s`
}

export function formatLatencyMs(ms: number): string {
  if (ms < 0.001) return `${trimNum(roundSig(ms * 1e6, 2), 1)} ns`
  if (ms < 1) {
    if (ms >= 0.1) return `${trimNum(roundSig(ms, 2), 2)} ms`
    return `${trimNum(roundSig(ms * 1e3, 2), 1)} µs`
  }
  if (ms >= 1000) return `${trimNum(roundSig(ms / 1000, 2), 2)} s`
  return `${trimNum(roundSig(ms, 2), 1)} ms`
}

export function formatBytes(bytes: number): string {
  const units: Array<[number, string]> = [
    [1e15, 'PB'],
    [1e12, 'TB'],
    [1e9, 'GB'],
    [1e6, 'MB'],
    [1e3, 'KB'],
  ]
  for (const [scale, suffix] of units) {
    if (bytes >= scale * 0.999) return `${trimNum(roundSig(bytes / scale, 2), 2)} ${suffix}`
  }
  return `${trimNum(roundSig(bytes, 2), 0)} B`
}

export function formatBandwidthMBs(mbs: number): string {
  if (mbs >= 1000) return `${trimNum(roundSig(mbs / 1000, 2), 2)} GB/s`
  if (mbs < 1) return `${trimNum(roundSig(mbs * 1000, 2), 1)} KB/s`
  return `${trimNum(roundSig(mbs, 2), 1)} MB/s`
}

export function formatPercent(pct: number): string {
  if (pct >= 10) return `${trimNum(Math.round(pct), 0)}%`
  if (pct >= 1) return `${trimNum(roundSig(pct, 2), 1)}%`
  return `${trimNum(roundSig(pct, 2), 2)}%`
}

export function formatRatio(r: number): string {
  if (r >= 1e6) return `${trimNum(roundSig(r / 1e6, 2), 1)}M×`
  if (r >= 1e3) return `${trimNum(roundSig(r / 1e3, 2), 1)}K×`
  return `${trimNum(roundSig(r, 2), 1)}×`
}

export function formatCount(n: number): string {
  if (n >= 1000) return formatCompact(n, 2)
  if (n >= 10) return String(Math.round(n))
  return trimNum(roundSig(n, 2), 1)
}

export function formatUnit(value: number, unit: UnitKind, approx = false): string {
  switch (unit) {
    case 'qps':
      return formatQps(value, approx)
    case 'ms':
      return formatLatencyMs(value)
    case 'bytes':
      return formatBytes(value)
    case 'mbps':
      return formatBandwidthMBs(value)
    case 'percent':
      return `${approx ? '~' : ''}${formatPercent(value)}`
    case 'ratio':
      return formatRatio(value)
    case 'count':
      return formatCount(value)
  }
}

/**
 * Build 4 distinct, realistic choice options around `correctValue` using
 * candidate distractor multipliers (e.g. off by 10x, /10, x2, /2, x3).
 */
export function makeNumericChoices(
  rng: Rng,
  correctValue: number,
  unit: UnitKind,
  candidateValues: number[],
  opts: { approx?: boolean; formatter?: (v: number) => string; suffix?: string } = {},
): ChoiceOption[] {
  const fmt = opts.formatter ?? ((v: number) => `${formatUnit(v, unit, opts.approx ?? false)}${opts.suffix ?? ''}`)
  const correctLabel = fmt(correctValue)
  const seenLabels = new Set<string>([correctLabel])
  const distractors: string[] = []

  for (const val of shuffle(rng, candidateValues)) {
    if (distractors.length >= 3) break
    if (!Number.isFinite(val) || val <= 0) continue
    // Keep distractors meaningfully separated from the answer (>22% away).
    if (Math.abs(val - correctValue) / Math.max(correctValue, 1e-9) < 0.22) continue
    const label = fmt(val)
    if (seenLabels.has(label)) continue
    seenLabels.add(label)
    distractors.push(label)
  }

  // Fallback multipliers if candidates collapsed on formatting.
  for (const mult of [10, 0.1, 2, 0.5, 5, 0.2, 3, 0.33, 100, 0.01]) {
    if (distractors.length >= 3) break
    const val = correctValue * mult
    if (val <= 0) continue
    const label = fmt(val)
    if (seenLabels.has(label)) continue
    seenLabels.add(label)
    distractors.push(label)
  }

  const all: ChoiceOption[] = [
    { id: 'c0', label: correctLabel, correct: true },
    ...distractors.slice(0, 3).map((label, i) => ({ id: `d${i}`, label, correct: false })),
  ]
  return shuffle(rng, all)
}

/**
 * Parse a human-typed napkin estimate (e.g. "120", "1.2k", "150ms", "0.15 s",
 * "2.5 TB", "800 Mbps", "100 MB/s", "9.6%", "1000x") into the canonical base
 * unit for `unit`. Returns null if unparseable.
 */
export function parseEstimate(raw: string, unit: UnitKind): number | null {
  const cleaned = raw.trim().replace(/,/g, '').replace(/^~/, '').trim()
  if (!cleaned) return null
  const m = cleaned.match(/^([+-]?\d*\.?\d+(?:e[+-]?\d+)?)\s*(.*)$/i)
  if (!m) return null
  const num = Number(m[1])
  if (!Number.isFinite(num) || num < 0) return null
  const u = m[2].trim().toLowerCase().replace(/\s+/g, '')

  if (unit === 'ms') {
    if (u === '' || u === 'ms' || u === 'msec' || u === 'millis') return num
    if (u === 's' || u === 'sec' || u === 'secs' || u === 'seconds') return num * 1000
    if (u === 'us' || u === 'µs' || u === 'μs' || u === 'usec') return num / 1000
    if (u === 'ns' || u === 'nsec') return num / 1e6
    return null
  }

  if (unit === 'bytes') {
    if (u === '' || u === 'b' || u === 'bytes') return num
    if (u === 'k' || u === 'kb') return num * 1e3
    if (u === 'm' || u === 'mb') return num * 1e6
    if (u === 'g' || u === 'gb') return num * 1e9
    if (u === 't' || u === 'tb') return num * 1e12
    if (u === 'p' || u === 'pb') return num * 1e15
    return null
  }

  if (unit === 'mbps') {
    // Canonical unit is MB/s; also accept Mbps/Gbps (bits/s -> divide by 8).
    if (u === '' || u === 'mb/s' || u === 'mbs' || u === 'mbps_bytes') return num
    if (u === 'kb/s' || u === 'kbs') return num / 1000
    if (u === 'gb/s' || u === 'gbs') return num * 1000
    if (u === 'tb/s' || u === 'tbs') return num * 1e6
    if (u === 'mbps' || u === 'mbits/s') return num / 8
    if (u === 'gbps' || u === 'gbits/s') return (num * 1000) / 8
    return null
  }

  if (unit === 'percent') {
    if (u === '' || u === '%' || u === 'pct') return num
    return null
  }

  // count, qps, ratio: support K / M / B / T suffixes and trailing /s, req/s, qps, x, ×
  const stripped = u.replace(/(req\/s|rps|qps|\/s|\/sec|x|×)$/i, '')
  if (stripped === '') return num
  if (stripped === 'k') return num * 1e3
  if (stripped === 'm') return num * 1e6
  if (stripped === 'b' || stripped === 'g') return num * 1e9
  if (stripped === 't') return num * 1e12
  return null
}

export interface GradeResult {
  ok: boolean
  parsed: number | null
  errorPct: number | null
}

/** Grade a typed estimate against `exact` within `tolerance` (e.g. 0.2 = ±20%). */
export function gradeEstimate(raw: string, exact: number, unit: UnitKind, tolerance = 0.2): GradeResult {
  const parsed = parseEstimate(raw, unit)
  if (parsed === null) return { ok: false, parsed: null, errorPct: null }
  if (exact === 0) return { ok: parsed === 0, parsed, errorPct: parsed === 0 ? 0 : 100 }
  const rel = (parsed - exact) / exact
  return {
    ok: Math.abs(rel) <= tolerance + 1e-9,
    parsed,
    errorPct: Math.round(rel * 100),
  }
}
