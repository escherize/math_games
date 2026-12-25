import { describe, expect, it } from 'vitest'
import { mulberry32 } from '../engine/rng'
import { formatBytes, formatLatencyMs, formatQps, gradeEstimate, makeNumericChoices, parseEstimate } from './format'

describe('napkin formatting & parsing', () => {
  it('formats latency across ns, µs, ms, and s', () => {
    expect(formatLatencyMs(0.0001)).toBe('100 ns')
    expect(formatLatencyMs(0.05)).toBe('50 µs')
    expect(formatLatencyMs(0.5)).toBe('0.5 ms')
    expect(formatLatencyMs(150)).toBe('150 ms')
    expect(formatLatencyMs(3000)).toBe('3 s')
  })

  it('formats bytes cleanly across SI orders', () => {
    expect(formatBytes(500)).toBe('500 B')
    expect(formatBytes(2000)).toBe('2 KB')
    expect(formatBytes(5e6)).toBe('5 MB')
    expect(formatBytes(365e9)).toBe('370 GB')
    expect(formatBytes(1.5e12)).toBe('1.5 TB')
  })

  it('formats QPS with compact units', () => {
    expect(formatQps(11.57)).toBe('~12 req/s')
    expect(formatQps(115.7)).toBe('~116 req/s')
    expect(formatQps(1200)).toBe('~1.2K req/s')
  })

  it('parses human napkin estimates with suffixes and units', () => {
    expect(parseEstimate('120', 'qps')).toBe(120)
    expect(parseEstimate('1.2k', 'qps')).toBe(1200)
    expect(parseEstimate('~12 req/s', 'qps')).toBe(12)
    expect(parseEstimate('100ns', 'ms')).toBeCloseTo(0.0001)
    expect(parseEstimate('100 µs', 'ms')).toBeCloseTo(0.1)
    expect(parseEstimate('3 s', 'ms')).toBe(3000)
    expect(parseEstimate('2.4 TB', 'bytes')).toBe(2.4e12)
    expect(parseEstimate('800 Mbps', 'mbps')).toBe(100)
    expect(parseEstimate('100 MB/s', 'mbps')).toBe(100)
    expect(parseEstimate('9.6%', 'percent')).toBe(9.6)
    expect(parseEstimate('1,000x', 'ratio')).toBe(1000)
    expect(parseEstimate('nonsense', 'qps')).toBeNull()
  })

  it('grades estimates within ±20% napkin tolerance', () => {
    // 10M / 86,400 = 115.74; using /100k shortcut gives 100 (-14%) -> accepted!
    const shortcut = gradeEstimate('100', 115.74, 'qps', 0.2)
    expect(shortcut.ok).toBe(true)
    expect(shortcut.errorPct).toBe(-14)

    const offByTen = gradeEstimate('12', 115.74, 'qps', 0.2)
    expect(offByTen.ok).toBe(false)
  })

  it('builds 4 unique choices with exactly one correct answer', () => {
    const choices = makeNumericChoices(mulberry32(42), 116, 'qps', [12, 1160, 350, 58], { approx: true })
    expect(choices).toHaveLength(4)
    expect(choices.filter((c) => c.correct)).toHaveLength(1)
    expect(new Set(choices.map((c) => c.label)).size).toBe(4)
  })
})
