import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { THEME_IDS } from '../src/lib/types'

const css = readFileSync('src/styles.css', 'utf8')
const block = (selector: string) => Object.fromEntries(
  css.split('\n}').flatMap((b) => b.split('\n')).join('\n')
    .split(selector + ' {').slice(1).flatMap((b) => [...b.slice(0, 600).split(/\n\[|\n\n/)[0].matchAll(/--(\w+): (#\w{6})/g)].map((m) => [m[1], m[2]])),
)
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const lum = (c: number[]) => c.map((v) => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0)
const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
const mix = (a: string, b: string, n: number) => rgb(a).map((v, i) => v * n + rgb(b)[i] * (1 - n))

for (const mode of ['dark', 'light'])
  for (const theme of THEME_IDS)
    it(`${theme} ${mode} is readable with every accent`, () => {
      const t = { ...block(`\n[data-mode='${mode}']`), ...block(`\n[data-theme='${theme}'][data-mode='${mode}']`) }
      const low: string[] = []
      const need = (name: string, a: number[], b: number[], min: number) => { if (ratio(a, b) < min) low.push(`${name} ${ratio(a, b).toFixed(2)} < ${min}`) }
      for (const on of ['bg', 'surface', 'raised']) {
        for (const ink of ['text', 'muted', 'danger']) need(`${ink} on ${on}`, rgb(t[ink]), rgb(t[on]), 4.5)
        need(`edge on ${on}`, rgb(t.edge), rgb(t[on]), 3)
      }
      for (const a of ['amber', 'ice', 'coral', 'mint', 'violet']) {
        need(`ink on ${a}`, rgb(t.ink), rgb(t[a]), 4.5)
        need(`${a} on surface`, rgb(t[a]), rgb(t.surface), 4.5)
        const pop = block("\n[data-mode='dark']")[a]
        need(`black on ${a} flood`, rgb('#0b0b0c'), rgb(pop), 4.5)
        need(`text on ${a} tint`, rgb(t.text), mix(pop, t.surface, 0.4), 4.5)
      }
      expect(low).toEqual([])
    })
