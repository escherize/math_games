import type { Rng } from '../engine/rng'

export type InputMode = 'choices' | 'estimate'

export type UnitKind =
  | 'count'
  | 'qps'
  | 'ms'
  | 'bytes'
  | 'mbps'
  | 'percent'
  | 'ratio'

export interface DadRules {
  inputMode: InputMode
  /** Allowed relative error (%) in estimate mode, e.g. 20 means ±20%. */
  tolerancePct: number
  puzzlesPerRound: number
  timerSeconds: number
  fastSeconds: number
}

export const defaultDadRules: DadRules = {
  inputMode: 'choices',
  tolerancePct: 20,
  puzzlesPerRound: 6,
  timerSeconds: 30,
  fastSeconds: 12,
}

export interface ChoiceOption {
  id: string
  label: string
  correct: boolean
}

export interface EstimateSpec {
  /** Exact numerical value in canonical base units for `unit`. */
  exact: number
  unit: UnitKind
  /** Optional override for acceptable relative error (0.2 = ±20%). */
  tolerance?: number
  placeholder: string
  displayExact: string
}

export type NapkinVisual =
  | {
      kind: 'bars'
      caption: string
      rows: Array<{
        label: string
        valueLabel: string
        /** Width ratio in (0, 1]. */
        ratio: number
        tone?: 'ink' | 'warn' | 'muted' | 'unknown'
      }>
    }
  | {
      kind: 'equation'
      parts: Array<{
        label: string
        value: string
        op?: string
        unknown?: boolean
      }>
    }
  | {
      kind: 'fanout'
      calls: number
      slowPct: string
      mode: 'parallel' | 'serial'
      perCallLabel?: string
    }
  | {
      kind: 'ladder'
      items: Array<{
        label: string
        value: string
        /** Position in [0, 1] along a log scale. */
        logPos: number
        highlight?: boolean
      }>
    }

export interface NapkinPuzzle {
  /** Stable key for avoiding repeats within a round. */
  key: string
  /** Skill/concept key recorded in Dad's StatsStore. */
  fact: string
  question: string
  givens?: Array<{ label: string; value: string }>
  visual?: NapkinVisual
  choices: ChoiceOption[]
  /** Present when the puzzle has a numeric answer that can be typed in Estimate mode. */
  estimate?: EstimateSpec
  /** Concise back-of-the-envelope derivation shown after solving. */
  breakdown: string
}

export interface DadLevel {
  id: string
  name: string
  /** Short subtitle shown on the play start screen. */
  summary: string
}

export interface NapkinDrill {
  id: string
  title: string
  tagline: string
  levels: DadLevel[]
  defaultRules?: Partial<DadRules>
  generate(rng: Rng, levelId: string): NapkinPuzzle
}

const RULES_KEY = (drillId: string) => `math-games.dad.rules.${drillId}`

export function loadDadRules(drill: NapkinDrill): DadRules {
  const base: DadRules = { ...defaultDadRules, ...drill.defaultRules }
  try {
    const raw = localStorage.getItem(RULES_KEY(drill.id))
    if (raw) return { ...base, ...(JSON.parse(raw) as Partial<DadRules>) }
  } catch {
    /* ignore */
  }
  return base
}

export function saveDadRules(drillId: string, rules: DadRules) {
  try {
    localStorage.setItem(RULES_KEY(drillId), JSON.stringify(rules))
  } catch {
    /* best effort */
  }
}
