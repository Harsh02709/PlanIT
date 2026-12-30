// PlanIT by Harsh Khatri (@Harsh02709)
import { useEffect, useState } from 'react'
import type { User } from '@firebase/auth'
import type { Firestore, QueryDocumentSnapshot } from '@firebase/firestore'
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  ChevronRight,
  CirclePause,
  LockKeyhole,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Users,
  UserRoundCheck,
  UserRoundX,
  X,
} from 'lucide-react'
import { Logo, Modal } from '../ui'
import { message, type Client } from '../live/client'
import { TrafficReport } from '../traffic/TrafficReport'
import { lookup, memberEmails, moderate, overview, readPage, type Directory, type RecordRow } from './data'
import './dashboard.css'

type Tab = 'Overview' | Directory | 'Traffic'
type Props = { connection: Client; user: User; exit: () => void }
type Controls = { db: Firestore; inspect: (row: RecordRow) => void; self: string; go: (tab: Tab) => void }
const tabs: Tab[] = ['Overview', 'Users', 'Workspaces', 'Activity', 'Traffic']
const when = (time?: number) =>
  time
    ? new Date(time).toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : ''
const errorText = (e: unknown) => message(e)
const adminAuth = 'https://console.firebase.google.com/project/planit-027/authentication/users'

function Events({ rows }: { rows: RecordRow[] }) {
  if (!rows.length) return <p className="op-empty">No activity yet.</p>
  return (
    <ul className="op-events">
      {rows.map((row) => (
        <li key={row.id}>
          <div className="op-dot" />
          <div>
            <strong>{row.title}</strong>
            <p>
              {row.subtitle}
              {row.detail && ' · ' + row.detail}
            </p>
          </div>
          <small>{when(row.time)}</small>
        </li>
      ))}
    </ul>
  )
}

function Overview({ db, go }: Controls) {
  const [summary, setSummary] = useState<Awaited<ReturnType<typeof overview>>>()
  const [error, setError] = useState('')
  useEffect(() => {
    let current = true
    overview(db)
      .then((data) => {
        if (current) setSummary(data)
      })
      .catch((e) => {
        if (current) setError(errorText(e))
      })
    return () => {
      current = false
    }
  }, [db])
  if (error) return <p role="alert">{error}</p>
  if (!summary) return <p role="status">Loading overview…</p>
  const stats = [
    ['Users', summary.users, Users, 'Users'],
    ['Workspaces', summary.workspaces, Building2, 'Workspaces'],
    ['Visited today', summary.active, UserRoundCheck, 'Visited today'],
    ['Suspended', summary.suspended, UserRoundX, 'Suspended'],
  ] as const
  const max = Math.max(1, ...summary.week.map((day) => day.total))
  return (
    <>
      <div className="op-stats">
        {stats.map(([label, value, Icon, dest]) => (
          <button key={label} className="op-card" onClick={() => go(dest)}>
            <span className="op-stat-label">
              <Icon /> {label}
            </span>
            <strong>{value.toLocaleString()}</strong>
            <ChevronRight className="op-next" />
          </button>
        ))}
      </div>
      <div className="op-split">
        <section className="op-card">
          <div className="op-title">
            <h2>Activity</h2>
            <small>Last 7 days</small>
          </div>
          <div className="op-chart" aria-label="Daily activity, including signed-in visits">
            {summary.week.map(({ day, total }) => (
              <div key={day.toISOString()}>
                <b>{total}</b>
                <div className="op-bar">
                  <span style={{ height: (100 * total) / max + '%' }} />
                </div>
                <small>{day.toLocaleDateString(undefined, { weekday: 'short' })}</small>
              </div>
            ))}
          </div>
        </section>
        <section className="op-card">
          <div className="op-title">
            <h2>Recent activity</h2>
            <button className="ghost" onClick={() => go('Activity')}>
              View all <ArrowRight />
            </button>
          </div>
          <Events rows={summary.events} />
        </section>
      </div>
    </>
  )
}

function DirectoryList({ db, tab, go, inspect, self }: Controls & { tab: Directory }) {
  const [rows, setRows] = useState<RecordRow[]>([])
  const [next, setNext] = useState<QueryDocumentSnapshot>()
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('')
  const [uid, setUid] = useState('')
  const users = tab === 'Users' || tab === 'Suspended' || tab === 'Visited today'
  useEffect(() => {
    let current = true
    readPage(db, tab)
      .then((page) => {
        if (current) {
          setRows(page.rows)
          setNext(page.next)
        }
      })
      .catch((e) => {
        if (current) setError(errorText(e))
      })
      .finally(() => {
        if (current) setBusy(false)
      })
    return () => {
      current = false
    }
  }, [db, tab])
  async function more() {
    if (!next || busy) return
    setBusy(true)
    setError('')
    try {
      const page = await readPage(db, tab, next)
      setRows((old) => [...old, ...page.rows.filter((row) => !old.some((r) => r.id === row.id))])
      setNext(page.next)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  const visible = rows.filter((row) =>
    [row.id, row.title, row.subtitle, row.detail, row.uid, row.wid]
      .join(' ')
      .toLowerCase()
      .includes(filter.trim().toLowerCase()),
  )
  return (
    <section className="op-card">
      <div className="op-toolbar">
        <input
          type="search"
          aria-label="Filter results"
          placeholder={next ? 'Search loaded results' : 'Search ' + tab.toLowerCase()}
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        {users && (
          <button className="secondary" onClick={() => go(tab === 'Users' ? 'Suspended' : 'Users')}>
            {tab === 'Users' ? 'Suspended' : 'All users'}
          </button>
        )}
      </div>
      {users && (
        <details className="op-more">
          <summary>Find a Firebase account</summary>
          <p>
            Users appear after their first verified visit. For older accounts, copy the UID from{' '}
            <a href={adminAuth} target="_blank" rel="noreferrer">
              Firebase Users ↗
            </a>
            .
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              setBusy(true)
              setError('')
              try {
                inspect(await lookup(db, uid.trim()))
              } catch (e) {
                setError(errorText(e))
              } finally {
                setBusy(false)
              }
            }}
          >
            <input
              value={uid}
              onChange={(e) => setUid(e.target.value)}
              autoComplete="off"
              aria-label="Firebase UID"
              placeholder="Firebase UID"
              maxLength={128}
              required
            />
            <button type="submit" className="secondary" disabled={busy || !uid.trim()}>
              Look up
            </button>
          </form>
        </details>
      )}
      {tab === 'Activity' && (
        <p className="op-desc">
          Reported by the app. Private messages and task details stay in the workspace.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {tab === 'Activity'
        ? !!visible.length && <Events rows={visible} />
        : visible.map((row) => (
            <button key={row.id} className="op-record" onClick={() => inspect(row)}>
              <span className="op-icon">{users ? row.title.slice(0, 1).toUpperCase() : <Building2 />}</span>
              <span className="op-identity">
                <strong>{row.title}</strong>
                <small>{row.subtitle || row.detail}</small>
              </span>
              <small className="op-middle">{users ? when(row.time) : row.detail}</small>
              <span className={row.restricted ? 'op-status op-warn' : 'op-status'}>
                {row.restricted
                  ? users
                    ? 'Suspended'
                    : 'Paused'
                  : users && row.id === self
                    ? 'You'
                    : 'Active'}
              </span>
              <ChevronRight />
            </button>
          ))}
      {!busy && !error && !visible.length && (
        <p className="op-empty">{filter ? 'No match here.' : 'No records yet.'}</p>
      )}
      {busy && (
        <p className="op-empty" role="status">
          Loading…
        </p>
      )}
      {next && (
        <button className="secondary op-load" disabled={busy} onClick={more}>
          Load more
        </button>
      )}
    </section>
  )
}

function Inspect({
  db,
  self,
  inspect,
  row,
  close,
  done,
}: Controls & { row: RecordRow; close: () => void; done: (note: string) => void }) {
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const workspace = !!row.members
  const [emails, setEmails] = useState<Map<string, string>>()
  useEffect(() => {
    let current = true
    if (row.members)
      memberEmails(db, row.members)
        .then((map) => {
          if (current) setEmails(map)
        })
        .catch((e) => {
          if (current) setError(message(e))
        })
    return () => {
      current = false
    }
  }, [db, row.members])
  const action = workspace
    ? row.restricted
      ? 'Resume workspace'
      : 'Pause workspace'
    : row.restricted
      ? 'Restore user'
      : 'Suspend user'
  const detail = workspace
    ? row.restricted
      ? 'Members can open the workspace again.'
      : 'Members lose access until you resume it. No data is deleted.'
    : row.restricted
      ? 'This user can access PlanIT again.'
      : 'This blocks access to all PlanIT workspaces. The Firebase account stays intact.'
  async function submit() {
    if (!confirming) {
      setConfirming(true)
      return
    }
    setBusy(true)
    try {
      await moderate(db, self, row)
      done(
        workspace
          ? row.restricted
            ? 'Workspace resumed.'
            : 'Workspace paused.'
          : row.restricted
            ? 'User restored.'
            : 'User suspended.',
      )
    } catch (e) {
      setError(errorText(e))
      setBusy(false)
    }
  }
  return (
    <Modal
      title={confirming ? action + '?' : workspace ? 'Workspace' : 'User'}
      close={() => {
        if (!busy) close()
      }}
    >
      <div className="op-inspect">
        <strong>{row.title}</strong>
        {confirming ? (
          <p>{detail}</p>
        ) : (
          <>
            {row.subtitle && (
              <p>
                {workspace ? 'Owner · ' : ''}
                {row.subtitle}
              </p>
            )}
            {row.title !== row.id && <code>{row.id}</code>}
            {row.time && (
              <p>
                {row.detail} · {when(row.time)}
              </p>
            )}
            {row.detail === 'UID only' && (
              <p>No recorded visit. Check this UID in Firebase before suspending access.</p>
            )}
            {row.members && (
              <details>
                <summary>Members</summary>
                {row.members.map((id) => (
                  <button
                    className="op-member"
                    key={id}
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true)
                      try {
                        inspect(await lookup(db, id))
                      } catch (e) {
                        setError(errorText(e))
                      } finally {
                        setBusy(false)
                      }
                    }}
                  >
                    {emails?.get(id) || id}
                    {id === row.uid ? ' · Owner' : ''} <ChevronRight />
                  </button>
                ))}
              </details>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="cluster wrap">
          {confirming && (
            <button className="secondary" disabled={busy} onClick={() => setConfirming(false)}>
              Cancel
            </button>
          )}
          {(workspace || row.id !== self) && (
            <button disabled={busy} className={row.restricted ? 'primary' : 'destructive'} onClick={submit}>
              {!row.restricted && <CirclePause />}
              {busy ? 'Saving…' : confirming ? 'Confirm' : action}
            </button>
          )}
        </div>
      </div>
    </Modal>
  )
}

export default function Dashboard({ connection: { db, auth }, user, exit }: Props) {
  const [tab, go] = useState<Tab>('Overview')
  const [refresh, setRefresh] = useState(0)
  const [selected, inspect] = useState<RecordRow>()
  const [note, setNote] = useState('')
  const controls: Controls = { db, go, inspect, self: user.uid }
  return (
    <main className="operator">
      <header className="op-header">
        <div>
          <Logo />
          <span className="op-badge">
            <ShieldCheck size={16} />
            Super admin
          </span>
          <a className="ghost" href="#/live">
            <ArrowLeft />
            PlanIT
          </a>
          <button className="secondary" onClick={exit}>
            <LogOut />
            Sign out
          </button>
        </div>
      </header>
      <div className="op-inner">
        <nav aria-label="Administration">
          {tabs.map((name) => (
            <button
              key={name}
              aria-current={
                tab === name || ((tab === 'Suspended' || tab === 'Visited today') && name === 'Users')
                  ? 'page'
                  : undefined
              }
              onClick={() => {
                go(name)
                setNote('')
              }}
            >
              {name}
            </button>
          ))}
        </nav>
        <div className="op-heading">
          <div>
            <h1>{tab === 'Overview' ? 'Site overview' : tab}</h1>
            <small>
              <LockKeyhole size={13} /> {user.email}
            </small>
          </div>
          {tab !== 'Traffic' && (
            <button
              className="secondary"
              onClick={() => {
                setRefresh((r) => r + 1)
                setNote('')
              }}
            >
              <RefreshCw />
              Refresh
            </button>
          )}
        </div>
        {note && (
          <div className="op-notice" role="status">
            {note}
            <button className="ghost icon" aria-label="Dismiss" onClick={() => setNote('')}>
              <X />
            </button>
          </div>
        )}
        {tab === 'Traffic' ? (
          <TrafficReport auth={auth} />
        ) : tab === 'Overview' ? (
          <Overview key={refresh} {...controls} />
        ) : (
          <DirectoryList key={tab + refresh} {...controls} tab={tab} />
        )}
        {selected && (
          <Inspect
            key={selected.id}
            {...controls}
            row={selected}
            close={() => inspect(undefined)}
            done={(result) => {
              inspect(undefined)
              setRefresh((r) => r + 1)
              setNote(result)
            }}
          />
        )}
      </div>
    </main>
  )
}
