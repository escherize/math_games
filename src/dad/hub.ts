/**
 * Dad's Hub (#/dad): same proven cartridge-and-ladder structure as the kids'
 * hub, tailored for grinding back-of-the-envelope system design math.
 */
import { unlockedCount } from '../engine/levels'
import type { StatsStore } from '../engine/stats'
import { el } from '../ui/el'
import { LOCK_SVG, STAR_SVG } from '../ui/emblems'
import { BOLT_SVG, dadDressOf, SHEET_SVG } from './emblems'
import { dadDrills } from './registry'
import { renderNapkinSheet } from './sheet'
import { loadDadRules, type DadLevel, type NapkinDrill } from './types'

export function renderAudienceSwitch(active: 'kids' | 'dad', go: (hash: string) => void): HTMLElement {
  const nav = el('nav', 'audience-switch')
  nav.setAttribute('aria-label', 'Switch section')
  const kids = el('button', active === 'kids' ? 'sw active' : 'sw', 'Kids') as HTMLButtonElement
  kids.type = 'button'
  kids.setAttribute('aria-pressed', String(active === 'kids'))
  kids.onclick = () => go('#/')
  const dad = el('button', active === 'dad' ? 'sw active' : 'sw', 'Dad') as HTMLButtonElement
  dad.type = 'button'
  dad.setAttribute('aria-pressed', String(active === 'dad'))
  dad.onclick = () => go('#/dad')
  nav.append(kids, dad)
  return nav
}

export function currentDadLevel(drill: NapkinDrill, stats: StatsStore): DadLevel {
  const open = unlockedCount(
    drill.levels.map((l) => l.id),
    (id) => stats.levelStars(id),
  )
  return drill.levels[Math.min(open, drill.levels.length) - 1]
}

export function renderDadHub(app: HTMLElement, stats: StatsStore, go: (hash: string) => void) {
  app.innerHTML = ''
  const root = el('div', 'dad-hub')

  const top = el('div', 'topbar dad-topbar')
  const left = el('div', 'topbar-left')
  left.append(el('h1', '', 'Napkin Math'), renderAudienceSwitch('dad', go))

  const right = el('div', 'topbar-right')
  let sheetOpen = false
  const sheetBtn = el('button', 'btn secondary small dad-sheet-toggle') as HTMLButtonElement
  sheetBtn.type = 'button'
  sheetBtn.innerHTML = `${SHEET_SVG}<span>Cheat sheet</span>`
  sheetBtn.setAttribute('aria-expanded', 'false')

  const mix = el('button', 'btn mix', 'Mix: one from every drill') as HTMLButtonElement
  mix.type = 'button'
  mix.onclick = () => go('#/dad/mix')

  right.append(sheetBtn, mix)
  top.append(left, right)
  root.append(top)

  const sheetWrap = el('div', 'dad-sheet-wrap')
  sheetWrap.hidden = true
  sheetWrap.append(renderNapkinSheet())
  sheetBtn.onclick = () => {
    sheetOpen = !sheetOpen
    sheetWrap.hidden = !sheetOpen
    sheetBtn.setAttribute('aria-expanded', String(sheetOpen))
    sheetBtn.classList.toggle('active', sheetOpen)
  }
  root.append(sheetWrap)

  const grid = el('div', 'hub-grid')
  for (const d of dadDrills) grid.append(renderDrillCard(d, stats, go))
  root.append(grid)
  root.append(renderDadStats(stats))
  app.append(root)
}

function renderDrillCard(d: NapkinDrill, stats: StatsStore, go: (hash: string) => void): HTMLElement {
  const dress = dadDressOf(d.id)
  const card = el('article', 'card')
  card.style.setProperty('--hue', String(dress.hue))

  const label = el('header', 'label')
  const emblem = el('div', 'emblem')
  emblem.innerHTML = dress.emblem
  const words = el('div', 'words')
  words.append(el('h2', '', d.title), el('p', 'tagline', d.tagline))
  label.append(emblem, words)

  const actions = el('div', 'actions')
  const play = el('button', 'btn play', 'Grind') as HTMLButtonElement
  play.type = 'button'
  play.onclick = () => go(`#/dad/play/${d.id}`)
  const settings = el('button', 'btn secondary small', 'Drill rules') as HTMLButtonElement
  settings.type = 'button'
  settings.setAttribute('aria-label', `${d.title} drill rules`)
  const r = loadDadRules(d)
  settings.title = `${r.inputMode === 'estimate' ? `Type estimate (±${r.tolerancePct}%)` : '4 choices'} · ${r.puzzlesPerRound} problems · ${r.fastSeconds}s fast bar`
  settings.onclick = () => go(`#/dad/settings/${d.id}`)
  actions.append(play, settings)

  card.append(label, renderDrillLevels(d, stats, go), actions)
  return card
}

function renderDrillLevels(d: NapkinDrill, stats: StatsStore, go: (hash: string) => void): HTMLElement {
  const levels = d.levels
  const wrap = el('nav', 'ladder')
  wrap.setAttribute('aria-label', `${d.title} levels`)
  const open = unlockedCount(
    levels.map((l) => l.id),
    (id) => stats.levelStars(id),
  )
  const track = el('ol', 'track')
  let current: { name: string; index: number; stars: number } | null = null
  levels.forEach((l, i) => {
    const stars = stats.levelStars(l.id)
    const locked = i >= open
    const li = el('li')
    const b = el('button', 'step') as HTMLButtonElement
    b.type = 'button'
    if (locked) b.classList.add('locked')
    else if (stars === 0) b.classList.add('next')
    else b.classList.add('done')
    b.disabled = locked
    b.title = l.name
    b.setAttribute('aria-label', locked ? `${l.name}, locked` : `${l.name}, ${stars} of 3 stars`)
    if (locked) b.innerHTML = LOCK_SVG
    else if (stars === 0) b.textContent = String(i + 1)
    else b.innerHTML = STAR_SVG.repeat(stars)
    b.onclick = () => go(`#/dad/play/${d.id}/${l.id}`)
    li.append(b)
    track.append(li)
    if (!locked && stars === 0 && !current) current = { name: l.name, index: i + 1, stars }
  })
  if (!current) {
    const last = levels[open - 1] ?? levels[0]
    current = { name: last.name, index: Math.max(open, 1), stars: stats.levelStars(last.id) }
  }
  const now = el('div', 'now')
  now.append(el('span', 'where', `Level ${current.index} of ${levels.length}`), el('span', 'name', current.name))
  wrap.append(track, now)
  return wrap
}

function renderDadStats(stats: StatsStore): HTMLElement {
  const s = stats.summary()
  const wrap = el('section', 'stats')
  wrap.append(el('h2', '', 'Dad Progress'))
  const row = el('div', 'stat-row')
  const tiles: Array<[string, string, string?]> = [
    [String(s.plays), 'sessions'],
    [String(s.puzzles), 'problems solved'],
    [s.accuracy === null ? '–' : `${Math.round(s.accuracy * 100)}%`, 'accuracy'],
    [String(s.fast), 'fast & flawless', BOLT_SVG],
    [String(stats.totalStars()), 'stars', STAR_SVG],
    [String(s.bestRun), 'best challenge'],
    [String(s.streakDays), 'day streak'],
  ]
  for (const [n, l, icon] of tiles) {
    const t = el('div', 'stat')
    const num = el('div', 'n dad-stat-n')
    if (icon) {
      const ic = el('span', 'dad-stat-icon')
      ic.innerHTML = icon
      num.append(ic)
    }
    num.append(document.createTextNode(n))
    t.append(num, el('div', 'l', l))
    row.append(t)
  }
  wrap.append(row)
  const weak = stats.weakestFacts(5)
  if (weak.length) {
    const p = el('p', 'weak', 'Drills to sharpen: ')
    weak.forEach((w, i) => {
      p.append(el('code', '', `${w.fact} (${Math.round(w.accuracy * 100)}%)`))
      if (i < weak.length - 1) p.append(document.createTextNode(' '))
    })
    wrap.append(p)
  } else if (s.plays === 0) {
    wrap.append(el('p', 'weak', 'Run a drill and your napkin stats show up here — kept separate from the kids.'))
  }
  return wrap
}
