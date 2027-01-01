// Sample data for screenshots and testing only. Removed before the release build.
(() => {
  const pad = (n) => String(n).padStart(2, '0'), iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
  const day = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return iso(d) }
  const H = (id, name, type, schedule, start, target = 1) => ({ id, name, type, target, schedule, start: day(start), remindAt: null, pauses: [], order: id.charCodeAt(1) })
  const habits = [H('h1', 'Stretch', 'check', { kind: 'daily' }, -80), H('h2', 'Read', 'minutes', { kind: 'daily' }, -60, 20), H('h3', 'Gym', 'check', { kind: 'weekdays', days: [1, 3, 5] }, -70), H('h4', 'No smoking', 'quit', { kind: 'daily' }, -23), H('h5', 'Water the plants', 'check', { kind: 'every', n: 3 }, -30)]
  const entries = [], log = (h, n, value = 1, kind = 'log') => entries.push({ id: `${h}_${day(n)}`, habitId: h, date: day(n), value, kind })
  for (let i = -80; i < 0; i++) { if (i > -13 || (i * 7) % 5) log('h1', i); if (i >= -60 && (i > -4 || (i * 3) % 4)) log('h2', i, 20 + (i % 3)); if (i >= -70 && i % 9) log('h3', i); if (i >= -30 && (i + 30) % 3 === 0) log('h5', i) }
  log('h2', 0, 12)
  const lists = [{ id: 'l1', name: 'Home', color: '#5cb8e6', order: 1 }, { id: 'l2', name: 'Work', color: '#a48ff5', order: 2 }]
  const T = (id, title, p = {}) => ({ id, title, due: day(0), time: null, priority: 0, notes: '', subtasks: [], repeat: 'none', listId: null, remind: false, done: false, doneAt: null, nextId: null, order: Number(id.slice(1)), ...p })
  const tasks = [T('t1', 'Pay rent', { priority: 3, listId: 'l1', repeat: 'monthly' }), T('t2', 'Call the dentist', { time: '14:00', remind: true }), T('t3', 'Send the project update', { listId: 'l2', due: day(-1), subtasks: [{ id: 'a', text: 'Draft', done: true }, { id: 'b', text: 'Get numbers from Sam', done: false }] }), T('t4', 'Buy milk', { done: true, doneAt: Date.now() }), T('t5', 'Book train tickets', { due: day(4) }), T('t6', 'Sort old photos', { due: null })]
  for (let i = 1; i < 60; i++) if (i % 3) tasks.push(T(`t${100 + i}`, `Old task ${i}`, { due: day(-i), done: true, doneAt: Date.now() - i * 864e5 }))
  const meta = [{ id: 'settings', tone: 'motivating', mode: 'dark', accent: 'amber', taskDetail: 'full', summaryAt: null }]
  localStorage.setItem('tally-data', JSON.stringify({ tasks, habits, entries, lists, meta }))
})()
