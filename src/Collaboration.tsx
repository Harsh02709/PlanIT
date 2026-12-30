// PlanIT by Harsh Khatri (@Harsh02709)
import { useRef, useState, type FormEvent } from 'react'
import {
  Activity,
  ArrowUpRight,
  GitPullRequest,
  Link2,
  MessageSquare,
  MessagesSquare,
  Send,
} from 'lucide-react'
import { safeUrl, uid, type Context, type Post, type Task } from './model'
import { Avatar, Empty, Head, timestamp } from './ui'
import './collaboration.css'

const views = [
  { label: 'Discussions', Icon: MessagesSquare },
  { label: 'Links', Icon: Link2 },
  { label: 'Activity', Icon: Activity },
] as const
const states = ['Open', 'Merged', 'Closed'] as const
type View = (typeof views)[number]['label']

function inspect(raw: string) {
  if (!safeUrl(raw) || /[\r\n\t]|#\/invite\//i.test(raw)) return
  const url = new URL(raw)
  const match =
    url.host === 'github.com' && /^\/([^/]+)\/([^/]+)\/(pull|issues)\/(\d+)\/?$/.exec(url.pathname)
  const pull = !!match && match[3] === 'pull'
  const title = match ? `${match[1]}/${match[2]} · ${pull ? 'PR' : 'Issue'} #${match[4]}` : url.host
  return { href: url.href, pull, title }
}

function threads(posts: Post[]) {
  const replies = new Map<string, Post[]>()
  for (const post of posts) {
    if (!post.parent) continue
    const list = replies.get(post.parent) ?? []
    list.push(post)
    replies.set(post.parent, list)
  }
  return posts
    .filter((post) => !post.parent)
    .map((root) => {
      const children = (replies.get(root.id) ?? []).sort((a, b) => a.at - b.at)
      const link = inspect(root.link)
      const report = link?.pull
        ? [root, ...children].findLast((p) => p.link === root.link && p.state)
        : undefined
      return { root, children, link, report, updated: children.at(-1)?.at ?? root.at }
    })
    .sort((a, b) => b.updated - a.updated)
}

interface Entry {
  by: string
  at: number
  description: string
  task?: Task
}
function activity(posts: Post[], tasks: Task[]) {
  const items: Entry[] = posts.map((p) => ({
    by: p.by,
    at: p.at,
    description:
      p.state && inspect(p.link)?.pull
        ? 'Reported a pull request as ' + p.state
        : p.parent
          ? 'Replied to a discussion'
          : p.link
            ? 'Shared a link'
            : 'Started a discussion',
    task: tasks.find((t) => t.id === p.taskId),
  }))
  for (const task of tasks) {
    items.push({ by: task.updatedBy, at: task.updatedAt, description: 'Updated task · ' + task.status, task })
    for (const comment of task.comments) {
      items.push({ by: comment.by, at: comment.at, description: 'Commented on a task', task })
    }
    for (const sub of task.submissions) {
      items.push({ by: sub.by, at: sub.at, description: 'Submitted work', task })
      if (sub.decision) items.push({ by: sub.reviewer, at: sub.reviewedAt, description: sub.decision, task })
    }
  }
  return items.sort((a, b) => b.at - a.at)
}

function Author({ context, by, at }: { context: Context; by: string; at: number }) {
  const person = context.workspace.people.find((p) => p.id === by)
  return (
    <div className="cluster collab-author">
      <Avatar person={person} />
      <strong>{person?.name || 'Former member'}</strong>
      <small>{timestamp(at)}</small>
    </div>
  )
}

function TaskLink({ context, task }: { context: Context; task: Task }) {
  return (
    <button className="collab-task" type="button" onClick={() => context.openTask(task)}>
      {task.code} · {task.name} <ArrowUpRight size={14} />
    </button>
  )
}

function Composer({
  context,
  parent,
  library,
  onClose,
}: {
  context: Context
  parent?: Post
  library?: boolean
  onClose?: () => void
}) {
  const { me, project, savePost, tasks, notify } = context
  const [text, setText] = useState('')
  const [link, setLink] = useState('')
  const [taskId, setTaskId] = useState('')
  const [state, setState] = useState<Post['state']>('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const locked = useRef(false)
  const resource = inspect(parent?.link || link.trim())
  const reported = resource?.pull ? state : ''
  const label = parent ? 'Reply' : library ? 'Link title' : 'Start a discussion'
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!savePost || locked.current) return
    if (library && (!resource || resource.href.length > 2048)) {
      setError('Use an HTTPS link up to 2,048 characters without sign-in details or invitations.')
      return
    }
    if (!text.trim() && !reported) {
      setError('Enter a message or title before posting.')
      return
    }
    const task = parent?.taskId || taskId
    if (task && !parent && !tasks.some((t) => t.id === task && t.projectId === project.id)) {
      setError('Select an active task in this project.')
      return
    }
    const post: Post = {
      id: uid(),
      projectId: project.id,
      by: me.id,
      at: Date.now(),
      parent: parent?.id || '',
      text: text.trim(),
      link: library ? resource!.href : reported ? parent!.link : '',
      state: reported,
      ...(task ? { taskId: task } : {}),
    }
    locked.current = true
    setBusy(true)
    setError('')
    try {
      await savePost(post)
      setText('')
      setLink('')
      setTaskId('')
      setState('')
      notify(parent ? 'Reply posted' : library ? 'Link added' : 'Discussion started')
      onClose?.()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save your update. Please retry.')
    } finally {
      locked.current = false
      setBusy(false)
    }
  }
  if (!savePost || project.archived) return null
  return (
    <form className={parent ? 'collab-compose' : 'panel collab-compose'} onSubmit={submit}>
      <fieldset disabled={busy}>
        {library && (
          <label>
            HTTPS link
            <input
              type="url"
              maxLength={2048}
              placeholder="https://github.com/owner/repo/pull/12"
              required
              value={link}
              onChange={(e) => {
                setLink(e.target.value)
                setState('')
              }}
            />
          </label>
        )}
        <label>
          {label}
          <textarea
            rows={2}
            maxLength={3000}
            autoFocus={!!parent}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              parent
                ? 'Add a reply…'
                : library
                  ? 'What should the team look at?'
                  : 'Ask a question or share a project update…'
            }
          />
        </label>
        {resource?.pull && (
          <label>
            Manually reported PR state
            <select value={state} onChange={(e) => setState(e.target.value as Post['state'])}>
              <option value="">{parent ? 'Leave unchanged' : 'Unknown'}</option>
              {states.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
        )}
        <div className="spread wrap">
          {!parent && !!tasks.length && (
            <select aria-label="Link a task" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
              <option value="">Link a task (optional)</option>
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code} · {t.name}
                </option>
              ))}
            </select>
          )}
          <div className="cluster wrap">
            {onClose && (
              <button type="button" className="secondary" onClick={onClose}>
                Cancel
              </button>
            )}
            <button type="submit" className="primary">
              <Send />
              {busy ? 'Saving…' : parent ? 'Post reply' : library ? 'Add link' : 'Post update'}
            </button>
          </div>
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </fieldset>
    </form>
  )
}

function Thread({ context, data }: { context: Context; data: ReturnType<typeof threads>[number] }) {
  const [reply, setReply] = useState(false)
  const { root, children, link, report } = data
  const task = context.tasks.find((t) => t.id === root.taskId)
  const reporter = context.workspace.people.find((p) => p.id === report?.by)
  return (
    <article className="panel collab-thread">
      <Author context={context} by={root.by} at={root.at} />
      {root.text && <div className="collab-text">{root.text}</div>}
      {link && (
        <div className="collab-resource">
          <a href={link.href} target="_blank" rel="noreferrer noopener" className="cluster">
            {link.pull ? <GitPullRequest size={18} /> : <Link2 size={18} />}
            <span>{link.title}</span>
            <ArrowUpRight size={15} />
          </a>
          {link.pull && (
            <>
              <div className="cluster wrap">
                <strong className="tag">{report?.state || 'Unknown'}</strong>
                <small>
                  {report
                    ? 'Reported by ' + (reporter?.name || 'former member') + ' · ' + timestamp(report.at)
                    : 'No state recorded yet'}
                </small>
              </div>
              <small>
                {report?.state === 'Merged'
                  ? 'Consider testing the merged work. '
                  : report?.state === 'Open'
                    ? 'Consider submitting the work for review. '
                    : ''}
                Manual reports never change task status or approval.
              </small>
            </>
          )}
        </div>
      )}
      {task && <TaskLink context={context} task={task} />}
      {!!children.length && (
        <div className="collab-replies">
          {children.map((p) => (
            <div key={p.id}>
              <Author context={context} by={p.by} at={p.at} />
              {p.state && link?.pull && p.link === root.link && <small>Reported PR state · {p.state}</small>}
              {!!p.text && <div className="collab-text">{p.text}</div>}
            </div>
          ))}
        </div>
      )}
      {reply ? (
        <Composer context={context} parent={root} onClose={() => setReply(false)} />
      ) : (
        context.savePost &&
        !context.project.archived && (
          <button type="button" className="ghost" onClick={() => setReply(true)}>
            <MessageSquare />
            {link?.pull ? 'Reply or update PR state' : 'Reply'}
          </button>
        )
      )}
    </article>
  )
}

function ProjectFeed({ context }: { context: Context }) {
  const [view, setView] = useState<View>('Discussions')
  const [limit, setLimit] = useState(15)
  const { workspace, tasks, project } = context
  const posts = (workspace.posts || []).filter((p) => p.projectId === project.id)
  const library = view === 'Links'
  const feed = view === 'Activity'
  const cards = feed ? [] : threads(posts).filter((t) => !library || t.link)
  const events = feed ? activity(posts, tasks) : []
  const size = feed ? events.length : cards.length
  return (
    <section className="collab">
      <Head
        title="Discussion & links"
        description={'Updates and shared resources for ' + project.name + '.'}
      />
      <div className="cluster wrap collab-tabs" role="group" aria-label="Project updates">
        {views.map(({ label, Icon }) => (
          <button
            type="button"
            key={label}
            className="secondary"
            aria-pressed={view === label}
            onClick={() => {
              setLimit(15)
              setView(label)
            }}
          >
            <Icon />
            {label}
          </button>
        ))}
      </div>
      {!context.demo && <p>Showing up to 200 recent posts and replies.</p>}
      {feed ? (
        <>
          <p>Recent discussions, latest task edits, comments and review history.</p>
          {!!events.length && (
            <div className="panel collab-events">
              {events.slice(0, limit).map((event, i) => (
                <div key={i}>
                  <Author context={context} by={event.by} at={event.at} />
                  <div>{event.description}</div>
                  {event.task && <TaskLink context={context} task={event.task} />}
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <>
          {library && (
            <p>
              Share HTTPS resources, GitHub issues and pull requests. Record PR updates manually when you hear
              back.
            </p>
          )}
          <Composer key={view} context={context} library={library} />
          {cards.slice(0, limit).map((data) => (
            <Thread key={data.root.id} context={context} data={data} />
          ))}
        </>
      )}
      {!size && (
        <Empty>
          {feed
            ? 'Project activity will appear here.'
            : library
              ? 'No links shared yet.'
              : 'No discussions yet. Share the first update.'}
        </Empty>
      )}
      {size > limit && (
        <div>
          <button type="button" className="secondary" onClick={() => setLimit(limit + 15)}>
            Show more
          </button>
        </div>
      )}
    </section>
  )
}

export default function Collaboration(context: Context) {
  return (
    <ProjectFeed
      key={JSON.stringify([context.workspace.id, context.project.id, context.me.id])}
      context={context}
    />
  )
}
