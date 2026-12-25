import { describe, expect, it } from 'vitest'
import { mulberry32 } from '../../engine/rng'
import { gradeEstimate } from '../format'
import { dadDrills } from '../registry'

describe('dad napkin drills', () => {
  it('registers all six drills with unique ids and level ids', () => {
    expect(dadDrills.map((d) => d.id)).toEqual(['qps', 'inflight', 'tail', 'fanout', 'speeds', 'capacity'])
    const levelIds = dadDrills.flatMap((d) => d.levels.map((l) => l.id))
    expect(new Set(levelIds).size).toBe(levelIds.length)
  })

  for (const drill of dadDrills) {
    describe(drill.title, () => {
      for (const level of drill.levels) {
        it(`generates valid, deterministic puzzles for ${level.id}`, () => {
          const seenKeys = new Set<string>()
          for (let seed = 1; seed <= 25; seed++) {
            const p1 = drill.generate(mulberry32(seed), level.id)
            const p2 = drill.generate(mulberry32(seed), level.id)
            expect(p1).toEqual(p2)

            expect(p1.key.length).toBeGreaterThan(0)
            expect(p1.fact.length).toBeGreaterThan(0)
            expect(p1.question.length).toBeGreaterThan(10)
            expect(p1.breakdown.length).toBeGreaterThan(10)

            // Every puzzle has 4 distinct choices with exactly 1 correct answer.
            expect(p1.choices).toHaveLength(4)
            expect(p1.choices.filter((c) => c.correct)).toHaveLength(1)
            expect(new Set(p1.choices.map((c) => c.label)).size).toBe(4)

            // If estimate mode is supported, exact answer passes its own grader.
            if (p1.estimate) {
              expect(Number.isFinite(p1.estimate.exact)).toBe(true)
              expect(p1.estimate.exact).toBeGreaterThan(0)
              const selfGrade = gradeEstimate(String(p1.estimate.exact), p1.estimate.exact, p1.estimate.unit, p1.estimate.tolerance ?? 0.2)
              expect(selfGrade.ok).toBe(true)
            }
            seenKeys.add(p1.key)
          }
          // Every level should produce varied puzzles across seeds.
          expect(seenKeys.size).toBeGreaterThanOrEqual(4)
        })
      }
    })
  }
})
