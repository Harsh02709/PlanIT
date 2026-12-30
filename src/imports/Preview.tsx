// PlanIT by Harsh Khatri (@Harsh02709)
import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { type Context, type Person, type Task, priorities } from '../model'
import { type Draft } from './csv'
import { type Options, prepareImport } from './prepare'

const pageSize = 15

function personOptions(people: Person[]) {
  return (
    <>
      <option value="">Unassigned</option>
      {people.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
          {people.some((other) => other.id !== p.id && other.name === p.name) ? ' · ' + p.id.slice(-6) : ''}
        </option>
      ))}
    </>
  )
}
function assign(assignee: string) {
  return { assignee, assigned_to: '', issue: '' }
}

interface RowProps {
  item: ReturnType<typeof prepareImport>['items'][number]
  people: Person[]
  onEdit: (patch: Partial<Draft>) => void
  onRemove: () => void
  canRemove: boolean
}
function Row({ item, people, onEdit, onRemove, canRemove }: RowProps) {
  const { row, task, issues, notes } = item
  const unresolved = !!row.issue || (!!row.assignee && !people.some((p) => p.id === row.assignee))
  return (
    <section
      aria-label={'Row ' + row.row}
      className={'import-row' + (issues.length ? ' import-invalid' : '')}
    >
      <div className="import-core">
        <strong className="import-num">#{row.row}</strong>
        <label>
          Task ID
          <input value={row.task_id} onChange={(e) => onEdit({ task_id: e.target.value })} />
        </label>
        <label className="import-title">
          Task name
          <input value={row.task_name} onChange={(e) => onEdit({ task_name: e.target.value })} />
        </label>
        <label>
          Assignee
          <select value={unresolved ? '?' : row.assignee} onChange={(e) => onEdit(assign(e.target.value))}>
            {unresolved && (
              <option disabled value="?">
                Choose…
              </option>
            )}
            {personOptions(people)}
          </select>
        </label>
        <label>
          Priority
          <select value={row.priority} onChange={(e) => onEdit({ priority: e.target.value })}>
            {!priorities.some((p) => p === row.priority) && (
              <option disabled value={row.priority}>
                Choose…
              </option>
            )}
            {priorities.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        <label>
          Days
          <input
            inputMode="numeric"
            value={row.duration_days}
            onChange={(e) => onEdit({ duration_days: e.target.value })}
          />
        </label>
        <button
          type="button"
          className="ghost"
          aria-label={'Remove row ' + row.row}
          onClick={onRemove}
          disabled={!canRemove}
        >
          <X size={17} />
        </button>
      </div>
      <details>
        <summary>
          {row.category || 'No category'} · {row.depends_on ? 'After ' + row.depends_on : 'No dependencies'}
          {!!task.due && ' · Due ' + task.due}
        </summary>
        <div className="import-fields">
          <label>
            Category
            <input value={row.category} onChange={(e) => onEdit({ category: e.target.value })} />
          </label>
          <label>
            Depends on
            <input
              placeholder="T01,T02"
              value={row.depends_on}
              onChange={(e) => onEdit({ depends_on: e.target.value })}
            />
          </label>
          <label className="import-wide">
            Description
            <textarea
              rows={2}
              value={row.description}
              onChange={(e) => onEdit({ description: e.target.value })}
            />
          </label>
        </div>
      </details>
      {!!issues.length && <div className="import-error">{issues.join(' ')}</div>}
      {!!notes.length && <div className="import-warning">{notes.join(' ')}</div>}
    </section>
  )
}

interface PreviewProps {
  context: Context
  drafts: Draft[]
  initialStart: string
  onCancel: () => void
  onSuccess: (tasks: Task[]) => void
}

export function Preview({ context, drafts, initialStart, onCancel, onSuccess }: PreviewProps) {
  const [rows, setRows] = useState(drafts)
  const [options, setOptions] = useState<Options>({ hours: 6, start: initialStart, due: '' })
  const [page, setPage] = useState(0)
  const [problemRows, setProblemRows] = useState<number[]>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const locked = useRef(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const rowList = useRef<HTMLDivElement>(null)
  useEffect(() => {
    heading.current?.focus()
  }, [])
  const { project, workspace } = context
  const people = workspace.people.filter((p) => project.people.includes(p.id))
  const plan = useMemo(() => prepareImport(rows, context, options), [rows, context, options])
  const { tasks, items, errorCount, warningCount, finish, criticalDays } = plan
  const blockers = items.filter((i) => i.issues.length)
  const selected = items.filter((i) => problemRows.includes(i.row.row))
  const filtered = selected.length ? selected : items
  const last = Math.ceil(filtered.length / pageSize) - 1
  const current = Math.min(last, page)
  const unassigned = tasks.filter((t) => !t.assignee).length
  const count = tasks.reduce((n, t) => n + t.depends.length, 0)
  const effort = tasks.reduce((n, t) => n + t.hours, 0)

  function turnPage(index: number) {
    setPage(index)
    rowList.current?.focus()
  }
  function all(patch: Partial<Draft>) {
    setRows(rows.map((row) => ({ ...row, ...patch })))
    setMessage('')
  }
  async function confirm() {
    if (locked.current) return
    const checked = prepareImport(rows, context, options)
    if (checked.errorCount) return
    locked.current = true
    setBusy(true)
    setMessage('')
    try {
      await context.saveTasks(checked.tasks)
      onSuccess(checked.tasks)
    } catch (error) {
      setMessage(
        (error instanceof Error ? error.message : 'Could not confirm this import.') +
          ' Check the board before retrying. Your preview is still here.',
      )
      setBusy(false)
      locked.current = false
    }
  }
  return (
    <fieldset className="import-stack" disabled={busy} aria-label="Import preview" aria-busy={busy}>
      <div className="import-bar import-spread">
        <div>
          <h2 ref={heading} tabIndex={-1}>
            Preview · {tasks.length} {tasks.length === 1 ? 'task' : 'tasks'}
          </h2>
          <p>
            For {project.name} · {plan.slots} slots available. Changes stay here until confirmed.
          </p>
        </div>
        <button type="button" className="secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
      <div className="import-metrics">
        <div>
          <span>Assigned</span>
          <strong>
            {tasks.length - unassigned} of {tasks.length}
          </strong>
          <small>{unassigned} unassigned</small>
        </div>
        <div>
          <span>Dependencies</span>
          <strong>{count}</strong>
          <small>{criticalDays ? criticalDays + ' days on critical path' : 'Pending schedule'}</small>
        </div>
        <div>
          <span>Total effort</span>
          <strong>{Number.isFinite(effort) && !errorCount ? +effort.toFixed(2) + ' h' : '—'}</strong>
          <small>Days × hours per day</small>
        </div>
        <div>
          <span>Projected finish</span>
          <strong>{finish || '—'}</strong>
          <small>Includes current workload</small>
        </div>
      </div>
      <div className="import-bulk">
        <label>
          Hours per day
          <input
            type="number"
            min={0.25}
            max={24}
            step={0.25}
            value={options.hours || ''}
            onChange={(e) => setOptions({ ...options, hours: +e.target.value })}
          />
        </label>
        <label>
          Earliest start
          <input
            type="date"
            value={options.start}
            onChange={(e) => setOptions({ ...options, start: e.target.value })}
          />
        </label>
        <label>
          Set all deadlines
          <input
            type="date"
            value={options.due}
            onChange={(e) => setOptions({ ...options, due: e.target.value })}
          />
        </label>
        <label>
          Assign all
          <select value="?" onChange={(e) => all(assign(e.target.value))}>
            <option value="?" disabled>
              Choose…
            </option>
            {personOptions(people)}
          </select>
        </label>
        <label>
          Set all priorities
          <select value="?" onChange={(e) => all({ priority: e.target.value })}>
            <option value="?" disabled>
              Choose…
            </option>
            {priorities.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
      </div>
      <div>
        <div className="import-bar import-spread">
          <strong role="status">
            {errorCount} errors · {warningCount} warnings
          </strong>
          {(!!blockers.length || !!selected.length) && (
            <button
              type="button"
              className="secondary"
              onClick={() => {
                setProblemRows(selected.length ? [] : blockers.map((i) => i.row.row))
                setPage(0)
              }}
            >
              {selected.length ? 'Show all rows' : 'Fix rows'}
            </button>
          )}
        </div>
        {plan.errors.map((error) => (
          <div className="import-error" key={error}>
            {error}
          </div>
        ))}
        {plan.warnings.map((warning) => (
          <div className="import-warning" key={warning}>
            {warning}
          </div>
        ))}
        <p>
          Expand a row to edit its category, dependencies and description. Leave deadlines blank to use
          projected dates.
        </p>
      </div>
      <div ref={rowList} tabIndex={-1}>
        {filtered.slice(current * pageSize, (current + 1) * pageSize).map((item) => (
          <Row
            key={item.row.row}
            item={item}
            people={people}
            canRemove={rows.length > 1}
            onRemove={() => setRows(rows.filter((row) => row !== item.row))}
            onEdit={(patch) => {
              setRows(rows.map((row) => (row === item.row ? { ...row, ...patch } : row)))
              setMessage('')
            }}
          />
        ))}
      </div>
      {last > 0 && (
        <div className="import-bar">
          <button
            type="button"
            className="secondary"
            disabled={!current}
            onClick={() => turnPage(current - 1)}
          >
            <ChevronLeft size={16} />
            Previous
          </button>
          Page {current + 1} of {last + 1}
          <button
            type="button"
            className="secondary"
            disabled={current === last}
            onClick={() => turnPage(current + 1)}
          >
            Next
            <ChevronRight size={16} />
          </button>
        </div>
      )}
      {message && (
        <div role="alert" className="import-error">
          {message}
        </div>
      )}
      <div className="import-bar import-spread">
        <span>
          {busy
            ? 'Saving all rows…'
            : errorCount
              ? 'Resolve errors before importing.'
              : 'Ready to add ' + tasks.length + ' to ' + project.name + '.'}
        </span>
        <button type="button" className="primary" onClick={confirm} disabled={!!errorCount || busy}>
          <Check size={17} />
          {busy ? 'Importing…' : 'Confirm import'}
        </button>
      </div>
    </fieldset>
  )
}
