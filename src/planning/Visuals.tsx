// PlanIT by Harsh Khatri (@Harsh02709)
import { useRef, useState } from 'react'
import { ArrowUpRight, ChevronDown, MoveRight } from 'lucide-react'
import { waiting, type Context, type Task } from '../model'
import { addDates, daySpan, recommend, schedule, type Forecast } from './schedule'
import { dateLabel, Metric, TaskLine } from './common'

type Props = Context & { plan: Forecast; today: string }

function Advice({ task, ctx }: { task: Task; ctx: Props }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { tasks, project, workspace, today, saveTasks, notify } = ctx
  if (!ctx.canManage || task.assignee || task.status !== 'To Do') return null
  const team = workspace.people.filter((p) => project.people.includes(p.id))
  const next = recommend(task, tasks, team)
  if (!next) return <p>No project member has available working hours.</p>
  const proposed = { ...task, assignee: next.person.id }
  let forecast
  try {
    forecast = schedule(
      tasks.map((t) => (t.id === task.id ? proposed : t)),
      project,
      team,
      { asOf: today },
    )
  } catch {
    return <p>Check working hours and dates before assigning.</p>
  }
  const after = forecast.byId[task.id]
  const changes = tasks.filter(
    (t) => t.id !== task.id && forecast.byId[t.id].finish > ctx.plan.byId[t.id].finish,
  )
  async function apply() {
    if (busy) return
    setBusy(true)
    try {
      await saveTasks([{ ...proposed, updatedAt: Date.now(), updatedBy: ctx.me.id }])
      notify('Assigned ' + task.code + ' to ' + next.person.name)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not assign this task. Reload and try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="plan-advice">
      <strong>Suggested assignee · {next.person.name}</strong>
      <p>
        {next.reason}. Estimated finish {dateLabel(after.finish)}. {after.issues.join('. ')}
      </p>
      {!!changes.length && (
        <p>Also delays {changes.map((t) => t.code).join(', ')}. Consider a different assignee.</p>
      )}
      <button className="secondary" disabled={busy} onClick={apply}>
        Assign to {next.person.name}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  )
}

export function Timeline(ctx: Props) {
  const { plan, project, workspace, openTask, today } = ctx
  const { byId, ordered, warnings } = plan
  const [filter, setFilter] = useState('all')
  const [expanded, setExpanded] = useState('')
  const dates = Object.values(byId)
    .flatMap((t) => [t.start, t.finish])
    .filter(Boolean)
    .sort()
  const first = dates[0] || today
  const last = dates.at(-1) || first
  const length = Math.ceil((daySpan(first, last) + 1) / 7) * 7
  const offset = (d: string) => (daySpan(first, d) / length) * 100
  const ticks = Array.from({ length: 7 }, (_, i) => addDates(first, Math.round((i * length) / 7)))
  const visible = ordered.filter(
    (t) =>
      filter === 'all' ||
      (filter === 'critical'
        ? byId[t.id].critical
        : filter === 'unassigned'
          ? !t.assignee && t.status !== 'Done'
          : byId[t.id].issues.length),
  )
  return (
    <div className="plan-stack">
      <div className="plan-metrics">
        <Metric
          title="Forecast"
          value={plan.finish ? dateLabel(plan.finish) : 'On hold'}
          note={plan.finish ? 'With current availability' : 'Resolve blockers to forecast'}
        />
        <Metric
          title="Project target"
          value={project.due ? dateLabel(project.due) : 'Unset'}
          note={project.zone}
        />
        <Metric title="Critical path" value={plan.criticalDays + ' days'} note="Without resource delays" />
        <Metric title="Needs attention" value={warnings.length} note="Current planning warnings" />
      </div>
      <section className="panel plan-card">
        <div className="plan-row">
          <h2>Working schedule</h2>
          <select aria-label="Show timeline tasks" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">All tasks</option>
            <option value="critical">Critical tasks</option>
            <option value="risks">With warnings</option>
            <option value="unassigned">Unassigned</option>
          </select>
        </div>
        <p>
          Expand a task for dates, capacity risks and assignment suggestions. Forecasts leave saved dates
          unchanged.
        </p>
        {!visible.length ? (
          <p>No matching tasks.</p>
        ) : (
          <div className="plan-scroll" tabIndex={0} role="region" aria-label="Project Gantt chart">
            <div className="plan-gantt">
              <div className="plan-track plan-axis">
                <span>Task</span>
                <div>
                  {ticks.map((d) => (
                    <small key={d} style={{ left: offset(d) + '%' }}>
                      {dateLabel(d)}
                    </small>
                  ))}
                </div>
              </div>
              {visible.map((task) => {
                const item = byId[task.id]
                const person = workspace.people.find((p) => p.id === task.assignee)
                const show = expanded === task.id
                const late = !!task.due && item.finish > task.due && task.status !== 'Done'
                return (
                  <div key={task.id}>
                    <button
                      className="plan-track"
                      onClick={() => setExpanded(show ? '' : task.id)}
                      aria-expanded={show}
                    >
                      <span>
                        <ChevronDown size={15} />
                        <strong title={task.name}>{task.name}</strong>
                      </span>
                      <span>
                        {item.finish ? (
                          <span
                            className="plan-bar"
                            data-done={task.status === 'Done'}
                            data-late={late}
                            style={{
                              left: offset(item.start) + '%',
                              width: ((daySpan(item.start, item.finish) + 1) / length) * 100 + '%',
                            }}
                            title={dateLabel(item.start) + ' – ' + dateLabel(item.finish)}
                          >
                            <span>{dateLabel(item.finish)}</span>
                          </span>
                        ) : (
                          <small>Waiting for a finish date</small>
                        )}
                        {task.due && task.due >= first && task.due <= last && (
                          <i
                            style={{ left: offset(addDates(task.due, 1)) + '%' }}
                            title={'Due ' + dateLabel(task.due)}
                          />
                        )}
                      </span>
                    </button>
                    {show && (
                      <div className="plan-details">
                        <div className="plan-row">
                          <strong>
                            {task.code} · {person?.name || 'Unassigned'} · {task.hours}h
                          </strong>
                          <button className="secondary" onClick={() => openTask(task)}>
                            Open task <ArrowUpRight size={14} />
                          </button>
                        </div>
                        <p>
                          Forecast {dateLabel(item.start)} – {dateLabel(item.finish)} · Due{' '}
                          {dateLabel(task.due)} ·{' '}
                          {item.slack ? item.slack + ' days of slack' : 'On the critical path'}
                        </p>
                        {item.issues.map((issue) => (
                          <p key={issue}>{issue}</p>
                        ))}
                        <Advice task={task} ctx={ctx} />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}
        <p>Vertical marks show due dates. Orange bars finish late. Green bars show completed work.</p>
      </section>
      {!!warnings.length && (
        <details className="panel plan-card">
          <summary>Planning warnings ({warnings.length})</summary>
          <ul>
            {warnings.map((warning, i) => (
              <li key={i}>{warning}</li>
            ))}
          </ul>
        </details>
      )}
    </div>
  )
}

export function Dependencies(ctx: Props) {
  const { plan, openTask, workspace, tasks } = ctx
  const { ordered, byId, criticalPath } = plan
  const [selected, setSelected] = useState('')
  const [onlyPath, showPath] = useState(false)
  const scroll = useRef<HTMLDivElement>(null)
  const required = new Set(ordered.flatMap((t) => t.depends))
  const connected = ordered.filter((t) => required.has(t.id) || t.depends.length)
  const nodes = onlyPath ? ordered.filter((t) => criticalPath.includes(t.id)) : connected
  const task = nodes.find((t) => t.id === selected) || nodes[0]
  const columns: number[] = []
  const coords = new Map<string, { col: number; row: number }>()
  const w = 226,
    h = 108,
    gap = 52
  for (const t of nodes) {
    const col = Math.max(0, ...t.depends.map((id) => (coords.get(id)?.col ?? -1) + 1))
    const row = columns[col] || 0
    coords.set(t.id, { col, row })
    columns[col] = row + 1
  }
  function focus(id: string) {
    setSelected(id)
    const point = coords.get(id)
    const region = scroll.current
    if (point && region)
      region.scrollTo({
        left: point.col * (w + gap) - (region.clientWidth - w) / 2,
        top: point.row * h - (region.clientHeight - h) / 2,
      })
  }
  const after = task && ordered.filter((t) => t.depends.includes(task.id))
  const before = task && ordered.filter((t) => task.depends.includes(t.id))
  const edges = nodes.flatMap((t) =>
    t.depends.filter((id) => coords.has(id)).map((id) => ({ from: id, to: t.id })),
  )
  const many = edges.length > 1000
  return (
    <div className="plan-stack">
      <section className="panel plan-card">
        <div className="plan-row">
          <h2>{connected.length} linked tasks</h2>
          <label className="plan-check">
            <input
              type="checkbox"
              checked={onlyPath}
              onChange={(e) => {
                showPath(e.target.checked)
                setSelected('')
              }}
            />{' '}
            Critical path only
          </label>
        </div>
        <p>
          Longest path · {plan.criticalDays} working days before scheduling delays.{' '}
          {many && 'Select a task to see its connections.'}
        </p>
        {!task ? (
          <p>Open a task and choose what needs to finish before it starts.</p>
        ) : (
          <div
            className="plan-scroll plan-graph"
            tabIndex={0}
            role="region"
            aria-label="Dependency graph"
            ref={scroll}
          >
            <div
              style={{
                position: 'relative',
                width: columns.length * (w + gap) - gap,
                height: Math.max(...columns) * h,
              }}
            >
              <svg width="100%" height="100%" aria-hidden="true">
                <defs>
                  <marker
                    id="plan-arrow"
                    viewBox="0 0 8 8"
                    refX="8"
                    refY="4"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto"
                  >
                    <path d="M0,0 L8,4 L0,8Z" fill="context-stroke" />
                  </marker>
                </defs>
                {edges.map(({ from, to }) => {
                  const source = coords.get(from)!,
                    dest = coords.get(to)!
                  const x = source.col * (w + gap) + w,
                    y = source.row * h + 43
                  const end = dest.col * (w + gap),
                    y2 = dest.row * h + 43
                  const highlight = task.id === from || task.id === to
                  if (many && !highlight) return null
                  return (
                    <path
                      key={from + '-' + to}
                      d={
                        'M' +
                        x +
                        ',' +
                        y +
                        ' C' +
                        (x + 32) +
                        ',' +
                        y +
                        ' ' +
                        (end - 32) +
                        ',' +
                        y2 +
                        ' ' +
                        end +
                        ',' +
                        y2
                      }
                      fill="none"
                      stroke={highlight ? 'var(--accent)' : 'var(--muted)'}
                      strokeWidth={highlight ? 2 : 1.3}
                      markerEnd="url(#plan-arrow)"
                    />
                  )
                })}
              </svg>
              {nodes.map((t) => {
                const { col, row } = coords.get(t.id)!
                return (
                  <button
                    key={t.id}
                    className="plan-node"
                    title={t.name}
                    aria-pressed={task.id === t.id}
                    onClick={() => focus(t.id)}
                    style={{ left: col * (w + gap), top: row * h, width: w }}
                  >
                    <small>
                      {t.code} · {t.status}
                    </small>
                    <strong>{t.name}</strong>
                    <small>
                      {byId[t.id].critical ? 'Critical' : byId[t.id].slack + 'd slack'} · {t.duration}d
                      planned
                    </small>
                  </button>
                )
              })}
            </div>
          </div>
        )}
      </section>
      {task && (
        <section className="panel plan-card">
          <div className="plan-row">
            <h2>{task.name}</h2>
            <button className="secondary" onClick={() => openTask(task)}>
              Open task <ArrowUpRight size={14} />
            </button>
          </div>
          <p>
            {workspace.people.find((p) => p.id === task.assignee)?.name || 'Unassigned'} · {task.status} ·{' '}
            {task.blocker ||
              (waiting(task, tasks).length ? 'Waiting for prerequisites' : 'No pending prerequisites')}
          </p>
          <div className="plan-split">
            {[before, after].map((list, i) => (
              <div key={i}>
                <h3>{i ? 'Unlocks' : 'Requires'}</h3>
                {!list.length && <p>None</p>}
                {list.map((t) => (
                  <button
                    key={t.id}
                    className="plan-line"
                    onClick={() => (coords.has(t.id) ? focus(t.id) : openTask(t))}
                  >
                    <span>{t.code}</span>
                    <strong>{t.name}</strong>
                    <MoveRight size={16} />
                  </button>
                ))}
              </div>
            ))}
          </div>
          <Advice task={task} ctx={ctx} />
        </section>
      )}
      {!onlyPath && tasks.length > connected.length && (
        <details className="panel plan-card">
          <summary>Independent tasks ({tasks.length - connected.length})</summary>
          {ordered
            .filter((t) => !connected.includes(t))
            .map((t) => (
              <TaskLine key={t.id} task={t} open={openTask} />
            ))}
        </details>
      )}
    </div>
  )
}
