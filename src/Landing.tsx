// PlanIT by Harsh Khatri (@Harsh02709)
import { VisitorConsent } from './traffic/VisitorConsent'
import { liveEnabled } from './availability'
import { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  LayoutDashboard,
  SquareCheckBig,
  Folders,
  CalendarDays,
  Users,
  PanelLeft,
  Settings,
  Bell,
  Search,
  Plus,
  Kanban,
  List,
  Network,
  ChartNoAxesColumn,
  ChevronDown,
  ChevronRight,
  Ellipsis,
  CheckCheck,
  Moon,
  Sun,
  Layers,
  ListFilter,
  FileSpreadsheet,
  Menu,
} from 'lucide-react'
import { Logo, Avatar, Faces, Modal, Stage, TaskCard } from './ui'
import terms from '../LICENSE?raw'
import { seed } from './demo'
import { statuses } from './model'
import './landing.css'

export function GoogleMark() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.52 12.27c0-.82-.07-1.6-.21-2.36H12v4.48h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.87c2.27-2.09 3.59-5.17 3.59-8.74Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.99l-3.87-3a7.1 7.1 0 0 1-4.06 1.15 7.19 7.19 0 0 1-6.76-4.97H1.25v3.09A11.99 11.99 0 0 0 12 24Z"
      />
      <path fill="#FBBC05" d="M5.24 14.19a7.18 7.18 0 0 1 0-4.38V6.72H1.25a12.06 12.06 0 0 0 0 10.56Z" />
      <path
        fill="#EA4335"
        d="M12 4.84a6.52 6.52 0 0 1 4.59 1.79l3.44-3.45A11.53 11.53 0 0 0 12 0 11.99 11.99 0 0 0 1.25 6.72l3.99 3.09A7.19 7.19 0 0 1 12 4.84Z"
      />
    </svg>
  )
}

export function Cover({ variant = 0 }: { variant?: number }) {
  return variant === 0 ? (
    <svg className="art" viewBox="0 0 240 106" aria-hidden="true">
      <rect width="240" height="106" fill="#c6dcff" />
      <circle cx="167" cy="37" r="21" fill="#ffcc8d" />
      <path d="M23 28q6-9 14-4q8-17 22 1q9-3 13 3M101 41q4-6 10-4q7-13 17 0q6-1 9 4" fill="white" />
      <path fill="#93aee9" d="M0 65Q46 21 110 64T240 45V110H0" />
      <path fill="#5679cc" d="M0 78Q53 92 120 59T240 64V110H0" />
      <path fill="#2e4e99" d="M0 54Q35 51 89 84T240 62V110H0" />
      <path fill="#182f62" d="M0 69Q70 119 158 80T240 75V110H0" />
      <path
        d="M201 56l-8 17h5l-10 16h25l-10-16h5zm15-13l-9 23h5l-10 21h29l-10-21h5zM25 55l-6 13h4l-8 15h20l-8-15h4Z"
        fill="#11274f"
      />
    </svg>
  ) : (
    <svg className="art" viewBox="0 0 240 106" aria-hidden="true">
      <rect width="240" height="106" fill="#dfd9fb" />
      <circle cx="190" cy="102" r="79" fill="#ccc1f5" />
      <path d="M0 87Q50 14 123 106H0" fill="#eeeafa" />
      {[0, 1, 2].map((i) => (
        <g key={i} transform={'translate(' + (27 + i * 69) + ' 24)'}>
          <rect width="54" height="56" rx="14" fill={['#633dc2', '#fff', '#20103f'][i]} />
          <path d="M13 28a14 14 0 1 0 14-14v14Z" fill={['#c9baff', '#7d5bdf', '#eae2ff'][i]} />
          <path d="M27 14A14 14 0 0 0 13 28h14Z" fill={['white', '#211040', '#9c7bf3'][i]} />
        </g>
      ))}
    </svg>
  )
}
function Preview() {
  const [{ tasks, projects, people }] = useState(seed)
  const board = tasks.filter((t) => t.projectId === 'p1')
  return (
    <a
      className="preview-wrap"
      aria-label="Open the Zero In project board in demo"
      href="#/demo/projects/p1/board"
    >
      <div className="preview-app" aria-hidden="true">
        <aside className="sample-side">
          <div className="spread">
            <Logo />
            <PanelLeft />
          </div>
          <div className="team-name cluster">
            <b>H</b>Harsh Studios
            <ChevronDown className="push" />
          </div>
          <span>
            <LayoutDashboard />
            Overview
          </span>
          <span>
            <SquareCheckBig />
            My tasks
          </span>
          <span>
            <Folders />
            Projects
          </span>
          <span>
            <Users />
            Team
          </span>
          <div className="spread smaller">
            PROJECTS <Plus />
          </div>
          {projects.map((p) => (
            <span key={p.id} className={p.id === 'p1' ? 'highlight' : ''}>
              <i style={{ backgroundColor: p.color }} />
              {p.name}
            </span>
          ))}
          <span>
            <Settings />
            Settings
          </span>
        </aside>
        <section className="sample-main">
          <div className="sample-top spread">
            <span className="cluster">
              Projects <ChevronRight /> <b>Zero In</b>
            </span>
            <span className="cluster">
              <Search />
              <Bell />
              <Avatar person={people[0]} />
            </span>
          </div>
          <div className="sample-head spread">
            <div className="cluster">
              <span className="pr-icon">
                <Layers />
              </span>
              Zero In <ChevronDown size={18} />
            </div>
            <span className="cluster">
              <Faces people={people} max={4} />
              <span className="primary">
                <Plus />
                New task
              </span>
            </span>
          </div>
          <div className="sample-tabs cluster">
            <b>
              <Kanban />
              Board
            </b>
            <span>
              <List />
              List
            </span>
            <span>
              <CalendarDays />
              Calendar
            </span>
            <span>
              <ChartNoAxesColumn />
              Timeline
            </span>
            <span>
              <Network />
              Dependencies
            </span>
            <span className="push">
              <ListFilter />
              Filter
            </span>
          </div>
          <div className="sample-board">
            {statuses.map((status, i) => {
              const col = board.filter((t) => t.status === status)
              return (
                <div className={'sample-col col-' + i} key={status}>
                  <div className="cluster">
                    <Stage status={status} />
                    <small>{col.length}</small>
                    <Ellipsis className="push" />
                    <Plus />
                  </div>
                  {col.slice(0, 2).map((t, j) => (
                    <div className="task-card" key={t.id}>
                      {((i === 0 && !j) || (i === 2 && !j)) && <Cover variant={i} />}
                      <TaskCard task={t} people={people} tasks={board} />
                    </div>
                  ))}
                </div>
              )
            })}
          </div>
        </section>
      </div>
    </a>
  )
}
const features = [
  [FileSpreadsheet, 'Start with a plan', 'Add a task, paste a list or import a CSV.'],
  [Kanban, 'Know what’s next', 'See who’s doing what and when it’s due.'],
  [CheckCheck, 'Review together', 'Share work and approve it together.'],
] as const
export default function Landing({ dark, toggle }: { dark: boolean; toggle: () => void }) {
  const [menu, setMenu] = useState(false)
  const [showTerms, setShowTerms] = useState(false)
  return (
    <div className="landing">
      <header className="landing-header spread">
        <a href="#/" aria-label="Plan-IT home">
          <Logo />
        </a>
        <nav className={menu ? 'expanded' : ''} onClick={() => setMenu(false)}>
          <a href="#features">Features</a>
          <a href="#how">How it works</a>
          <a href="#about">About</a>
        </nav>
        <div className="cluster">
          <button className="ghost icon" onClick={toggle} aria-label={dark ? 'Light theme' : 'Dark theme'}>
            {dark ? <Sun /> : <Moon />}
          </button>
          <a href={liveEnabled ? '#/live' : '#/demo'} className="secondary">
            {liveEnabled ? 'Sign in' : 'Open demo'} <ArrowUpRight size={16} />
          </a>
          <button
            className="ghost icon mobile-nav"
            onClick={() => setMenu(!menu)}
            aria-label="Navigation"
            aria-expanded={menu}
          >
            <Menu />
          </button>
        </div>
      </header>
      <main>
        <div className="mast">
          <h1>
            From idea to{' '}
            <span>
              execution.
              <svg viewBox="0 0 310 21" fill="none" aria-hidden="true" preserveAspectRatio="none">
                <path
                  d="M4 17Q102 -2 231 6Q263 7 305 14Q141 0 4 20"
                  fill="currentColor"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </span>
          </h1>
          <p>Organize tasks and track your team’s progress.</p>
          <div className="hero-actions cluster">
            <a className="primary" href="#/demo">
              Explore Demo <ArrowRight size={19} />
            </a>
            {liveEnabled ? (
              <a className="secondary" href="#/live">
                Sign in <ArrowUpRight size={18} />
              </a>
            ) : (
              <a className="secondary" href="#/demo/projects/p1/board">
                <Kanban /> View project board
              </a>
            )}
          </div>
          <div className="creator">By Harsh Khatri</div>
        </div>
        <Preview />
        <section id="features" className="info">
          <h2>One workspace for the whole team.</h2>
          <div>
            {features.map(([Icon, title, description]) => (
              <article key={title}>
                <Icon />
                <h3>{title}</h3>
                <p>{description}</p>
              </article>
            ))}
          </div>
        </section>
        <section id="how" className="info">
          <h2>How it works</h2>
          <p>Create a project, invite your team and assign your first task.</p>
          <a className="primary" href="#/demo">
            Explore Demo <ArrowRight size={18} />
          </a>
        </section>
        <section id="about" className="info">
          <h2>About Plan-IT</h2>
          <strong>
            PlanIT by Harsh Khatri (
            <a href="https://github.com/Harsh02709" rel="noreferrer">
              @Harsh02709
            </a>
            )
          </strong>
          <p>Try a sample project without signing in. Demo edits stay on this device.</p>
        </section>
      </main>
      <VisitorConsent />
      <footer className="spread">
        <Logo />
        <span>
          © 2026 Harsh Khatri.{' '}
          <button type="button" aria-haspopup="dialog" onClick={() => setShowTerms(true)}>
            All rights reserved.
          </button>
        </span>
      </footer>
      {showTerms && (
        <Modal title="Copyright and permissions" close={() => setShowTerms(false)}>
          <div className="stack">
            {terms
              .trim()
              .split(/\r?\n\r?\n/)
              .map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
          </div>
        </Modal>
      )}
    </div>
  )
}
