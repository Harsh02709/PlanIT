// PlanIT by Harsh Khatri (@Harsh02709)
import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import {
  Timestamp,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  setLogLevel,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'

const path = 'workspaces/w'
const project = path + '/projects/p'
const task = project + '/tasks/t'
const invited = 'a'.repeat(64)
const invitePath = 'invitations/' + invited
let env, owner, member, leader, other, admin
const identity = (id, provider = 'google.com') =>
  env.authenticatedContext(id, { firebase: { sign_in_provider: provider } }).firestore()
const account = (id, provider = 'google.com', verified = true) =>
  env
    .authenticatedContext(id, {
      firebase: { sign_in_provider: provider },
      email: id + '@example.test',
      email_verified: verified,
    })
    .firestore()
const operatorPath = 'platform/owner'
async function appointOperator() {
  await env.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), operatorPath), { uid: 'operator' })
  })
  return account('operator')
}
const visit = (uid) => ({ uid, action: 'visit', wid: '', at: serverTimestamp() })
const directory = (uid) => ({
  email: uid + '@example.test',
  name: uid,
  provider: 'google.com',
  lastSeen: serverTimestamp(),
})
function profile(id, key = '') {
  return {
    id,
    name: id,
    title: '',
    skills: '',
    hours: 6,
    color: '#aaaaaa',
    zone: 'UTC',
    joinedAt: serverTimestamp(),
    invitation: key,
  }
}
function invitation() {
  return {
    wid: 'w',
    name: 'Studio',
    expiresAt: Timestamp.fromMillis(Date.now() + 3600000),
    createdAt: serverTimestamp(),
    revoked: false,
    claimedBy: '',
  }
}
function workspace() {
  return {
    name: 'Studio',
    memberIds: ['owner'],
    owner: 'owner',
    admins: [],
    nextOwner: '',
    createdAt: serverTimestamp(),
  }
}
function projectData() {
  return {
    id: 'p',
    name: 'Project',
    description: '',
    goal: '',
    start: '',
    due: '',
    color: '#343434',
    people: ['owner', 'member', 'leader'],
    leaders: ['leader'],
    archived: false,
    days: [1, 2, 3, 4, 5],
    zone: 'UTC',
    review: true,
    revision: 1,
    modified: serverTimestamp(),
  }
}
function record(id = 't') {
  return {
    id,
    code: id,
    projectId: 'p',
    name: 'Draft',
    description: '',
    assignee: 'member',
    priority: 'Medium',
    status: 'To Do',
    start: '',
    due: '',
    duration: 1,
    hours: 2,
    category: '',
    depends: [],
    review: true,
    blocker: '',
    comments: [],
    submissions: [],
    checklist: [],
    archived: false,
    version: 1,
    createdAt: 1,
    updatedAt: 1,
    updatedBy: 'owner',
    type: 'Task',
    labels: '',
    parent: '',
    points: 0,
    sprint: '',
    modified: serverTimestamp(),
  }
}
function draft() {
  return {
    by: 'member',
    at: 2,
    note: 'See the mockup\nand feedback',
    link: 'https://example.test/design',
    decision: '',
    reviewer: '',
    reason: '',
    reviewedAt: 0,
  }
}
function change(db, who, version, fields) {
  return updateDoc(doc(db, task), {
    updatedBy: who,
    version,
    updatedAt: Date.now(),
    modified: serverTimestamp(),
    ...fields,
  })
}
function redeem(db, id, key = invited) {
  const batch = writeBatch(db)
  batch.set(doc(db, path + '/members/' + id), profile(id, key))
  batch.update(doc(db, path), { memberIds: arrayUnion(id) })
  batch.update(doc(db, 'invitations/' + key), { claimedBy: id })
  return batch.commit()
}
before(async () => {
  // Never connect the negative tests to a production backend.
  assert.match(process.env.FIRESTORE_EMULATOR_HOST || '', /^(localhost|127\.0\.0\.1):\d+$/)
  setLogLevel('silent')
  env = await initializeTestEnvironment({
    projectId: 'demo-planit',
    firestore: { rules: await readFile(new URL('../../firestore.rules', import.meta.url), 'utf8') },
  })
  owner = identity('owner')
  leader = identity('leader')
  member = identity('member')
  other = identity('other')
  admin = identity('admin')
})
beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore()
    const batch = writeBatch(db)
    const memberIds = ['owner', 'admin', 'member', 'leader']
    batch.set(doc(db, path), { ...workspace(), memberIds, admins: ['admin'] })
    for (const id of memberIds) batch.set(doc(db, path + '/members/' + id), profile(id))
    batch.set(doc(db, project), projectData())
    batch.set(doc(db, project + '2'), {
      ...projectData(),
      id: 'p2',
      people: ['owner', 'leader'],
      leaders: [],
    })
    batch.set(doc(db, task), record())
    await batch.commit()
  })
})
after(async () => {
  await env?.cleanup()
})

test('atomic creation, private directory and scoped project lists', async () => {
  const w = 'workspaces/new'
  await assertFails(setDoc(doc(owner, w), workspace()))
  const batch = writeBatch(owner)
  batch.set(doc(owner, w), workspace())
  batch.set(doc(owner, w + '/members/owner'), profile('owner'))
  await assertSucceeds(batch.commit())
  await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(), path)))
  await assertFails(getDoc(doc(identity('member', 'password'), path)))
  await assertFails(getDocs(collection(member, 'workspaces')))
  await assertSucceeds(
    getDocs(query(collection(member, 'workspaces'), where('memberIds', 'array-contains', 'member'))),
  )
  await assertFails(getDocs(collection(member, path + '/projects')))
  await assertFails(getDoc(doc(member, project + '2')))
  await assertSucceeds(
    getDocs(query(collection(member, path + '/projects'), where('people', 'array-contains', 'member'))),
  )
  await assertSucceeds(getDocs(collection(admin, path + '/projects')))
  await assertSucceeds(getDocs(collection(member, project + '/tasks')))
  await assertSucceeds(updateDoc(doc(member, path + '/members/member'), { hours: 4 }))
  await assertFails(updateDoc(doc(member, path + '/members/member'), { email: 'private@example.test' }))
  await assertFails(updateDoc(doc(member, path + '/members/member'), { role: 'Owner' }))
  for (const target of [path, path + '/members/member', project, task])
    await assertFails(getDoc(doc(other, target)))
  await assertFails(getDocs(collection(other, project + '/tasks')))
  await assertFails(updateDoc(doc(other, task), { name: 'Mine' }))
})

test('only admins can issue links or see the list, revoked and expired grants fail', async () => {
  await assertFails(setDoc(doc(member, invitePath), invitation()))
  await assertSucceeds(setDoc(doc(admin, invitePath), invitation()))
  await assertFails(getDocs(collection(other, 'invitations')))
  await assertSucceeds(getDocs(query(collection(admin, 'invitations'), where('wid', '==', 'w'))))
  await assertFails(updateDoc(doc(other, invitePath), { claimedBy: 'other' }))
  await assertSucceeds(updateDoc(doc(owner, invitePath), { revoked: true }))
  await assertFails(redeem(other, 'other'))
  await env.withSecurityRulesDisabled(async (c) => {
    await setDoc(doc(c.firestore(), invitePath), { ...invitation(), expiresAt: Timestamp.fromMillis(1) })
  })
  await assertFails(redeem(other, 'other'))
})

test('only a complete atomic invitation claim adds membership, once even in a race', async () => {
  const competitor = identity('competitor')
  await assertSucceeds(setDoc(doc(owner, invitePath), invitation()))
  await assertFails(setDoc(doc(other, path + '/members/other'), profile('other', invited)))
  await assertFails(updateDoc(doc(other, path), { memberIds: arrayUnion('other') }))
  await assertFails(updateDoc(doc(admin, path), { memberIds: arrayUnion('other') }))
  await assertFails(redeem(member, 'member'))
  const results = await Promise.allSettled([redeem(other, 'other'), redeem(competitor, 'competitor')])
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
  const who = (await getDoc(doc(owner, invitePath))).data().claimedBy
  const joined = who === 'other' ? other : competitor
  assert.ok((await getDoc(doc(joined, path))).data().memberIds.includes(who))
  await assertFails(getDoc(doc(joined, project)))
  await assertFails(redeem(identity('later'), 'later'))
})

test('ownership is offered then accepted, protected members and access revocation', async () => {
  await assertFails(updateDoc(doc(admin, path), { owner: 'admin' }))
  await assertFails(updateDoc(doc(admin, path), { admins: ['admin', 'member'] }))
  await assertFails(updateDoc(doc(admin, path), { memberIds: ['admin', 'member', 'leader'] }))
  await assertFails(updateDoc(doc(member, path), { admins: ['member'] }))
  await assertFails(
    updateDoc(doc(leader, project), { revision: 2, modified: serverTimestamp(), leaders: ['member'] }),
  )
  await assertFails(
    updateDoc(doc(leader, project + '2'), { revision: 2, modified: serverTimestamp(), leaders: ['leader'] }),
  )
  await assertSucceeds(
    updateDoc(doc(leader, project), { revision: 2, modified: serverTimestamp(), goal: 'Ship' }),
  )
  await assertSucceeds(updateDoc(doc(owner, path), { nextOwner: 'member' }))
  await assertFails(updateDoc(doc(leader, path), { owner: 'leader', nextOwner: '' }))
  await assertSucceeds(updateDoc(doc(member, path), { owner: 'member', nextOwner: '' }))
  await assertFails(updateDoc(doc(owner, path), { admins: ['admin', 'owner'] }))
  await assertSucceeds(updateDoc(doc(member, path), { memberIds: ['owner', 'admin', 'member'] }))
  await assertFails(getDoc(doc(leader, task)))
  await assertFails(change(leader, 'leader', 2, { name: 'Stale' }))
  await assertFails(deleteDoc(doc(member, path)))
})

test('assignee submits, feedback, resubmission, competing approvals and immutable history', async () => {
  await assertFails(change(member, 'member', 2, { assignee: 'leader' }))
  await assertFails(change(member, 'member', 2, { due: '2030-12-01' }))
  await assertFails(change(member, 'member', 2, { status: 'Done' }))
  await assertFails(change(owner, 'owner', 2, { review: false }))
  await assertSucceeds(change(member, 'member', 2, { status: 'In Progress' }))
  await assertFails(change(member, 'member', 3, { status: 'Done' }))
  await assertFails(
    change(member, 'member', 3, {
      status: 'In Review',
      submissions: [{ ...draft(), link: 'javascript:alert(1)' }],
    }),
  )
  await assertSucceeds(change(member, 'member', 3, { status: 'In Review', submissions: [draft()] }))
  const returned = {
    ...draft(),
    decision: 'Changes requested',
    reviewer: 'leader',
    reason: 'Check the text',
    reviewedAt: 3,
  }
  await assertFails(
    change(leader, 'leader', 4, { status: 'In Progress', submissions: [{ ...returned, reason: '' }] }),
  )
  await assertSucceeds(change(leader, 'leader', 4, { status: 'In Progress', submissions: [returned] }))
  const second = { ...draft(), at: 4, note: 'Corrected.' }
  await assertSucceeds(change(member, 'member', 5, { status: 'In Review', submissions: [returned, second] }))
  const approve = (reviewer) => ({
    status: 'Done',
    submissions: [returned, { ...second, reviewer, decision: 'Approved', reviewedAt: 5 }],
  })
  await assertFails(change(member, 'member', 6, approve('member')))
  await assertFails(
    change(owner, 'owner', 6, { ...approve('owner'), submissions: [approve('owner').submissions[1]] }),
  )
  const results = await Promise.allSettled([
    change(owner, 'owner', 6, approve('owner')),
    change(leader, 'leader', 6, approve('leader')),
  ])
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1)
  assert.equal((await getDoc(doc(member, task))).data().status, 'Done')
  await assertFails(change(owner, 'owner', 7, { submissions: [] }))
  await assertSucceeds(change(owner, 'owner', 7, { status: 'To Do' }))
})

test('owner cannot approve own submission. Solo tasks, comments and blockers remain usable', async () => {
  await assertSucceeds(change(owner, 'owner', 2, { assignee: 'owner' }))
  await assertSucceeds(change(owner, 'owner', 3, { status: 'In Progress' }))
  const self = { ...draft(), by: 'owner' }
  await assertSucceeds(change(owner, 'owner', 4, { status: 'In Review', submissions: [self] }))
  await assertFails(
    change(owner, 'owner', 5, {
      status: 'Done',
      submissions: [{ ...self, reviewer: 'owner', decision: 'Approved', reviewedAt: 6 }],
    }),
  )
  const note = { by: 'member', at: 7, text: 'Can I help?' }
  await assertSucceeds(change(member, 'member', 5, { comments: [note] }))
  await assertFails(change(member, 'member', 6, { comments: [] }))
  await assertFails(change(owner, 'owner', 6, { comments: [{ ...note, text: 'Edited' }] }))
  const solo = task + '2'
  await assertSucceeds(setDoc(doc(owner, solo), { ...record('t2'), review: false }))
  const update = (version, fields) =>
    updateDoc(doc(member, solo), { version, updatedBy: 'member', modified: serverTimestamp(), ...fields })
  await assertSucceeds(update(2, { blocker: 'Waiting for details' }))
  await assertFails(update(3, { status: 'In Progress' }))
  await assertSucceeds(update(3, { blocker: '' }))
  await assertSucceeds(update(4, { status: 'In Progress' }))
  await assertSucceeds(update(5, { status: 'Done' }))
})

test('atomic 200-row import, no partial records on bad row, replay rejected', async () => {
  const batchImport = (fail = false) => {
    const batch = writeBatch(owner)
    batch.update(doc(owner, project), { revision: 2, modified: serverTimestamp() })
    for (let n = 1; n <= 200; n++) {
      const id = 'r' + n
      const row = record(id)
      if (fail && n === 200) row.assignee = 'other'
      batch.set(doc(owner, project + '/tasks/' + id), row)
    }
    return batch.commit()
  }
  const rows = () => getDocs(collection(owner, project + '/tasks'))
  await assertFails(batchImport(true))
  assert.equal((await rows()).size, 1)
  await assertSucceeds(batchImport())
  await assertFails(batchImport())
  assert.equal((await rows()).size, 201)
})

test('project creation, stale revisions, roster membership and upward role changes', async () => {
  const next = path + '/projects/q'
  const value = { ...projectData(), id: 'q' }
  await assertFails(setDoc(doc(member, next), value))
  await assertFails(setDoc(doc(owner, next), { ...value, people: [...value.people, 'other'] }))
  await assertSucceeds(setDoc(doc(owner, next), value))
  await assertFails(
    updateDoc(doc(owner, next), { name: 'Old edit', revision: 1, modified: serverTimestamp() }),
  )
  await assertSucceeds(
    updateDoc(doc(owner, next), { name: 'Launch', revision: 2, modified: serverTimestamp() }),
  )
  await assertFails(
    updateDoc(doc(leader, next), { leaders: ['member'], revision: 3, modified: serverTimestamp() }),
  )
  await assertFails(
    updateDoc(doc(leader, next), { archived: true, revision: 3, modified: serverTimestamp() }),
  )
  await assertSucceeds(
    updateDoc(doc(leader, next), { people: ['leader', 'owner'], revision: 3, modified: serverTimestamp() }),
  )
  await assertFails(getDoc(doc(member, next)))
  await assertSucceeds(updateDoc(doc(owner, path), { admins: ['admin', 'member'] }))
  await assertSucceeds(getDoc(doc(member, next)))
  await assertSucceeds(updateDoc(doc(owner, path), { admins: ['admin'] }))
  await assertFails(getDoc(doc(member, next)))
})

test('project posts are private, append-only and accept safe links and replies', async () => {
  const posts = project + '/posts/'
  const first = {
    id: 'first',
    projectId: 'p',
    by: 'member',
    at: serverTimestamp(),
    parent: '',
    text: 'Review this',
    link: 'https://example.test/work',
    state: 'Open',
    taskId: 't',
  }
  await assertFails(setDoc(doc(other, posts + 'first'), { ...first, by: 'other' }))
  await assertFails(setDoc(doc(member, posts + 'first'), { ...first, link: 'javascript:alert(0)' }))
  await assertFails(setDoc(doc(member, posts + 'first'), { ...first, by: 'owner' }))
  await assertSucceeds(setDoc(doc(member, posts + 'first'), first))
  await assertFails(updateDoc(doc(owner, posts + 'first'), { state: 'Closed' }))
  await assertFails(deleteDoc(doc(member, posts + 'first')))
  await assertFails(getDoc(doc(other, posts + 'first')))
  await assertSucceeds(
    setDoc(doc(leader, posts + 'reply'), {
      ...first,
      by: 'leader',
      state: 'Merged',
      parent: 'first',
      id: 'reply',
    }),
  )
})

test('board labels require every workflow state and a manager', async () => {
  const columns = ['Done', 'To Do', 'In Progress', 'In Review'].map((state) => ({
    state,
    label: 'Queue ' + state,
  }))
  const changeBoard = (db, cols) =>
    updateDoc(doc(db, project), { columns: cols, revision: 2, modified: serverTimestamp() })
  await assertFails(changeBoard(member, columns))
  await assertFails(changeBoard(owner, columns.slice(0, 3)))
  await assertFails(changeBoard(owner, [...columns.slice(0, 3), columns[0]]))
  await assertSucceeds(changeBoard(leader, columns))
  await assertFails(change(member, 'member', 2, { status: 'Done' }))
})

test('only the console-appointed verified Google account can read platform data', async () => {
  const first = account('first')
  await assertFails(getDoc(doc(first, operatorPath)))
  await assertFails(setDoc(doc(first, operatorPath), { uid: 'first' }))
  await assertFails(getDocs(collection(first, 'workspaces')))
  const operator = await appointOperator()
  await assertSucceeds(getDoc(doc(operator, operatorPath)))
  await assertFails(getDocs(collection(operator, 'platform')))
  await assertFails(updateDoc(doc(operator, operatorPath), { uid: 'other' }))
  await assertFails(deleteDoc(doc(operator, operatorPath)))
  for (const key of ['workspaces', 'platformUsers', 'platformBlocks', 'platformActivity'])
    await assertSucceeds(getDocs(collection(operator, key)))
  for (const db of [
    env.unauthenticatedContext().firestore(),
    account('owner'),
    account('admin'),
    account('operator', 'password'),
    account('operator', 'google.com', false),
  ]) {
    await assertFails(getDoc(doc(db, operatorPath)))
    for (const key of ['workspaces', 'platformUsers', 'platformBlocks', 'platformActivity'])
      await assertFails(getDocs(collection(db, key)))
    await assertFails(updateDoc(doc(db, path), { paused: true }))
    await assertFails(setDoc(doc(db, 'platformBlocks/member'), { at: serverTimestamp() }))
  }
  for (const target of [path + '/members/owner', project, task])
    await assertFails(getDoc(doc(operator, target)))
  await assertFails(updateDoc(doc(operator, path), { admins: ['admin', 'operator'] }))
  await assertFails(deleteDoc(doc(operator, path)))
})

test('owner document and dashboard require the same exact Google assignment', async () => {
  const id = 'ExampleGoogleAccount42'
  const google = account(id)
  const assignment = { uid: id }
  const provision = (target, data) =>
    env.withSecurityRulesDisabled((context) => setDoc(doc(context.firestore(), target), data))
  const checkAccess = async (client, check) => {
    await check(getDoc(doc(client, operatorPath)))
    await check(getDocs(collection(client, 'platformUsers')))
  }
  await assertSucceeds(setDoc(doc(google, 'platformUsers', id), directory(id)))
  await provision(path + '/platform/owner', assignment)
  // A filter on a lookalike collection can return "owner" while the real path is empty.
  await provision('platform /owner', assignment)
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore()
    const result = await getDocs(query(collection(db, 'platform '), where('uid', '==', id)))
    assert.deepEqual(result.docs.map((entry) => entry.id), ['owner'])
    assert.equal((await getDocs(collection(db, 'platform'))).empty, true)
  })
  await checkAccess(google, assertFails)
  await provision('platform/owner ', assignment)
  await checkAccess(google, assertFails)
  for (const invalid of [{ uid: id + ' ' }, { uid: id.toLowerCase() }, { uid: [id] }, { UID: id }]) {
    await provision(operatorPath, invalid)
    await checkAccess(google, assertFails)
  }
  await provision(operatorPath, assignment)
  await checkAccess(google, assertSucceeds)
  await checkAccess(account(id, 'password'), assertFails)
  await checkAccess(account(id, 'google.com', false), assertFails)
  await checkAccess(account('another'), assertFails)
  await assertFails(getDocs(collection(env.unauthenticatedContext().firestore(), 'platform')))
  await assertFails(setDoc(doc(google, operatorPath), { ...assignment, isAdmin: true }))
  await provision('platformBlocks/' + id, { at: Timestamp.now() })
  await checkAccess(google, assertFails)
})

test('verified password accounts may join and can only record their own authenticated identity', async () => {
  const operator = await appointOperator()
  const entry = 'platformUsers/other'
  const value = { ...directory('other'), provider: 'password', name: '' }
  await assertSucceeds(setDoc(doc(owner, invitePath), invitation()))
  for (const db of [account('other', 'password', false), account('other', 'anonymous')]) {
    await assertFails(getDoc(doc(db, invitePath)))
    await assertFails(setDoc(doc(db, entry), value))
    await assertFails(redeem(db, 'other'))
  }
  const verified = account('other', 'password')
  await assertSucceeds(redeem(verified, 'other'))
  await assertSucceeds(
    getDocs(query(collection(verified, 'workspaces'), where('memberIds', 'array-contains', 'other'))),
  )
  await assertSucceeds(setDoc(doc(verified, entry), value))
  await assertSucceeds(setDoc(doc(verified, entry), { ...value, name: 'Someone' }))
  await assertSucceeds(getDoc(doc(verified, entry)))
  await assertSucceeds(getDoc(doc(operator, entry)))
  await assertFails(getDoc(doc(owner, entry)))
  await assertFails(setDoc(doc(verified, 'platformUsers/owner'), value))
  await assertFails(setDoc(doc(operator, entry), value))
  await assertFails(deleteDoc(doc(verified, entry)))
  for (const invalid of [
    { email: 'owner@example.test' },
    { provider: 'google.com' },
    { lastSeen: Timestamp.fromMillis(1) },
    { name: 'a'.repeat(81) },
    { admin: true },
  ])
    await assertFails(setDoc(doc(verified, entry), { ...value, ...invalid }))
})

test('blocking a user immediately denies all team access until the operator restores it', async () => {
  const operator = await appointOperator()
  const block = { at: serverTimestamp() }
  const blockPath = 'platformBlocks/owner'
  const active = account('owner')
  await assertSucceeds(setDoc(doc(active, 'platformUsers/owner'), directory('owner')))
  await assertSucceeds(setDoc(doc(active, invitePath), invitation()))
  await assertFails(setDoc(doc(operator, 'platformBlocks/operator'), block))
  await assertFails(setDoc(doc(operator, blockPath), { at: Timestamp.fromMillis(1) }))
  await assertSucceeds(setDoc(doc(operator, blockPath), block))
  await assertFails(updateDoc(doc(operator, blockPath), { ...block, extra: true }))
  await assertSucceeds(getDoc(doc(active, blockPath)))
  await assertFails(getDoc(doc(admin, blockPath)))
  await assertFails(deleteDoc(doc(active, blockPath)))
  await assertFails(deleteDoc(doc(admin, blockPath)))
  for (const target of [path, path + '/members/owner', project, task, invitePath, 'platformUsers/owner'])
    await assertFails(getDoc(doc(active, target)))
  await assertFails(getDoc(doc(account('owner', 'password'), path)))
  await assertFails(
    getDocs(query(collection(active, 'workspaces'), where('memberIds', 'array-contains', 'owner'))),
  )
  await assertFails(setDoc(doc(active, 'platformActivity/a'), visit('owner')))
  await assertFails(updateDoc(doc(active, path), { admins: [] }))
  await assertFails(change(active, 'owner', 2, { name: 'Update' }))
  await assertFails(setDoc(doc(active, 'platformUsers/owner'), directory('owner')))
  const batch = writeBatch(active)
  batch.set(doc(active, 'workspaces/new'), workspace())
  batch.set(doc(active, 'workspaces/new/members/owner'), profile('owner'))
  await assertFails(batch.commit())
  await assertSucceeds(getDoc(doc(member, task)))
  await assertSucceeds(deleteDoc(doc(operator, blockPath)))
  await assertSucceeds(getDoc(doc(active, task)))
  await assertSucceeds(change(active, 'owner', 2, { name: 'Update' }))
})

test('paused teams remain listed, with content, edits and invitation claims closed until resumed', async () => {
  const operator = await appointOperator()
  const batch = writeBatch(owner)
  batch.set(doc(owner, 'workspaces/new'), { ...workspace(), paused: false })
  batch.set(doc(owner, 'workspaces/new/members/owner'), profile('owner'))
  await assertFails(batch.commit())
  await assertSucceeds(setDoc(doc(owner, invitePath), invitation()))
  await assertFails(updateDoc(doc(operator, path), { paused: 'yes' }))
  await assertFails(updateDoc(doc(operator, path), { paused: true, name: 'Edited' }))
  await assertSucceeds(updateDoc(doc(operator, path), { paused: true }))
  await assertSucceeds(
    getDocs(query(collection(member, 'workspaces'), where('memberIds', 'array-contains', 'member'))),
  )
  await assertFails(updateDoc(doc(owner, path), { paused: false }))
  await assertFails(updateDoc(doc(owner, path), { admins: [] }))
  for (const target of [path + '/members/owner', project, task, invitePath])
    await assertFails(getDoc(doc(owner, target)))
  await assertFails(change(owner, 'owner', 2, { name: 'Update' }))
  await assertFails(getDocs(query(collection(admin, 'invitations'), where('wid', '==', 'w'))))
  await assertFails(getDoc(doc(other, invitePath)))
  await assertFails(setDoc(doc(admin, 'invitations/' + 'b'.repeat(64)), invitation()))
  await assertFails(updateDoc(doc(admin, invitePath), { revoked: true }))
  await assertFails(redeem(other, 'other'))
  await assertFails(
    setDoc(doc(owner, 'platformActivity/a'), { ...visit('owner'), action: 'project', wid: 'w' }),
  )
  await assertSucceeds(updateDoc(doc(operator, path), { paused: false }))
  await assertSucceeds(redeem(other, 'other'))
  await assertSucceeds(getDoc(doc(owner, task)))
})

test('activity is append-only, bound to a signed user and restricted to active memberships', async () => {
  const operator = await appointOperator()
  const events = 'platformActivity/'
  const event = { ...visit('member'), wid: 'w', action: 'tasks' }
  await assertFails(setDoc(doc(env.unauthenticatedContext().firestore(), events + 'guest'), visit('guest')))
  await assertSucceeds(setDoc(doc(member, events + 'visit'), visit('member')))
  await assertSucceeds(setDoc(doc(member, events + 'tasks'), event))
  await assertFails(setDoc(doc(member, events + 'tasks'), event))
  await assertFails(deleteDoc(doc(operator, events + 'tasks')))
  await assertFails(getDoc(doc(member, events + 'tasks')))
  await assertSucceeds(getDoc(doc(operator, events + 'tasks')))
  await assertFails(setDoc(doc(other, events + 'spoof'), { ...event, uid: 'other' }))
  for (const invalid of [
    { uid: 'other' },
    { at: Timestamp.fromMillis(1) },
    { action: 'visit' },
    { action: 'invalid' },
    { text: 'private content' },
    { wid: '' },
    { wid: 'missing' },
  ])
    await assertFails(setDoc(doc(member, events + 'invalid'), { ...event, ...invalid }))
  const batch = writeBatch(owner)
  batch.set(doc(owner, 'workspaces/new'), workspace())
  batch.set(doc(owner, 'workspaces/new/members/owner'), profile('owner'))
  batch.set(doc(owner, events + 'create'), { ...visit('owner'), wid: 'new', action: 'create' })
  await assertSucceeds(batch.commit())
})
