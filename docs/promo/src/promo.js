// The Buddies characters and scenery, drawn the same way as src/ThemeArt.tsx.
const POP = ['#f5b83d', '#74cbf5', '#ff8f7e', '#6edcaa', '#b9a8ff']
const BODIES = [
  'M50 8C76 8 90 30 90 56S74 94 50 94 10 82 10 56 24 8 50 8Z',
  'M22 16H78C88 16 92 24 92 34V80C92 90 86 94 76 94H24C14 94 8 90 8 80V34C8 24 12 16 22 16Z',
  'M50 6C58 6 62 14 68 24L92 76C97 88 90 94 78 94H22C10 94 3 88 8 76L32 24C38 14 42 6 50 6Z',
  'M30 14C38 2 62 2 70 14C88 12 98 30 90 44C100 60 92 80 76 82C70 96 30 96 24 82C8 80 0 60 10 44C2 30 12 12 30 14Z',
  'M14 50C14 22 30 10 50 10S86 22 86 50V90L74 82 62 92 50 82 38 92 26 82 14 90Z',
]
const INK = 'stroke="#1b1b2b" stroke-width="4.5" stroke-linecap="round" fill="none"'
const FACES = {
  asleep: `<path d="M29 53Q36 59 43 53M57 53Q64 59 71 53M46 69H54" ${INK}/>`,
  awake: `<circle cx="36" cy="51" r="5.5" fill="#1b1b2b"/><circle cx="64" cy="51" r="5.5" fill="#1b1b2b"/><path d="M44 67Q50 71 56 67" ${INK}/>`,
  happy: `<path d="M29 54Q36 44 43 54M57 54Q64 44 71 54" ${INK}/><path d="M38 64H62Q60 80 50 80T38 64Z" fill="#1b1b2b"/>`,
  cool: `<path d="M22 45H78V50Q76 62 64 62 54 62 52 51H48Q46 62 36 62 24 62 22 50Z" fill="#1b1b2b"/><path d="M42 71Q52 76 59 69" ${INK}/>`,
}
const SCREENS = { 'buddies-dark': '#1c2350', 'buddies-light': '#cdeeff', 'slate-dark': '#121a26', 'bloc-dark': '#000', 'comic-light': '#ffe14d', 'blank-light': '#fff', quick: '#0d1328', sweep: '#0d1328' }

const mode = new URLSearchParams(location.search).get('mode') ?? document.documentElement.dataset.mode ?? 'dark'
document.documentElement.dataset.mode = mode

for (const el of document.querySelectorAll('[data-buddy]')) {
  const [hue, mood] = el.dataset.buddy.split(' ')
  const up = mood === 'happy' || mood === 'cool'
  el.classList.add('buddy')
  el.innerHTML = `<svg viewBox="-12 -8 124 110"><ellipse cx="50" cy="95" rx="38" ry="5.5" opacity=".16"/><path d="${up ? 'M12 54Q-6 44-6 26M88 54Q106 44 106 26' : 'M12 58Q-4 66-4 80M88 58Q104 66 104 80'}" stroke="${POP[hue]}" stroke-width="9" stroke-linecap="round" fill="none"/><path d="${BODIES[hue]}" fill="${POP[hue]}"/><ellipse cx="27" cy="64" rx="7" ry="4.5" fill="#fff" opacity=".45"/><ellipse cx="73" cy="64" rx="7" ry="4.5" fill="#fff" opacity=".45"/>${FACES[mood]}</svg>`
}
for (const el of document.querySelectorAll('[data-shot]')) {
  const shot = el.dataset.shot.replace('MODE', mode)
  el.classList.add('phone')
  el.style.setProperty('--screen', SCREENS[el.dataset.screen ?? shot.replace(/^today-/, '')] ?? SCREENS[`buddies-${mode}`])
  el.innerHTML = `<div><img src="../../images/${shot}.png" alt=""></div>`
}
