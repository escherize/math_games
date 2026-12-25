// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest'
import { StatsStore } from '../engine/stats'
import { renderDadHub } from './hub'
import { mountDadPlay } from './play'
import { qpsDrill } from './drills/qps'

vi.mock('canvas-confetti', () => {
  const fn = Object.assign(() => Promise.resolve(), { reset: () => {} })
  return { default: fn }
})

function memStorage() {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }
}

describe('Dad hub & play console', () => {
  it('renders all 6 drills and toggles the napkin cheat sheet', () => {
    const app = document.createElement('div')
    const stats = new StatsStore(memStorage(), 'dad-test')
    const visited: string[] = []
    renderDadHub(app, stats, (h) => visited.push(h))

    expect(app.querySelectorAll('.card')).toHaveLength(6)
    const sheetWrap = app.querySelector<HTMLElement>('.dad-sheet-wrap')!
    expect(sheetWrap.hidden).toBe(true)

    const toggle = app.querySelector<HTMLButtonElement>('.dad-sheet-toggle')!
    toggle.click()
    expect(sheetWrap.hidden).toBe(false)
    expect(app.textContent).toContain('Measure before you design')
    expect(app.textContent).toContain('86,400')

    // Switching back to Kids routes to #/
    const kidsBtn = Array.from(app.querySelectorAll<HTMLButtonElement>('.audience-switch .sw')).find((b) => b.textContent === 'Kids')!
    kidsBtn.click()
    expect(visited).toContain('#/')
  })

  it('plays a level round, reveals napkin breakdown, and supports switching to estimate mode', () => {
    const app = document.createElement('div')
    const stats = new StatsStore(memStorage(), 'dad-play-test')
    const handle = mountDadPlay(app, qpsDrill, {
      stats,
      level: qpsDrill.levels[0],
      exit: () => {},
      openLevel: () => {},
    })

    // First puzzle rendered with 4 choices
    expect(app.querySelectorAll('.dad-choice')).toHaveLength(4)

    // Flip to Type Estimate mode mid-puzzle
    const flip = app.querySelector<HTMLButtonElement>('.dad-mode-flip')!
    flip.click()
    expect(app.querySelector('.dad-est-input')).not.toBeNull()

    // Flip back to 4 choices
    app.querySelector<HTMLButtonElement>('.dad-mode-flip')!.click()
    const btns = Array.from(app.querySelectorAll<HTMLButtonElement>('.dad-choice'))
    expect(btns).toHaveLength(4)

    // Click buttons until we hit the right one; verify breakdown appears on solve
    for (const b of btns) {
      if (!b.disabled) b.click()
      if (app.querySelector('.dad-breakdown')) break
    }
    expect(app.querySelector('.dad-breakdown')).not.toBeNull()
    expect(stats.facts['daily→QPS']?.correct).toBe(1)

    handle.destroy()
  })
})
