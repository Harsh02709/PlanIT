// PlanIT by Harsh Khatri (@Harsh02709)
import type { Task } from '../model'

const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const fullDate = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
})
export function dateLabel(date: string, year = false) {
  if (!date) return 'Unknown'
  const value = new Date(date + 'T00:00:00Z')
  if (!Number.isFinite(+value)) return 'Unknown'
  return (year ? fullDate : shortDate).format(value)
}

export function TaskLine({ task, open }: { task: Task; open: (t: Task) => void }) {
  return (
    <button className="plan-line" onClick={() => open(task)}>
      <span>{task.code}</span> <strong>{task.name}</strong>
      <span className="plan-tag" data-state={task.status}>
        {task.status}
      </span>
    </button>
  )
}

export function Metric({ title, value, note }: { title: string; value: number | string; note: string }) {
  return (
    <article className="panel plan-metric">
      <span>{title}</span>
      <strong>{value}</strong>
      <small>{note}</small>
    </article>
  )
}

export function Meter({ value, total }: { value: number; total: number }) {
  return (
    <span className="plan-meter" aria-hidden="true" data-high={value > total}>
      <span style={{ width: Math.min(total ? value / total : Number(!!value), 1) * 100 + '%' }} />
    </span>
  )
}
