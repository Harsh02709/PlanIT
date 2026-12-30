// PlanIT by Harsh Khatri (@Harsh02709)
import { liveEnabled } from './availability'
import { captureEmailAction } from './live/EmailAction'
import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import './base.css'
import Landing from './Landing'
import { demoKey, readStorage, readWorkspace, roleIds, seed, writeStorage } from './demo'
import Shell from './Shell'
import type { Session } from './live'
import { applyLocal } from './workflow'
import type { Role, Workspace } from './model'
captureEmailAction()
const Live = liveEnabled ? lazy(() => import('./live')) : null
type Theme = 'system' | 'light' | 'dark'
export type Appearance = { theme: Theme; choose: (theme: Theme) => void }
function Demo({ hash, appearance }: { hash: string; appearance: Appearance }) {
  const [workspace, setWorkspace] = useState(readWorkspace)
  const [role, setRole] = useState<Role>(() =>
    Object.hasOwn(roleIds, readStorage(demoKey + '-role') || '')
      ? (readStorage(demoKey + '-role') as Role)
      : 'Owner',
  )
  const [saved, setSaved] = useState(true)
  const [epoch, setEpoch] = useState(0)
  const switchRole = (r: Role) => {
    setRole(r)
    writeStorage(demoKey + '-role', r)
  }
  useEffect(() => {
    setSaved(writeStorage(demoKey, JSON.stringify(workspace)))
  }, [workspace])
  useEffect(() => {
    function onStorage(event: StorageEvent) {
      if (event.key === demoKey && event.newValue) setWorkspace(readWorkspace())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])
  function reset() {
    if (
      !confirm(
        'Replace all demo projects, tasks, and comments on this device with the original sample? Live workspaces will not change.',
      )
    )
      return
    setWorkspace(seed())
    switchRole('Owner')
    location.hash = '/demo'
    setEpoch((n) => n + 1)
  }
  const local = (fn: (ws: Workspace) => Workspace) => setWorkspace(fn)
  const me = workspace.people.find((p) => p.id === roleIds[role])!
  const visible = workspace.projects.filter(
    (p) => ['Owner', 'Admin'].includes(me.role) || p.people.includes(me.id),
  )
  const ids = new Set(visible.map((p) => p.id))
  const session: Session = {
    workspace: {
      ...workspace,
      projects: visible,
      tasks: workspace.tasks.filter((t) => ids.has(t.projectId)),
      posts: workspace.posts?.filter((p) => ids.has(p.projectId)),
    },
    me,
    signOut: () => {
      location.hash = '/'
    },
    switchWorkspace: () => {
      location.hash = '/live'
    },
    saveTasks: async (tasks) => local((w) => applyLocal(w, tasks)),
    saveProject: async (p) =>
      local((w) => ({
        ...w,
        projects: w.projects.some((v) => v.id === p.id)
          ? w.projects.map((v) => (v.id === p.id ? p : v))
          : [...w.projects, p],
      })),
    savePost: async (post) => local((w) => ({ ...w, posts: [...(w.posts || []), post] })),
    admin: null,
  }
  return <Shell key={epoch} {...{ session, appearance, hash }} demo={{ saved, switchRole, role, reset }} />
}
class LoadBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="empty stack" role="alert">
        <h1>Plan-IT could not open this page.</h1>
        <p>Check your connection and reload. The demo works offline after the first successful visit.</p>
        <div className="cluster wrap" style={{ justifyContent: 'center' }}>
          <button className="secondary" onClick={() => location.reload()}>
            Retry
          </button>
          <a href="#/demo" className="primary">
            Explore Demo
          </a>
        </div>
      </main>
    )
  }
}
function App() {
  const [hash, setHash] = useState(location.hash)
  const [theme, setTheme] = useState<Theme>(() => (readStorage('plan-it-theme') as Theme) || 'system')
  const [systemDark, setSystemDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches)
  useEffect(() => {
    const change = () => setHash(location.hash)
    const media = matchMedia('(prefers-color-scheme: dark)')
    const update = () => setSystemDark(media.matches)
    window.addEventListener('hashchange', change)
    media.addEventListener('change', update)
    return () => {
      window.removeEventListener('hashchange', change)
      media.removeEventListener('change', update)
    }
  }, [])
  const dark = theme === 'system' ? systemDark : theme === 'dark'
  const choose = (v: Theme) => {
    setTheme(v)
    writeStorage('plan-it-theme', v)
  }
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0c1429' : '#3056db')
  }, [dark])
  const mode = hash.split('/')[1]
  return (
    <LoadBoundary key={mode === 'invite' ? 'live' : mode}>
      <Suspense
        fallback={
          <div className="empty" role="status">
            Opening Plan-IT…
          </div>
        }
      >
        {mode === 'demo' ? (
          <Demo {...{ hash, appearance: { theme, choose } }} />
        ) : !Live && (mode === 'live' || mode === 'invite') ? (
          <main className="empty stack">
            <h1>Welcome to Plan-IT</h1>
            <p role="alert">Team sign-in is unavailable on this demo site. Demo edits stay on this device.</p>
            <div className="cluster wrap" style={{ justifyContent: 'center' }}>
              <button className="secondary" onClick={() => (location.hash = '/')}>Back to Plan-IT</button>
              <a className="primary" href="#/demo">Explore Demo</a>
            </div>
          </main>
        ) : Live && (mode === 'live' || mode === 'invite') ? (
          <Live
            remember={false}
            onBack={() => {
              location.hash = '/'
            }}
          >
            {(session) => (
              <Shell
                key={session.me.id + session.workspace.id}
                {...{ hash, session, appearance: { theme, choose } }}
              />
            )}
          </Live>
        ) : (
          <Landing dark={dark} toggle={() => choose(dark ? 'light' : 'dark')} />
        )}
      </Suspense>
    </LoadBoundary>
  )
}
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(() => {
      /* Storage may be disabled. */
    })
  })
}
createRoot(document.getElementById('root')!).render(<App />)
