/**
 * Storage & Bandwidth napkin sizing:
 *   Bytes * daily writes = daily storage (1 KB * 1M/day = 1 GB/day)
 *   Daily storage * 365 * years = retention storage
 *   QPS * payload = MB/s (* 8 = Mbps / Gbps)
 *   20% hot working set = cache RAM sizing
 */
import type { Rng } from '../../engine/rng'
import { formatBandwidthMBs, formatBytes, formatCompact, formatCount, makeNumericChoices } from '../format'
import type { NapkinDrill, NapkinPuzzle } from '../types'

function pick<T>(rng: Rng, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)]
}

function genDailyStorage(rng: Rng): NapkinPuzzle {
  const item = pick(rng, [
    { noun: 'log lines', size: 500, label: '500 B' },
    { noun: 'JSON events', size: 1e3, label: '1 KB' },
    { noun: 'chat messages', size: 2e3, label: '2 KB' },
    { noun: 'URL records', size: 500, label: '500 B' },
    { noun: 'user profiles', size: 10e3, label: '10 KB' },
    { noun: 'thumbnails', size: 50e3, label: '50 KB' },
    { noun: 'photos', size: 500e3, label: '500 KB' },
    { noun: 'short clips', size: 5e6, label: '5 MB' },
  ])
  const count = pick(rng, [
    { label: '100K', value: 1e5 },
    { label: '1M', value: 1e6 },
    { label: '5M', value: 5e6 },
    { label: '10M', value: 1e7 },
    { label: '50M', value: 5e7 },
    { label: '100M', value: 1e8 },
  ])
  const bytes = item.size * count.value
  const exactStr = formatBytes(bytes)
  const candidates = [bytes * 10, bytes / 10, bytes * 1000, bytes / 1000, bytes * 2]
  return {
    key: `cap-daily-${item.size}-${count.value}`,
    fact: 'daily storage',
    question: `${count.label} ${item.noun}/day at ${item.label} each. How much raw storage per day?`,
    visual: {
      kind: 'equation',
      parts: [
        { label: 'Per day', value: count.label },
        { label: 'Item size', value: item.label, op: '×' },
        { label: 'Storage / day', value: '?', op: '=', unknown: true },
      ],
    },
    choices: makeNumericChoices(rng, bytes, 'bytes', candidates, { suffix: '/day' }),
    estimate: {
      exact: bytes,
      unit: 'bytes',
      placeholder: 'e.g. 20 GB or 1 TB',
      displayExact: `${exactStr}/day`,
    },
    breakdown: `${count.label} × ${item.label} = ${exactStr}/day. Anchor: 1 KB × 1M = 1 GB; 1 MB × 1M = 1 TB.`,
  }
}

function genRetention(rng: Rng): NapkinPuzzle {
  const dailyGB = pick(rng, [1, 2, 5, 10, 20, 50, 100, 500])
  const years = pick(rng, [1, 3, 5, 10])
  const totalBytes = dailyGB * 1e9 * 365 * years
  const exactStr = formatBytes(totalBytes)
  const candidates = [totalBytes * 10, totalBytes / 10, dailyGB * 1e9 * 30 * years, totalBytes * 2, totalBytes / 3]
  return {
    key: `cap-ret-${dailyGB}-${years}`,
    fact: 'multi-year retention',
    question: `Your service writes ${dailyGB} GB/day and retains data for ${years} ${years === 1 ? 'year' : 'years'}. Roughly how much total storage?`,
    visual: {
      kind: 'equation',
      parts: [
        { label: 'Daily', value: `${dailyGB} GB` },
        { label: 'Days / yr', value: '365', op: '×' },
        { label: 'Years', value: String(years), op: '×' },
        { label: 'Total', value: '?', op: '=', unknown: true },
      ],
    },
    choices: makeNumericChoices(rng, totalBytes, 'bytes', candidates, { approx: true }),
    estimate: {
      exact: totalBytes,
      unit: 'bytes',
      placeholder: 'e.g. 36 TB or 1.8 PB',
      displayExact: `~${exactStr}`,
    },
    breakdown: `${dailyGB} GB × 365 × ${years} ≈ ${exactStr}. Shortcut: 1 GB/day × 3 yrs ≈ 1 TB (365 × 3 ≈ 1,095).`,
  }
}

function genBandwidth(rng: Rng): NapkinPuzzle {
  const qps = pick(rng, [100, 500, 1000, 2000, 5000, 10000, 20000])
  const kb = pick(rng, [2, 5, 10, 20, 50, 100, 500])
  const mbs = (qps * kb) / 1000
  const exactStr = formatBandwidthMBs(mbs)
  const gbps = (mbs * 8) / 1000
  const candidates = [mbs * 10, mbs / 10, mbs * 8, mbs / 8, mbs * 2]
  return {
    key: `cap-bw-${qps}-${kb}`,
    fact: 'bandwidth MB/s',
    question: `${formatCompact(qps)} req/s, each returning a ${kb} KB payload. What is the outbound bandwidth in bytes/sec?`,
    visual: {
      kind: 'equation',
      parts: [
        { label: 'QPS', value: `${formatCompact(qps)}/s` },
        { label: 'Payload', value: `${kb} KB`, op: '×' },
        { label: 'Bandwidth', value: '?', op: '=', unknown: true },
      ],
    },
    choices: makeNumericChoices(rng, mbs, 'mbps', candidates),
    estimate: {
      exact: mbs,
      unit: 'mbps',
      placeholder: 'e.g. 100 MB/s or 800 Mbps',
      displayExact: exactStr,
    },
    breakdown: `${formatCompact(qps)}/s × ${kb} KB = ${exactStr} (≈ ${gbps >= 1 ? `${gbps.toFixed(1)} Gbps` : `${Math.round(mbs * 8)} Mbps`} on the wire, ×8 bits/byte).`,
  }
}

function genCacheSizing(rng: Rng): NapkinPuzzle {
  const dailyReadsGB = pick(rng, [100, 200, 500, 1000, 2000, 5000])
  const askBoxes = rng() < 0.45
  const hotBytes = dailyReadsGB * 0.2 * 1e9
  const hotGB = dailyReadsGB * 0.2

  if (!askBoxes) {
    const exactStr = formatBytes(hotBytes)
    const candidates = [hotBytes * 5, hotBytes * 10, hotBytes / 10, hotBytes * 2, hotBytes / 2]
    return {
      key: `cap-cache-ram-${dailyReadsGB}`,
      fact: '80/20 cache RAM',
      question: `Daily unique read traffic touches ${formatBytes(dailyReadsGB * 1e9)}. Using the 80/20 rule (cache 20%), how much cache RAM do you need?`,
      visual: {
        kind: 'equation',
        parts: [
          { label: 'Daily reads', value: formatBytes(dailyReadsGB * 1e9) },
          { label: 'Hot set', value: '20%', op: '×' },
          { label: 'Cache RAM', value: '?', op: '=', unknown: true },
        ],
      },
      choices: makeNumericChoices(rng, hotBytes, 'bytes', candidates),
      estimate: {
        exact: hotBytes,
        unit: 'bytes',
        placeholder: 'e.g. 200 GB',
        displayExact: exactStr,
      },
      breakdown: `20% of ${formatBytes(dailyReadsGB * 1e9)} = ${exactStr} of hot working-set RAM.`,
    }
  }

  const boxGB = pick(rng, [64, 128])
  const boxes = Math.max(1, Math.ceil(hotGB / boxGB))
  const exactStr = `${formatCount(boxes)} ${boxes === 1 ? 'machine' : 'machines'}`
  const candidates = [boxes * 2, Math.max(1, Math.round(boxes / 2)), boxes * 5, boxes * 10, boxes + 3]
  return {
    key: `cap-cache-boxes-${dailyReadsGB}-${boxGB}`,
    fact: 'cache fleet count',
    question: `Your hot working set is ${formatBytes(hotBytes)} (20% of ${formatBytes(dailyReadsGB * 1e9)}). Each cache server holds ${boxGB} GB usable RAM. How many machines (minimum)?`,
    visual: {
      kind: 'equation',
      parts: [
        { label: 'Hot RAM', value: formatBytes(hotBytes) },
        { label: 'Per server', value: `${boxGB} GB`, op: '÷' },
        { label: 'Machines', value: '?', op: '=', unknown: true },
      ],
    },
    choices: makeNumericChoices(rng, boxes, 'count', candidates, {
      formatter: (v) => {
        const n = Math.max(1, Math.round(v))
        return `${n} ${n === 1 ? 'machine' : 'machines'}`
      },
    }),
    estimate: {
      exact: boxes,
      unit: 'count',
      tolerance: 0.2,
      placeholder: 'e.g. 4',
      displayExact: exactStr,
    },
    breakdown: `${formatBytes(hotBytes)} ÷ ${boxGB} GB ≈ ${(hotGB / boxGB).toFixed(1)} → at least ${exactStr} (add headroom/replicas in prod).`,
  }
}

export const capacityDrill: NapkinDrill = {
  id: 'capacity',
  title: 'Storage & Bandwidth',
  tagline: 'Bytes × traffic × time. Size disks, caches, and network pipes on a napkin.',
  levels: [
    { id: 'cap-daily', name: 'Daily Storage', summary: 'Multiply daily volume by item size (1 KB × 1M = 1 GB).' },
    { id: 'cap-retention', name: 'Multi-Year Retention', summary: 'Project daily writes across 1–10 years (1 GB/day × 3 yr ≈ 1 TB).' },
    { id: 'cap-bandwidth', name: 'Bandwidth (MB/s)', summary: 'Turn QPS × payload size into outbound MB/s and Gbps.' },
    { id: 'cap-cache', name: 'Cache Sizing (80/20)', summary: 'Size a 20% hot working set and count RAM cache machines.' },
  ],
  generate(rng, levelId) {
    switch (levelId) {
      case 'cap-daily':
        return genDailyStorage(rng)
      case 'cap-retention':
        return genRetention(rng)
      case 'cap-bandwidth':
        return genBandwidth(rng)
      default:
        return genCacheSizing(rng)
    }
  },
}
