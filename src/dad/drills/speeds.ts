/**
 * Rough speeds every engineer knows:
 *   Memory 100 ns · SSD 100 µs · Same data center 0.5 ms · Across an ocean and back 150 ms
 * Plus classic anchors (L1 cache 1 ns, HDD seek 10 ms).
 */
import { shuffle, type Rng } from '../../engine/rng'
import { formatLatencyMs, formatRatio, makeNumericChoices } from '../format'
import type { ChoiceOption, NapkinDrill, NapkinPuzzle } from '../types'

function pick<T>(rng: Rng, items: readonly T[]): T {
  return items[Math.floor(rng() * items.length)]
}

interface SpeedAnchor {
  id: string
  name: string
  ms: number
  label: string
  logPos: number // 0 = 1 ns, 1 = 1 s (9 decades)
  note: string
}

const ANCHORS: SpeedAnchor[] = [
  { id: 'l1', name: 'L1 cache reference', ms: 1e-6, label: '1 ns', logPos: 0.04, note: 'CPU register / L1 is ~1 ns.' },
  { id: 'ram', name: 'Main memory (RAM) lookup', ms: 1e-4, label: '100 ns', logPos: 0.22, note: 'RAM is ~100 ns (100× slower than L1).' },
  { id: 'ssd', name: 'SSD random read', ms: 0.1, label: '100 µs', logPos: 0.52, note: 'SSD random read is ~100 µs (0.1 ms).' },
  { id: 'dc', name: 'Round trip inside same data center', ms: 0.5, label: '0.5 ms', logPos: 0.62, note: 'Same-DC network RTT is ~0.5 ms.' },
  { id: 'hdd', name: 'Spinning disk (HDD) seek', ms: 10, label: '10 ms', logPos: 0.76, note: 'Mechanical disk seek is ~10 ms.' },
  { id: 'ocean', name: 'Across an ocean and back (RTT)', ms: 150, label: '150 ms', logPos: 0.92, note: 'Speed of light in fiber across an ocean & back is ~150 ms.' },
]

function genAnchor(rng: Rng): NapkinPuzzle {
  const item = pick(rng, ANCHORS)
  const candidates = [item.ms * 100, item.ms / 100, item.ms * 10, item.ms / 10, item.ms * 1000, item.ms / 1000]
  return {
    key: `speed-anchor-${item.id}`,
    fact: `speed: ${item.id}`,
    question: `Roughly how long does a ${item.name.toLowerCase()} take?`,
    visual: {
      kind: 'ladder',
      items: ANCHORS.map((a) => ({
        label: a.id === item.id ? a.name : a.id.toUpperCase(),
        value: a.id === item.id ? '?' : a.label,
        logPos: a.logPos,
        highlight: a.id === item.id,
      })),
    },
    choices: makeNumericChoices(rng, item.ms, 'ms', candidates),
    estimate: {
      exact: item.ms,
      unit: 'ms',
      tolerance: 0.35,
      placeholder: 'e.g. 100ns, 100us, 0.5ms, 150ms',
      displayExact: item.label,
    },
    breakdown: `${item.name}: ~${item.label}. ${item.note}`,
  }
}

const RATIO_PAIRS: Array<{ fast: SpeedAnchor; slow: SpeedAnchor }> = [
  { fast: ANCHORS[1], slow: ANCHORS[2] }, // RAM -> SSD (1,000x)
  { fast: ANCHORS[2], slow: ANCHORS[3] }, // SSD -> DC (5x)
  { fast: ANCHORS[3], slow: ANCHORS[5] }, // DC -> Ocean (300x)
  { fast: ANCHORS[2], slow: ANCHORS[4] }, // SSD -> HDD (100x)
  { fast: ANCHORS[2], slow: ANCHORS[5] }, // SSD -> Ocean (1,500x)
  { fast: ANCHORS[1], slow: ANCHORS[3] }, // RAM -> DC (5,000x)
  { fast: ANCHORS[0], slow: ANCHORS[1] }, // L1 -> RAM (100x)
  { fast: ANCHORS[4], slow: ANCHORS[5] }, // HDD -> Ocean (15x)
]

function genRatio(rng: Rng): NapkinPuzzle {
  const { fast, slow } = pick(rng, RATIO_PAIRS)
  const ratio = slow.ms / fast.ms
  const exactStr = formatRatio(ratio)
  const candidates = [ratio * 10, ratio / 10, ratio * 100, ratio / 100, ratio * 2, ratio / 2]
  return {
    key: `speed-ratio-${fast.id}-${slow.id}`,
    fact: `ratio: ${slow.id}/${fast.id}`,
    question: `Roughly how many times slower is ${slow.name.toLowerCase()} (${slow.label}) than ${fast.name.toLowerCase()} (${fast.label})?`,
    visual: {
      kind: 'ladder',
      items: [
        { label: fast.name, value: fast.label, logPos: fast.logPos, highlight: true },
        { label: slow.name, value: slow.label, logPos: slow.logPos, highlight: true },
      ],
    },
    choices: makeNumericChoices(rng, ratio, 'ratio', candidates),
    estimate: {
      exact: ratio,
      unit: 'ratio',
      tolerance: 0.25,
      placeholder: 'e.g. 1000x or 300',
      displayExact: exactStr,
    },
    breakdown: `${slow.label} ÷ ${fast.label} = ${exactStr}. (1 s = 1,000 ms = 1,000,000 µs = 1,000,000,000 ns.)`,
  }
}

function genBudget(rng: Rng): NapkinPuzzle {
  const scenario = pick(rng, [
    {
      id: 'dc-ssd',
      steps: [
        { name: '4 same-DC RPCs', ms: 4 * 0.5 },
        { name: '5 SSD reads', ms: 5 * 0.1 },
        { name: '1,000 RAM lookups', ms: 1000 * 1e-4 },
      ],
      note: '4×0.5 ms (2 ms) + 5×0.1 ms (0.5 ms) + 1,000×100 ns (0.1 ms) ≈ 2.6 ms.',
    },
    {
      id: 'ocean-dc',
      steps: [
        { name: '1 ocean round trip', ms: 150 },
        { name: '6 same-DC RPCs', ms: 6 * 0.5 },
        { name: '10 SSD reads', ms: 10 * 0.1 },
      ],
      note: '150 ms + 3 ms + 1 ms ≈ 154 ms — the ocean hop is ~97% of the total.',
    },
    {
      id: 'ssd-heavy',
      steps: [
        { name: '20 sequential SSD reads', ms: 20 * 0.1 },
        { name: '2 same-DC RPCs', ms: 2 * 0.5 },
        { name: '500 RAM lookups', ms: 500 * 1e-4 },
      ],
      note: '20×0.1 ms (2 ms) + 2×0.5 ms (1 ms) + 0.05 ms ≈ 3 ms.',
    },
    {
      id: 'hdd-vs-ram',
      steps: [
        { name: '2 spinning-disk seeks', ms: 2 * 10 },
        { name: '4 same-DC RPCs', ms: 4 * 0.5 },
        { name: '10,000 RAM lookups', ms: 10000 * 1e-4 },
      ],
      note: '2×10 ms (20 ms) + 2 ms + 1 ms = 23 ms — disk seeks dominate.',
    },
    {
      id: 'chatty-dc',
      steps: [
        { name: '20 sequential same-DC RPCs', ms: 20 * 0.5 },
        { name: '10 SSD reads', ms: 10 * 0.1 },
        { name: '2,000 RAM lookups', ms: 2000 * 1e-4 },
      ],
      note: '20×0.5 ms (10 ms) + 1 ms + 0.2 ms ≈ 11 ms. Chatty sequential RPCs add up fast.',
    },
    {
      id: 'double-ocean',
      steps: [
        { name: '2 sequential ocean RTTs (TCP + TLS)', ms: 300 },
        { name: '8 same-DC RPCs', ms: 8 * 0.5 },
        { name: '20 SSD reads', ms: 20 * 0.1 },
      ],
      note: '300 ms + 4 ms + 2 ms ≈ 306 ms. Every extra cross-ocean round trip costs another 150 ms.',
    },
  ])
  const totalMs = scenario.steps.reduce((s, x) => s + x.ms, 0)
  const exactStr = `~${formatLatencyMs(totalMs)}`
  const candidates = [totalMs * 10, totalMs / 10, totalMs * 3, totalMs / 3, totalMs * 0.5]
  return {
    key: `speed-budget-${scenario.id}`,
    fact: 'latency budget sum',
    question: `A sequential request path runs these steps back-to-back. Roughly what is total latency?`,
    givens: scenario.steps.map((s, i) => ({ label: `Step ${i + 1}`, value: s.name })),
    choices: makeNumericChoices(rng, totalMs, 'ms', candidates, { approx: true }),
    estimate: {
      exact: totalMs,
      unit: 'ms',
      tolerance: 0.25,
      placeholder: 'e.g. 155ms or 3ms',
      displayExact: exactStr,
    },
    breakdown: scenario.note,
  }
}

function genBottleneck(rng: Rng): NapkinPuzzle {
  const cases: Array<{
    id: string
    prompt: string
    options: Array<{ label: string; ms: number }>
  }> = [
    {
      id: 'b-ocean',
      prompt: 'Which step dominates latency in this request trace?',
      options: [
        { label: '1 cross-ocean round trip (150 ms)', ms: 150 },
        { label: '10 same-DC RPCs (5 ms)', ms: 5 },
        { label: '20 SSD random reads (2 ms)', ms: 2 },
        { label: '10,000 RAM lookups (1 ms)', ms: 1 },
      ],
    },
    {
      id: 'b-hdd',
      prompt: 'Which step takes the most time in this trace?',
      options: [
        { label: '3 spinning-disk seeks (30 ms)', ms: 30 },
        { label: '6 same-DC RPCs (3 ms)', ms: 3 },
        { label: '15 SSD reads (1.5 ms)', ms: 1.5 },
        { label: '5,000 RAM lookups (0.5 ms)', ms: 0.5 },
      ],
    },
    {
      id: 'b-chatty',
      prompt: 'You want to cut latency in half. Which step should you optimize first?',
      options: [
        { label: '30 sequential same-DC calls', ms: 15 },
        { label: '10 SSD random reads', ms: 1 },
        { label: '5,000 RAM lookups', ms: 0.5 },
        { label: '100,000 L1 cache hits', ms: 0.1 },
      ],
    },
    {
      id: 'b-ssd',
      prompt: 'All calls stay inside one box. Which step dominates?',
      options: [
        { label: '50 sequential SSD reads', ms: 5 },
        { label: '5,000 RAM lookups', ms: 0.5 },
        { label: '200 mutex locks', ms: 0.005 },
        { label: '50,000 L1 cache hits', ms: 0.05 },
      ],
    },
    {
      id: 'b-ram-loop',
      prompt: 'An in-memory service has no disk or network calls. Which step dominates?',
      options: [
        { label: '100,000 random RAM lookups', ms: 10 },
        { label: '500,000 L1 cache hits', ms: 0.5 },
        { label: '10,000 mutex locks', ms: 0.25 },
        { label: '1 same-DC ping', ms: 0.5 },
      ],
    },
  ]
  const c = pick(rng, cases)
  const sorted = [...c.options].sort((a, b) => b.ms - a.ms)
  const winner = sorted[0]
  const total = c.options.reduce((s, x) => s + x.ms, 0)
  const pct = Math.round((winner.ms / total) * 100)
  const choices: ChoiceOption[] = shuffle(
    rng,
    c.options.map((o, i) => ({
      id: `opt-${i}`,
      label: o.label.replace(/\s*\([^)]+\)$/, ''),
      correct: o === winner,
    })),
  )
  return {
    key: `speed-bottleneck-${c.id}`,
    fact: 'bottleneck hunt',
    question: c.prompt,
    visual: {
      kind: 'bars',
      caption: 'Each step costs orders of magnitude differently — spot the dominant term',
      rows: c.options.map((o) => ({
        label: o.label.replace(/\s*\([^)]+\)$/, ''),
        valueLabel: '?',
        ratio: 0.55,
        tone: 'muted' as const,
      })),
    },
    choices,
    breakdown: `${winner.label.replace(/\s*\([^)]+\)$/, '')} takes ${formatLatencyMs(winner.ms)} — about ${pct}% of the ~${formatLatencyMs(total)} total.`,
  }
}

export const speedsDrill: NapkinDrill = {
  id: 'speeds',
  title: 'Rough Speeds',
  tagline: 'RAM 100 ns, SSD 100 µs, same DC 0.5 ms, ocean 150 ms. Know the orders of magnitude.',
  levels: [
    { id: 'speed-anchors', name: 'Anchor Numbers', summary: 'Recall the core hardware and network latencies cold.' },
    { id: 'speed-ratios', name: 'Orders of Magnitude', summary: 'Compare speeds: how many RAM reads fit in one SSD read?' },
    { id: 'speed-budgets', name: 'Request Budgets', summary: 'Sum a realistic multi-hop path and ignore negligible terms.' },
    { id: 'speed-bottleneck', name: 'Bottleneck Hunt', summary: 'Spot which step actually owns 90%+ of a request trace.' },
  ],
  generate(rng, levelId) {
    switch (levelId) {
      case 'speed-anchors':
        return genAnchor(rng)
      case 'speed-ratios':
        return genRatio(rng)
      case 'speed-budgets':
        return genBudget(rng)
      default:
        return genBottleneck(rng)
    }
  },
}
