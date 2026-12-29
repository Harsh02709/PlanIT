import { useState, type DragEvent } from 'react'
import {
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  ListPlus,
  Plus,
  Upload,
} from 'lucide-react'
import type { Context, Task } from '../model'
import { localDate } from '../planning/schedule'
import { type Draft, exportCSV, matchRows, parseCSV, parseLines, readCSVFile } from './csv'
import { aliases, initialBrief } from './prompt'
import { CopyText, PromptEditor } from './PromptEditor'
import { Preview } from './Preview'
import './imports.css'

export { exportCSV }
const base = import.meta.env.BASE_URL
const sample = base + 'Plan-IT-Sample.csv'
const choices = [
  { id: 'paste', icon: ListPlus, label: 'Create manually', help: 'Add one task or paste a list.' },
  { id: 'csv', icon: FileSpreadsheet, label: 'Import CSV', help: 'Map people and check rows.' },
  { id: 'prompt', icon: FileText, label: 'Plan with a prompt', help: 'Copy a brief and bring back CSV.' },
] as const
type Mode = (typeof choices)[number]['id']
type Props = Context & { initialMode?: Mode }

export default function ImportPlan(context: Props) {
  const { initialMode = 'csv', project, workspace, go, tasks, createProject, createTask } = context
  const members = workspace.people.filter((p) => project.people.includes(p.id))
  const projects = workspace.projects.filter((p) => !p.archived)
  const existing = workspace.tasks.filter((t) => t.projectId === project.id)
  const [mode, setMode] = useState<Mode>(initialMode)
  const [brief, setBrief] = useState(() => initialBrief(project, members))
  const [usePrompt, setUsePrompt] = useState(false)
  const [drafts, setDrafts] = useState<Draft[]>()
  const [success, setSuccess] = useState<Task[]>()
  const [titles, setTitles] = useState('')
  const [csv, setCsv] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const canWrite = context.canManage && !project.archived
  const owner = context.me.role === 'Owner' || context.me.role === 'Admin'
  const now = localDate(project.zone)
  const firstDay = project.start > now ? project.start : now
  const start = usePrompt && mode === 'csv' && brief.start ? brief.start : firstDay

  function switchMode(next: Mode) {
    setError('')
    setMode(next)
  }
  async function preview(source?: File | 'sample' | 'text') {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      if (!source) {
        setDrafts(parseLines(titles, existing))
      } else {
        let text: string
        if (source === 'sample') {
          const response = await fetch(sample)
          if (!response.ok)
            throw Error('Sample unavailable. Download it when online and select the CSV file.')
          text = await response.text()
        } else {
          text = source === 'text' ? csv : await readCSVFile(source)
        }
        setDrafts(matchRows(parseCSV(text), members, usePrompt ? aliases(brief) : {}))
      }
      setCsv('')
      setTitles('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read the selected input.')
    } finally {
      setBusy(false)
    }
  }
  function drop(event: DragEvent) {
    event.preventDefault()
    setDragging(false)
    if (event.dataTransfer.files.length !== 1) setError('Drop one CSV file at a time.')
    else void preview(event.dataTransfer.files[0])
  }

  return (
    <div className="import-page import-stack">
      <div className="import-bar import-spread">
        <div>
          <h1>Import &amp; Plan</h1>
          <p>Turn your plan into tasks for {project.name}.</p>
        </div>
        <button
          type="button"
          className="secondary"
          disabled={!tasks.length}
          onClick={() => exportCSV(tasks, members)}
        >
          <Download size={16} />
          Export CSV
        </button>
      </div>
      {success ? (
        <section role="status" className="panel import-body import-stack">
          <div className="import-bar">
            <CheckCircle2 size={24} />
            <h2>
              Imported {success.length} {success.length === 1 ? 'task' : 'tasks'}
            </h2>
          </div>
          <div>
            {success.map((task) => (
              <div className="import-result" key={task.id}>
                <span>
                  {task.code} · {task.name}
                </span>
                <strong>{members.find((p) => p.id === task.assignee)?.name || 'Unassigned'}</strong>
              </div>
            ))}
          </div>
          <div className="import-bar">
            <button type="button" className="primary" onClick={() => go('board', project.id)}>
              View board <ArrowRight size={16} />
            </button>
            <button type="button" className="secondary" onClick={() => setSuccess(undefined)}>
              Add more tasks
            </button>
          </div>
        </section>
      ) : drafts ? (
        <section className="panel import-body">
          <Preview
            context={context}
            drafts={drafts}
            initialStart={start}
            onCancel={() => setDrafts(undefined)}
            onSuccess={(result) => {
              setDrafts(undefined)
              setSuccess(result)
            }}
          />
        </section>
      ) : (
        <>
          <div className="import-bar">
            <label className="import-target">
              Project
              <select value={project.id} disabled={busy} onChange={(e) => go('import', e.target.value)}>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            {owner && (
              <button type="button" className="secondary" disabled={busy} onClick={createProject}>
                <Plus size={15} />
                New project
              </button>
            )}
          </div>
          {canWrite ? (
            <>
              <div className="import-choices">
                {choices.map(({ id, icon: Icon, label, help }) => (
                  <button
                    type="button"
                    key={id}
                    disabled={busy}
                    aria-pressed={mode === id}
                    onClick={() => switchMode(id)}
                  >
                    <Icon size={21} />
                    <span>
                      <strong>{label}</strong>
                      <small>{help}</small>
                    </span>
                  </button>
                ))}
              </div>
              <section className="panel import-body import-stack">
                {mode === 'paste' && (
                  <>
                    <div className="import-bar import-spread">
                      <h2>Paste a list</h2>
                      <button type="button" className="secondary" onClick={createTask}>
                        <Plus size={16} />
                        Add one task
                      </button>
                    </div>
                    <label>
                      One task per line
                      <textarea
                        rows={7}
                        placeholder={'Draft wireframes\nReview page layout\nRun usability tests'}
                        value={titles}
                        onChange={(e) => setTitles(e.target.value)}
                      />
                    </label>
                    <div className="import-bar import-spread">
                      <span>Up to 200 tasks. Set dates and assignees in preview.</span>
                      <button
                        type="button"
                        className="primary"
                        disabled={!titles.trim()}
                        onClick={() => preview()}
                      >
                        Preview <ArrowRight size={16} />
                      </button>
                    </div>
                  </>
                )}
                {mode === 'csv' && (
                  <>
                    <div>
                      <h2>Import CSV</h2>
                      <p>Preview and edit rows before saving. Only confirmed tasks are stored.</p>
                    </div>
                    {usePrompt && (
                      <label className="import-checkbox">
                        <input type="checkbox" checked={usePrompt} onChange={() => setUsePrompt(false)} />{' '}
                        Match the aliases and start date from my prompt
                      </label>
                    )}
                    <label
                      className={'import-drop' + (dragging ? ' import-dragging' : '')}
                      onDragOver={(event) => {
                        event.preventDefault()
                        setDragging(true)
                      }}
                      onDragLeave={() => setDragging(false)}
                      onDrop={drop}
                    >
                      <Upload size={25} />
                      <strong>{busy ? 'Reading CSV…' : 'Drop your CSV here'}</strong>
                      <small>UTF-8 · 1 MB · Up to 200 tasks</small>
                      <span className="import-browse">Choose file</span>
                      <input
                        type="file"
                        accept=".csv,text/csv"
                        aria-label="Choose CSV file"
                        disabled={busy}
                        onChange={(event) => {
                          const file = event.target.files?.[0]
                          if (file) void preview(file)
                          event.target.value = ''
                        }}
                      />
                    </label>
                    <div className="import-bar">
                      <a href={base + 'Plan-IT-Blank.csv'} download>
                        <Download size={15} />
                        Download blank template
                      </a>
                      <a href={sample} download>
                        <Download size={15} />
                        Download sample CSV
                      </a>
                    </div>
                    <details className="import-details" open={usePrompt || undefined}>
                      <summary>Paste CSV text instead</summary>
                      <label>
                        Raw CSV including the header
                        <textarea
                          value={csv}
                          spellCheck={false}
                          rows={5}
                          onChange={(e) => setCsv(e.target.value)}
                        />
                      </label>
                      <button
                        type="button"
                        className="primary"
                        disabled={busy || !csv.trim()}
                        onClick={() => preview('text')}
                      >
                        Preview CSV <ArrowRight size={16} />
                      </button>
                    </details>
                    <div className="import-example">
                      <div className="import-bar import-spread">
                        <div>
                          <h3>Try the sample plan</h3>
                          <p>Seven tasks with six dependencies. Start in an empty project.</p>
                        </div>
                        <button
                          type="button"
                          className="secondary"
                          disabled={busy}
                          onClick={() => preview('sample')}
                        >
                          Preview sample
                        </button>
                      </div>
                      <details className="import-details">
                        <summary>Share sample instructions</summary>
                        <CopyText
                          short
                          label="Copy sample instructions"
                          value={
                            'Open Import & Plan in a blank project. Choose Import CSV, preview the sample, check the five assignees and confirm the import. Sample CSV — ' +
                            new URL(sample, document.baseURI).href
                          }
                        />
                      </details>
                    </div>
                  </>
                )}
                {mode === 'prompt' && (
                  <PromptEditor
                    value={brief}
                    people={members}
                    onChange={setBrief}
                    onReturn={() => {
                      setUsePrompt(true)
                      switchMode('csv')
                    }}
                  />
                )}
                {error && (
                  <div role="alert" className="import-error">
                    {error}
                  </div>
                )}
              </section>
            </>
          ) : (
            <div className="panel import-body">
              Ask a project leader to add tasks or import a plan. You can export active tasks above.
            </div>
          )}
        </>
      )}
    </div>
  )
}
