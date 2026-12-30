// PlanIT by Harsh Khatri (@Harsh02709)
import { activity } from './access'
import type { User } from '@firebase/auth'
import {
  arrayRemove,
  arrayUnion,
  collection,
  doc,
  getDocFromServer,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from '@firebase/firestore'
import { limits, uid, type Project, type Task, type Post } from '../model'
import {
  admin,
  message,
  type Actor,
  type Data,
  type Invitation,
  type LiveProject,
  type Profile,
  type Space,
} from './client'

const spaceRef = (db: Firestore, id: string) => doc(db, 'workspaces', id)
const inviteRef = (db: Firestore, key: string) => doc(db, 'invitations', key)
const profile = (user: User, invitation = '') => ({
  id: user.uid,
  name: user.displayName?.slice(0, 80) || 'Team member',
  hours: 6,
  title: '',
  skills: '',
  color: '#abd5f3',
  zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  joinedAt: serverTimestamp(),
  invitation,
})

export function watchSpaces(
  db: Firestore,
  id: string,
  next: (spaces: Space[]) => void,
  fail: (err: Error) => void,
) {
  const mine = query(collection(db, 'workspaces'), where('memberIds', 'array-contains', id), limit(100))
  return onSnapshot(
    mine,
    { includeMetadataChanges: true },
    (snapshot) => {
      if (!snapshot.metadata.hasPendingWrites && !snapshot.metadata.fromCache) {
        next(snapshot.docs.map((row) => ({ ...row.data(), id: row.id }) as Space))
      }
    },
    fail,
  )
}

// The roster and project listeners are replaced when membership or authority changes.
// Each visible project gets one bounded task listener, irrespective of task count.
export function watchSpace(
  db: Firestore,
  space: Space,
  user: User,
  next: (data: Data) => void,
  fail: (err: Error) => void,
) {
  const ref = spaceRef(db, space.id)
  let people: Profile[] | undefined
  let projects: LiveProject[] | undefined
  let closed = false
  const tasks = new Map<string, Task[]>()
  const posts = new Map<string, Post[]>()
  const subscriptions = new Map<string, Unsubscribe>()
  function publish() {
    if (closed || !people || !projects || projects.some((p) => !tasks.has(p.id))) return
    next({
      id: space.id,
      name: space.name,
      people,
      projects,
      tasks: projects.flatMap((p) => tasks.get(p.id)!),
      posts: projects.flatMap((p) => posts.get(p.id) || []),
    })
  }
  function error(err: Error) {
    if (closed) return
    closed = true
    fail(err)
  }
  const members = onSnapshot(
    query(collection(ref, 'members'), limit(200)),
    { includeMetadataChanges: true },
    (res) => {
      if (res.metadata.hasPendingWrites || res.metadata.fromCache) return
      people = res.docs
        .filter((row) => space.memberIds.includes(row.id))
        .map((row) => {
          const d = row.data()
          return {
            id: row.id,
            name: d.name,
            skills: d.skills,
            title: d.title,
            color: d.color,
            hours: d.hours,
            joinedAt: d.joinedAt,
            zone: d.zone,
            role: space.owner === row.id ? 'Owner' : space.admins.includes(row.id) ? 'Admin' : 'Member',
          }
        })
      publish()
    },
    error,
  )
  const visible = admin(space, user.uid) ? [] : [where('people', 'array-contains', user.uid)]
  const projectList = onSnapshot(
    query(collection(ref, 'projects'), ...visible, limit(50)),
    { includeMetadataChanges: true },
    (res) => {
      if (res.metadata.hasPendingWrites || res.metadata.fromCache) return
      projects = res.docs.map((row) => row.data() as LiveProject)
      if (
        projects.some(
          (p) =>
            p.sprints?.some(
              (s) =>
                !s ||
                [s.name, s.goal, s.start, s.due, s.notes, s.retrospective].some(
                  (value) => typeof value !== 'string',
                ),
            ) ||
            p.builds?.some(
              (b) =>
                !b ||
                typeof b.name !== 'string' ||
                typeof b.link !== 'string' ||
                typeof b.at !== 'number' ||
                !['Passed', 'Failed', 'Unknown'].includes(b.status),
            ),
        )
      ) {
        error(
          new Error(
            'A project contains invalid sprint or release data. Ask the workspace owner to check the record.',
          ),
        )
        return
      }
      for (const [id, stop] of subscriptions) {
        if (!projects.some((p) => p.id === id)) {
          stop()
          subscriptions.delete(id)
          tasks.delete(id)
          posts.delete(id)
        }
      }
      for (const p of projects) {
        if (subscriptions.has(p.id)) continue
        const feed = query(collection(ref, 'projects', p.id, 'tasks'), limit(limits.tasks))
        const stop = onSnapshot(
          feed,
          { includeMetadataChanges: true },
          (snapshot) => {
            if (snapshot.metadata.hasPendingWrites || snapshot.metadata.fromCache || !subscriptions.has(p.id))
              return
            const rows = snapshot.docs.map((row) => row.data() as Task)
            if (
              rows.some(
                (t) =>
                  t.depends.some((id) => typeof id !== 'string') ||
                  t.checklist.some(
                    (item) => !item || typeof item.text !== 'string' || typeof item.done !== 'boolean',
                  ),
              )
            ) {
              error(
                new Error(
                  'A task contains invalid checklist or dependency data. Ask the workspace owner to check the record.',
                ),
              )
              return
            }
            tasks.set(p.id, rows)
            publish()
          },
          error,
        )
        const discussion = query(
          collection(ref, 'projects', p.id, 'posts'),
          orderBy('at', 'desc'),
          limit(200),
        )
        const stopPosts = onSnapshot(
          discussion,
          { includeMetadataChanges: true },
          (snapshot) => {
            if (snapshot.metadata.hasPendingWrites || snapshot.metadata.fromCache || !subscriptions.has(p.id))
              return
            posts.set(
              p.id,
              snapshot.docs.map((row) => {
                const post = row.data()
                return { ...post, at: post.at.toMillis() } as Post
              }),
            )
            publish()
          },
          error,
        )
        subscriptions.set(p.id, () => {
          stop()
          stopPosts()
        })
      }
      publish()
    },
    error,
  )
  return () => {
    closed = true
    members()
    projectList()
    subscriptions.forEach((stop) => stop())
  }
}

export async function createSpace(db: Firestore, user: User, name: string) {
  const ref = spaceRef(db, uid())
  const batch = writeBatch(db)
  batch.set(ref, {
    name: name.trim(),
    owner: user.uid,
    admins: [],
    memberIds: [user.uid],
    nextOwner: '',
    createdAt: serverTimestamp(),
  })
  batch.set(doc(ref, 'members', user.uid), profile(user))
  activity(batch, db, user.uid, 'create', ref.id)
  await batch.commit()
  return ref.id
}
async function digest(token: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('')
}
export async function invite({ db, space, me }: Actor) {
  const token = uid().replaceAll('-', '') + uid().replaceAll('-', '')
  const batch = writeBatch(db)
  batch.set(inviteRef(db, await digest(token)), {
    wid: space.id,
    name: space.name,
    expiresAt: Timestamp.fromMillis(Date.now() + 48 * 3600000),
    createdAt: serverTimestamp(),
    claimedBy: '',
    revoked: false,
  })
  activity(batch, db, me.id, 'invite', space.id)
  await batch.commit()
  return location.origin + location.pathname + '#/invite/' + token
}
export function watchInvites(
  { db, space }: Actor,
  next: (rows: (Invitation & { id: string })[]) => void,
  fail: (e: Error) => void,
) {
  return onSnapshot(
    query(
      collection(db, 'invitations'),
      where('wid', '==', space.id),
      where('claimedBy', '==', ''),
      where('revoked', '==', false),
      limit(100),
    ),
    (snapshot) => {
      next(snapshot.docs.map((row) => ({ ...row.data(), id: row.id }) as Invitation & { id: string }))
    },
    fail,
  )
}
export async function revoke({ db, space, me }: Actor, key: string) {
  const batch = writeBatch(db)
  batch.update(inviteRef(db, key), { revoked: true })
  activity(batch, db, me.id, 'invite', space.id)
  await batch.commit()
}
function validInvite(invitation: Invitation | undefined) {
  if (
    !invitation ||
    invitation.revoked ||
    invitation.claimedBy ||
    invitation.expiresAt.toMillis() <= Date.now()
  ) {
    throw new Error(
      'This invitation is invalid, expired, revoked or already used. Ask a workspace admin for a new link.',
    )
  }
  return invitation
}
export async function preview(db: Firestore, token: string) {
  const ref = inviteRef(db, await digest(token))
  return validInvite((await getDocFromServer(ref)).data() as Invitation | undefined)
}
export async function claim(db: Firestore, user: User, token: string) {
  const key = await digest(token)
  const ref = inviteRef(db, key)
  const invitation = validInvite((await getDocFromServer(ref)).data() as Invitation | undefined)
  const space = spaceRef(db, invitation.wid)
  // Rules recheck expiry, revocation and single use when all three writes commit.
  const batch = writeBatch(db)
  batch.update(ref, { claimedBy: user.uid })
  batch.set(doc(space, 'members', user.uid), profile(user, key))
  batch.update(space, { memberIds: arrayUnion(user.uid) })
  activity(batch, db, user.uid, 'join', space.id)
  await batch.commit()
  return space.id
}
export async function updateProfile(
  { db, space, me }: Actor,
  data: Pick<Profile, 'name' | 'hours' | 'title' | 'skills' | 'zone'>,
) {
  await updateDoc(doc(spaceRef(db, space.id), 'members', me.id), data)
}
export async function membership(
  { db, space, me }: Actor,
  id: string,
  action: 'promote' | 'demote' | 'remove' | 'offer' | 'accept',
) {
  const ref = spaceRef(db, space.id)
  const batch = writeBatch(db)
  const updates = {
    promote: { admins: arrayUnion(id) },
    demote: { admins: arrayRemove(id) },
    remove: { memberIds: arrayRemove(id) },
    offer: { nextOwner: id },
    accept: { owner: me.id, admins: arrayRemove(me.id), nextOwner: '' },
  }
  batch.update(ref, updates[action])
  activity(batch, db, me.id, 'roles', space.id)
  await batch.commit()
}

export async function saveProject({ db, space, me }: Actor, data: Data, p: Project) {
  const ref = doc(spaceRef(db, space.id), 'projects', p.id)
  const existing = data.projects.find((item) => item.id === p.id)
  const version = existing ? ((p as LiveProject).revision ?? existing.revision) : 0
  if (!p.archived && !existing && data.projects.filter((item) => !item.archived).length >= limits.projects) {
    throw new Error('Archive another project before creating a new one.')
  }
  if (
    data.tasks.some(
      (t) => t.projectId === p.id && !t.archived && t.assignee && !p.people.includes(t.assignee),
    )
  ) {
    throw new Error('Reassign the person’s tasks before removing them from this project.')
  }
  const people = existing ? p.people : [...new Set([...p.people, me.id])]
  try {
    const batch = writeBatch(db)
    batch.set(ref, { ...p, people, revision: version + 1, modified: serverTimestamp() })
    activity(batch, db, me.id, 'project', space.id)
    await batch.commit()
  } catch (e) {
    throw new Error(message(e))
  }
}

export async function saveTasks({ db, me, space }: Actor, data: Data, tasks: Task[]) {
  if (!tasks.length) return
  const ids = new Set(tasks.map((t) => t.id))
  const p = data.projects.find((item) => item.id === tasks[0].projectId)
  const projectId = tasks[0].projectId
  if (
    !projectId ||
    tasks.some((t) => t.projectId !== projectId) ||
    tasks.length > limits.rows ||
    ids.size !== tasks.length
  ) {
    throw new Error('Choose up to 200 distinct tasks in one project.')
  }
  const count = data.tasks.filter((t) => t.projectId === projectId && !ids.has(t.id)).length + tasks.length
  if (count > limits.tasks) throw new Error('This project has reached its task limit.')
  const ref = doc(spaceRef(db, space.id), 'projects', projectId)
  const previous = new Map(data.tasks.map((t) => [t.id, t]))
  const graphChanged = tasks.some((t) => {
    const original = previous.get(t.id)
    return (
      !original ||
      t.archived !== original.archived ||
      t.parent !== original.parent ||
      JSON.stringify(t.depends) !== JSON.stringify(original.depends)
    )
  })
  try {
    await runTransaction(db, async (tx) => {
      const revision = (await tx.get(ref)).data()?.revision
      if (revision !== (p?.revision ?? 1))
        throw new Error('Project membership or settings changed. Reopen this project and retry.')
      const records = tasks.map((t) => doc(ref, 'tasks', t.id))
      // Rules reject an existing document on a version-1 write. No per-row reads for new imports.
      await Promise.all(
        tasks.map(async (t, i) => {
          if (t.version && (await tx.get(records[i])).data()?.version !== t.version) {
            throw new Error('Someone else changed this task. Reopen it and reapply your changes.')
          }
        }),
      )
      // Dependency edits made against the same project snapshot cannot both commit.
      activity(tx, db, me.id, 'tasks', space.id)
      if (graphChanged) tx.update(ref, { revision: revision + 1, modified: serverTimestamp() })
      tasks.forEach((t, i) =>
        tx.set(records[i], {
          ...t,
          version: t.version + 1,
          updatedBy: me.id,
          updatedAt: Date.now(),
          modified: serverTimestamp(),
        }),
      )
    })
  } catch (e) {
    throw new Error(message(e))
  }
}

export async function savePost({ db, me, space }: Actor, post: Post) {
  const ref = doc(spaceRef(db, space.id), 'projects', post.projectId, 'posts', post.id)
  try {
    const batch = writeBatch(db)
    batch.set(ref, { ...post, by: me.id, at: serverTimestamp() })
    activity(batch, db, me.id, 'post', space.id)
    await batch.commit()
  } catch (e) {
    throw new Error(message(e))
  }
}
