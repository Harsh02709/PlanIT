// PlanIT by Harsh Khatri (@Harsh02709)
import { initializeApp } from '@firebase/app'
import {
  browserLocalPersistence,
  browserSessionPersistence,
  connectAuthEmulator,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  signInWithCredential,
  signInWithPopup,
} from '@firebase/auth'
import { connectFirestoreEmulator, getFirestore, type Firestore, type Timestamp } from '@firebase/firestore'
import type { Person, Project, Workspace } from '../model'

const env = import.meta.env
export const emulated = env.DEV && env.VITE_USE_EMULATORS === 'true'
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
  return signInWithPopup(auth, provider)
}
export type Client = Awaited<ReturnType<typeof client>>
export interface Space {
  paused?: boolean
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
  'auth/popup-closed-by-user':
    'Google sign-in closed. Keep the Google window open until you return to PlanIT. If it closes again, try a regular Chrome tab.',
  'auth/cancelled-popup-request': 'Another sign-in window opened. Finish signing in there or try again.',
  'auth/web-storage-unsupported': 'Sign-in needs browser storage. Try a regular Chrome or Safari tab.',
  'auth/unauthorized-domain':
    'The site owner must add this hostname to Firebase Authentication’s authorized domains.',
  'auth/operation-not-allowed':
    'This sign-in method is disabled. Try another method or contact the site owner.',
  'auth/invalid-email': 'Check the email address and try again.',
  'auth/invalid-credential': 'Check your email and password, or request a new sign-in link.',
  'auth/user-not-found': 'Check your email and password and try again.',
  'auth/wrong-password': 'Check your email and password and try again.',
  'auth/email-already-in-use': 'Could not create this account. Try signing in or resetting your password.',
  'auth/weak-password': 'Try a longer password with a mixture of letters, numbers and symbols.',
  'auth/password-does-not-meet-requirements':
    'Try a longer password with uppercase and lowercase letters, numbers and symbols.',
  'auth/user-disabled': 'Access to this account is disabled. Contact the site owner.',
  'auth/too-many-requests': 'Too many attempts. Wait a few minutes before trying again.',
  'auth/invalid-action-code': 'This link is invalid or has already been used. Request another one.',
  'auth/expired-action-code': 'This link has expired. Request another one.',
  'auth/unauthorized-continue-uri': 'The site owner needs to authorize this domain for Firebase email links.',
  'auth/quota-exceeded': 'The email sending limit has been reached. Try Google or use your password.',
  'auth/invalid-api-key': 'Firebase rejected the public app configuration. Check the web app settings.',
  'auth/network-request-failed': 'Could not reach the sign-in service. Check your connection and try again.',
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
