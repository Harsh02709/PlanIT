// PlanIT by Harsh Khatri (@Harsh02709)
import { lazy, useEffect, useState, type ReactNode } from 'react'
import { onAuthStateChanged, signOut, type User } from '@firebase/auth'
import { ArrowLeft, ArrowRight, Building2, LogOut, ShieldCheck } from 'lucide-react'
import { Logo } from '../ui'
import { limits, type Person, type Post, type Project, type Task, type Workspace } from '../model'
import { client, message, type Client, type Data, type Invitation, type Space } from './client'
import {
  claim,
  createSpace,
  preview,
  savePost,
  saveProject,
  saveTasks,
  watchSpace,
  watchSpaces,
} from './repository'
import { visit, watchBlock, watchOwner } from './access'
import Admin from './Admin'
import { SignIn, Verification } from './EmailAuth'
import { takeEmailAction } from './EmailAction'
import './live.css'

export interface Session {
  workspace: Workspace
  me: Person
  saveTasks: (tasks: Task[]) => Promise<void>
  savePost: (post: Post) => Promise<void>
  saveProject: (p: Project) => Promise<void>
  signOut: () => void
  switchWorkspace: () => void
  admin: ReactNode
}
interface Props {
  onBack: () => void
  remember: boolean
  children: (session: Session) => ReactNode
}
function Gate({ children, exit, signedIn }: { children: ReactNode; exit: () => void; signedIn?: boolean }) {
  return (
    <main className="live-gate">
      <section className="live-card">
        <div className="spread wrap">
          <Logo />
          <button
            className="live-back"
            type="button"
            aria-label={signedIn ? 'Sign out' : 'Back to Plan-IT'}
            onClick={exit}
          >
            {signedIn ? (
              <>
                <LogOut size={16} /> Sign out
              </>
            ) : (
              <>
                <ArrowLeft size={16} /> Back
              </>
            )}
          </button>
        </div>
        {children}
      </section>
    </main>
  )
}

function useAction() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function run(action: () => Promise<unknown>) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (e) {
      setError(message(e))
    } finally {
      setBusy(false)
    }
  }
  return { run, busy, error, setError }
}
function Waiting({ text, retry }: { text: string; retry: () => void }) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (slow) return
    const timer = window.setTimeout(() => setSlow(true), 12000)
    return () => window.clearTimeout(timer)
  }, [slow])
  return slow ? (
    <Retry
      error="Still waiting for Firebase. Check your connection and try again."
      retry={() => {
        setSlow(false)
        retry()
      }}
    />
  ) : (
    <p role="status">{text}</p>
  )
}
function Retry({ error, retry }: { error: string; retry: () => void }) {
  return (
    <>
      <p role="alert">{error}</p>
      <button className="secondary" onClick={retry}>
        Retry
      </button>
    </>
  )
}

export default function Live({ onBack, remember, children }: Props) {
  const dashboard = location.hash.split('?')[0] === '#/live/admin'
  const [connection, setConnection] = useState<Client>()
  const [link, setLink] = useState(takeEmailAction)
  const [user, setUser] = useState<User | null>()
  const [verification, setVerification] = useState('')
  const [attempt, setAttempt] = useState(0)
  const action = useAction()
  const { run, error, setError } = action
  useEffect(() => {
    let active = true
    let unsubscribe: (() => void) | undefined
    client(remember)
      .then((c) => {
        if (!active) return
        setConnection(c)
        unsubscribe = onAuthStateChanged(c.auth, setUser, (e) => setError(message(e)))
      })
      .catch((err) => {
        if (active) setError(message(err))
      })
    return () => {
      active = false
      unsubscribe?.()
    }
  }, [remember, attempt, setError])
  if (connection && user && !link) {
    const exit = () =>
      run(async () => {
        select(user.uid, '')
        await signOut(connection.auth)
        if (!dashboard) onBack()
      })
    if (!user.emailVerified) {
      return (
        <Gate exit={exit} signedIn>
          <Verification user={user} status={verification} setStatus={setVerification} action={action} />
        </Gate>
      )
    }
    return (
      <Chooser
        key={user.uid + (location.hash.startsWith('#/invite/') ? 'join' : 'workspace')}
        connection={connection}
        user={user}
        exit={exit}
        dashboard={dashboard}
      >
        {children}
      </Chooser>
    )
  }
  return (
    <Gate exit={onBack}>
      <h1>
        {dashboard
          ? 'Site owner sign-in'
          : location.hash.startsWith('#/invite/')
            ? 'Join your team'
            : 'Welcome to Plan-IT'}
      </h1>
      {!connection || user === undefined ? (
        error ? (
          <Retry
            error={error}
            retry={() => {
              setError('')
              setAttempt(attempt + 1)
            }}
          />
        ) : (
          <Waiting text="Connecting securely…" retry={() => setAttempt(attempt + 1)} />
        )
      ) : (
        <SignIn
          key={dashboard ? 'owner' : 'workspace'}
          ownerSignIn={dashboard}
          auth={connection.auth}
          link={link}
          clearLink={() => setLink('')}
          remember={remember}
          setVerification={setVerification}
          action={action}
        />
      )}
    </Gate>
  )
}

function selected(uid: string) {
  try {
    return sessionStorage.getItem('planit.selected.' + uid) || ''
  } catch {
    return ''
  }
}
function select(uid: string, wid: string) {
  try {
    sessionStorage.setItem('planit.selected.' + uid, wid)
  } catch {
    /* Session storage is optional. */
  }
}
function tokenFrom(url: string) {
  const match = url.trim().match(/(?:^|#\/invite\/)([0-9a-f]{64})$/)
  return match?.[1] || ''
}
type Panel = { connection: Client; user: User; exit: () => void; children: Props['children'] }
const Dashboard = lazy(() => import('../operator/Dashboard'))

function AdminLink() {
  return (
    <a className="cluster" href="#/live/admin">
      <ShieldCheck size={17} />
      Super admin
    </a>
  )
}

function Chooser({ dashboard, ...props }: Panel & { dashboard: boolean }) {
  const { user, connection, exit } = props
  const { db } = connection
  const [owner, setOwner] = useState<boolean>()
  const [blocked, setBlocked] = useState<boolean>()
  const [provider, setProvider] = useState<string | null>()
  const [issue, setIssue] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [ownerIssue, setOwnerIssue] = useState('')
  const [ownerAttempt, setOwnerAttempt] = useState(0)
  useEffect(
    () => watchBlock(db, user.uid, setBlocked, (error) => setIssue(message(error))),
    [db, user.uid, attempt],
  )
  useEffect(() => {
    let active = true
    if (blocked) {
      setProvider(undefined)
      setOwner(undefined)
    }
    if (blocked === false)
      visit(db, user)
        .then((method) => {
          if (active) setProvider(method)
        })
        .catch((error) => {
          if (active) setIssue(message(error))
        })
    return () => {
      active = false
    }
  }, [db, user, blocked, attempt])
  // Check the provider of this session, even if the account has multiple linked methods.
  const google = provider === 'google.com'
  useEffect(() => {
    if (google && blocked === false)
      return watchOwner(db, user.uid, setOwner, (error) => setOwnerIssue(message(error)))
  }, [db, user.uid, google, blocked, ownerAttempt])
  function checkOwner() {
    setOwnerIssue('')
    setOwner(undefined)
    setOwnerAttempt((n) => n + 1)
  }

  if (blocked)
    return (
      <Gate exit={exit} signedIn>
        <h1>Account suspended</h1>
        <p>Contact the site owner to restore access.</p>
      </Gate>
    )
  if (issue || provider === undefined || blocked === undefined) {
    const retry = () => {
      setIssue('')
      setBlocked(undefined)
      setProvider(undefined)
      checkOwner()
      setAttempt((a) => a + 1)
    }
    return (
      <Gate exit={exit} signedIn>
        {issue ? <Retry error={issue} retry={retry} /> : <Waiting text="Checking access…" retry={retry} />}
      </Gate>
    )
  }
  if (dashboard) {
    if (google && owner === undefined)
      return (
        <Gate exit={exit} signedIn>
          {ownerIssue ? (
            <Retry error={ownerIssue} retry={checkOwner} />
          ) : (
            <Waiting text="Checking owner access…" retry={checkOwner} />
          )}
        </Gate>
      )
    return google && owner ? (
      <Dashboard connection={connection} user={user} exit={exit} />
    ) : (
      <Gate exit={exit} signedIn>
        <h1>Access restricted</h1>
        <p>
          Signed in as <strong>{user.email}</strong>
        </p>
        {google ? (
          <>
            <p>This Google account has no owner access. Sign out to switch accounts.</p>
            <details className="owner-check">
              <summary>Check my account</summary>
              <label>
                Your Firebase User UID
                <input readOnly value={user.uid} onFocus={(event) => event.target.select()} />
              </label>
              <p>
                If you manage this site, compare this ID with the <code>uid</code> string in Firestore’s{' '}
                <code>platform/owner</code> document. Check again after saving.
              </p>
            </details>
            <button type="button" className="primary" onClick={checkOwner}>
              Check again
            </button>
          </>
        ) : (
          <p>Sign out and use Continue with Google. Email sign-in only opens workspaces.</p>
        )}
        <a href="#/live">Back to workspaces</a>
      </Gate>
    )
  }
  return <WorkspacePicker {...props} operator={google && !!owner} />
}

function WorkspacePicker({ connection, user, exit, children, operator }: Panel & { operator: boolean }) {
  const { db } = connection
  const [token, setToken] = useState(() => tokenFrom(location.hash))
  const linkedSpace = location.hash.match(/^#\/live\/w\/([0-9a-f-]{36})\//)?.[1]
  const [current, setCurrent] = useState(() => (token ? '' : selected(user.uid)))
  const [spaces, setSpaces] = useState<Space[]>()
  const [name, setName] = useState('')
  const [link, setLink] = useState('')
  const [join, setJoin] = useState<Invitation>()
  const [attempt, setAttempt] = useState(0)
  const { run, busy, error, setError } = useAction()
  useEffect(
    () =>
      watchSpaces(db, user.uid, setSpaces, (e) => {
        setSpaces(undefined)
        setError(message(e))
      }),
    [db, user.uid, attempt, setError],
  )
  useEffect(() => {
    let active = true
    if (token)
      preview(db, token)
        .then((data) => {
          if (active) setJoin(data)
        })
        .catch((e) => {
          if (active) setError(message(e))
        })
    return () => {
      active = false
    }
  }, [db, token, setError, attempt])
  const space = spaces?.find((s) => s.id === (linkedSpace || current))
  function choose(id: string) {
    select(user.uid, id)
    setCurrent(id)
    setToken('')
    setLink('')
    setJoin(undefined)
    setError('')
    if (location.hash.startsWith('#/invite/') || !id || (linkedSpace && id !== linkedSpace)) {
      history.replaceState(null, '', location.pathname + '#/live')
      window.dispatchEvent(new Event('hashchange'))
    }
  }
  if (space?.paused && !token)
    return (
      <Gate exit={exit} signedIn>
        <h1>Workspace paused</h1>
        <p>{space.name} is temporarily unavailable. Its data is preserved.</p>
        <button className="secondary" onClick={() => choose('')}>
          Switch workspace
        </button>
        {operator && <AdminLink />}
      </Gate>
    )
  if (space && !token)
    return (
      <Connected
        key={JSON.stringify(space)}
        connection={connection}
        user={user}
        exit={exit}
        space={space}
        operator={operator}
        switchWorkspace={() => choose('')}
      >
        {children}
      </Connected>
    )
  const already = join && spaces?.some((s) => s.id === join.wid)
  const capped = spaces && spaces.filter((s) => s.owner === user.uid).length >= limits.workspaces
  return (
    <Gate exit={exit} signedIn>
      <h1>{token ? 'Workspace invitation' : 'Choose a workspace'}</h1>
      <p>{user.email}</p>
      {operator && <AdminLink />}
      {error && (
        <Retry
          error={error}
          retry={() => {
            setError('')
            setAttempt(attempt + 1)
          }}
        />
      )}
      {token ? (
        <>
          {join && spaces ? (
            <>
              <h2>{join.name}</h2>
              <p>
                {already
                  ? 'You already belong to this workspace.'
                  : 'Join as a member. An admin can then add you to projects.'}
              </p>
              <button
                className="primary"
                disabled={busy}
                onClick={() => run(async () => choose(already ? join.wid : await claim(db, user, token)))}
              >
                {already ? 'Open workspace' : 'Join workspace'}
              </button>
            </>
          ) : (
            !error && <Waiting text="Checking invitation…" retry={() => setAttempt(attempt + 1)} />
          )}
          <button className="secondary" onClick={() => choose('')}>
            Cancel invitation
          </button>
        </>
      ) : !spaces ? (
        !error && <Waiting text="Loading your teams…" retry={() => setAttempt(attempt + 1)} />
      ) : (
        <>
          {linkedSpace && !space && (
            <p role="alert">
              This workspace is unavailable to your account. Choose another team or ask for an invitation.
            </p>
          )}
          {spaces.map((s) => (
            <button key={s.id} className="secondary" disabled={s.paused} onClick={() => choose(s.id)}>
              <Building2 size={16} />
              {s.name}
              {s.paused ? ' · Paused' : ''}
              <ArrowRight size={16} />
            </button>
          ))}
          {capped ? (
            <p>You own the maximum of {limits.workspaces} workspaces.</p>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void run(async () => choose(await createSpace(db, user, name)))
              }}
            >
              <label>
                Workspace name
                <input
                  value={name}
                  maxLength={80}
                  placeholder="Your team or studio"
                  required
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <button className="primary" disabled={busy || !name.trim()}>
                Create workspace
              </button>
            </form>
          )}
          <details className="join-team">
            <summary>Have an invite?</summary>
            <form
              onSubmit={(e) => {
                e.preventDefault()
                setError('')
                setToken(tokenFrom(link))
              }}
            >
              <label>
                Invitation link
                <input
                  type="text"
                  required
                  autoComplete="off"
                  placeholder="Paste your invite here"
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                />
              </label>
              <button className="secondary" disabled={!tokenFrom(link) || busy}>
                Join by invitation
              </button>
            </form>
          </details>
        </>
      )}
    </Gate>
  )
}

function Connected({
  connection: { db },
  user,
  exit,
  children,
  space,
  operator,
  switchWorkspace,
}: Panel & { operator: boolean; space: Space; switchWorkspace: () => void }) {
  const [data, setData] = useState<Data>()
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(
    () =>
      watchSpace(db, space, user, setData, (e) => {
        setData(undefined)
        setError(message(e))
      }),
    [db, space, user, attempt],
  )
  const me = data?.people.find((p) => p.id === user.uid)
  if (!data || !me)
    return (
      <Gate exit={exit} signedIn>
        {error ? (
          <Retry
            error={error}
            retry={() => {
              setError('')
              setAttempt(attempt + 1)
            }}
          />
        ) : (
          <Waiting text={'Syncing ' + space.name + '…'} retry={() => setAttempt(attempt + 1)} />
        )}
        <button className="secondary" onClick={switchWorkspace}>
          Switch workspace
        </button>
      </Gate>
    )
  const actor = { db, space, me }
  return children({
    workspace: data,
    me,
    signOut: exit,
    switchWorkspace,
    saveProject: (p) => saveProject(actor, data, p),
    saveTasks: (tasks) => saveTasks(actor, data, tasks),
    savePost: (post) => savePost(actor, post),
    admin: (
      <>
        {operator && <AdminLink />}
        <Admin actor={actor} data={data} email={user.email || ''} />
      </>
    ),
  })
}
