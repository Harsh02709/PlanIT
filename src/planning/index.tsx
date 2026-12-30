// PlanIT by Harsh Khatri (@Harsh02709)
import { useState } from 'react'
import { ArrowRight, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import type { Context, Task } from '../model'
import { addDates, localDate, schedule } from './schedule'
import { Dependencies, Timeline } from './Visuals'
import { Backlog, Reports } from './Tracking'
import { dateLabel, TaskLine } from './common'
import './planning.css'

const pages = {
  calendar: ['Calendar', 'See upcoming deadlines in the project time zone.'],
  timeline: ['Timeline', 'Compare forecasts with promised dates and check team availability.'],
  dependencies: ['Dependencies', 'Follow the arrows from required tasks to the work they unlock.'],
  backlog: ['Backlog & Sprints', 'Group work into sprints and track each commitment.'],
  reports: ['Reports', 'See progress, work waiting for review and available capacity.'],
}
type Props = Context & { page: keyof typeof pages }

export default function Planning(props: Props) {
  const { page, tasks, project, canManage, createTask } = props
  const [title, subtitle] = pages[page]
  let today: string
  try {
    today = localDate(project.zone)
  } catch {
    return (
      <p className="panel" role="alert">
        Choose a valid project time zone in project settings.
      </p>
    )
  }
  return (
    <div className="plan-view" key={page + project.id}>
      <header className="plan-header">
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </header>
      {!tasks.length ? (
        <section className="panel plan-empty">
          <h2>No tasks in {project.name}</h2>
          <p>Add the first task to start tracking this project.</p>
          {canManage && (
            <button className="primary" onClick={createTask}>
              <Plus size={16} /> New task
            </button>
          )}
        </section>
      ) : page === 'calendar' ? (
        <CalendarView {...props} today={today} />
      ) : page === 'reports' ? (
        <Reports {...props} today={today} />
      ) : page === 'backlog' ? (
        <Backlog {...props} />
      ) : (
        <ForecastView {...props} today={today} />
      )}
    </div>
  )
}

function ForecastView(props: Props & { today: string }) {
  const { tasks, project, workspace, today, page, go } = props
  let plan
  try {
    plan = schedule(tasks, project, workspace.people, { asOf: today })
  } catch (err) {
    return (
      <section className="panel plan-card" role="alert">
        <h2>Check the plan</h2>
        <p>{err instanceof Error ? err.message : 'Review task dependencies and dates.'}</p>
        <button className="secondary" onClick={() => go('list')}>
          Open list <ArrowRight size={14} />
        </button>
      </section>
    )
  }
  return page === 'timeline' ? <Timeline {...props} plan={plan} /> : <Dependencies {...props} plan={plan} />
}

function CalendarView({ tasks, project, today, openTask }: Context & { today: string }) {
  const [selected, select] = useState(today)
  const [hideDone, setHideDone] = useState(false)
  const visible = tasks.filter((t) => !(hideDone && t.status === 'Done'))
  const dates = new Map<string, Task[]>()
  for (const t of visible) dates.set(t.due, [...(dates.get(t.due) ?? []), t])
  const first = selected.slice(0, 8) + '01'
  const firstDay = new Date(first + 'T00:00:00Z')
  const start = addDates(first, -(firstDay.getUTCDay() + 6) % 7)
  const next = addDates(first, 32).slice(0, 8) + '01'
  const days = Array.from({ length: addDates(start, 35) < next ? 42 : 35 }, (_, i) => addDates(start, i))
  const forDay = dates.get(selected) || []
  const withoutDate = dates.get('') || []

  return (
    <div className="plan-stack">
      <section className="panel plan-card">
        <div className="plan-row">
          <div className="plan-actions">
            <button
              className="secondary"
              aria-label="Previous month"
              onClick={() => select(addDates(first, -1).slice(0, 8) + '01')}
            >
              <ChevronLeft size={16} />
            </button>
            <h2 aria-live="polite">
              {firstDay.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })}
            </h2>
            <button className="secondary" aria-label="Next month" onClick={() => select(next)}>
              <ChevronRight size={16} />
            </button>
          </div>
          <div className="plan-actions">
            <label className="plan-check">
              <input type="checkbox" checked={hideDone} onChange={(e) => setHideDone(e.target.checked)} />{' '}
              Hide completed
            </label>
            <button className="secondary" onClick={() => select(today)}>
              Today
            </button>
          </div>
        </div>
        <div className="plan-month">
          {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
            <strong key={d}>{d}</strong>
          ))}
          {days.map((d, i) => {
            const items = dates.get(d) || []
            return (
              <button
                key={d}
                className="plan-day"
                aria-pressed={d === selected}
                data-outside={d < first || d >= next}
                data-off={!project.days.includes((i + 1) % 7)}
                aria-label={dateLabel(d, true) + ', ' + items.length + ' due'}
                onClick={() => select(d)}
              >
                <span aria-current={d === today ? 'date' : undefined}>{Number(d.slice(-2))}</span>
                {!!items.length && <b>{items.length}</b>}
                {items.slice(0, 2).map((t) => (
                  <small
                    key={t.id}
                    data-done={t.status === 'Done'}
                    data-late={t.status !== 'Done' && d < today}
                  >
                    {t.name}
                  </small>
                ))}
                {items.length > 2 && <small>+{items.length - 2} more</small>}
              </button>
            )
          })}
        </div>
      </section>
      <section className="panel plan-card" aria-live="polite">
        <div className="plan-row">
          <h2>Due {dateLabel(selected, true)}</h2>
          <span>{project.zone}</span>
        </div>
        {!forDay.length && <p>No tasks due on this day.</p>}
        {forDay.map((t) => (
          <TaskLine key={t.id} task={t} open={openTask} />
        ))}
      </section>
      {!!withoutDate.length && (
        <details className="panel plan-card">
          <summary>No due date ({withoutDate.length})</summary>
          {withoutDate.map((t) => (
            <TaskLine key={t.id} task={t} open={openTask} />
          ))}
        </details>
      )}
    </div>
  )
}
