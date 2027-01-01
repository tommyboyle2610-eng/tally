import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { deleteDoc, doc, getDoc, getDocs, collection, setDoc, updateDoc } from 'firebase/firestore'
import { readFileSync } from 'node:fs'
import { afterAll, beforeAll, describe, it } from 'vitest'
import { newTask } from '../../src/lib/actions'
import { defaultSettings, THEME_IDS } from '../../src/lib/types'

let env: RulesTestEnvironment
beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-rules', firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 } })
})
afterAll(() => env.cleanup())
const as = (uid: string) => env.authenticatedContext(uid).firestore()
const task = { ...newTask({ title: 'Rent', due: '2027-01-01', time: '09:00' }), id: 't1' }
const habit = { id: 'h1', name: 'Read', type: 'check', target: 1, schedule: { kind: 'weekdays', days: [1] }, start: '2027-01-01', remindAt: null, pauses: [], order: 1 }
const entry = { id: 'h1_2027-01-01', habitId: 'h1', date: '2027-01-01', value: 1, kind: 'log' }

describe('firestore rules', () => {
  it('lets owners write every kind of document the app creates', async () => {
    const db = as('ann')
    await assertSucceeds(setDoc(doc(db, 'users/ann/tasks/t1'), task))
    await assertSucceeds(updateDoc(doc(db, 'users/ann/tasks/t1'), { order: 1.5 }))
    await assertSucceeds(updateDoc(doc(db, 'users/ann/tasks/t1'), { monthDay: 31 }))
    await assertFails(updateDoc(doc(db, 'users/ann/tasks/t1'), { monthDay: 32 }))
    await assertSucceeds(updateDoc(doc(db, 'users/ann/tasks/t1'), { remindBefore: 1440 }))
    await assertFails(updateDoc(doc(db, 'users/ann/tasks/t1'), { remindBefore: 1441 }))
    const { remindBefore: _lead, ...beforeLeads } = task
    await assertSucceeds(setDoc(doc(db, 'users/ann/tasks/t1'), beforeLeads))
    await assertSucceeds(setDoc(doc(db, 'users/ann/habits/h1'), habit))
    await assertSucceeds(setDoc(doc(db, `users/ann/entries/${entry.id}`), entry))
    await assertSucceeds(setDoc(doc(db, 'users/ann/lists/l1'), { id: 'l1', name: 'Home', color: '#fff', order: 1 }))
    await assertSucceeds(setDoc(doc(db, 'users/ann/habits/h1'), { ...habit, hue: 4 }))
    await assertFails(setDoc(doc(db, 'users/ann/habits/h1'), { ...habit, hue: 5 }))
    for (const theme of THEME_IDS) await assertSucceeds(setDoc(doc(db, 'users/ann/meta/settings'), { ...defaultSettings, theme }))
    await assertFails(setDoc(doc(db, 'users/ann/meta/settings'), { ...defaultSettings, theme: 'neon' }))
    await assertFails(setDoc(doc(db, 'users/ann/meta/settings'), { ...defaultSettings, dayEnd: 5 }))
    const { dayEnd: _, ...older } = defaultSettings
    await assertSucceeds(setDoc(doc(db, 'users/ann/meta/settings'), older))
    await assertSucceeds(setDoc(doc(db, 'users/ann/meta/settings'), defaultSettings))
    for (const c of ['tasks', 'habits', 'entries', 'lists', 'meta']) await assertSucceeds(getDocs(collection(db, `users/ann/${c}`)))
    await assertSucceeds(deleteDoc(doc(db, 'users/ann/lists/l1')))
  })
  it('keeps everyone else out', async () => {
    for (const db of [as('bob'), env.unauthenticatedContext().firestore()]) {
      await assertFails(getDoc(doc(db, 'users/ann/tasks/t1')))
      await assertFails(setDoc(doc(db, 'users/ann/tasks/t1'), task))
      await assertFails(deleteDoc(doc(db, 'users/ann/tasks/t1')))
      await assertFails(getDocs(collection(db, 'users/ann/meta')))
    }
  })
  it('rejects malformed data on create and update', async () => {
    const db = as('ann')
    const ref = doc(db, 'users/ann/tasks/t1')
    await assertFails(updateDoc(ref, { title: 'x'.repeat(501) }))
    await assertFails(updateDoc(ref, { done: 'yes' }))
    await assertFails(updateDoc(ref, { admin: true }))
    await assertFails(updateDoc(ref, { priority: 9 }))
    await assertFails(setDoc(doc(db, 'users/ann/tasks/other'), task))
    await assertFails(setDoc(doc(db, 'users/ann/entries/wrong'), { ...entry, id: 'wrong' }))
    await assertFails(setDoc(doc(db, 'users/ann/meta/other'), { ...defaultSettings, id: 'other' }))
    await assertFails(setDoc(doc(db, 'users/ann/stuff/x'), { a: 1 }))
  })
})
