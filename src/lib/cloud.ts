import { Capacitor } from '@capacitor/core'
import { initializeApp } from 'firebase/app'
import {
  EmailAuthProvider, GoogleAuthProvider, browserPopupRedirectResolver, connectAuthEmulator, deleteUser, reauthenticateWithCredential, reauthenticateWithPopup, createUserWithEmailAndPassword, indexedDBLocalPersistence, initializeAuth,
  onAuthStateChanged, sendPasswordResetEmail, signInWithCredential, signInWithEmailAndPassword, signInWithPopup, signOut, type Auth,
} from 'firebase/auth'
import {
  clearIndexedDbPersistence, collection, connectFirestoreEmulator, doc, getDocsFromServer, initializeFirestore, onSnapshot, persistentLocalCache, persistentMultipleTabManager,
  terminate, waitForPendingWrites, writeBatch, type Firestore,
} from 'firebase/firestore'
import {
  allWrites, clearLocal, emptyData, getState, hasAny, readLocal, reportError, setState, startLocal, useBackend, type Backend, type Write,
} from './store'
import { knownLook, type Coll } from './types'

const env = import.meta.env
const emulated = env.VITE_EMULATOR === '1'
export const connected = emulated || Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID)

/** A field every complete document has. A late change to a deleted document briefly leaves one without it. */
const REQUIRED: Record<Coll, string> = { tasks: 'title', habits: 'schedule', entries: 'date', lists: 'name', meta: 'tone' }

let auth: Auth
let db: Firestore

async function commit(uid: string, writes: Write[]) {
  // Firestore takes at most 500 writes per batch.
  const jobs: Promise<void>[] = []
  for (let i = 0; i < writes.length; i += 450) {
    const batch = writeBatch(db)
    for (const w of writes.slice(i, i + 450)) {
      const ref = doc(db, 'users', uid, w.coll, w.id)
      if (w.data) batch.set(ref, w.data, { mergeFields: Object.keys(w.data) })
      else batch.delete(ref)
    }
    jobs.push(batch.commit())
  }
  await Promise.all(jobs)
}

function cloudBackend(uid: string): Backend {
  const waiting = new Set<Coll>(Object.keys(emptyData()) as Coll[])
  const pending = new Set<Coll>()
  let migrated = false
  const stops = [...waiting].map((coll) =>
    onSnapshot(
      collection(db, 'users', uid, coll),
      { includeMetadataChanges: true },
      (snap) => {
        setState({ [coll]: snap.docs.map((d) => d.data()).filter((d) => REQUIRED[coll] in d) })
        if (snap.metadata.hasPendingWrites) pending.add(coll)
        else pending.delete(coll)
        // An empty cache on a new phone is not an empty account, so wait for the server before trusting it.
        if (!snap.metadata.fromCache || (coll === 'meta' && !snap.empty)) waiting.delete(coll)
        const known = getState().meta.length > 0 || !waiting.has('meta')
        setState({ phase: known ? 'ready' : 'offline', sync: pending.size ? 'saving' : 'synced' })
        if (!migrated && !waiting.has('meta')) {
          migrated = true
          void moveLocalData(uid).catch(reportError)
        }
      },
      (e) => {
        console.error(e)
        setState({ sync: 'error' })
      },
    ),
  )
  return { write: (w) => commit(uid, w), stop: () => stops.forEach((f) => f()) }
}

/** Anything created before Firebase was connected moves into the account on first sign-in. */
async function moveLocalData(uid: string) {
  const local = readLocal()
  if (!hasAny(local)) return
  local.meta = getState().meta.length ? [] : local.meta.map(knownLook)
  // One document the rules refuse would hold back all the others.
  local.tasks = local.tasks.map((t) => ({ ...t, subtasks: t.subtasks.slice(0, 100) }))
  local.habits = local.habits.map((h) => ({ ...h, target: Math.max(1, h.target) }))
  await commit(uid, allWrites(local))
  clearLocal()
}

export function start() {
  if (!connected) return startLocal()
  const app = initializeApp(
    emulated
      ? { apiKey: 'demo', projectId: 'demo-tally', authDomain: 'localhost' }
      : {
          apiKey: env.VITE_FIREBASE_API_KEY,
          authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
          projectId: env.VITE_FIREBASE_PROJECT_ID,
          appId: env.VITE_FIREBASE_APP_ID,
        },
  )
  auth = initializeAuth(app, { persistence: indexedDBLocalPersistence })
  db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }), ignoreUndefinedProperties: true })
  if (emulated) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    connectFirestoreEmulator(db, '127.0.0.1', 8080)
  }
  onAuthStateChanged(auth, (user) => {
    useBackend(null)
    setState({ ...emptyData(), phase: user ? 'loading' : 'auth', sync: 'synced', email: user?.email ?? null })
    if (user) useBackend(cloudBackend(user.uid))
  })
}

export const signIn = (email: string, password: string) => signInWithEmailAndPassword(auth, email, password)
export const signUp = (email: string, password: string) => createUserWithEmailAndPassword(auth, email, password)
export const resetPassword = (email: string) => sendPasswordResetEmail(auth, email)
const native = Capacitor.isNativePlatform()
async function googleCredential() {
  const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication')
  const { credential } = await FirebaseAuthentication.signInWithGoogle()
  if (!credential?.idToken) throw new Error('Google returned no sign-in token')
  return GoogleAuthProvider.credential(credential.idToken)
}
export const signInWithGoogle = async () =>
  native ? signInWithCredential(auth, await googleCredential()) : signInWithPopup(auth, new GoogleAuthProvider(), browserPopupRedirectResolver)

export const usesPassword = () => auth.currentUser?.providerData.some((p) => p.providerId === 'password') ?? false
/** Deletes every document, then the account. Firebase only allows it right after signing in, so that comes first. */
export async function deleteAccount(password?: string) {
  const user = auth.currentUser!
  if (password !== undefined) await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email!, password))
  else if (native) await reauthenticateWithCredential(user, await googleCredential())
  else await reauthenticateWithPopup(user, new GoogleAuthProvider(), browserPopupRedirectResolver)
  // Stop listening, or the emptying account would look like a new one and open setup.
  useBackend(null)
  try {
    for (const coll of Object.keys(emptyData()) as Coll[]) {
      const { docs } = await getDocsFromServer(collection(db, 'users', user.uid, coll))
      await commit(user.uid, docs.map((d) => ({ coll, id: d.id, data: null })))
    }
    await deleteUser(user)
  } catch (e) {
    useBackend(cloudBackend(user.uid))
    throw e
  }
  clearLocal()
  await forget()
}

/** A browser may be shared, so signing out there also removes the offline copy of the data. */
async function forget() {
  if (native) return
  try {
    await terminate(db)
    await clearIndexedDbPersistence(db)
  } catch (e) {
    // Another open tab still holds the copy.
    console.error(e)
  }
  location.reload()
}

/** Resolves false when unsent changes are still waiting for a connection. */
export const allSent = () =>
  Promise.race([
    waitForPendingWrites(db).then(() => true),
    new Promise<boolean>((r) => setTimeout(() => r(false), 2500)),
  ])
/** `sent` is false when changes are still waiting; those must stay here or they would be lost. */
export async function logOut(sent: boolean) {
  await signOut(auth)
  if (sent) await forget()
}

export const authMessage = (e: unknown) => {
  const code = (e as { code?: string }).code ?? ''
  if (/invalid-credential|wrong-password|user-not-found/.test(code)) return 'That email and password don’t match an account.'
  if (/email-already-in-use/.test(code)) return 'This email already has an account. Sign in instead.'
  if (/weak-password/.test(code)) return 'Use at least 6 characters for the password.'
  if (/invalid-email/.test(code)) return 'Enter a full email address, like name@example.com.'
  if (/popup-blocked/.test(code)) return 'Your browser blocked Google’s window. Allow pop-ups for Tally, then try again.'
  if (/unauthorized-domain/.test(code)) return 'Google sign-in isn’t set up for this web address yet. Use your email instead.'
  if (/network/.test(code)) return 'No connection. Signing in needs the internet; after that Tally works offline.'
  if (/too-many/.test(code)) return 'Too many attempts. Wait a few minutes, then try again.'
  return 'Sign-in didn’t finish. Try again.'
}
