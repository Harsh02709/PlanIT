// PlanIT by Harsh Khatri (@Harsh02709)
import { liveEnabled } from './availability'
import { lazy, Suspense, useState, useEffect, useRef, type ReactNode } from 'react'
import {
  ArrowRight,
  ArrowLeft,
  Bell,
  CalendarDays,
  ChartNoAxesCombined,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Download,
  FileSpreadsheet,
  Folders,
  GitFork,
  Kanban,
  Layers,
  LayoutDashboard,
  List,
  ListTodo,
  LogOut,
  Menu,
  MessagesSquare,
  PanelLeft,
  Plus,
  RotateCcw,
  Search,
  Settings,
  SquareCheckBig,
  Users,
  X,
  ChartGantt,
} from 'lucide-react'
import type { Appearance } from './main'
import type { Session } from './live'
import { limits, newTask, today, type Project, type Context, type Task, type Role } from './model'
import { readStorage, roleIds, writeStorage } from './demo'
import { admin, manages, prepareChanges, requireThat, roleIn, isBlocked, type Action } from './workflow'
import { Avatar, Faces, Logo, Modal, Head, Empty, timestamp } from './ui'
import { Work, Overview, Row, activeTasks } from './Work'
import { Projects, ProjectDialog, makeProject } from './Projects'
import TaskDialog, { nextCode } from './TaskDialog'
import './shell.css'
const Planning = lazy(() => import('./planning'))
const ImportPlan = lazy(() => import('./imports'))
const Collaboration = lazy(() => import('./Collaboration'))
const primary = [
  ['overview', 'Overview', LayoutDashboard],
  ['mine', 'My tasks', SquareCheckBig],
  ['projects', 'Projects', Folders],
  ['reviews', 'Reviews', ClipboardCheck],
  ['team', 'Team', Users],
] as const
const tools = [
  ['reports', 'Reports', ChartNoAxesCombined],
  ['import', 'Import & Plan', FileSpreadsheet],
] as const
const tabs = [
  ['board', 'Board', Kanban],
  ['list', 'List', List],
  ['calendar', 'Calendar', CalendarDays],
] as const
const moreViews = [
  ['timeline', 'Timeline', ChartGantt],
  ['dependencies', 'Dependencies', GitFork],
  ['backlog', 'Backlog & Sprints', ListTodo],
  ['discussion', 'Discussion & links', MessagesSquare],
] as const
const extras = [
  ['notifications', 'Notifications', Bell],
  ['settings', 'Settings', Settings],
  ['blocked', 'Blocked tasks', List],
  ['due', 'Due or overdue', List],
  ['paste', 'Paste tasks', List],
] as const
const allPages = [...primary, ...tools, ...tabs, ...moreViews, ...extras]
type Demo = { role: Role; switchRole: (r: Role) => void; saved: boolean; reset: () => void }
type Props = { session: Session; demo?: Demo; hash: string; appearance: Appearance }
type Dialog = 'new' | 'search' | 'project' | 'account' | 'workspace' | 'views' | ''
export default function Shell({ session, demo, hash, appearance }: Props) {
  const { workspace: w, me } = session
  const active = w.projects.filter((p) => !p.archived && (admin(me) || p.people.includes(me.id)))
  const [, , , pid, route, , taskId] = hash.replace(/^#\/live\/w\/[^/]+\//, '#/live/').split('/')
  const page = allPages.some((a) => a[0] === route) ? route : 'overview'
  const project = active.find((v) => v.id === pid) ||
    active[0] || { ...makeProject([]), id: 'none', name: 'No project' }
  const advancedView = moreViews.some((a) => a[0] === page)
  const projectTab = advancedView || tabs.some((a) => a[0] === page)
  const canManage = !!active.length && manages(me, project)
  const [dialog, setDialog] = useState<Dialog>('')
  const [original, setOriginal] = useState<Project>(),
    [copy, setCopy] = useState<Project>()
  const [drag, setDrag] = useState<Action>()
  const [collapsed, setCollapsed] = useState(false),
    [drawer, setDrawer] = useState(false)
  const [search, setSearch] = useState('')
  const [online, setOnline] = useState(navigator.onLine)
  const [toast, setToast] = useState('')
  const timeout = useRef(0)
  const [tour, setTour] = useState<{ id: string; successor: string }>()
  const [, refresh] = useState(0)
  const content = useRef<HTMLElement>(null)
  function notify(message: string) {
    clearTimeout(timeout.current)
    setToast(message)
    timeout.current = window.setTimeout(() => setToast(''), 4300)
  }
  const url = (view: string, id: string) =>
    '/' + (demo ? 'demo' : 'live/w/' + w.id) + '/projects/' + id + '/' + view
  function go(view: string, id = project.id) {
    setDialog('')
    setDrawer(false)
    setDrag(undefined)
    location.hash = url(view, id)
  }
  const close = () => {
    setDialog('')
    setDrag(undefined)
    if (taskId) location.hash = url(page, project.id)
  }
  function openTask(task: Task, action?: Action) {
    setDrawer(false)
    setDialog('')
    setDrag(action)
    location.hash = url(page, task.projectId) + '/task/' + task.id
  }
  const editProject = (p?: Project, duplicate = false) => {
    setOriginal(duplicate ? undefined : p)
    setCopy(duplicate ? p : undefined)
    setDialog('project')
    setDrawer(false)
  }
  const createProject = () => editProject()
  const createTask = () => {
    setDrawer(false)
    if (!active.length) {
      createProject()
      return
    }
    setDialog('new')
  }
  const openNavigation = () => {
    setCollapsed(false)
    setDrawer(true)
  }
  const openSearch = () => {
    setSearch('')
    setDialog('search')
    setDrawer(false)
  }
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine)
    const shortcuts = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDrawer(false)
      if ((e.ctrlKey || e.metaKey) && e.key === 'k' && !document.querySelector('dialog[open]')) {
        e.preventDefault()
        openSearch()
      }
    }
    window.addEventListener('keydown', shortcuts)
    window.addEventListener('online', sync)
    window.addEventListener('offline', sync)
    const clock = window.setInterval(() => refresh((n) => n + 1), 60000)
    return () => {
      window.removeEventListener('keydown', shortcuts)
      window.removeEventListener('online', sync)
      window.removeEventListener('offline', sync)
      clearInterval(clock)
      clearTimeout(timeout.current)
    }
  }, [])
  useEffect(() => {
    content.current?.scrollTo(0, 0)
    setDialog('')
    setDrawer(false)
  }, [page, pid])
  const saveTasks = async (tasks: Task[]) => {
    requireThat(demo || navigator.onLine, 'Reconnect to save changes to your live workspace.')
    await session.saveTasks(prepareChanges(w, me, tasks))
  }
  async function saveProject(p: Project) {
    requireThat(demo || navigator.onLine, 'Reconnect before saving.')
    const old = w.projects.find((x) => x.id === p.id)
    requireThat(admin(me) || (old && manages(me, old)), 'You cannot edit this project.')
    requireThat(
      p.archived || active.filter((v) => v.id !== p.id).length < limits.projects,
      'Archive a project before opening another.',
    )
    requireThat(
      !w.tasks.some(
        (t) => t.projectId === p.id && !t.archived && t.assignee && !p.people.includes(t.assignee),
      ),
      'Reassign tasks before removing someone from the project.',
    )
    await session.saveProject(p)
  }
  const ctx: Context = {
    me,
    workspace: w,
    project,
    tasks: w.tasks.filter((t) => t.projectId === project.id && !t.archived),
    canManage,
    demo: !!demo,
    openTask: (t) => openTask(t),
    go,
    createTask,
    createProject,
    notify,
    saveTasks,
    saveProject,
    savePost: session.savePost,
  }
  const tasks = activeTasks(ctx)
  const task = tasks.find((t) => t.id === taskId && t.projectId === pid)
  const readKey = ['plan-it', w.id, me.id, 'alerts'].join(':')
  const [seen, setSeen] = useState(() => Number(readStorage(readKey) || 0))
  const [remind, setRemind] = useState(() => readStorage(readKey + '-reminders') !== 'off')
  const alerts = tasks
    .flatMap((t) => {
      const manager = manages(
        me,
        active.find((p) => p.id === t.projectId)!,
      )
      const mine = t.assignee === me.id
      const mentioned = t.comments
        .at(-1)
        ?.text.toLowerCase()
        .includes('@' + me.name.split(' ')[0].toLowerCase())
      if (t.updatedAt < Date.now() - 30 * 86400000 && !mine && t.status !== 'In Review') return []
      const msg = mentioned
        ? 'You were mentioned'
        : manager && t.status === 'In Review'
          ? 'Ready for review'
          : (manager || mine) && t.blocker
            ? 'Blocker reported'
            : mine && t.status === 'Done'
              ? 'Completed'
              : mine && t.submissions.at(-1)?.decision === 'Changes requested' && t.status === 'In Progress'
                ? 'Changes requested'
                : mine
                  ? 'Assigned to you'
                  : ''
      const due = remind && mine && t.status !== 'Done' && t.due && t.due <= today(1)
      return msg
        ? [
            {
              t,
              text: due
                ? (t.due < today() ? 'Overdue' : t.due === today() ? 'Due today' : 'Due tomorrow') +
                  ' · ' +
                  msg
                : msg,
              at: due ? Math.max(new Date(today() + 'T00:00:00').getTime(), t.updatedAt) : t.updatedAt,
            },
          ]
        : []
    })
    .sort((a, b) => b.at - a.at)
  const isNew = (id: string, at: number) => at > seen && at > Number(readStorage(readKey + '-' + id) || 0)
  const unread = alerts.filter((a) => isNew(a.t.id, a.at)).length
  function switchRole(r: Role) {
    if (!demo) return
    demo.switchRole(r)
    setDialog('')
    setDrawer(false)
    setSeen(Number(readStorage(['plan-it', w.id, roleIds[r], 'alerts'].join(':')) || 0))
  }
  function beginTour() {
    if (!demo) return
    const p = active.find((p) => p.id === 'p1')
    if (!p || !p.leaders.includes('rahul') || !p.people.includes('priya')) {
      notify('Restore the original Zero In project or reset the demo for the tour.')
      return
    }
    const leader = w.people.find((p) => p.id === 'rahul')!
    const a = {
      ...newTask(p, leader, nextCode(p, w.tasks)),
      name: 'Design the welcome banner',
      review: true,
      due: today(2),
    }
    const b = {
      ...newTask(p, leader, nextCode(p, [...w.tasks, a])),
      name: 'Publish the welcome banner',
      depends: [a.id],
      assignee: 'aman',
      due: today(3),
    }
    try {
      const changes = prepareChanges(w, leader, [a, b])
      void session.saveTasks(changes)
      switchRole('Leader')
      setTour({ id: a.id, successor: b.id })
      go('board', p.id)
    } catch (e) {
      notify((e as Error).message)
    }
  }
  const guided = tasks.find((t) => t.id === tour?.id)
  const successor = tasks.find((t) => t.id === tour?.successor)
  let tourHint = '',
    step = '',
    advance = () => {}
  if (demo && guided && successor) {
    if (guided.status === 'Done') {
      tourHint =
        'Approved! ' +
        successor.name +
        (isBlocked(successor, tasks) ? ' is waiting for other work.' : ' is now ready to start.')
      step = 'See next task'
      advance = () => {
        setTour(undefined)
        openTask(successor)
      }
    } else if (guided.status === 'In Review') {
      tourHint = 'As Rahul, check the submission and choose Approve.'
      step = 'Review as leader'
      advance = () => {
        switchRole('Leader')
        openTask(guided)
      }
    } else if (guided.assignee !== 'priya') {
      tourHint = 'Choose Edit, assign the banner to Priya Shah, and save.'
      step = 'Assign as leader'
      advance = () => {
        switchRole('Leader')
        openTask(guided)
      }
    } else {
      tourHint =
        guided.status === 'To Do'
          ? 'As Priya, choose Start to begin work.'
          : 'Choose Submit for review and add a short note.'
      step = guided.status === 'To Do' ? 'Start as Priya' : 'Submit as Priya'
      advance = () => {
        switchRole('Member')
        openTask(guided)
      }
    }
  }
  function view(): ReactNode {
    if (page === 'overview') return <Overview {...ctx} tour={beginTour} />
    if (page === 'projects') return <Projects {...ctx} editProject={editProject} />
    if (page === 'team')
      return (
        <div className="stack">
          <Head
            title="Team"
            description={
              w.people.length +
              (w.people.length === 1 ? ' person' : ' people') +
              (active.length ? ' · ' + project.name : '')
            }
          />
          {demo ? <div className="hint">Sample team. Change roles in your profile.</div> : session.admin}
          <div className="project-grid">
            {w.people.map((p) => (
              <div className="panel stack" key={p.id}>
                <div className="cluster">
                  <Avatar person={p} size={42} />
                  <div>
                    <h3>{p.name}</h3>
                    <p>{p.title}</p>
                  </div>
                </div>
                <div>
                  <span className="tag">{roleIn(p, project)}</span> · {p.hours} h/day<p>{p.skills}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )
    if (page === 'notifications')
      return (
        <>
          <Head title="Notifications">
            <button
              className="secondary"
              onClick={() => {
                const now = Date.now()
                setSeen(now)
                writeStorage(readKey, String(now))
              }}
            >
              <CheckCheck />
              Mark all read
            </button>
          </Head>
          <div className="panel">
            {alerts.length ? (
              alerts.map(({ t, text, at }) => (
                <Row
                  c={{
                    ...ctx,
                    openTask: (target) => {
                      writeStorage(readKey + '-' + target.id, String(at))
                      openTask(target)
                    },
                  }}
                  t={t}
                  key={t.id}
                  detail={(isNew(t.id, at) ? '● New · ' : '') + text + ' · ' + timestamp(at)}
                />
              ))
            ) : (
              <Empty>No notifications yet.</Empty>
            )}
          </div>
        </>
      )
    if (page === 'settings')
      return (
        <div className="stack settings-view">
          <Head title="Settings" description={w.name + ' · ' + me.name} />
          <section className="panel stack">
            <h2>Preferences</h2>
            <label>
              Theme
              <select
                value={appearance.theme}
                onChange={(e) => appearance.choose(e.target.value as Appearance['theme'])}
              >
                <option value="system">System</option>
                <option value="light">Light</option>
                <option value="dark">Dark</option>
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={remind}
                onChange={(e) => {
                  setRemind(e.target.checked)
                  writeStorage(readKey + '-reminders', e.target.checked ? 'on' : 'off')
                }}
              />
              Show due dates on this device
            </label>
          </section>
          <section className="panel stack">
            <h2>Workspace usage</h2>
            <p>Only items you can see are counted.</p>
            <div>
              {active.length} / {limits.projects} active projects · {w.people.length} / {limits.people} people
              · {w.tasks.length} tasks · {w.posts?.length || 0} project posts
            </div>
            {w.projects.map((p) => {
              const count = w.tasks.filter((t) => t.projectId === p.id).length
              return (
                <div key={p.id} className={count >= 400 ? 'warn' : ''}>
                  {p.name} · {count} / {limits.tasks} tasks {count >= 400 ? ' · Near limit' : ''}
                </div>
              )
            })}
            {me.role === 'Owner' && (
              <div>
                <button
                  className="secondary"
                  onClick={() => {
                    const a = document.createElement('a')
                    a.href = URL.createObjectURL(
                      new Blob([JSON.stringify({ version: 1, workspace: w }, null, 2)], {
                        type: 'application/json',
                      }),
                    )
                    a.download = 'Plan-IT-backup.json'
                    a.click()
                    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
                  }}
                >
                  <Download />
                  Export workspace JSON
                </button>
              </div>
            )}
          </section>
          {demo ? (
            <section className="panel stack">
              <h2>Demo data</h2>
              <p>Only the demo on this device will change.</p>
              <div>
                <button className="destructive" onClick={demo.reset}>
                  <RotateCcw />
                  Reset demo
                </button>
              </div>
            </section>
          ) : (
            session.admin
          )}
        </div>
      )
    if ((projectTab || ['import', 'paste', 'reports'].includes(page)) && !active.length)
      return (
        <Empty>
          No active project.{' '}
          <button className="secondary" onClick={() => go('projects')}>
            Projects
          </button>
        </Empty>
      )
    if (page === 'import' || page === 'paste')
      return <ImportPlan {...ctx} initialMode={page === 'paste' ? 'paste' : 'csv'} />
    if (page === 'discussion') return <Collaboration {...ctx} />
    if (
      page === 'calendar' ||
      page === 'timeline' ||
      page === 'dependencies' ||
      page === 'backlog' ||
      page === 'reports'
    )
      return <Planning {...ctx} page={page} />
    return <Work {...ctx} page={page} startDrop={(t, a) => openTask(t, a)} />
  }
  const sideNav = (key: string, label: string, Icon: typeof Bell) => (
    <button
      key={key}
      className={page === key ? 'selected' : ''}
      aria-current={page === key ? 'page' : undefined}
      title={label}
      onClick={() => go(key)}
    >
      <Icon />
      {label}
      {key === 'reviews' && tasks.some((t) => t.status === 'In Review') && (
        <small className="push">{tasks.filter((t) => t.status === 'In Review').length}</small>
      )}
    </button>
  )
  const pageName = allPages.find((a) => a[0] === page)?.[1]
  const query = search.trim().toLowerCase()
  const match = (s: string) => s.toLowerCase().includes(query)
  const foundPages = query ? allPages.filter(([, label]) => match(label)) : []
  const foundProjects = dialog === 'search' ? active.filter((p) => match(p.name)) : []
  const foundTasks =
    query && dialog === 'search' ? tasks.filter((t) => match(t.name + ' ' + t.code)).slice(0, 20) : []
  return (
    <div className={'shell' + (collapsed ? ' collapsed' : '') + (drawer ? ' drawer' : '')}>
      {drawer && <button className="scrim" aria-label="Close navigation" onClick={() => setDrawer(false)} />}
      <aside className="sidebar">
        <div className="spread side-logo">
          <button onClick={() => go('overview')}>
            <Logo />
          </button>
          <button
            className="ghost icon"
            aria-label="Collapse sidebar"
            onClick={() => {
              if (drawer) setDrawer(false)
              else setCollapsed(true)
            }}
          >
            <PanelLeft />
          </button>
        </div>
        <button className="team-name cluster secondary" onClick={() => setDialog('workspace')}>
          <b>{w.name.charAt(0)}</b>
          <span>{w.name}</span>
          <ChevronDown className="push" />
        </button>
        <nav className="side-nav" aria-label="Workspace">
          {primary.map(([key, label, Icon]) => sideNav(key, label, Icon))}
          {(admin(me) || active.length > 0) && (
            <div className="spread side-section">
              BOARDS
              {admin(me) && (
                <button title="New project" aria-label="Create new project" onClick={createProject}>
                  <Plus />
                </button>
              )}
            </div>
          )}
          {active.map((p) => (
            <button
              key={p.id}
              className={projectTab && project.id === p.id ? 'selected' : ''}
              aria-current={projectTab && project.id === p.id ? 'page' : undefined}
              onClick={() => go('board', p.id)}
            >
              <i className="dot" style={{ background: p.color }} />
              {p.name}
            </button>
          ))}
        </nav>
        {active.length > 0 && (
          <nav className="side-nav side-tools" aria-label="Project tools">
            {tools.map(([key, label, Icon]) => sideNav(key, label, Icon))}
          </nav>
        )}
        <div className="side-end">
          {demo && (
            <div className="demo-box">
              <strong>{demo.saved ? 'Saved on this device' : 'Session only'}</strong>
              <label>
                Demo role
                <select
                  aria-label="Demo role"
                  value={demo.role}
                  onChange={(e) => switchRole(e.target.value as Role)}
                >
                  {Object.keys(roleIds).map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
            </div>
          )}
          <nav className="side-nav">{sideNav('settings', 'Settings', Settings)}</nav>
          <button className="account cluster" onClick={() => setDialog('account')}>
            <Avatar person={me} size={34} />
            <span>
              {me.name}
              <small>{roleIn(me, project)}</small>
            </span>
            <ChevronDown className="push" />
          </button>
        </div>
      </aside>
      <section className="workspace">
        <header className="topbar spread">
          <div className="cluster crumbs">
            <button aria-label="Open navigation" className="ghost icon nav-toggle" onClick={openNavigation}>
              <Menu />
            </button>
            {collapsed && (
              <button
                className="ghost icon expand-nav"
                aria-label="Expand sidebar"
                onClick={() => setCollapsed(false)}
              >
                <PanelLeft />
              </button>
            )}
            {projectTab && (
              <>
                <button onClick={() => go('projects')}>Projects</button>
                <ChevronRight />
              </>
            )}
            <b>{pageName}</b>
          </div>
          <div className="cluster actions">
            <button
              className="ghost icon"
              aria-label="Quick search"
              title="Search (Ctrl K)"
              onClick={openSearch}
            >
              <Search />
            </button>
            <button
              className="ghost icon bell"
              title="Notifications"
              aria-label={'Notifications, ' + unread + ' unread'}
              onClick={() => go('notifications')}
            >
              <Bell />
              {!!unread && <i />}
            </button>
            {(canManage || (!active.length && admin(me) && page !== 'overview' && page !== 'projects')) && (
              <button className="primary" onClick={createTask}>
                <Plus />
                {active.length ? 'New task' : 'New project'}
              </button>
            )}
            <button aria-label="Account" onClick={() => setDialog('account')}>
              <Avatar person={me} size={33} />
            </button>
          </div>
        </header>
        <main className="content" ref={content}>
          {!online && (
            <div className="hint">
              Offline · {demo ? 'Demo edits stay on this device.' : 'Reconnect to sync live changes.'}
            </div>
          )}
          {tourHint && (
            <div className="tour spread wrap">
              <span>{tourHint}</span>
              <div className="cluster">
                <button className="primary" onClick={advance}>
                  {step} <ArrowRight />
                </button>
                <button className="ghost icon" aria-label="End tour" onClick={() => setTour(undefined)}>
                  <X />
                </button>
              </div>
            </div>
          )}
          {active.length > 0 && (projectTab || page === 'reports') && (
            <>
              <div className="spread project-head">
                <div className="cluster">
                  <span className="pr-icon" style={{ background: project.color }}>
                    <Layers />
                  </span>
                  <select
                    className="choose-project"
                    aria-label="Current project"
                    value={project.id}
                    onChange={(e) => go(page, e.target.value)}
                  >
                    {active.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <button className="cluster" onClick={() => go('team')} title="Team">
                  <Faces people={w.people.filter((p) => project.people.includes(p.id))} />
                </button>
              </div>
              {projectTab && (
                <nav className="tabs" aria-label="Project views">
                  {tabs.map(([key, title, Icon]) => (
                    <button
                      key={key}
                      aria-current={page === key ? 'page' : undefined}
                      onClick={() => go(key)}
                    >
                      <Icon />
                      {title}
                    </button>
                  ))}
                  <button
                    aria-label="More project views"
                    aria-haspopup="dialog"
                    aria-current={advancedView ? 'page' : undefined}
                    onClick={() => setDialog('views')}
                  >
                    More <ChevronDown />
                  </button>
                </nav>
              )}
            </>
          )}
          <Suspense fallback={<p role="status">Loading {pageName}…</p>}>
            <div key={page + project.id + me.id} className="view">
              {view()}
            </div>
          </Suspense>
        </main>
        {!drawer && (
          <nav className="phone-nav" aria-label="Workspace shortcuts">
            {primary.slice(0, 3).map(([key, label, Icon]) => (
              <button
                key={key}
                aria-current={page === key || (key === 'projects' && projectTab) ? 'page' : undefined}
                onClick={() => go(key)}
              >
                <Icon />
                {key === 'overview' ? 'Home' : label}
              </button>
            ))}
            <button aria-label="Open navigation" onClick={openNavigation}>
              <Menu /> Menu
            </button>
          </nav>
        )}
      </section>
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}
      {dialog === 'project' && (
        <ProjectDialog
          {...{ me, workspace: w, original, copy, close }}
          save={async (p, drafts) => {
            const changes = drafts.length
              ? prepareChanges({ ...w, projects: [...w.projects, p] }, me, drafts)
              : []
            await saveProject(p)
            if (changes.length)
              try {
                await session.saveTasks(changes)
              } catch (e) {
                go('board', p.id)
                notify('Project created, tasks failed: ' + (e as Error).message)
                return
              }
            go('board', p.id)
            notify(original ? 'Project updated' : 'Project created')
          }}
        />
      )}
      {(dialog === 'new' || task) && (
        <TaskDialog
          key={(task?.id || 'new') + me.id}
          {...ctx}
          task={task}
          close={close}
          dragAction={drag}
          guide={guided && task?.id === guided.id ? tourHint : ''}
        />
      )}
      {taskId && !task && (
        <Modal title="Task unavailable" close={close}>
          <p>This task is archived, missing, or outside your project access.</p>
        </Modal>
      )}
      {dialog === 'account' && (
        <Modal title={me.name} close={close}>
          <div className="stack">
            <p>
              {roleIn(me, project)} · {w.name}
            </p>
            {demo && (
              <label>
                Preview demo as
                <select value={demo.role} onChange={(e) => switchRole(e.target.value as Role)}>
                  {Object.keys(roleIds).map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
            )}
            <button className="secondary" onClick={() => go('settings')}>
              Settings
            </button>
            <button className="secondary" onClick={session.signOut}>
              <LogOut />
              {demo ? 'Exit demo' : 'Sign out'}
            </button>
          </div>
        </Modal>
      )}
      {dialog === 'workspace' && (
        <Modal title="Switch workspace" close={close}>
          <div className="stack">
            <h3>{w.name}</h3>
            <p>{demo ? 'Demo workspace on this device' : 'Live workspace'}</p>
            {liveEnabled && (
              <button className="primary" onClick={session.switchWorkspace}>
                {demo ? 'Sign in to a live workspace' : 'Choose a workspace'}
              </button>
            )}
            {demo && (
              <button className="ghost" onClick={session.signOut}>
                <ArrowLeft />
                Back to home
              </button>
            )}
          </div>
        </Modal>
      )}
      {dialog === 'views' && (
        <Modal title="More project views" close={close}>
          <nav className="side-nav" aria-label="More project views">
            {moreViews.map(([key, label, Icon]) => sideNav(key, label, Icon))}
          </nav>
        </Modal>
      )}
      {dialog === 'search' && (
        <Modal title="Quick search" close={close} wide>
          <div className="stack">
            <input
              autoFocus
              aria-label="Search pages, projects and tasks"
              placeholder="Search pages, projects and tasks…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {foundPages.length > 0 && (
              <div className="cluster wrap">
                {foundPages.map(([key, label]) => (
                  <button className="secondary" key={key} onClick={() => go(key)}>
                    {label}
                  </button>
                ))}
              </div>
            )}
            {foundProjects.length > 0 && (
              <div className="side-nav">
                {foundProjects.map((p) => (
                  <button key={p.id} onClick={() => go('board', p.id)}>
                    <i className="dot" style={{ background: p.color }} />
                    {p.name}
                  </button>
                ))}
              </div>
            )}
            {foundTasks.map((t) => (
              <Row key={t.id} c={ctx} t={t} />
            ))}
            {query && !foundPages.length && !foundProjects.length && !foundTasks.length && (
              <p role="status">No matches found.</p>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}
