// PlanIT by Harsh Khatri (@Harsh02709)
import { useState } from 'react'
import {
  ArrowRight,
  ArrowUpRight,
  Play,
  ChevronRight,
  Clock3,
  CircleAlert,
  ClipboardCheck,
  Download,
  ListFilter,
  Plus,
  Search,
  Ellipsis,
} from 'lucide-react'
import { statuses, priorities, today, type Task, type Context, type Status } from './model'
import { admin, isBlocked, isLate, manages, transition, type Action } from './workflow'
import { Avatar, Stage, TaskCard, Head, Empty, dateLabel, PriorityIcon, timestamp, stages } from './ui'
import { progress } from './Projects'
import { ColumnEditor, columnsFor } from './Columns'
import { Cover } from './Landing'

const dueSort = (a: Task, b: Task) => (a.due || 'z').localeCompare(b.due || 'z')
export function Row({ c, t, detail }: { c: Context; t: Task; detail?: string }) {
  const blocked = isBlocked(t, c.workspace.tasks)
  return (
    <button className="task-row" onClick={() => c.openTask(t)}>
      <span className="row-desc">
        <strong>{t.name}</strong>
        <small className={blocked ? 'warn' : 'muted'}>
          {blocked && 'Blocked · '}
          {detail || [t.code, c.workspace.projects.find((p) => p.id === t.projectId)?.name].join(' · ')}
        </small>
      </span>
      <Stage status={t.status} />
      <PriorityIcon value={t.priority} />
      <span className={'due ' + (isLate(t) ? 'warn' : '')}>{dateLabel(t.due)}</span>
      <Avatar person={c.workspace.people.find((u) => u.id === t.assignee)} size={27} />
      <ChevronRight size={15} />
    </button>
  )
}
export function activeTasks(c: Context) {
  return c.workspace.tasks.filter(
    (t) => !t.archived && c.workspace.projects.some((p) => p.id === t.projectId && !p.archived),
  )
}
export function Overview(c: Context & { tour: () => void }) {
  const { workspace: w, me, go } = c
  const all = activeTasks(c),
    unfinished = all.filter((t) => t.status !== 'Done'),
    mine = unfinished.filter((t) => t.assignee === me.id).sort(dueSort)
  const date = today()
  const dueToday = mine.filter((t) => t.due === date).length
  const projects = w.projects.filter((p) => !p.archived)
  const team = [
    [
      Clock3,
      'Due or overdue',
      unfinished.filter((t) => t.due && t.due <= date).length,
      'due',
      'var(--progress)',
    ],
    [CircleAlert, 'Blocked', unfinished.filter((t) => isBlocked(t, all)).length, 'blocked', 'var(--danger)'],
    [
      ClipboardCheck,
      'In review',
      all.filter((t) => t.status === 'In Review').length,
      'reviews',
      'var(--review)',
    ],
  ] as const
  return (
    <div className="overview">
      <Head
        title={'Hello, ' + me.name.split(' ')[0]}
        description={
          new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) +
          (dueToday ? ' · ' + dueToday + ' due today' : '')
        }
      >
        {c.demo ? (
          <button className="secondary" aria-label="Take the 90-second tour" onClick={c.tour}>
            <Play /> <span>90-second tour</span>
          </button>
        ) : (
          admin(me) &&
          projects.length > 0 && (
            <button className="secondary" onClick={() => go('team')}>
              Invite people <ArrowUpRight />
            </button>
          )
        )}
      </Head>
      {!projects.length ? (
        <div className="panel stack">
          <h2>Welcome to {w.name}</h2>
          {admin(me) ? (
            <>
              <p>Start with a blank project or a template.</p>
              <div>
                <button className="primary" onClick={c.createProject}>
                  <Plus /> New project
                </button>
                <button className="ghost" onClick={() => go('team')}>
                  Invite people
                </button>
              </div>
            </>
          ) : (
            <p>Ask an admin to add you to a project.</p>
          )}
        </div>
      ) : (
        <>
          <div className="overview-grid">
            <section className="panel">
              <div className="spread section-head">
                <h2>
                  My open tasks <small>{mine.length}</small>
                </h2>
                <button className="ghost" onClick={() => go('mine')}>
                  View all <ArrowRight />
                </button>
              </div>
              {mine.slice(0, 4).map((t) => {
                const { Icon, color } = stages[t.status]
                const blocked = isBlocked(t, all)
                return (
                  <button className="focus-task" key={t.id} onClick={() => c.openTask(t)}>
                    <Icon color={color} aria-label={t.status} role="img" />
                    <span className="row-desc">
                      <strong>{t.name}</strong>
                      <small className={blocked ? 'warn' : 'muted'}>
                        {blocked && 'Blocked · '}
                        {projects.find((p) => p.id === t.projectId)?.name}
                      </small>
                    </span>
                    {t.due && <small className={isLate(t) ? 'warn' : 'muted'}>{dateLabel(t.due)}</small>}
                  </button>
                )
              })}
              {!mine.length && <p>No open tasks assigned to you.</p>}
            </section>
            <section className="panel">
              <div className="spread section-head">
                <h2>
                  Projects <small>{projects.length}</small>
                </h2>
                <button className="ghost" aria-label="View projects" onClick={() => go('projects')}>
                  View all <ArrowRight />
                </button>
              </div>
              {projects.slice(0, 4).map((p) => {
                const tasks = all.filter((t) => t.projectId === p.id)
                const percent = progress(tasks)
                return (
                  <button className="progress-row" key={p.id} onClick={() => go('board', p.id)}>
                    <span className="spread">
                      <span className="cluster">
                        <i className="dot" style={{ background: p.color }} />
                        {p.name}
                      </span>
                      <b>{percent}%</b>
                    </span>
                    <progress
                      aria-label={p.name + ' progress'}
                      style={{ color: p.color, accentColor: p.color }}
                      max="100"
                      value={percent}
                    />
                  </button>
                )
              })}
            </section>
          </div>
          {all.length > 0 && (
            <section className="panel team-summary">
              <h2>Team tasks</h2>
              {team.map(([Icon, label, value, page, color]) => (
                <button key={page} onClick={() => go(page)}>
                  <Icon color={color} />
                  <strong>{value}</strong>
                  <span>{label}</span>
                </button>
              ))}
            </section>
          )}
        </>
      )}
    </div>
  )
}
type WorkProps = Context & { page: string; startDrop: (t: Task, a: Action) => void }
export function Work(c: WorkProps) {
  const { workspace: w, project, me, page, go, notify, canManage } = c
  const [query, setQuery] = useState(''),
    [filter, setFilter] = useState(''),
    [who, setWho] = useState(''),
    [sort, setSort] = useState('')
  const [filters, setFilters] = useState(false),
    [archive, setArchive] = useState(false),
    [selection, setSelection] = useState<string[]>([])
  const [editingColumns, setEditingColumns] = useState(false)
  const [tools, setTools] = useState(false)
  const [over, setOver] = useState(''),
    [pending, setPending] = useState(false)
  const projectOnly = ['board', 'list'].includes(page)
  const all = activeTasks(c)
  const archived = w.tasks.filter((t) => t.archived && t.projectId === project.id)
  const projectsTasks = archive ? archived : c.tasks
  const pages: Record<string, [string, Task[]]> = {
    mine: ['My tasks', all.filter((t) => t.assignee === me.id)],
    reviews: ['Reviews', all.filter((t) => t.status === 'In Review')],
    blocked: ['Blocked tasks', all.filter((t) => isBlocked(t, all))],
    due: ['Due or overdue', all.filter((t) => t.status !== 'Done' && t.due && t.due <= today())],
  }
  const [title, source] = pages[page] || [project.name, projectsTasks]
  const filtered = source.filter(
    (t) =>
      (!filter || t.status === filter || t.priority === filter) &&
      (!who || t.assignee === (who === 'none' ? '' : who)) &&
      [t.name, t.code, t.description, t.labels, t.category]
        .join(' ')
        .toLowerCase()
        .includes(query.toLowerCase()),
  )
  const tasks =
    sort === 'due'
      ? filtered.sort(dueSort)
      : sort === 'priority'
        ? filtered.sort((a, b) => priorities.indexOf(b.priority) - priorities.indexOf(a.priority))
        : sort === 'name'
          ? filtered.sort((a, b) => a.name.localeCompare(b.name))
          : filtered
  const drop = async (id: string, status: Status) => {
    setOver('')
    const t = tasks.find((t) => t.id === id)
    if (!t || t.status === status) return
    let a: Action | undefined
    if (status === 'To Do') a = t.status === 'Done' ? 'Reopen' : 'Move to To Do'
    if (status === 'In Progress') a = t.status === 'In Review' ? 'Request changes' : 'Start'
    if (status === 'In Review') a = 'Submit for review'
    if (status === 'Done') a = t.review ? 'Approve' : 'Mark done'
    try {
      if (a === 'Submit for review' || a === 'Request changes' || a === 'Approve') {
        transition(t, a, me, canManage, c.tasks, 'Check')
        c.startDrop(t, a === 'Approve' ? 'Approve' : a)
        return
      }
      await c.saveTasks([transition(t, a!, me, canManage, c.tasks)])
      notify('Moved to ' + status)
    } catch (e) {
      notify((e as Error).message)
    }
  }
  const bulk = async (patch: Partial<Task>, rows = tasks.filter((t) => selection.includes(t.id))) => {
    if (!rows.length || pending) return
    if (patch.archived && !confirm('Archive ' + rows.length + ' selected tasks?')) return
    setPending(true)
    try {
      await c.saveTasks(rows.map((t) => ({ ...t, ...patch })))
      setSelection([])
      notify('Updated ' + rows.length + (rows.length === 1 ? ' task' : ' tasks'))
    } catch (e) {
      notify((e as Error).message)
    } finally {
      setPending(false)
    }
  }
  const selected = tasks.filter((t) => selection.includes(t.id))
  return (
    <>
      {!projectOnly && <Head title={title} />}
      <div className="work-controls spread wrap">
        <div className="cluster wrap">
          <div className="query">
            <Search />
            <input
              aria-label="Search tasks"
              placeholder="Search tasks"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <button className="secondary" aria-expanded={filters} onClick={() => setFilters(!filters)}>
            <ListFilter />
            Filter{who || filter || sort ? ' •' : ''}
          </button>
          {projectOnly && (
            <button
              className="secondary icon task-tools-toggle"
              aria-label="Task tools"
              aria-expanded={tools}
              onClick={() => setTools(!tools)}
            >
              <Ellipsis />
            </button>
          )}
        </div>
        {projectOnly && (
          <div className={'cluster wrap task-tools' + (tools ? ' expanded' : '')}>
            {page === 'list' && canManage && (
              <button
                className="ghost"
                onClick={() => {
                  setArchive(!archive)
                  setSelection([])
                }}
              >
                {archive ? 'Active tasks' : 'Archived (' + archived.length + ')'}
              </button>
            )}
            {page === 'board' && canManage && (
              <button className="ghost" onClick={() => setEditingColumns(true)}>
                Columns
              </button>
            )}
            <button
              className="ghost"
              onClick={async () => {
                const { exportCSV } = await import('./imports')
                exportCSV(tasks, w.people)
              }}
            >
              <Download />
              Export CSV
            </button>
            {canManage && (
              <button className="secondary" onClick={() => go('paste')}>
                Paste tasks
              </button>
            )}
          </div>
        )}
      </div>
      {filters && (
        <div className="filters panel">
          <label>
            Priority or status
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="">All tasks</option>
              {[...priorities, ...statuses].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            Assignee
            <select value={who} onChange={(e) => setWho(e.target.value)}>
              <option value="">Everyone</option>
              <option value="none">Unassigned</option>
              {w.people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Sort by
            <select value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="">Default order</option>
              <option value="due">Due date</option>
              <option value="name">Name</option>
              <option value="priority">Priority</option>
            </select>
          </label>
          {(who || filter || sort) && (
            <button
              className="ghost"
              onClick={() => {
                setFilter('')
                setWho('')
                setSort('')
              }}
            >
              Clear filters
            </button>
          )}
        </div>
      )}
      {editingColumns && <ColumnEditor context={c} close={() => setEditingColumns(false)} />}
      {page === 'board' ? (
        <div className="board">
          {columnsFor(project).map(({ state: s, label }) => {
            const i = statuses.indexOf(s)
            const col = tasks.filter((t) => t.status === s)
            return (
              <section
                key={s}
                className={'board-col col-' + i + (over === s ? ' drag-over' : '')}
                onDragOver={(e) => {
                  e.preventDefault()
                  setOver(s)
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  void drop(e.dataTransfer.getData('text/plain'), s)
                }}
              >
                <div className="cluster col-head">
                  <div style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                    {label !== s && <strong>{label}</strong>}
                    <Stage status={s} />
                  </div>
                  <small>{col.length}</small>
                  {s === 'To Do' && canManage && (
                    <button className="ghost icon push" aria-label="Add to To Do" onClick={c.createTask}>
                      <Plus />
                    </button>
                  )}
                </div>
                {col.map((t) => (
                  <button
                    className="task-card"
                    key={t.id}
                    draggable={canManage || t.assignee === me.id}
                    onDragStart={(e) => e.dataTransfer.setData('text/plain', t.id)}
                    onDragEnd={() => setOver('')}
                    onClick={() => c.openTask(t)}
                  >
                    {c.demo && ['p1-0', 'p1-2'].includes(t.id) && <Cover variant={t.id === 'p1-0' ? 0 : 1} />}
                    <TaskCard task={t} people={w.people} tasks={c.tasks} />
                  </button>
                ))}
                {!col.length && <small className="no-cards">No tasks</small>}
              </section>
            )
          })}
        </div>
      ) : (
        <>
          {page === 'list' && !archive && canManage && tasks.length > 0 && (
            <div className="cluster wrap bulk">
              <label>
                <input
                  type="checkbox"
                  checked={selected.length === tasks.length}
                  onChange={(e) => setSelection(e.target.checked ? tasks.map((t) => t.id) : [])}
                />
                Select all ({tasks.length})
              </label>
              {!!selected.length && (
                <>
                  <select
                    aria-label="Bulk assign"
                    value=""
                    disabled={pending}
                    onChange={(e) => void bulk({ assignee: e.target.value === 'none' ? '' : e.target.value })}
                  >
                    <option value="" disabled>
                      Assign {selected.length} tasks
                    </option>
                    <option value="none">Unassigned</option>
                    {w.people
                      .filter((p) => project.people.includes(p.id))
                      .map((p) => (
                        <option value={p.id} key={p.id}>
                          {p.name}
                        </option>
                      ))}
                  </select>
                  <button className="secondary" onClick={() => void bulk({ archived: true })}>
                    Archive selected
                  </button>
                </>
              )}
            </div>
          )}
          <div className="panel task-list">
            {tasks.map((t) =>
              archive ? (
                <div className="spread" key={t.id}>
                  {t.name}
                  <button className="secondary" onClick={() => void bulk({ archived: false }, [t])}>
                    Restore
                  </button>
                </div>
              ) : (
                <div className="cluster" key={t.id}>
                  {page === 'list' && canManage && (
                    <input
                      aria-label={'Select ' + t.name}
                      type="checkbox"
                      checked={selection.includes(t.id)}
                      onChange={(e) =>
                        setSelection(
                          e.target.checked ? [...selection, t.id] : selection.filter((x) => x !== t.id),
                        )
                      }
                    />
                  )}
                  <Row
                    t={t}
                    c={c}
                    detail={
                      page === 'reviews'
                        ? (t.assignee === me.id
                            ? 'Waiting for another reviewer'
                            : manages(
                                  me,
                                  w.projects.find((p) => p.id === t.projectId)!,
                                )
                              ? 'Ready for your review'
                              : 'Awaiting review') +
                          ' · ' +
                          timestamp(t.updatedAt)
                        : undefined
                    }
                  />
                </div>
              ),
            )}
            {!tasks.length && (
              <Empty>
                {source.length
                  ? 'No matching tasks.'
                  : page === 'reviews'
                    ? 'Nothing to review.'
                    : 'No tasks here yet.'}
              </Empty>
            )}
          </div>
        </>
      )}
    </>
  )
}
