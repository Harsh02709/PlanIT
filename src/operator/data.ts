// PlanIT by Harsh Khatri (@Harsh02709)
import {
  collection,
  doc,
  documentId,
  getCountFromServer,
  getDocFromServer,
  getDocsFromServer,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  startAfter,
  where,
  type Firestore,
  type QueryDocumentSnapshot,
  type Timestamp,
  type QueryConstraint,
} from '@firebase/firestore'
import { actions, type ActionKind } from '../live/access'

export type Directory = 'Users' | 'Visited today' | 'Workspaces' | 'Activity' | 'Suspended'
export type RecordRow = {
  id: string
  title: string
  subtitle: string
  detail: string
  restricted?: boolean
  time?: number
  uid?: string
  wid?: string
  members?: string[]
}

type Entry = { email: string; name: string; lastSeen: Timestamp; provider: string }
const pageSize = 24
const paths = {
  Users: ['platformUsers', 'lastSeen'],
  'Visited today': ['platformUsers', 'lastSeen'],
  Suspended: ['platformBlocks', 'at'],
  Workspaces: ['workspaces', 'createdAt'],
  Activity: ['platformActivity', 'at'],
}

// A page contains at most 24 rows. Batch the label lookups for that page only.
async function labels(db: Firestore, path: string, ids: string[]) {
  const keys = [...new Set(ids.filter(Boolean))]
  if (!keys.length) return new Map()
  const snap = await getDocsFromServer(query(collection(db, path), where(documentId(), 'in', keys)))
  return new Map(snap.docs.map((d) => [d.id, d.data()]))
}

export async function readPage(
  db: Firestore,
  tab: Directory,
  cursor?: QueryDocumentSnapshot,
  size = pageSize,
) {
  const [path, field] = paths[tab]
  const order = orderBy(field, 'desc')
  const midnight = new Date()
  midnight.setHours(0, 0, 0, 0)
  const from = tab === 'Visited today' ? [where('lastSeen', '>=', midnight)] : []
  const snapshot = await getDocsFromServer(
    query(collection(db, path), ...from, order, ...(cursor ? [startAfter(cursor)] : []), limit(size)),
  )
  const docs = snapshot.docs
  const [people, teams, blocks] = await Promise.all([
    labels(
      db,
      'platformUsers',
      docs.map((d) => (tab === 'Suspended' ? d.id : d.get('uid') || d.get('owner'))),
    ),
    labels(
      db,
      'workspaces',
      docs.map((d) => d.get('wid')),
    ),
    labels(db, 'platformBlocks', path === 'platformUsers' ? docs.map((d) => d.id) : []),
  ])
  const rows = docs.map((d): RecordRow => {
    const data = d.data({ serverTimestamps: 'estimate' })
    const id = d.id
    const time = data[field]?.toMillis()
    if (tab === 'Activity') {
      return {
        id,
        time,
        uid: data.uid,
        wid: data.wid,
        title: people.get(data.uid)?.email || data.uid,
        subtitle: actions[data.action as ActionKind],
        detail: teams.get(data.wid)?.name || data.wid,
      }
    }
    if (tab === 'Workspaces') {
      const count = data.memberIds.length
      return {
        id,
        time,
        title: data.name,
        subtitle: people.get(data.owner)?.email || data.owner,
        detail: count + (count === 1 ? ' member' : ' members'),
        restricted: !!data.paused,
        members: data.memberIds,
        uid: data.owner,
      }
    }
    const profile = (tab === 'Suspended' ? people.get(id) : data) as Entry | undefined
    return {
      id,
      time,
      uid: id,
      title: profile?.email || id,
      subtitle: profile?.name || '',
      detail: !profile ? 'UID only' : profile.provider === 'google.com' ? 'Google' : 'Email',
      restricted: tab === 'Suspended' || blocks.has(id),
    }
  })
  return { rows, next: docs.length === size ? docs.at(-1) : undefined }
}

export async function overview(db: Firestore) {
  async function count(path: string, ...filters: QueryConstraint[]) {
    return (await getCountFromServer(query(collection(db, path), ...filters))).data().count
  }
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const days = Array.from({ length: 8 }, (_, index) => {
    const date = new Date(today)
    date.setDate(today.getDate() + index - 6)
    return date
  })
  const [users, workspaces, suspended, active, events, week] = await Promise.all([
    count('platformUsers'),
    count('workspaces'),
    count('platformBlocks'),
    count('platformUsers', where('lastSeen', '>=', today)),
    readPage(db, 'Activity', undefined, 5),
    Promise.all(
      days.slice(0, -1).map(async (day, index) => ({
        day,
        total: await count('platformActivity', where('at', '>=', day), where('at', '<', days[index + 1])),
      })),
    ),
  ])
  return { users, workspaces, suspended, active, events: events.rows, week }
}

export async function memberEmails(db: Firestore, ids: string[]) {
  const accounts = await labels(db, 'platformUsers', ids)
  return new Map(ids.map((id) => [id, String(accounts.get(id)?.email || id)]))
}

export async function lookup(db: Firestore, id: string): Promise<RecordRow> {
  if (!/^[^/\s]{1,128}$/.test(id) || id === '.' || id === '..')
    throw Error('Enter a valid Firebase User UID.')
  const [profile, block] = await Promise.all([
    getDocFromServer(doc(db, 'platformUsers', id)),
    getDocFromServer(doc(db, 'platformBlocks', id)),
  ])
  return {
    id,
    uid: id,
    title: profile.get('email') || id,
    subtitle: profile.get('name') || '',
    detail: profile.exists() ? (profile.get('provider') === 'google.com' ? 'Google' : 'Email') : 'UID only',
    restricted: block.exists(),
    time: profile.get('lastSeen')?.toMillis(),
  }
}

export async function moderate(db: Firestore, actor: string, row: RecordRow) {
  const workspace = !!row.members
  if (!workspace && actor === row.id) throw Error('You cannot suspend your own account.')
  const ref = doc(db, workspace ? 'workspaces' : 'platformBlocks', row.id)
  await runTransaction(db, async (tx) => {
    const snapshot = await tx.get(ref)
    const restricted = workspace ? !!snapshot.get('paused') : snapshot.exists()
    if (restricted !== row.restricted) throw Error('Access changed. Refresh and try again.')
    if (workspace) tx.update(ref, { paused: !restricted })
    else if (restricted) tx.delete(ref)
    else tx.set(ref, { at: serverTimestamp() })
  })
}
