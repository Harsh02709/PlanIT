// PlanIT by Harsh Khatri (@Harsh02709)
import { useState, type FormEvent } from 'react'
import { ExternalLink } from 'lucide-react'
import { safeUrl, type Context, type Project } from '../model'
import { Modal, timestamp } from '../ui'
import { buildPair, recordFields, releaseState, type Build } from './records'

export function Release(ctx: Context) {
  const { project, tasks, canManage, saveProject } = ctx
  const [editing, setEditing] = useState<Project | null>(null)
  const builds = buildPair(project.builds)
  const state = releaseState(tasks, builds)
  const open = tasks.filter((t) => t.status !== 'Done')
  const pending = tasks.flatMap((t) => t.checklist).filter((c) => !c.done)
  const newest = Math.max(0, ...tasks.map((t) => t.updatedAt))
  const links = tasks.flatMap((t) =>
    t.submissions
      .filter(
        (s) => safeUrl(s.link) && /^https:\/\/github\.com\/[^/]+\/[^/]+\/(pull|issues)\/\d+/i.test(s.link),
      )
      .map((s) => ({ t, s })),
  )
  return (
    <section className="panel plan-card">
      <div className="plan-row">
        <h2>Release readiness</h2>
        <strong className="plan-tag" data-state={state}>
          {state}
        </strong>
      </div>
      <p>
        {open.length} open tasks · {open.filter((t) => t.priority === 'Critical' && t.type === 'Bug').length}{' '}
        open critical bugs · {open.filter((t) => t.status === 'In Review').length} pending reviews ·{' '}
        {pending.length} unchecked items
      </p>
      <div className="plan-split">
        {builds.map((build, i) => (
          <div key={i} className="plan-build">
            <div className="plan-row">
              <strong>{build.name}</strong>
              <span>{build.status}</span>
            </div>
            <small>{build.at ? 'Recorded ' + timestamp(build.at) : 'No result recorded'}</small>
            {build.at > 0 && build.at < newest && <small>Task data changed since this check.</small>}
            {build.link && (
              <a href={build.link} target="_blank" rel="noopener noreferrer">
                View evidence <ExternalLink size={13} />
              </a>
            )}
          </div>
        ))}
      </div>
      <p>
        Ready requires completed tasks, checked items and two distinct passing builds recorded after the
        latest task update. Build results are manual.
      </p>
      {canManage && saveProject && (
        <button className="secondary" onClick={() => setEditing(project)}>
          Record builds
        </button>
      )}
      {!!links.length && (
        <details>
          <summary>GitHub review links ({links.length})</summary>
          {links.map(({ t, s }, i) => (
            <div className="plan-row" key={i}>
              <a href={s.link} target="_blank" rel="noopener noreferrer">
                {t.code} · {t.name}
              </a>
              <span>{s.decision || 'Awaiting review'}</span>
            </div>
          ))}
        </details>
      )}
      {editing && saveProject && (
        <BuildEditor project={editing} save={saveProject} close={() => setEditing(null)} />
      )}
    </section>
  )
}

function BuildEditor({
  project,
  save,
  close,
}: {
  project: Project
  save: (p: Project) => Promise<void>
  close: () => void
}) {
  const original = buildPair(project.builds)
  const [builds, update] = useState(original)
  const [record, setRecord] = useState([false, false])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  function patch(i: number, fields: Partial<Build>) {
    update(builds.map((b, n) => (n === i ? { ...b, ...fields } : b)))
    setRecord(record.map((v, n) => n === i || v))
  }
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const next = builds.map((b, i) =>
      record[i] ? { ...b, name: b.name.trim(), link: b.link.trim(), at: Date.now() } : original[i],
    )
    if (next.some((b) => !b.name || (b.link && !safeUrl(b.link)) || (b.status !== 'Unknown' && !b.link))) {
      setError('Give each build a name and provide HTTPS evidence for every result.')
      return
    }
    if (
      next[0].name.toLowerCase() === next[1].name.toLowerCase() ||
      (next[0].link && next[0].link === next[1].link)
    ) {
      setError('Use different names and evidence links for the two builds.')
      return
    }
    setBusy(true)
    try {
      await save({ ...project, builds: next })
      close()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not record builds. Try again.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal title="Record builds" close={close}>
      <form className="plan-stack" onSubmit={submit}>
        <p>
          Only checked results will receive a new timestamp. Each saved result replaces the previous entry.
        </p>
        {builds.map((build, i) => (
          <fieldset className="plan-build" key={i}>
            <legend>Check {i + 1}</legend>
            <div className="plan-split">
              <label>
                Build name
                <input
                  required
                  maxLength={recordFields.name}
                  value={build.name}
                  onChange={(e) => patch(i, { name: e.target.value })}
                />
              </label>
              <label>
                Result
                <select
                  value={build.status}
                  onChange={(e) => patch(i, { status: e.target.value as Build['status'] })}
                >
                  <option>Unknown</option>
                  <option>Passed</option>
                  <option>Failed</option>
                </select>
              </label>
            </div>
            <label>
              Evidence link
              <input
                type="url"
                required={build.status !== 'Unknown'}
                value={build.link}
                maxLength={recordFields.link}
                placeholder="https://"
                onChange={(e) => patch(i, { link: e.target.value })}
              />
            </label>
            <label className="plan-check">
              <input
                type="checkbox"
                checked={record[i]}
                onChange={() => setRecord(record.map((v, n) => (n === i ? !v : v)))}
              />{' '}
              Record this result now
            </label>
          </fieldset>
        ))}
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={busy || !record.some(Boolean)}>
          Save results
        </button>
      </form>
    </Modal>
  )
}
