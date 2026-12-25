/**
 * Dad's per-drill rules form (#/dad/settings/:id): input mode, napkin
 * tolerance %, round length, challenge timer, and fast bar.
 */
import { el } from '../ui/el'
import { loadDadRules, saveDadRules, type DadRules, type InputMode, type NapkinDrill } from './types'

export function renderDadSettings(container: HTMLElement, drill: NapkinDrill, onDone: () => void) {
  let rules: DadRules = loadDadRules(drill)
  container.innerHTML = ''

  const top = el('div', 'topbar')
  const back = el('button', 'back', '← Napkin Math') as HTMLButtonElement
  back.type = 'button'
  back.onclick = onDone
  top.append(back, el('h1', '', `${drill.title}: rules`))
  container.append(top)

  const form = el('form', 'form') as HTMLFormElement

  // Input mode
  const fMode = el('div', 'field')
  const lMode = el('label', '', 'Answer style') as HTMLLabelElement
  lMode.htmlFor = 'dad-inputMode'
  const sMode = document.createElement('select')
  sMode.id = 'dad-inputMode'
  sMode.name = 'inputMode'
  for (const [val, text] of [
    ['choices', '4 Choices (tap or keys 1–4)'],
    ['estimate', 'Type napkin estimate (within tolerance)'],
  ] as Array<[InputMode, string]>) {
    const opt = document.createElement('option')
    opt.value = val
    opt.textContent = text
    opt.selected = rules.inputMode === val
    sMode.append(opt)
  }
  fMode.append(lMode, sMode, el('div', 'help', 'You can also flip between choices and typed estimate mid-drill.'))
  form.append(fMode)

  const numField = (key: keyof DadRules, labelText: string, min: number, max: number, help?: string) => {
    const f = el('div', 'field')
    const l = el('label', '', labelText) as HTMLLabelElement
    l.htmlFor = `dad-${key}`
    const inp = document.createElement('input')
    inp.id = `dad-${key}`
    inp.name = key
    inp.type = 'number'
    inp.inputMode = 'numeric'
    inp.min = String(min)
    inp.max = String(max)
    inp.value = String(rules[key])
    f.append(l, inp)
    if (help) f.append(el('div', 'help', help))
    return f
  }

  form.append(
    numField('tolerancePct', 'Napkin tolerance (±%)', 5, 40, 'Default 20% accepts dividing by 100k instead of 86,400.'),
    numField('puzzlesPerRound', 'Problems per round (Practice)', 3, 20),
    numField('timerSeconds', 'Seconds per problem (Challenge)', 10, 120),
    numField('fastSeconds', 'Seconds that count as fast', 3, 60, 'Solve cleanly within this bar to earn a fast bolt and 3 stars.'),
  )

  const actions = el('div', 'actions')
  const save = el('button', 'btn', 'Save') as HTMLButtonElement
  save.type = 'submit'
  actions.append(save)
  form.append(actions)

  form.onsubmit = (e) => {
    e.preventDefault()
    const num = (name: string, min: number, max: number, fallback: number) => {
      const v = Number((form.elements.namedItem(name) as HTMLInputElement).value)
      return Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : fallback
    }
    const modeVal = (form.elements.namedItem('inputMode') as HTMLSelectElement).value
    rules = {
      inputMode: modeVal === 'estimate' ? 'estimate' : 'choices',
      tolerancePct: num('tolerancePct', 5, 40, rules.tolerancePct),
      puzzlesPerRound: num('puzzlesPerRound', 3, 20, rules.puzzlesPerRound),
      timerSeconds: num('timerSeconds', 10, 120, rules.timerSeconds),
      fastSeconds: num('fastSeconds', 3, 60, rules.fastSeconds),
    }
    saveDadRules(drill.id, rules)
    onDone()
  }

  container.append(form)
}
