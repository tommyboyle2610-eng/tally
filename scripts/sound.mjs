// Makes Tally's reminder sound: four quick wooden taps, then a higher strike across them, like a tally of five.
// Run with: node scripts/sound.mjs
import { writeFileSync } from 'node:fs'

const RATE = 32000
const out = new Float64Array(RATE * 1.5)
/** A marimba bar: a pure tone, a short overtone four times higher, and the knock of the mallet. */
function strike(at, freq, level, ring) {
  for (let i = Math.round(at * RATE), t = 0; i < out.length; i++, t += 1 / RATE) {
    const wave = Math.sin(2 * Math.PI * freq * t) * Math.exp(-t / ring) + 0.35 * Math.sin(8 * Math.PI * freq * t) * Math.exp(-t / 0.03)
    out[i] += level * Math.min(1, t / 0.002) * wave
  }
}
;[0, 0.11, 0.22, 0.33].forEach((at, i) => strike(at, 784, 0.6 + i * 0.07, 0.14))
strike(0.5, 1175, 0.9, 0.3)
strike(0.5, 1568, 0.45, 0.24)

const peak = out.reduce((m, x) => Math.max(m, Math.abs(x)), 0)
const wav = Buffer.alloc(44 + out.length * 2)
wav.write('RIFF', 0); wav.writeUInt32LE(36 + out.length * 2, 4); wav.write('WAVEfmt ', 8)
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(RATE, 24)
wav.writeUInt32LE(RATE * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(out.length * 2, 40)
out.forEach((x, i) => {
  const fade = Math.min(1, (out.length - i) / (RATE * 0.05))
  wav.writeInt16LE(Math.round((x / peak) * fade * 29000), 44 + i * 2)
})
writeFileSync('android/app/src/main/res/raw/tally.wav', wav)
