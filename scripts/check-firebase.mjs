// PlanIT by Harsh Khatri (@Harsh02709)
import { loadEnv } from 'vite'
import { deleteApp, initializeApp } from '@firebase/app'
import { getAuth } from '@firebase/auth'
import { getFirestore, terminate } from '@firebase/firestore'
import { readFileSync } from 'node:fs'

const env = loadEnv('production', process.cwd())
const projectId = env.VITE_FIREBASE_PROJECT_ID
const authDomain = env.VITE_FIREBASE_AUTH_DOMAIN
const apiKey = env.VITE_FIREBASE_API_KEY
const appId = env.VITE_FIREBASE_APP_ID

if (!projectId || !authDomain || !apiKey || !appId) {
  throw Error('Missing Firebase web settings. See .env.example and docs/FIREBASE.md.')
}
if (process.argv[2] && projectId !== process.argv[2]) throw Error('Unexpected Firebase project.')
if (authDomain.endsWith('.firebaseapp.com') && authDomain !== projectId + '.firebaseapp.com') {
  throw Error('The default sign-in domain does not match this project.')
}
if (!/^1:\d+:web:[a-f0-9]+$/i.test(appId) || !/^AIza[\w-]{35}$/.test(apiKey)) {
  throw Error('Check the Web app ID and public API key in Firebase Project settings.')
}
if (env.VITE_FIREBASE_MESSAGING_SENDER_ID && appId.split(':')[1] !== env.VITE_FIREBASE_MESSAGING_SENDER_ID) {
  throw Error('The Web app and messaging sender belong to different projects.')
}
const config = JSON.parse(readFileSync('firebase.json', 'utf8'))
if (!readFileSync(config.firestore.rules, 'utf8').includes("rules_version = '2'")) {
  throw Error('Check the Firestore rules file in firebase.json.')
}
JSON.parse(readFileSync(config.firestore.indexes, 'utf8'))
const app = initializeApp({ projectId, authDomain, appId, apiKey })
try {
  const auth = getAuth(app)
  const database = getFirestore(app)
  await auth.authStateReady()
  if (auth.app !== app || database.app !== app) throw Error('Firebase clients do not match.')
  console.log('Web configuration, Authentication and Firestore initialized locally for', projectId)
  console.log('This offline check does not verify Google login, deployed rules or network access.')
  await terminate(database)
} finally {
  await deleteApp(app)
}
