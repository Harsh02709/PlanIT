// PlanIT by Harsh Khatri (@Harsh02709)
import { useState } from 'react'
import {
  Archive,
  CheckCircle2,
  Copy,
  ExternalLink,
  Link2,
  MessageSquare,
  Pencil,
  Plus,
  Send,
  TriangleAlert,
} from 'lucide-react'
import { type Context, type Project, type Task, newTask, priorities, safeUrl, uid } from './model'
import { actions, blockedReason, manages, transition, type Action } from './workflow'
import { Avatar, dateLabel, Modal, PriorityIcon, Stage, timestamp } from './ui'

export function nextCode(project: Project, tasks: Task[]) {
  const prefix =
    project.name
      .split(/\s+/)
      .map((x) => x[0])
      .join('')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 4) || 'T'
  const ids = new Set(tasks.filter((t) => t.projectId === project.id).map((t) => t.code.toUpperCase()))
  let n = 101 + ids.size
  while (ids.has(prefix + '-' + n)) n++
  return prefix + '-' + n
}
type Props = Context & { task?: Task; close: () => void; dragAction?: Action; guide?: string }
export default function TaskDialog(c: Props) {
  const { workspace: ws, me, project, task: t, tasks, saveTasks, canManage, close, openTask, notify } = c
  const [draft, setDraft] = useState(() => t || newTask(project, me, nextCode(project, ws.tasks)))
  const [edit, setEdit] = useState(!t)
  const [note, setNote] = useState(''),
    [link, setLink] = useState(''),
    [comment, setComment] = useState('')
  const [action, setAction] = useState<Action | 'Block' | ''>(c.dragAction || '')
  const [item, setItem] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const [version, setVersion] = useState(t?.version)
  const stale = t && t.version !== version
  const person = (id: string) => ws.people.find((p) => p.id === id)
  const patch = (p: Partial<Task>) => setDraft({ ...draft, ...p })
  const destinations = ws.projects.filter((p) => !p.archived && manages(me, p))
  const target = destinations.find((p) => p.id === draft.projectId) || project
  const people = ws.people.filter((p) => target.people.includes(p.id))
  const other = ws.tasks.filter((x) => !x.archived && x.projectId === target.id && x.id !== draft.id)
  const submit = async (next: () => Task, finish = false) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const change = next()
      await saveTasks([change])
      setVersion(change.version + 1)
      setAction('')
      setNote('')
      setLink('')
      setItem('')
      setComment('')
      if (finish) {
        notify(change.version ? 'Task updated' : 'Task created in ' + target.name)
        close()
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const feedback = (
    <>
      {stale && (
        <p className="error" role="alert">
          This task changed.{' '}
          <button
            className="secondary"
            type="button"
            onClick={() => {
              setDraft(t)
              setVersion(t.version)
              setAction('')
              setEdit(false)
              setError('')
            }}
          >
            Load latest
          </button>
        </p>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </>
  )
  if (edit || !t)
    return (
      <Modal title={draft.version ? 'Edit task' : 'New task'} close={close} wide>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            void submit(() => draft, true)
          }}
        >
          <div className="spread">
            <span className="cluster">
              <i className="dot" style={{ background: target.color }} />
              {!t && destinations.length > 1 ? (
                <select
                  aria-label="Task project"
                  value={target.id}
                  onChange={(e) => {
                    const next = destinations.find((p) => p.id === e.target.value)!
                    patch({
                      projectId: next.id,
                      code: nextCode(next, ws.tasks),
                      depends: [],
                      parent: '',
                      sprint: '',
                      review: next.review,
                      assignee: next.people.includes(draft.assignee) ? draft.assignee : '',
                    })
                  }}
                >
                  {destinations.map((p) => (
                    <option value={p.id} key={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              ) : (
                target.name
              )}
            </span>
            {!draft.version && (
              <button type="button" className="ghost" onClick={() => c.go('paste', target.id)}>
                Paste multiple tasks
              </button>
            )}
          </div>
          <label>
            Task name
            <input
              required
              autoFocus
              maxLength={160}
              placeholder="What needs to get done?"
              value={draft.name}
              onChange={(e) => patch({ name: e.target.value })}
            />
          </label>
          <label>
            Description
            <textarea
              value={draft.description}
              maxLength={3000}
              onChange={(e) => patch({ description: e.target.value })}
              placeholder="Add context, requirements or a definition of done"
            />
          </label>
          <div className="form-grid">
            <label>
              Assignee
              <select
                disabled={draft.status === 'In Review'}
                value={draft.assignee}
                onChange={(e) => patch({ assignee: e.target.value })}
              >
                <option value="">Unassigned</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Priority
              <select
                value={draft.priority}
                onChange={(e) => patch({ priority: e.target.value as Task['priority'] })}
              >
                {priorities.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            <label>
              Start date
              <input type="date" value={draft.start} onChange={(e) => patch({ start: e.target.value })} />
            </label>
            <label>
              Due date
              <input type="date" value={draft.due} onChange={(e) => patch({ due: e.target.value })} />
            </label>
          </div>
          <label>
            <input
              type="checkbox"
              disabled={!!(draft.version && t?.review)}
              checked={draft.review}
              onChange={(e) => patch({ review: e.target.checked })}
            />
            Require approval before completion
          </label>
          {draft.review && draft.assignee === me.id && (
            <p>Another leader or admin must approve your submission. Add one from Team.</p>
          )}
          <details>
            <summary>More details and dependencies</summary>
            <div className="form-grid extra">
              <label>
                Task ID
                <input
                  required
                  disabled={!!draft.version}
                  maxLength={32}
                  value={draft.code}
                  onChange={(e) => patch({ code: e.target.value })}
                />
              </label>
              <label>
                Type
                <select value={draft.type} onChange={(e) => patch({ type: e.target.value })}>
                  {['Epic', 'Story', 'Task', 'Bug', 'Subtask'].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label>
                Parent
                <select value={draft.parent} onChange={(e) => patch({ parent: e.target.value })}>
                  <option value="">None</option>
                  {other.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.code} · {v.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Category
                <input
                  value={draft.category}
                  maxLength={120}
                  onChange={(e) => patch({ category: e.target.value })}
                />
              </label>
              <label>
                Duration in working days
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={draft.duration}
                  onChange={(e) => patch({ duration: +e.target.value })}
                />
              </label>
              <label>
                Estimated hours
                <input
                  type="number"
                  min={0}
                  step={0.25}
                  value={draft.hours}
                  onChange={(e) => patch({ hours: +e.target.value })}
                />
              </label>
              <label>
                Labels
                <input
                  value={draft.labels}
                  maxLength={500}
                  onChange={(e) => patch({ labels: e.target.value })}
                />
              </label>
              <label>
                Points
                <input
                  type="number"
                  min={0}
                  value={draft.points}
                  onChange={(e) => patch({ points: +e.target.value })}
                />
              </label>
              <label>
                Sprint
                <input
                  value={draft.sprint}
                  maxLength={100}
                  onChange={(e) => patch({ sprint: e.target.value })}
                />
              </label>
            </div>
            <fieldset className="checks">
              <legend>Wait for these tasks</legend>
              {other.length
                ? other.map((v) => (
                    <label key={v.id}>
                      <input
                        type="checkbox"
                        checked={draft.depends.includes(v.id)}
                        onChange={(e) =>
                          patch({
                            depends: e.target.checked
                              ? [...draft.depends, v.id]
                              : draft.depends.filter((id) => id !== v.id),
                          })
                        }
                      />
                      {v.code} · {v.name}
                    </label>
                  ))
                : 'No other tasks yet.'}
            </fieldset>
          </details>
          {feedback}
          <div className="dialog-actions">
            <button type="button" className="secondary" onClick={close}>
              Cancel
            </button>
            <button className="primary" disabled={busy || stale}>
              {busy ? 'Saving…' : draft.version ? 'Save changes' : 'Create task'}
            </button>
          </div>
        </form>
      </Modal>
    )
  const mine = me.id === t.assignee
  const progress = (mine || canManage) && ['In Progress', 'To Do'].includes(t.status)
  const reason = blockedReason(t, ws.tasks, ws.people)
  const apply = (a: Action) => submit(() => transition(t, a, me, canManage, ws.tasks, note, link), true)
  const startAction = (a: Action) => {
    if (['Submit for review', 'Request changes', 'Return to author'].includes(a)) setAction(a)
    else void apply(a)
  }
  return (
    <Modal title={t.code + ' · ' + project.name} close={close} wide>
      <div className="stack">
        {c.guide && <div className="hint">{c.guide}</div>}
        <div className="spread wrap">
          <Stage status={t.status} />
          <div className="cluster wrap">
            <button
              title="Copy task URL"
              className="ghost icon"
              aria-label="Copy task URL"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(location.href)
                  notify('Task link copied')
                } catch {
                  setError('Copy this URL: ' + location.href)
                }
              }}
            >
              <Link2 />
            </button>
            {canManage && (
              <>
                <button
                  className="ghost"
                  disabled={stale}
                  onClick={() => {
                    setDraft(t)
                    setEdit(true)
                  }}
                >
                  <Pencil />
                  Edit
                </button>
                <button
                  className="ghost icon"
                  aria-label="Duplicate task"
                  title="Duplicate task"
                  onClick={() => {
                    setDraft({
                      ...t,
                      id: uid(),
                      code: nextCode(project, ws.tasks),
                      name: t.name.slice(0, 152) + ' (copy)',
                      checklist: t.checklist.map((x) => ({ ...x, done: false })),
                      status: 'To Do',
                      comments: [],
                      submissions: [],
                      version: 0,
                      createdAt: Date.now(),
                      blocker: '',
                    })
                    setEdit(true)
                  }}
                >
                  <Copy />
                </button>
                <button
                  className="ghost icon"
                  aria-label="Archive task"
                  title="Archive task"
                  disabled={busy || stale}
                  onClick={() => {
                    if (confirm('Archive ' + t.code + '? You can restore it from the project list.'))
                      void submit(() => ({ ...t, archived: true }), true)
                  }}
                >
                  <Archive />
                </button>
              </>
            )}
          </div>
        </div>
        <div className="stack detail-summary">
          <h2>{t.name}</h2>
          <div className="cluster wrap">
            <Avatar person={person(t.assignee)} />
            {person(t.assignee)?.name || 'Unassigned'} <PriorityIcon value={t.priority} />
            {t.priority} · {dateLabel(t.start)} → {dateLabel(t.due)}
          </div>
          {t.description && <p className="pre">{t.description}</p>}
          <small className="muted">
            {[
              t.type,
              t.category,
              t.labels,
              t.sprint,
              t.hours + ' h',
              t.duration + ' working day' + (t.duration !== 1 ? 's' : ''),
              t.review ? 'Approval required' : 'No approval needed',
            ]
              .filter(Boolean)
              .join(' · ')}
          </small>
          {!!t.depends.length && (
            <div className="cluster wrap">
              Waits for{' '}
              {t.depends.map((id) => {
                const v = tasks.find((x) => x.id === id)
                return (
                  v && (
                    <button key={id} className="secondary" onClick={() => openTask(v)}>
                      {v.code} · {v.name}
                    </button>
                  )
                )
              })}
            </div>
          )}
        </div>
        {reason && (
          <p className="warn">
            <TriangleAlert size={16} /> {reason}
          </p>
        )}
        {t.status === 'In Review' && mine && (
          <p>Waiting for another project leader, admin, or owner to review your work.</p>
        )}
        {t.submissions.map((v, i) => (
          <div className="hint stack" key={i}>
            <b>
              Submission {i + 1} · {person(v.by)?.name} · {timestamp(v.at)}
            </b>
            <span className="pre">{v.note}</span>
            {safeUrl(v.link) && (
              <a target="_blank" href={v.link} rel="noopener noreferrer">
                View evidence <ExternalLink size={14} />
              </a>
            )}
            {v.decision && (
              <div>
                <b>
                  {v.decision} · {person(v.reviewer)?.name} · {timestamp(v.reviewedAt)}
                </b>
                <div className="pre">{v.reason}</div>
              </div>
            )}
          </div>
        ))}
        {feedback}
        {action ? (
          <form
            className="panel stack"
            onSubmit={(e) => {
              e.preventDefault()
              if (action === 'Block') void submit(() => ({ ...t, blocker: note.trim() }), true)
              else void apply(action)
            }}
          >
            <label>
              {action === 'Block'
                ? 'What’s blocking this task?'
                : action === 'Submit for review'
                  ? 'Submission note'
                  : action === 'Approve'
                    ? 'Feedback (optional)'
                    : 'Reason'}
              <textarea
                required={action !== 'Approve'}
                autoFocus
                value={note}
                maxLength={action === 'Block' ? 1000 : 3000}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
            {action === 'Submit for review' && (
              <label>
                Evidence link (optional)
                <input
                  type="url"
                  placeholder="https://"
                  value={link}
                  maxLength={2048}
                  onChange={(e) => setLink(e.target.value.trim())}
                />
              </label>
            )}
            <div className="dialog-actions">
              <button
                type="button"
                className="ghost"
                onClick={() => {
                  setAction('')
                  setNote('')
                }}
              >
                Cancel
              </button>
              <button className="primary" disabled={busy || stale}>
                {action === 'Block' ? 'Report blocker' : action}
              </button>
            </div>
          </form>
        ) : (
          <div className="cluster wrap">
            {actions(t, me, canManage).map((a, i) => (
              <button
                className={i === 0 ? 'primary' : 'secondary'}
                key={a}
                onClick={() => startAction(a)}
                disabled={busy || stale}
              >
                {a === 'Approve' ? <CheckCircle2 /> : a === 'Submit for review' ? <Send /> : null}
                {a}
              </button>
            ))}
            {progress && (
              <button
                className="ghost"
                disabled={busy || stale}
                onClick={() =>
                  t.blocker ? void submit(() => ({ ...t, blocker: '' }), true) : setAction('Block')
                }
              >
                {t.blocker ? 'Resolve blocker' : 'Report blocker'}
              </button>
            )}
          </div>
        )}
        {(progress || t.checklist.length > 0) && (
          <div className="stack">
            <h3>Checklist</h3>
            {t.checklist.map((v, i) => (
              <label key={i}>
                <input
                  type="checkbox"
                  checked={v.done}
                  disabled={!progress || busy || stale}
                  onChange={() =>
                    void submit(() => ({
                      ...t,
                      checklist: t.checklist.map((x, j) => (j === i ? { ...x, done: !x.done } : x)),
                    }))
                  }
                />
                {v.text}
              </label>
            ))}
            {progress && (
              <form
                className="cluster"
                onSubmit={(e) => {
                  e.preventDefault()
                  void submit(() => ({
                    ...t,
                    checklist: [...t.checklist, { text: item.trim(), done: false }],
                  }))
                }}
              >
                <input
                  placeholder="Add a checklist item"
                  aria-label="New checklist item"
                  value={item}
                  maxLength={250}
                  onChange={(e) => setItem(e.target.value)}
                />
                <button disabled={!item.trim() || busy || stale} className="secondary">
                  <Plus />
                  Add
                </button>
              </form>
            )}
          </div>
        )}
        <h3>
          <MessageSquare size={17} /> Comments ({t.comments.length})
        </h3>
        {t.comments.map((v, i) => (
          <div key={i}>
            <b>{person(v.by)?.name}</b> <small className="muted">{timestamp(v.at)}</small>
            <p className="pre">{v.text}</p>
          </div>
        ))}
        <form
          className="cluster"
          onSubmit={(e) => {
            e.preventDefault()
            void submit(() => ({
              ...t,
              comments: [...t.comments, { by: me.id, at: Date.now(), text: comment.trim() }],
            }))
          }}
        >
          <input
            placeholder="Add a comment or @mention"
            aria-label="Comment"
            value={comment}
            maxLength={3000}
            onChange={(e) => setComment(e.target.value)}
          />
          <button disabled={busy || stale || !comment.trim()} className="secondary">
            <Send />
            Send
          </button>
        </form>
        <small className="muted">
          Updated by {person(t.updatedBy)?.name} · {timestamp(t.updatedAt)} · Version {t.version}
        </small>
      </div>
    </Modal>
  )
}
