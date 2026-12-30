// PlanIT by Harsh Khatri (@Harsh02709)
import { useState } from 'react'
import { ArrowDown, ArrowUp } from 'lucide-react'
import { statuses, type Project, type Column, type Context } from './model'
import { Modal, Stage } from './ui'

export function columnsFor(project: Project): Column[] {
  const columns = project.columns
  if (
    columns?.length === statuses.length &&
    statuses.every((s) => columns.some((c) => c?.state === s && typeof c.label === 'string'))
  )
    return columns
  return statuses.map((state) => ({ state, label: state }))
}

export function ColumnEditor({ context, close }: { context: Context; close: () => void }) {
  const [project] = useState(context.project)
  const [columns, setColumns] = useState(() => columnsFor(project))
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  function move(index: number, delta: number) {
    const next = columns.slice()
    const [item] = next.splice(index, 1)
    next.splice(index + delta, 0, item)
    setColumns(next)
  }
  async function save() {
    if (!context.saveProject || pending) return
    const clean = columns.map((c) => ({ ...c, label: c.label.trim() }))
    if (
      clean.some(
        (c) => !c.label || statuses.some((s) => s !== c.state && s.toLowerCase() === c.label.toLowerCase()),
      ) ||
      new Set(clean.map((c) => c.label.toLowerCase())).size !== clean.length
    ) {
      setError('Give each column a distinct label. Keep workflow names with their original states.')
      return
    }
    setPending(true)
    try {
      await context.saveProject({ ...project, columns: clean })
      close()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setPending(false)
    }
  }
  return (
    <Modal title="Board columns" close={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <p>
          Rename and reorder columns for this project. The status under each name still controls how tasks
          move and who can approve them.
        </p>
        {columns.map(({ state, label }, i) => (
          <div key={state} className="cluster">
            <label style={{ flex: 1 }}>
              <input
                required
                aria-label={state + ' column label'}
                maxLength={28}
                value={label}
                onChange={(e) => {
                  setColumns(columns.map((c) => (c.state === state ? { state, label: e.target.value } : c)))
                }}
              />
              <Stage status={state} />
            </label>
            <button
              type="button"
              className="secondary icon"
              aria-label={'Move ' + state + ' up'}
              disabled={i === 0}
              onClick={() => move(i, -1)}
            >
              <ArrowUp />
            </button>
            <button
              type="button"
              className="secondary icon"
              aria-label={'Move ' + state + ' down'}
              disabled={i === columns.length - 1}
              onClick={() => move(i, 1)}
            >
              <ArrowDown />
            </button>
          </div>
        ))}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button
            type="button"
            className="ghost"
            onClick={() => setColumns(statuses.map((state) => ({ state, label: state })))}
          >
            Use defaults
          </button>
          <button className="primary" disabled={pending}>
            Save columns
          </button>
        </div>
      </form>
    </Modal>
  )
}
