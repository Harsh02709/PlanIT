// PlanIT by Harsh Khatri (@Harsh02709)
import { useState } from 'react'
import { Archive, ArrowUpRight, Copy, Download, Layers, Pencil, Plus, RotateCcw } from 'lucide-react'
import {
  limits,
  today,
  uid,
  type Workspace,
  type Project,
  type Person,
  type Task,
  type Context,
} from './model'
import { admin, manages, requireThat } from './workflow'
import { dateLabel, Empty, Faces, Head, Modal } from './ui'
import { templates, fromTemplate } from './planning/templates'

export function makeProject(people: Person[]): Project {
  return {
    id: uid(),
    name: '',
    description: '',
    goal: '',
    start: today(),
    due: '',
    review: false,
    people: people.map((p) => p.id),
    leaders: [],
    days: [1, 2, 3, 4, 5],
    zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    archived: false,
    color: '#277cba',
  }
}
type ProjectProps = {
  workspace: Workspace
  me: Person
  original?: Project
  copy?: Project
  close: () => void
  save: (project: Project, tasks: Task[]) => Promise<void>
}
export function ProjectDialog({ workspace, me, original, copy, close, save }: ProjectProps) {
  const [p, setP] = useState<Project>(
    () =>
      original ||
      (copy
        ? {
            ...makeProject(workspace.people),
            name: copy.name + ' (copy)',
            description: copy.description,
            goal: copy.goal,
            zone: copy.zone,
            color: copy.color,
            days: copy.days,
            review: copy.review,
          }
        : makeProject(workspace.people)),
  )
  const [template, setTemplate] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const patch = (changes: Partial<Project>) => setP({ ...p, ...changes })
  async function submit() {
    if (busy) return
    setBusy(true)
    try {
      requireThat(p.name.trim(), 'Enter the project name.')
      requireThat(p.days.length, 'Choose at least one working day.')
      requireThat(!p.due || p.due >= p.start, 'Set a target on or after the start.')
      requireThat(
        original || workspace.projects.filter((pr) => !pr.archived).length < limits.projects,
        'Archive a project before creating another.',
      )
      new Intl.DateTimeFormat('en', { timeZone: p.zone })
      const source = workspace.tasks.filter((t) => t.projectId === copy?.id && !t.archived)
      requireThat(source.length <= limits.rows, 'Duplicate projects with up to 200 active tasks.')
      const ids = new Map(source.map((t) => [t.id, uid()]))
      const tasks = copy
        ? source.map((t) => ({
            ...t,
            id: ids.get(t.id)!,
            projectId: p.id,
            assignee: '',
            depends: t.depends.map((x) => ids.get(x)!).filter(Boolean),
            parent: ids.get(t.parent) || '',
            status: 'To Do' as const,
            version: 0,
            start: p.start,
            due: '',
            createdAt: Date.now(),
            updatedAt: Date.now(),
            updatedBy: me.id,
            checklist: t.checklist.map((item) => ({ ...item, done: false })),
            comments: [],
            submissions: [],
            blocker: '',
            sprint: '',
          }))
        : fromTemplate(template, p, me)
      await save({ ...p, name: p.name.trim() }, tasks)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      title={original ? 'Edit project' : copy ? 'Duplicate as template' : 'New project'}
      close={close}
      wide
    >
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
        <label>
          Project name
          <input
            autoFocus
            maxLength={160}
            required
            placeholder="e.g. Website refresh"
            value={p.name}
            onChange={(e) => patch({ name: e.target.value })}
          />
        </label>
        {copy && (
          <p>
            Start with the same tasks, dependencies, and checklists. Assignments, discussions, and submission
            history stay in the original.
          </p>
        )}
        {!original && !copy && (
          <label>
            Start from
            <select value={template} onChange={(e) => setTemplate(e.target.value)}>
              <option value="">Blank project</option>
              {templates.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        )}
        <label>
          Project goal
          <input
            value={p.goal}
            placeholder="What does success look like?"
            maxLength={1000}
            onChange={(e) => patch({ goal: e.target.value })}
          />
        </label>
        <div className="form-grid">
          <label>
            Start date
            <input required type="date" value={p.start} onChange={(e) => patch({ start: e.target.value })} />
          </label>
          <label>
            Target date
            <input type="date" value={p.due} onChange={(e) => patch({ due: e.target.value })} />
          </label>
        </div>
        <label>
          <input type="checkbox" checked={p.review} onChange={(e) => patch({ review: e.target.checked })} />
          Require approval by default for new tasks
        </label>
        <details>
          <summary>People, calendar and description</summary>
          <div className="stack extra">
            <label>
              Description
              <textarea
                maxLength={3000}
                value={p.description}
                onChange={(e) => patch({ description: e.target.value })}
              />
            </label>
            <div className="form-grid">
              <label>
                Project time zone
                <input
                  required
                  maxLength={100}
                  value={p.zone}
                  onChange={(e) => patch({ zone: e.target.value })}
                />
              </label>
              <label>
                Color
                <input type="color" value={p.color} onChange={(e) => patch({ color: e.target.value })} />
              </label>
            </div>
            <div className="cluster wrap">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day, i) => (
                <label key={i}>
                  <input
                    type="checkbox"
                    checked={p.days.includes(i)}
                    onChange={(e) =>
                      patch({ days: e.target.checked ? [...p.days, i] : p.days.filter((d) => d !== i) })
                    }
                  />
                  {day}
                </label>
              ))}
            </div>
            <p>Workspace admins can manage all projects. Included people can be assigned tasks.</p>
            {workspace.people.map((u) => (
              <div className="spread" key={u.id}>
                <label>
                  <input
                    type="checkbox"
                    disabled={u.id === me.id || p.leaders.includes(u.id)}
                    checked={p.people.includes(u.id)}
                    onChange={(e) =>
                      patch({
                        people: e.target.checked ? [...p.people, u.id] : p.people.filter((id) => id !== u.id),
                      })
                    }
                  />
                  {u.name}
                </label>
                {!admin(u) && admin(me) && (
                  <label>
                    <input
                      type="checkbox"
                      disabled={!p.people.includes(u.id)}
                      checked={p.leaders.includes(u.id)}
                      onChange={(e) =>
                        patch({
                          leaders: e.target.checked
                            ? [...p.leaders, u.id]
                            : p.leaders.filter((id) => id !== u.id),
                        })
                      }
                    />
                    Leader
                  </label>
                )}
              </div>
            ))}
          </div>
        </details>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="secondary" onClick={close}>
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            {busy ? 'Saving…' : original ? 'Save changes' : 'Create project'}
          </button>
        </div>
      </form>
    </Modal>
  )
}
export function progress(tasks: Task[]) {
  return tasks.length ? Math.round((100 * tasks.filter((t) => t.status === 'Done').length) / tasks.length) : 0
}
export function Projects(c: Context & { editProject: (p: Project, copy?: boolean) => void }) {
  const [archive, setArchive] = useState(false)
  const projects = c.workspace.projects.filter((p) => p.archived === archive)
  return (
    <>
      <Head
        title="Projects"
        description={projects.length + ' ' + (archive ? 'archived' : 'active') + ' in ' + c.workspace.name}
      >
        <div className="cluster">
          <button className="secondary" onClick={() => setArchive(!archive)}>
            {archive ? 'Active projects' : 'Archived'}
          </button>
          {admin(c.me) && (
            <button className="primary" onClick={c.createProject}>
              <Plus />
              New project
            </button>
          )}
        </div>
      </Head>
      {!projects.length && (
        <Empty>
          {archive
            ? 'No archived projects.'
            : admin(c.me)
              ? 'Create a project to start planning.'
              : 'Ask an admin to add you to a project.'}
        </Empty>
      )}
      <div className="project-grid">
        {projects.map((p) => {
          const tasks = c.workspace.tasks.filter((t) => t.projectId === p.id && !t.archived)
          return (
            <article key={p.id} className="panel stack">
              <div className="spread">
                <span className="pr-icon" style={{ background: p.color }}>
                  <Layers />
                </span>
                <Faces people={c.workspace.people.filter((x) => p.people.includes(x.id))} />
              </div>
              <button className="stack" disabled={archive} onClick={() => c.go('board', p.id)}>
                <h2>
                  {p.name} {!archive && <ArrowUpRight />}
                </h2>
                <p>{p.goal || p.description || 'No project goal yet'}</p>
              </button>
              <div>
                <div className="spread">
                  <small>
                    {tasks.length} tasks · {dateLabel(p.due)}
                  </small>
                  <b>{progress(tasks)}%</b>
                </div>
                <progress max="100" value={progress(tasks)} />
              </div>
              <div className="cluster wrap">
                {!archive && (
                  <>
                    <button className="secondary" onClick={() => c.go('board', p.id)}>
                      Open board
                    </button>
                    {manages(c.me, p) && (
                      <button
                        className="ghost icon"
                        title="Edit project"
                        aria-label={'Edit ' + p.name}
                        onClick={() => c.editProject(p)}
                      >
                        <Pencil />
                      </button>
                    )}
                    <button
                      className="ghost icon"
                      title="Export CSV"
                      aria-label={'Export ' + p.name}
                      onClick={async () => {
                        const { exportCSV } = await import('./imports')
                        exportCSV(tasks, c.workspace.people)
                      }}
                    >
                      <Download />
                    </button>
                  </>
                )}
                {admin(c.me) && (
                  <>
                    <button
                      className="ghost icon"
                      title="Duplicate as template"
                      aria-label={'Duplicate ' + p.name}
                      onClick={() => c.editProject(p, true)}
                    >
                      <Copy />
                    </button>
                    <button
                      className="ghost"
                      title={archive ? 'Restore' : 'Archive'}
                      onClick={async () => {
                        if (
                          !archive &&
                          !confirm('Archive ' + p.name + ' and hide its ' + tasks.length + ' tasks?')
                        )
                          return
                        try {
                          await c.saveProject?.({ ...p, archived: !archive })
                          c.notify(archive ? 'Project restored' : 'Project archived')
                        } catch (e) {
                          c.notify((e as Error).message)
                        }
                      }}
                    >
                      {archive ? (
                        <>
                          <RotateCcw />
                          Restore
                        </>
                      ) : (
                        <Archive />
                      )}
                    </button>
                  </>
                )}
              </div>
            </article>
          )
        })}
      </div>
    </>
  )
}
