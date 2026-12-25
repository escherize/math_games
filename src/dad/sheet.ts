/**
 * Collapsible "Measure before you design" napkin reference sheet.
 * Styled after the editorial reference card: crisp ink rules, highlighter
 * yellow emphasis, average-vs-p99 bar comparison, and core mental anchors.
 */
import { el } from '../ui/el'

export function renderNapkinSheet(): HTMLElement {
  const sheet = el('section', 'dad-sheet')
  sheet.setAttribute('aria-label', 'Napkin math reference sheet')

  const head = el('div', 'dad-sheet-head')
  head.append(
    el('h2', '', 'Measure before you design'),
    el('p', 'dad-sheet-lead', 'System design starts with a few sums. '),
  )
  const lead = head.querySelector('.dad-sheet-lead')!
  lead.append(el('mark', 'dad-hl', 'Averages hide the users who are having a bad time.'))
  sheet.append(head)

  const grid = el('div', 'dad-sheet-grid')

  // Column 1: Three sums + avg vs p99 visual
  const col1 = el('div', 'dad-sheet-col')
  col1.append(el('h3', '', 'Three sums to know by heart'))
  const table = document.createElement('table')
  table.className = 'dad-sheet-table'
  table.innerHTML = `
    <thead><tr><th>Sum</th><th>Napkin shortcut</th></tr></thead>
    <tbody>
      <tr><td><b>Per second</b> = per day ÷ 86,400</td><td>1M/day ≈ 12/s (÷100k, +15%)</td></tr>
      <tr><td><b>Peak</b> = average × a guess</td><td>2× to 10× — say your guess out loud</td></tr>
      <tr><td><b>In progress</b> = rate × latency</td><td>100/s × 0.05 s = 5 at once</td></tr>
    </tbody>
  `
  col1.append(table)

  // Average vs p99 visual mini-card
  const bars = el('div', 'dad-sheet-bars')
  bars.append(el('div', 'dad-sheet-sub', '100 requests: 98 take 50 ms and 2 take 3 seconds'))
  bars.innerHTML += `
    <div class="dad-bar-row">
      <span class="dad-bar-label">Average</span>
      <div class="dad-bar-track"><div class="dad-bar-fill ink" style="width: 4%"></div><span class="dad-bar-val">109 ms, looks fine</span></div>
    </div>
    <div class="dad-bar-row">
      <span class="dad-bar-label">p99</span>
      <div class="dad-bar-track"><div class="dad-bar-fill warn" style="width: 100%"></div><span class="dad-bar-val">3 seconds</span></div>
    </div>
  `
  col1.append(bars)

  // Column 2: Rough speeds, Fan-out breakage, Storage & wire
  const col2 = el('div', 'dad-sheet-col')
  col2.append(el('h3', '', 'Rough speeds'))
  const speeds = el('div', 'dad-speed-strip')
  for (const [k, v] of [
    ['L1 cache', '1 ns'],
    ['Memory (RAM)', '100 ns'],
    ['SSD read', '100 µs'],
    ['Same DC', '0.5 ms'],
    ['HDD seek', '10 ms'],
    ['Ocean RTT', '150 ms'],
  ]) {
    const chip = el('div', 'dad-speed-chip')
    chip.append(el('span', 'k', k), el('b', 'v', v))
    speeds.append(chip)
  }
  col2.append(speeds)

  const breaks = el('div', 'dad-sheet-note')
  breaks.innerHTML = `<mark class="dad-hl">How it breaks</mark> <span>One page makes 10 calls, each slow 1% of the time. About <b>10%</b> of page loads are now slow. (At 100 calls: 1 − 0.99<sup>100</sup> ≈ <b>63%</b>.)</span>`
  col2.append(breaks)

  const cap = el('div', 'dad-sheet-note')
  cap.innerHTML = `<b>Storage &amp; wire</b> <span>1 KB × 1M/day = <b>1 GB/day</b> · 1 GB/day × 3 yrs ≈ <b>1 TB</b> · <b>MB/s × 8 = Mbps</b> · Cache hot set ≈ <b>20%</b>.</span>`
  col2.append(cap)

  const ready = el('div', 'dad-sheet-note')
  ready.innerHTML = `<b>Ready when</b> <span>You can turn “10M users” into requests/sec, concurrency, and disk on paper.</span>`
  col2.append(ready)

  grid.append(col1, col2)
  sheet.append(grid)
  return sheet
}
