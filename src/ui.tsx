// PlanIT by Harsh Khatri (@Harsh02709)
import { useEffect, useRef, type ReactNode } from 'react'
import {
  X,
  UserRound,
  Check,
  Circle,
  CircleCheck,
  CircleDot,
  CircleDashed,
  MessageSquare,
  CalendarDays,
  Link2,
  ListChecks,
} from 'lucide-react'
import { type Person, type Task, type Status, today } from './model'
import { isLate, blockedReason } from './workflow'

export function Logo() {
  return (
    <span className="logo">
      <img width="38" height="38" alt="" src={import.meta.env.BASE_URL + 'mark.svg'} />
      Plan-IT
    </span>
  )
}
export function Avatar({ person, size = 30 }: { person?: Person; size?: number }) {
  const initials = person?.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
  return (
    <span
      className="avatar"
      title={person?.name || 'Unassigned'}
      style={{ width: size, height: size, backgroundColor: person?.color, fontSize: size * 0.39 }}
    >
      {initials || <UserRound size={size * 0.53} />}
    </span>
  )
}
export function Faces({ people, max = 4 }: { people: Person[]; max?: number }) {
  return (
    <span className="faces">
      {people.slice(0, max).map((p) => (
        <Avatar key={p.id} person={p} />
      ))}
      {people.length > max && <span className="avatar">+{people.length - max}</span>}
    </span>
  )
}
export function Modal({
  title,
  children,
  close,
  wide = false,
}: {
  title: string
  children: ReactNode
  close: () => void
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-label={title}
      className={wide ? 'wide' : ''}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div>
        <header className="dialog-title spread">
          <h2>{title}</h2>
          <button className="ghost icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </header>
        <div className="dialog-body">{children}</div>
      </div>
    </dialog>
  )
}
export const dateLabel = (s: string) =>
  !s
    ? 'No due date'
    : s === today()
      ? 'Today'
      : s === today(1)
        ? 'Tomorrow'
        : new Date(s + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
export const timestamp = (n: number) =>
  new Date(n).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
export const stages = {
  'To Do': { Icon: Circle, color: 'var(--todo)' },
  'In Progress': { Icon: CircleDot, color: 'var(--progress)' },
  'In Review': { Icon: CircleDashed, color: 'var(--review)' },
  Done: { Icon: CircleCheck, color: 'var(--done)' },
}
export function Stage({ status }: { status: Status }) {
  const { Icon, color } = stages[status]
  return (
    <span className="cluster stage">
      <Icon color={color} size={16} strokeWidth={2.5} />
      {status}
    </span>
  )
}
export function PriorityIcon({ value }: { value: Task['priority'] }) {
  const n = { Low: 1, Medium: 2, High: 3, Critical: 4 }[value]
  return (
    <span className={'priority ' + value} title={value + ' priority'} aria-label={value + ' priority'}>
      {[1, 2, 3].map((i) => (
        <i key={i} style={{ height: i * 3 + 3, opacity: i <= n ? 1 : 0.27 }} />
      ))}
    </span>
  )
}
export function TaskCard({ task: t, people, tasks }: { task: Task; people: Person[]; tasks: Task[] }) {
  const reason = blockedReason(t, tasks, people)
  const category = t.category || t.type
  const tone = ['Design', 'Branding', 'Research', 'Content', 'Backend', 'Testing', 'Development'].indexOf(
    category,
  )
  return (
    <>
      <span className="spread">
        <span className={'tag tone' + tone}>{category}</span>
        <PriorityIcon value={t.priority} />
      </span>
      <strong>{t.name}</strong>
      {reason && t.status !== 'Done' && <small className="warn">{reason}</small>}
      {t.status === 'In Progress' && t.submissions.at(-1)?.decision && (
        <small className="warn">{t.submissions.at(-1)?.decision}</small>
      )}
      <span className="card-meta cluster">
        {t.due && (
          <span className={'cluster ' + (isLate(t) ? 'warn' : '')}>
            <CalendarDays />
            {dateLabel(t.due)}
          </span>
        )}
        {!!t.comments.length && (
          <span className="cluster">
            <MessageSquare />
            {t.comments.length}
          </span>
        )}
        {!!t.depends.length && (
          <span className="cluster">
            <Link2 />
            {t.depends.length}
          </span>
        )}
        {!!t.checklist.length && (
          <span className="cluster">
            <ListChecks />
            {t.checklist.filter((i) => i.done).length}/{t.checklist.length}
          </span>
        )}
        <span className="push">
          {t.status === 'Done' && <Check size={14} />}
          <Avatar person={people.find((p) => p.id === t.assignee)} size={25} />
        </span>
      </span>
    </>
  )
}
export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>
}
export function Head({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children?: ReactNode
}) {
  return (
    <header className="spread page-head">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {children}
    </header>
  )
}
