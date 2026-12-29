import { initializeApp } from 'firebase/app'
import {
  browserLocalPersistence,
  browserSessionPersistence,
  connectAuthEmulator,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  signInWithCredential,
  signInWithPopup,
} from 'firebase/auth'
import { connectFirestoreEmulator, getFirestore, type Firestore, type Timestamp } from 'firebase/firestore'
import type { Person, Project, Workspace } from '../model'

const env = import.meta.env
export const emulated = env.VITE_USE_EMULATORS === 'true'
const options = emulated
  ? {
      apiKey: 'demo-planit',
      projectId: 'demo-planit',
      authDomain: 'demo-planit.firebaseapp.com',
      appId: 'demo-planit',
    }
  : {
      apiKey: env.VITE_FIREBASE_API_KEY,
      projectId: env.VITE_FIREBASE_PROJECT_ID,
      authDomain: env.VITE_FIREBASE_AUTH_DOMAIN,
      appId: env.VITE_FIREBASE_APP_ID,
      storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
    }

function initialize() {
  if (!options.apiKey || !options.projectId || !options.authDomain || !options.appId) {
    throw new Error(
      'Live workspaces need a Firebase web configuration. Check the four required VITE_FIREBASE settings and rebuild.',
    )
  }
  const app = initializeApp(options)
  const auth = getAuth(app)
  const db = getFirestore(app)
  if (emulated) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
    connectFirestoreEmulator(db, '127.0.0.1', 8086)
  }
  return { auth, db }
}
let instance: ReturnType<typeof initialize> | undefined
export async function client(remember: boolean) {
  instance ??= initialize()
  await instance.auth.authStateReady()
  if (!instance.auth.currentUser) {
    await setPersistence(instance.auth, remember ? browserLocalPersistence : browserSessionPersistence)
  }
  return instance
}
export async function googleLogin(auth: Client['auth'], testName: string) {
  if (emulated) {
    // Only sent to the local Auth Emulator. The production path always opens Google.
    const sub = testName
      .trim()
      .replace(/[^a-zA-Z0-9]/g, '')
      .toLowerCase()
    if (!sub) throw new Error('Enter a test name with letters or numbers.')
    const credential = GoogleAuthProvider.credential(
      JSON.stringify({
        sub,
        name: testName.trim(),
        email: sub + '@example.test',
        email_verified: true,
      }),
    )
    return signInWithCredential(auth, credential)
  }
  const provider = new GoogleAuthProvider()
  provider.setCustomParameters({ prompt: 'select_account' })
  return signInWithPopup(auth, provider)
}
export type Client = Awaited<ReturnType<typeof client>>
export interface Space {
  id: string
  name: string
  memberIds: string[]
  owner: string
  admins: string[]
  nextOwner: string
}
export interface Invitation {
  wid: string
  name: string
  expiresAt: Timestamp
  claimedBy: string
  revoked: boolean
}
export interface Profile extends Person {
  joinedAt: Timestamp
  zone: string
}
export interface LiveProject extends Project {
  revision: number
}
export interface Data extends Workspace {
  people: Profile[]
  projects: LiveProject[]
}
export interface Actor {
  db: Firestore
  space: Space
  me: Profile
}
export function admin(space: Space, id: string) {
  return space.owner === id || space.admins.includes(id)
}

const explanations: Record<string, string> = {
  'auth/popup-blocked':
    'Your browser blocked the Google window. Allow pop-ups for this site or open this page in Safari or Chrome and try again.',
  'auth/popup-closed-by-user': 'Sign-in closed before it finished. Try again in a regular browser tab.',
  'auth/unauthorized-domain':
    'The site owner must add this hostname to Firebase Authentication’s authorized domains.',
  'auth/operation-not-allowed': 'The site owner needs to enable Google sign-in in Firebase Authentication.',
  'auth/invalid-api-key': 'Firebase rejected the public app configuration. Check the web app settings.',
  'auth/network-request-failed': 'Could not reach Google. Check your connection and try again.',
  'permission-denied':
    'Access denied. Check your role, reload for recent changes, or ask the owner to verify Firestore rules.',
  'resource-exhausted':
    'The workspace has reached a Firebase limit. Please try later or ask the owner to check usage.',
  unavailable: 'Cloud sync is offline. Check your connection and retry.',
  aborted: 'A teammate updated this record. Reload it and reapply your changes.',
}
export function message(error: unknown) {
  const code = (error as { code?: string })?.code
  if (code)
    return explanations[code] || 'The operation failed (' + code + '). Check your settings and try again.'
  return error instanceof Error ? error.message : 'Cloud sync failed. Please retry.'
}
