// PlanIT by Harsh Khatri (@Harsh02709)
import type { User } from '@firebase/auth'
import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  writeBatch,
  type Firestore,
  type DocumentReference,
  type DocumentData,
} from '@firebase/firestore'

export const actions = {
  visit: 'Opened PlanIT',
  create: 'Created workspace',
  join: 'Joined workspace',
  project: 'Saved project',
  tasks: 'Updated tasks',
  post: 'Posted to discussion',
  invite: 'Managed an invitation',
  roles: 'Changed workspace roles',
}
export type ActionKind = keyof typeof actions

// No invitation tokens, page URLs or project content enter the activity stream.
export function activity(
  batch: { set: (ref: DocumentReference, data: DocumentData) => unknown },
  db: Firestore,
  uid: string,
  action: ActionKind,
  wid: string,
) {
  batch.set(doc(collection(db, 'platformActivity')), { uid, action, wid, at: serverTimestamp() })
}

export async function visit(db: Firestore, user: User) {
  const { signInProvider, claims } = await user.getIdTokenResult()
  const batch = writeBatch(db)
  batch.set(doc(db, 'platformUsers', user.uid), {
    name: (user.displayName || '').slice(0, 80),
    email: claims.email,
    provider: signInProvider,
    lastSeen: serverTimestamp(),
  })
  activity(batch, db, user.uid, 'visit', '')
  await batch.commit()
  return signInProvider
}

// The client has no write access to the owner document. Only a fresh, authorized
// server snapshot opens the panel. Loss of access immediately unmounts it.
export function watchOwner(
  db: Firestore,
  uid: string,
  update: (isOwner: boolean | undefined) => void,
  fail: (error: Error) => void,
) {
  return onSnapshot(
    doc(db, 'platform', 'owner'),
    { includeMetadataChanges: true },
    (snapshot) => {
      // A cached snapshot means the check is still pending, even if the UID matches.
      if (snapshot.metadata.fromCache || snapshot.metadata.hasPendingWrites) return update(undefined)
      update(snapshot.data()?.uid === uid)
    },
    (error) => {
      if (error.code === 'permission-denied') return update(false)
      update(undefined)
      fail(error)
    },
  )
}
export function watchBlock(
  db: Firestore,
  uid: string,
  update: (blocked: boolean) => void,
  fail: (error: Error) => void,
) {
  return onSnapshot(
    doc(db, 'platformBlocks', uid),
    { includeMetadataChanges: true },
    (snapshot) => {
      if (!snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites) update(snapshot.exists())
    },
    fail,
  )
}
