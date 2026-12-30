// PlanIT by Harsh Khatri (@Harsh02709)
import { useState, type FormEvent } from 'react'
import { ArrowRight, Plus } from 'lucide-react'
import { limits, statuses, type Context, type Project, type Task } from '../model'
import { Avatar, Modal, Stage } from '../ui'
import { dateLabel, Meter, Metric, TaskLine } from './common'
import { groupSprints, progress, summarize } from './metrics'
import { burndown, recordFields, sprintList, type Sprint } from './records'
import { Release } from './Release'
import { addDates, localDate } from './schedule'

function time(value: number | null) {
  if (value === null) return '—'
  const hours = value / 3_600_000
  if (hours < 1) return Math.round(hours * 60) + ' min'
  return hours < 24 ? hours.toFixed(1) + 'h' : (hours / 24).toFixed(1) + 'd'
}
export function Reports(ctx: Context & { today: string }) {
  const { workspace, project, tasks, today, openTask, go } = ctx
  const team = workspace.people.filter((p) => project.people.includes(p.id))
  const report = summarize(tasks, team, today, Date.now())
  const total = progress(tasks)
  const groups = groupSprints(tasks)
  return (
    <div className="plan-stack">
      <div className="plan-metrics">
        <Metric
          title="Completed"
          value={total.percent + '%'}
          note={total.done + ' of ' + total.count + ' tasks'}
        />
        <Metric title="Blocked" value={report.blocked.length} note="Including dependencies" />
        <Metric title="Overdue" value={report.late.length} note={'As of ' + dateLabel(today)} />
        <Metric
          title="Review wait"
          value={time(report.reviewWait)}
          note={'Average · ' + report.reviews.length + ' pending'}
        />
      </div>
      <div className="plan-split">
        <section className="panel plan-card">
          <h2>Today’s briefing</h2>
          <p>
            {report.due.length} due today · {report.late.length} overdue · {report.reviews.length} awaiting
            review
          </p>
          {[...report.late, ...report.due]
            .sort((a, b) => a.due.localeCompare(b.due))
            .slice(0, 4)
            .map((t) => (
              <TaskLine task={t} open={openTask} key={t.id} />
            ))}
          {!report.late.length && !report.due.length && <p>No deadlines need attention today.</p>}
          <button className="secondary" onClick={() => go('calendar')}>
            View calendar <ArrowRight size={15} />
          </button>
        </section>
        <section className="panel plan-card">
          <h2>Sprint progress</h2>
          {Array.from(groups, ([name, items]) => {
            if (!items.length) return null
            const stats = progress(items)
            return (
              <div className="plan-stat" key={name}>
                <div className="plan-row">
                  <span>{name || 'Backlog'}</span>
                  <span>
                    {stats.done} / {stats.count} tasks
                  </span>
                </div>
                <Meter value={stats.done} total={stats.count} />
              </div>
            )
          })}
          <p>
            Average from creation to approval · {time(report.leadTime)} ({report.approved} approvals)
          </p>
          <button className="secondary" onClick={() => go('backlog')}>
            Open sprints <ArrowRight size={15} />
          </button>
        </section>
      </div>
      <section className="panel plan-card">
        <div className="plan-row">
          <h2>Team workload</h2>
          <strong>{Number(report.remaining.toFixed(1))}h available</strong>
        </div>
        <p>
          All queued effort in this project compared with five working days of capacity. Reviews and completed
          tasks are excluded.
        </p>
        <div className="plan-roster">
          {report.capacity.map(({ person, assigned, hours, queued }) => (
            <div key={person.id}>
              <div className="plan-row">
                <div className="plan-actions">
                  <Avatar person={person} size={26} />
                  <strong>{person.name}</strong>
                </div>
                <span>
                  {Number(queued.toFixed(1))}h / {hours}h
                </span>
              </div>
              <Meter value={queued} total={hours} />
              <small>
                {assigned.length} tasks{' '}
                {queued > hours && '· Over by ' + Number((queued - hours).toFixed(1)) + 'h'}
              </small>
            </div>
          ))}
        </div>
        <button className="secondary" onClick={() => go('timeline')}>
          Check schedule <ArrowRight size={15} />
        </button>
      </section>
      {!!report.blocked.length && (
        <details className="panel plan-card">
          <summary>Waiting for action ({report.blocked.length})</summary>
          {report.blocked.map((t) => (
            <TaskLine key={t.id} task={t} open={openTask} />
          ))}
        </details>
      )}
      <Release {...ctx} />
    </div>
  )
}

interface SprintFormProps {
  project: Project
  name: string
  save: (project: Project) => Promise<void>
  done: (name?: string) => void
}
function SprintForm({ project, name, save, done }: SprintFormProps) {
  const records = sprintList(project.sprints)
  const start = localDate(project.zone)
  const [sprint, update] = useState<Sprint>(
    () =>
      records.find((s) => s.name === name) || {
        name,
        goal: '',
        start,
        due: addDates(start, 13),
        notes: '',
        retrospective: '',
      },
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (busy) return
    const next = { ...sprint, name: sprint.name.trim() }
    if (!next.name || next.due < next.start) {
      setError('Enter a sprint name and an end date on or after the start.')
      return
    }
    if (!name && records.some((r) => r.name.toLowerCase() === next.name.toLowerCase())) {
      setError('Edit the existing sprint or choose another name.')
      return
    }
    const sprints = [...records.filter((s) => s.name !== name), next]
    if (sprints.length > 50) {
      setError('This project already has 50 sprints.')
      return
    }
    setBusy(true)
    try {
      await save({ ...project, sprints })
      done(next.name)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save sprint details.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title={name ? 'Edit sprint' : 'New sprint'} close={() => done()}>
      <form className="plan-stack" onSubmit={submit}>
        <label>
          Sprint name
          <input
            required
            maxLength={recordFields.name}
            value={sprint.name}
            readOnly={!!name}
            onChange={(e) => update({ ...sprint, name: e.target.value })}
          />
        </label>
        <div className="plan-split">
          <label>
            Start
            <input
              required
              type="date"
              value={sprint.start}
              onChange={(e) => update({ ...sprint, start: e.target.value })}
            />
          </label>
          <label>
            End
            <input
              required
              type="date"
              min={sprint.start}
              value={sprint.due}
              onChange={(e) => update({ ...sprint, due: e.target.value })}
            />
          </label>
        </div>
        <label>
          Goal
          <textarea
            maxLength={recordFields.goal}
            value={sprint.goal}
            onChange={(e) => update({ ...sprint, goal: e.target.value })}
          />
        </label>
        <label>
          Review notes
          <textarea
            maxLength={recordFields.notes}
            value={sprint.notes}
            onChange={(e) => update({ ...sprint, notes: e.target.value })}
          />
        </label>
        <label>
          Retrospective
          <textarea
            placeholder="What should change next time?"
            maxLength={recordFields.retrospective}
            value={sprint.retrospective}
            onChange={(e) => update({ ...sprint, retrospective: e.target.value })}
          />
        </label>
        {error && <p role="alert">{error}</p>}
        <button type="submit" className="primary" disabled={busy}>
          Save sprint
        </button>
      </form>
    </Modal>
  )
}

export function Backlog(ctx: Context) {
  const { tasks, project, saveProject, canManage, saveTasks, notify, openTask } = ctx
  const [active, setActive] = useState('')
  const [board, setBoard] = useState(false)
  const [editing, setEditing] = useState<{ project: Project; name: string } | null>(null)
  const [selected, setSelected] = useState<Task[]>([])
  const [target, setTarget] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const groups = groupSprints(tasks)
  const records = sprintList(project.sprints)
  for (const sprint of records) if (!groups.has(sprint.name)) groups.set(sprint.name, [])
  const names = Array.from(groups.keys())
  const current = groups.get(active) || []
  const detail = records.find((s) => s.name === active)
  const stats = progress(current)
  const history = burndown(current, project.zone)
  const open = current.filter((t) => t.status !== 'Done')
  const destination = target !== active && groups.has(target) ? target : names.find((name) => name !== active)

  function choose(name: string) {
    setSelected([])
    setActive(name)
    setError('')
    setTarget('')
  }
  async function move() {
    if (busy || destination === undefined || !selected.length) return
    if (selected.length > limits.rows) {
      setError('Move up to ' + limits.rows + ' at once.')
      return
    }
    setBusy(true)
    try {
      await saveTasks(selected.map((t) => ({ ...t, sprint: destination })))
      notify(selected.length + ' moved to ' + (destination || 'backlog'))
      choose(destination)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not move tasks.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="plan-stack">
      <section className="panel plan-card">
        <div className="plan-row">
          <select
            aria-label="Active sprint"
            value={active}
            disabled={busy}
            onChange={(e) => choose(e.target.value)}
          >
            {names.map((name) => (
              <option key={name} value={name}>
                {name || 'Backlog'} ({groups.get(name)!.length})
              </option>
            ))}
          </select>
          {saveProject && canManage && (
            <div className="plan-actions">
              {active && (
                <button className="secondary" onClick={() => setEditing({ project, name: active })}>
                  Edit sprint
                </button>
              )}
              <button className="primary" onClick={() => setEditing({ project, name: '' })}>
                <Plus size={16} /> New sprint
              </button>
            </div>
          )}
        </div>
        {detail && (
          <>
            <p>
              {dateLabel(detail.start)} – {dateLabel(detail.due, true)}
            </p>
            {detail.goal && <h3>{detail.goal}</h3>}
            {detail.notes && <p>Review · {detail.notes}</p>}
            {detail.retrospective && <p>Retrospective · {detail.retrospective}</p>}
          </>
        )}
        <p>
          {stats.done} of {stats.count} tasks complete · {stats.completedPoints} of {stats.points} points
        </p>
        <Meter value={stats.done} total={stats.count} />
        {active && !!history.length && (
          <details>
            <summary>Approval burndown</summary>
            <p>
              Points awaiting approval for the current sprint scope. Only recorded approvals reduce this
              count.
            </p>
            {history.map(({ date, left }) => (
              <div className="plan-stat" key={date}>
                <div className="plan-row">
                  <span>{dateLabel(date)}</span>
                  <span>{left} points left</span>
                </div>
                <Meter value={left} total={stats.points} />
              </div>
            ))}
          </details>
        )}
      </section>
      <section className="panel plan-card">
        <div className="plan-row">
          <h2>{active || 'Unscheduled tasks'}</h2>
          <button className="secondary" onClick={() => setBoard(!board)}>
            {board ? 'Show list' : 'Show board'}
          </button>
        </div>
        {!current.length ? (
          <p>
            {active ? 'Select tasks in the backlog and move them here.' : 'All work is scheduled in sprints.'}
          </p>
        ) : board ? (
          <div className="plan-sprint-board">
            {statuses.map((stage) => (
              <div key={stage}>
                <Stage status={stage} />
                {current
                  .filter((t) => t.status === stage)
                  .map((t) => (
                    <button key={t.id} onClick={() => openTask(t)}>
                      <small>
                        {t.code} · {t.points} pts
                      </small>
                      {t.name}
                    </button>
                  ))}
              </div>
            ))}
          </div>
        ) : (
          <>
            {canManage && names.length > 1 && (
              <div className="plan-actions">
                <button
                  className="secondary"
                  disabled={busy || !open.length}
                  onClick={() => setSelected(open)}
                >
                  Select unfinished
                </button>
                {!!selected.length && (
                  <>
                    <select
                      aria-label="Move to sprint"
                      value={destination}
                      onChange={(e) => setTarget(e.target.value)}
                      disabled={busy}
                    >
                      {names
                        .filter((n) => n !== active)
                        .map((n) => (
                          <option value={n} key={n}>
                            {n || 'Backlog'}
                          </option>
                        ))}
                    </select>
                    <button className="primary" disabled={busy} onClick={move}>
                      Move {selected.length}
                    </button>
                    <button className="ghost" disabled={busy} onClick={() => setSelected([])}>
                      Clear
                    </button>
                  </>
                )}
              </div>
            )}
            {error && <p role="alert">{error}</p>}
            {current.map((t) => (
              <div className="plan-backlog" key={t.id}>
                {canManage && names.length > 1 && (
                  <input
                    aria-label={'Select ' + t.name}
                    type="checkbox"
                    disabled={busy}
                    checked={selected.some((s) => s.id === t.id)}
                    onChange={(e) =>
                      setSelected(e.target.checked ? [...selected, t] : selected.filter((s) => s.id !== t.id))
                    }
                  />
                )}
                <TaskLine task={t} open={openTask} />
                <small>
                  {t.type} · {t.points} pts
                </small>
              </div>
            ))}
          </>
        )}
      </section>
      {editing && saveProject && (
        <SprintForm
          {...editing}
          save={saveProject}
          done={(name) => {
            setEditing(null)
            if (name) {
              choose(name)
              notify('Sprint saved')
            }
          }}
        />
      )}
    </div>
  )
}
