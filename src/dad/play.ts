/**
 * Dad's Play Console (#/dad/play/:id, #/dad/play/:id/:levelId, #/dad/mix).
 * Supports Practice (fixed round + stars on levels) and Challenge (timed streak),
 * with both fast Tap/Keys (1–4) and Type Estimate (±20% napkin tolerance) modes.
 */
import confetti from 'canvas-confetti'
import { starString, starsFor } from '../engine/levels'
import { randomRng, shuffle } from '../engine/rng'
import { isFast } from '../engine/scoring'
import type { StatsStore } from '../engine/stats'
import { distinct } from '../engine/variety'
import { el } from '../ui/el'
import type { PlayInstance } from '../ui/play'
import { BOLT_SVG } from './emblems'
import { gradeEstimate } from './format'
import { loadDadRules, saveDadRules, type DadLevel, type InputMode, type NapkinDrill, type NapkinPuzzle, type NapkinVisual } from './types'

type Mode = 'practice' | 'challenge'

export interface DadMixEntry {
  drill: NapkinDrill
  level: DadLevel
}

export interface DadPlayContext {
  stats: StatsStore
  level?: DadLevel
  playlist?: DadMixEntry[]
  exit(): void
  openLevel(levelId: string): void
}

export function mountDadPlay(container: HTMLElement, drill: NapkinDrill, ctx: DadPlayContext): PlayInstance {
  let rules = loadDadRules(drill)
  const level = ctx.level
  const playlist = ctx.playlist
  const levels = drill.levels
  const nextLevel = level ? levels[levels.findIndex((l) => l.id === level.id) + 1] : undefined

  let mode: Mode = 'practice'
  let order: DadMixEntry[] = []
  let index = 0
  let seed = seedNow()
  let puzzle: NapkinPuzzle | null = null
  let puzzleShownAt = 0
  let puzzleWrong = 0
  let solved = false
  let activeInputMode: InputMode = rules.inputMode
  let timeLeft = rules.timerSeconds
  let timer: number | undefined
  let pending: number | undefined
  const seen = new Map<string, Set<string>>()

  const roundLength = () => (playlist ? playlist.length : rules.puzzlesPerRound)
  const session = { startedAt: Date.now(), puzzlesSolved: 0, correct: 0, wrong: 0, fast: 0 }
  let sessionRecorded = false

  container.innerHTML = ''
  const root = el('div', 'game dad-game')
  const top = el('div', 'topbar')
  const back = el('button', 'back', '← Napkin Math') as HTMLButtonElement
  back.type = 'button'
  back.onclick = () => {
    endSession()
    ctx.exit()
  }
  const title = el('h1', '', level ? `${drill.title} · ${level.name}` : playlist ? 'Napkin Mix' : drill.title)
  top.append(back, title)

  const hud = el('div', 'hud dad-hud')
  const slot = el('div', 'board-slot dad-board-slot')
  const message = el('div', 'message')
  root.append(top, hud, slot, message)
  container.append(root)

  let choiceButtons: HTMLButtonElement[] = []
  let nextButton: HTMLButtonElement | null = null

  function onKeyDown(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const target = e.target as HTMLElement | null
    const inInput = target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA'

    if (solved) {
      if ((e.key === 'Enter' || e.key === ' ') && !inInput) {
        e.preventDefault()
        advance()
      }
      return
    }
    if (!puzzle || inInput) return
    const idx = Number(e.key) - 1
    if (idx >= 0 && idx < choiceButtons.length && !choiceButtons[idx].disabled) {
      e.preventDefault()
      choiceButtons[idx].click()
    }
  }
  window.addEventListener('keydown', onKeyDown)

  if (level || playlist) start('practice')
  else showStart()

  function seedNow(): number {
    return Math.floor(Math.random() * 2 ** 31)
  }

  function showStart() {
    hud.innerHTML = ''
    slot.innerHTML = ''
    message.textContent = ''
    const o = el('div', 'overlay dad-start')
    o.append(el('h2', '', drill.title))
    o.append(el('p', 'dad-start-sub', drill.tagline))

    // Input mode toggle right on the start screen
    const modeRow = el('div', 'dad-mode-pick')
    modeRow.append(el('span', 'dad-mode-label', 'Answer style:'))
    const seg = el('div', 'audience-switch')
    const chBtn = el('button', activeInputMode === 'choices' ? 'sw active' : 'sw', '4 Choices (1–4)') as HTMLButtonElement
    chBtn.type = 'button'
    const estBtn = el('button', activeInputMode === 'estimate' ? 'sw active' : 'sw', `Type Estimate (±${rules.tolerancePct}%)`) as HTMLButtonElement
    estBtn.type = 'button'
    const setMode = (m: InputMode) => {
      activeInputMode = m
      rules = { ...rules, inputMode: m }
      saveDadRules(drill.id, rules)
      chBtn.classList.toggle('active', m === 'choices')
      estBtn.classList.toggle('active', m === 'estimate')
    }
    chBtn.onclick = () => setMode('choices')
    estBtn.onclick = () => setMode('estimate')
    seg.append(chBtn, estBtn)
    modeRow.append(seg)
    o.append(modeRow)

    o.append(
      el(
        'p',
        'dad-start-help',
        `Practice is ${rules.puzzlesPerRound} problems across all levels with no timer. Challenge gives ${rules.timerSeconds}s per problem for as long as you stay sharp.`,
      ),
    )

    const choices = el('div', 'choices')
    const practice = el('button', 'btn', 'Practice') as HTMLButtonElement
    practice.type = 'button'
    practice.onclick = () => start('practice')
    const challenge = el('button', 'btn secondary', 'Challenge') as HTMLButtonElement
    challenge.type = 'button'
    challenge.onclick = () => start('challenge')
    choices.append(practice, challenge)
    o.append(choices)
    slot.append(o)
  }

  function start(m: Mode) {
    mode = m
    seed = seedNow()
    index = 0
    session.startedAt = Date.now()
    session.puzzlesSolved = session.correct = session.wrong = session.fast = 0
    sessionRecorded = false
    message.textContent = ''
    message.className = 'message'
    seen.clear()
    if (playlist) order = shuffle(randomRng, playlist)
    showPuzzle()
  }

  function currentTarget(): { drill: NapkinDrill; levelId: string } {
    if (playlist) {
      const entry = order[index]
      title.textContent = `Napkin Mix · ${entry.drill.title}`
      return { drill: entry.drill, levelId: entry.level.id }
    }
    if (level) return { drill, levelId: level.id }
    // Free play cycles through all levels of this drill!
    const lvl = levels[index % levels.length]
    return { drill, levelId: lvl.id }
  }

  function showPuzzle() {
    clearPending()
    solved = false
    puzzleWrong = 0
    choiceButtons = []
    nextButton = null
    message.textContent = ''
    message.className = 'message'

    const target = currentTarget()
    const used = seen.get(target.drill.id) ?? new Set<string>()
    seen.set(target.drill.id, used)

    puzzle = distinct(
      seed,
      index,
      used,
      (rng) => target.drill.generate(rng, target.levelId),
      (p) => p.key,
    )
    used.add(puzzle.key)
    puzzleShownAt = Date.now()

    renderBoard(puzzle)
    armTimer()
    renderHud()
  }

  function renderBoard(p: NapkinPuzzle) {
    slot.innerHTML = ''
    const board = el('div', 'dad-board')

    // Optional inline switch between Choices and Estimate when puzzle supports numeric estimate
    const useEstimate = activeInputMode === 'estimate' && !!p.estimate

    const headRow = el('div', 'dad-board-top')
    headRow.append(el('span', 'dad-fact-tag', p.fact))
    if (p.estimate) {
      const flip = el('button', 'dad-mode-flip', useEstimate ? 'Switch to 4 choices' : 'Type my own estimate') as HTMLButtonElement
      flip.type = 'button'
      flip.onclick = () => {
        if (solved) return
        activeInputMode = useEstimate ? 'choices' : 'estimate'
        rules = { ...rules, inputMode: activeInputMode }
        saveDadRules(drill.id, rules)
        renderBoard(p)
      }
      headRow.append(flip)
    }
    board.append(headRow)

    board.append(el('p', 'dad-question', p.question))

    if (p.givens?.length) {
      const givens = el('div', 'dad-givens')
      for (const g of p.givens) {
        const chip = el('div', 'dad-given')
        chip.append(el('span', 'k', g.label), el('b', 'v', g.value))
        givens.append(chip)
      }
      board.append(givens)
    }

    if (p.visual) board.append(renderVisual(p.visual))

    const answerArea = el('div', 'dad-answer-area')
    if (useEstimate && p.estimate) {
      renderEstimateInput(answerArea, p)
    } else {
      renderChoices(answerArea, p)
    }
    board.append(answerArea)

    const breakdownSlot = el('div', 'dad-breakdown-slot')
    board.append(breakdownSlot)

    slot.append(board)
  }

  function renderChoices(container: HTMLElement, p: NapkinPuzzle) {
    const grid = el('div', 'dad-choices')
    choiceButtons = []
    p.choices.forEach((opt, i) => {
      const btn = el('button', 'dad-choice') as HTMLButtonElement
      btn.type = 'button'
      const kbd = el('span', 'dad-key', String(i + 1))
      const txt = el('span', 'dad-choice-text', opt.label)
      btn.append(kbd, txt)
      btn.onclick = () => {
        if (solved || btn.disabled) return
        const ms = Date.now() - puzzleShownAt
        if (opt.correct) {
          btn.classList.add('right')
          for (const b of choiceButtons) b.disabled = true
          recordRight(p, ms)
        } else {
          btn.classList.add('wrong')
          btn.disabled = true
          recordWrong(p, ms)
        }
      }
      choiceButtons.push(btn)
      grid.append(btn)
    })
    container.append(grid)
  }

  function renderEstimateInput(container: HTMLElement, p: NapkinPuzzle) {
    const spec = p.estimate!
    const tol = spec.tolerance ?? rules.tolerancePct / 100
    const form = el('form', 'dad-est-form') as HTMLFormElement
    const input = document.createElement('input')
    input.type = 'text'
    input.className = 'dad-est-input'
    input.placeholder = spec.placeholder
    input.autocomplete = 'off'
    input.spellcheck = false
    input.setAttribute('aria-label', 'Your napkin estimate')

    const submit = el('button', 'btn dad-est-submit', 'Check') as HTMLButtonElement
    submit.type = 'submit'

    const hint = el('div', 'dad-est-hint', `Within ±${Math.round(tol * 100)}% counts. Suffixes ok: k, m, ns, us, ms, s, kb, mb, gb, tb, mb/s, gbps, %, x.`)
    const feedback = el('div', 'dad-est-feedback')

    form.append(input, submit)
    container.append(form, feedback, hint)

    // Focus input on desktop without yanking mobile keyboard awkwardly if small viewport
    if (window.innerWidth > 640) requestAnimationFrame(() => input.focus())

    form.onsubmit = (e) => {
      e.preventDefault()
      if (solved) {
        advance()
        return
      }
      const raw = input.value.trim()
      if (!raw) return
      const ms = Date.now() - puzzleShownAt
      const res = gradeEstimate(raw, spec.exact, spec.unit, tol)
      if (res.parsed === null) {
        feedback.textContent = `Could not read "${raw}". Try something like ${spec.placeholder.replace(/^e\.g\.\s*/i, '')}.`
        feedback.className = 'dad-est-feedback bad'
        return
      }
      if (res.ok) {
        input.disabled = true
        submit.disabled = true
        const err = res.errorPct === 0 ? 'dead on' : `${res.errorPct! > 0 ? '+' : ''}${res.errorPct}%`
        feedback.textContent = `Spot on (${err}) — exact: ${spec.displayExact}`
        feedback.className = 'dad-est-feedback good'
        recordRight(p, ms)
      } else {
        const dir = res.errorPct! > 0 ? 'high' : 'low'
        feedback.textContent = `Too ${dir} (${res.errorPct! > 0 ? '+' : ''}${res.errorPct}%). Adjust your order of magnitude or try again.`
        feedback.className = 'dad-est-feedback bad'
        input.select()
        recordWrong(p, ms)
      }
    }
  }

  function recordWrong(p: NapkinPuzzle, ms: number) {
    puzzleWrong++
    session.wrong++
    ctx.stats.recordAttempt({ fact: p.fact, correct: false, ms })
    if (mode === 'challenge') {
      timeLeft = Math.max(1, timeLeft - 3)
      renderHud()
    }
    message.textContent = 'Not quite — check the units & magnitude'
    message.className = 'message bad'
  }

  function recordRight(p: NapkinPuzzle, ms: number) {
    solved = true
    stopTimer()
    session.correct++
    session.puzzlesSolved++
    ctx.stats.recordAttempt({ fact: p.fact, correct: true, ms })

    const fast = isFast({ ms, wrong: puzzleWrong }, rules.fastSeconds)
    if (fast) session.fast++
    renderHud()

    const breakdownSlot = slot.querySelector('.dad-breakdown-slot')
    if (breakdownSlot) {
      const box = el('div', 'dad-breakdown')
      const txt = el('div', 'dad-breakdown-text')
      txt.append(el('span', 'dad-breakdown-label', 'Napkin check: '), document.createTextNode(p.breakdown))
      nextButton = el('button', 'btn small dad-next-btn', mode === 'practice' && session.puzzlesSolved >= roundLength() ? 'Finish →' : 'Next →') as HTMLButtonElement
      nextButton.type = 'button'
      nextButton.onclick = () => advance()
      box.append(txt, nextButton)
      breakdownSlot.append(box)
    }

    message.textContent = fast ? 'Fast & flawless!' : 'Nice!'
    message.className = fast ? 'message fast' : 'message good'
    burst(fast ? 0.85 : 0.4)

    // Auto-advance when flawless (or in Challenge), hold when they missed so they can read the breakdown.
    if (puzzleWrong === 0 || mode === 'challenge') {
      pending = window.setTimeout(() => {
        pending = undefined
        advance()
      }, mode === 'practice' && session.puzzlesSolved >= roundLength() ? 1400 : 1800)
    }
  }

  function advance() {
    clearPending()
    if (mode === 'practice' && session.puzzlesSolved >= roundLength()) {
      finish('Round complete!')
      return
    }
    index++
    showPuzzle()
  }

  function armTimer() {
    stopTimer()
    timeLeft = rules.timerSeconds
    if (mode === 'challenge') timer = window.setInterval(tick, 1000)
  }

  function tick() {
    timeLeft -= 1
    renderHud()
    if (timeLeft <= 0) {
      stopTimer()
      finish("Time's up")
    }
  }

  function stopTimer() {
    if (timer !== undefined) {
      clearInterval(timer)
      timer = undefined
    }
  }

  function clearPending() {
    if (pending !== undefined) {
      clearTimeout(pending)
      pending = undefined
    }
  }

  function renderHud() {
    hud.innerHTML = ''
    if (mode === 'practice') {
      hud.append(span('Problem ', `${Math.min(session.puzzlesSolved + (solved ? 0 : 1), roundLength())} of ${roundLength()}`))
    } else {
      hud.append(span('Solved: ', String(session.puzzlesSolved)))
    }
    if (session.fast > 0) {
      const f = el('span', 'fast-count dad-fast-hud')
      f.innerHTML = `${BOLT_SVG}<b>${session.fast}</b>`
      f.title = 'Fast and flawless problems'
      hud.append(f)
    }
    if (mode === 'challenge') {
      const t = span('Time left: ', `${Math.floor(timeLeft / 60)}:${String(timeLeft % 60).padStart(2, '0')}`)
      t.classList.add('timer')
      if (timeLeft <= 8) t.classList.add('low')
      hud.append(t)
    }
  }

  function finish(heading: string) {
    endSession()
    slot.innerHTML = ''
    message.textContent = ''
    const secs = Math.round((Date.now() - session.startedAt) / 1000)
    const o = el('div', 'overlay')
    o.append(el('h2', '', heading))
    o.append(el('p', '', `${session.puzzlesSolved} problems in ${secs}s. ${session.correct} right, ${session.wrong} wrong.`))
    if (session.puzzlesSolved > 0) {
      const fastLine = el('p', 'fast-line', `${session.fast} of ${session.puzzlesSolved} fast and flawless (under ${rules.fastSeconds}s)`)
      if (session.fast === session.puzzlesSolved) fastLine.classList.add('all')
      o.append(fastLine)
    }
    const choices = el('div', 'choices')
    let stars = 0
    if (level && mode === 'practice') {
      const completed = session.puzzlesSolved >= roundLength()
      stars = starsFor({ puzzles: session.puzzlesSolved, wrong: session.wrong, fast: session.fast, completed })
      const best = ctx.stats.levelStars(level.id)
      if (completed) ctx.stats.recordLevel(level.id, stars)
      const row = el('div', 'stars-row', starString(stars))
      row.setAttribute('aria-label', `${stars} of 3 stars`)
      o.append(row)
      if (stars > best) o.append(el('p', 'stars-note', best === 0 ? 'Level cleared!' : 'New best!'))
      else if (stars < 3 && stars > 0) {
        o.append(el('p', 'stars-note', stars === 1 ? 'Zero wrong answers next time for two stars.' : 'Every problem under the fast bar for three stars.'))
      }
    }
    const again = el('button', stars >= 1 && nextLevel ? 'btn secondary' : 'btn', mode === 'practice' ? 'Another round' : 'Try again') as HTMLButtonElement
    again.type = 'button'
    again.onclick = () => start(mode)
    if (level && stars >= 1 && nextLevel) {
      const next = el('button', 'btn', `Next level: ${nextLevel.name}`) as HTMLButtonElement
      next.type = 'button'
      next.onclick = () => ctx.openLevel(nextLevel.id)
      choices.append(next)
    }
    const home = el('button', 'btn secondary', 'Napkin Math') as HTMLButtonElement
    home.type = 'button'
    home.onclick = ctx.exit
    choices.append(again, home)
    o.append(choices)
    slot.append(o)
    if (session.puzzlesSolved > 0) celebrate()
  }

  function endSession() {
    stopTimer()
    clearPending()
    if (sessionRecorded || session.correct + session.wrong === 0) return
    sessionRecorded = true
    ctx.stats.recordSession({
      gameId: playlist ? 'dad-mix' : drill.id,
      variant: playlist ? `Mix of ${playlist.length} drills` : level?.name ?? 'All levels',
      mode,
      startedAt: session.startedAt,
      durationMs: Date.now() - session.startedAt,
      puzzlesSolved: session.puzzlesSolved,
      correct: session.correct,
      wrong: session.wrong,
      fast: session.fast,
      levelId: level?.id,
    })
  }

  return {
    destroy() {
      window.removeEventListener('keydown', onKeyDown)
      endSession()
      confetti.reset()
      container.innerHTML = ''
    },
  }
}

function renderVisual(v: NapkinVisual): HTMLElement {
  const wrap = el('div', `dad-visual dad-vis-${v.kind}`)

  if (v.kind === 'equation') {
    for (const part of v.parts) {
      if (part.op) wrap.append(el('span', 'dad-eq-op', part.op))
      const box = el('div', part.unknown ? 'dad-eq-box unknown' : 'dad-eq-box')
      box.append(el('span', 'dad-eq-val', part.value), el('span', 'dad-eq-lbl', part.label))
      wrap.append(box)
    }
    return wrap
  }

  if (v.kind === 'bars') {
    wrap.append(el('div', 'dad-vis-caption', v.caption))
    for (const row of v.rows) {
      const r = el('div', 'dad-bar-row')
      r.append(el('span', 'dad-bar-label', row.label))
      const track = el('div', 'dad-bar-track')
      const fill = el('div', `dad-bar-fill ${row.tone ?? 'ink'}`)
      fill.style.width = `${Math.max(4, Math.min(100, Math.round(row.ratio * 100)))}%`
      track.append(fill, el('span', 'dad-bar-val', row.valueLabel))
      r.append(track)
      wrap.append(r)
    }
    return wrap
  }

  if (v.kind === 'fanout') {
    const shown = Math.min(v.calls, 8)
    const extra = v.calls - shown
    const header = el('div', 'dad-vis-caption', `${v.mode === 'parallel' ? 'Parallel fan-out' : 'Sequential chain'}: ${v.calls} calls (${v.slowPct})`)
    wrap.append(header)
    const diagram = el('div', `dad-fanout-diagram ${v.mode}`)
    diagram.append(el('div', 'dad-fanout-root', '1 Page'))
    diagram.append(el('div', 'dad-fanout-arrow', v.mode === 'parallel' ? '→' : '⇒'))
    const nodes = el('div', 'dad-fanout-nodes')
    for (let i = 0; i < shown; i++) {
      const node = el('span', i === shown - 1 ? 'dad-fanout-node flag' : 'dad-fanout-node', v.perCallLabel ?? `#${i + 1}`)
      nodes.append(node)
    }
    if (extra > 0) nodes.append(el('span', 'dad-fanout-more', `+${extra} more`))
    diagram.append(nodes)
    wrap.append(diagram)
    return wrap
  }

  // ladder: log-scale latency bar
  wrap.append(el('div', 'dad-vis-caption', 'Logarithmic time scale (1 ns → 1 s)'))
  const scale = el('div', 'dad-ladder-scale')
  for (const tick of ['1 ns', '1 µs', '1 ms', '1 s']) scale.append(el('span', '', tick))
  wrap.append(scale)
  for (const item of v.items) {
    const row = el('div', item.highlight ? 'dad-ladder-row hl' : 'dad-ladder-row')
    row.append(el('span', 'dad-ladder-name', item.label))
    const bar = el('div', 'dad-ladder-track')
    const marker = el('div', 'dad-ladder-marker')
    marker.style.left = `${Math.max(2, Math.min(96, Math.round(item.logPos * 100)))}%`
    bar.append(marker)
    row.append(bar, el('span', 'dad-ladder-val', item.value))
    wrap.append(row)
  }
  return wrap
}

function span(label: string, value: string): HTMLElement {
  const s = el('span', '', label)
  s.append(el('b', '', value))
  return s
}

function burst(scale: number) {
  void confetti({ particleCount: Math.round(70 * scale), spread: 65, startVelocity: 40, origin: { y: 0.8 }, disableForReducedMotion: true })
}

function celebrate() {
  const end = Date.now() + 2000
  const frame = () => {
    void confetti({ particleCount: 3, angle: 60, spread: 50, origin: { x: 0, y: 0.7 }, disableForReducedMotion: true })
    void confetti({ particleCount: 3, angle: 120, spread: 50, origin: { x: 1, y: 0.7 }, disableForReducedMotion: true })
    if (Date.now() < end) requestAnimationFrame(frame)
  }
  frame()
}
