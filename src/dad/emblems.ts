/**
 * Visual dress (hue + crisp 48x48 geometric SVG emblem) for Dad's napkin drills.
 * Shares the same stroke language as ui/emblems.ts so Dad's hub feels like a
 * sibling to the kids' hub while standing on its own.
 */
import type { Dress } from '../ui/emblems'

const STROKE = 'fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"'
const svg = (body: string) => `<svg viewBox="0 0 48 48" ${STROKE} aria-hidden="true">${body}</svg>`

const dresses: Record<string, Dress> = {
  // Daily -> QPS & Peak: traffic pulse curve with a peak spike
  qps: {
    hue: 210,
    emblem: svg(`
      <path d="M5 36h38"/>
      <path d="M7 36c4 0 6-6 9-6s5 4 7 4 4-24 7-24 4 22 7 22 3 4 4 4"/>
      <circle cx="30" cy="10" r="3" fill="currentColor"/>`),
  },
  // Little's Law: pipe with requests flowing through
  inflight: {
    hue: 165,
    emblem: svg(`
      <path d="M5 14h38M5 34h38"/>
      <rect x="10" y="19" width="8" height="10" rx="2" fill="currentColor" fill-opacity="0.28"/>
      <rect x="21" y="19" width="8" height="10" rx="2" fill="currentColor" fill-opacity="0.28"/>
      <rect x="32" y="19" width="8" height="10" rx="2" fill="currentColor" fill-opacity="0.28"/>
      <path d="M10 8h24l-4-4M34 8l-4 4" stroke-width="2.5"/>`),
  },
  // Average vs p99: short average bar over a long highlighted tail bar (from the sheet!)
  tail: {
    hue: 44,
    emblem: svg(`
      <path d="M8 8v32"/>
      <rect x="12" y="12" width="7" height="9" rx="2" fill="currentColor"/>
      <rect x="12" y="27" width="30" height="9" rx="2" fill="currentColor" fill-opacity="0.32"/>`),
  },
  // Fan-out breakage: 1 request splitting to 4 calls, one flagged
  fanout: {
    hue: 8,
    emblem: svg(`
      <circle cx="10" cy="24" r="4" fill="currentColor"/>
      <path d="M14 24L32 10M14 24L32 19M14 24L32 29M14 24L32 38" stroke-width="2.5"/>
      <rect x="33" y="6" width="9" height="8" rx="2"/>
      <rect x="33" y="15" width="9" height="8" rx="2"/>
      <rect x="33" y="25" width="9" height="8" rx="2"/>
      <rect x="33" y="34" width="9" height="8" rx="2" fill="currentColor" fill-opacity="0.35"/>`),
  },
  // Rough speeds: stepped log ruler from ns to ms
  speeds: {
    hue: 265,
    emblem: svg(`
      <path d="M8 38h32"/>
      <rect x="9" y="30" width="6" height="8" rx="1.5"/>
      <rect x="17" y="23" width="6" height="15" rx="1.5" fill="currentColor" fill-opacity="0.22"/>
      <rect x="25" y="16" width="6" height="22" rx="1.5" fill="currentColor" fill-opacity="0.45"/>
      <rect x="33" y="8" width="6" height="30" rx="1.5" fill="currentColor"/>`),
  },
  // Storage & Bandwidth: stacked disk cylinders
  capacity: {
    hue: 128,
    emblem: svg(`
      <ellipse cx="24" cy="12" rx="14" ry="5" fill="currentColor" fill-opacity="0.28"/>
      <path d="M10 12v24c0 2.8 6.3 5 14 5s14-2.2 14-5V12"/>
      <path d="M10 20c0 2.8 6.3 5 14 5s14-2.2 14-5"/>
      <path d="M10 28c0 2.8 6.3 5 14 5s14-2.2 14-5"/>`),
  },
}

const fallback: Dress = {
  hue: 210,
  emblem: svg(`<circle cx="24" cy="24" r="16"/><path d="M24 14v20M14 24h20"/>`),
}

export function dadDressOf(id: string): Dress {
  return dresses[id] ?? fallback
}

export const BOLT_SVG = `<svg viewBox="0 0 20 20" aria-hidden="true"><path fill="currentColor" d="M11.4 1.5L3.8 11h5.1l-.8 7.5L16.2 9h-5.1l.3-7.5z"/></svg>`

export const SHEET_SVG = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="2.5" width="14" height="15" rx="2"/><path d="M6.5 7h7M6.5 10.5h7M6.5 14h4"/></svg>`
