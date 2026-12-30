// PlanIT by Harsh Khatri (@Harsh02709)
export type Role = 'Owner' | 'Admin' | 'Leader' | 'Member'
export type Status = 'To Do' | 'In Progress' | 'In Review' | 'Done'
export type Priority = 'Low' | 'Medium' | 'High' | 'Critical'
export interface Person {
  id: string
  name: string
  role: Role
  skills: string
  hours: number
  title: string
  color: string
}
export interface Column {
  state: Status
  label: string
}
export interface Project {
  columns?: Column[]
  id: string
  name: string
  description: string
  goal: string
  start: string
  due: string
  color: string
  people: string[]
  leaders: string[]
  archived: boolean
  days: number[]
  zone: string
  review: boolean
  sprints?: { name: string; goal: string; start: string; due: string; notes: string; retrospective: string }[]
  builds?: { name: string; status: 'Passed' | 'Failed' | 'Unknown'; link: string; at: number }[]
}
export interface Submission {
  by: string
  at: number
  note: string
  link: string
  decision: '' | 'Approved' | 'Changes requested' | 'Reopened'
  reviewer: string
  reason: string
  reviewedAt: number
}
export interface Comment {
  by: string
  at: number
  text: string
}
export interface Task {
  id: string
  code: string
  projectId: string
  name: string
  description: string
  assignee: string
  priority: Priority
  status: Status
  start: string
  due: string
  duration: number
  hours: number
  category: string
  depends: string[]
  review: boolean
  blocker: string
  comments: Comment[]
  submissions: Submission[]
  checklist: { text: string; done: boolean }[]
  archived: boolean
  version: number
  createdAt: number
  updatedAt: number
  updatedBy: string
  type: string
  labels: string
  parent: string
  points: number
  sprint: string
}
export interface Post {
  id: string
  projectId: string
  by: string
  at: number
  parent: string
  text: string
  link: string
  state: '' | 'Open' | 'Merged' | 'Closed'
  taskId?: string
}
export interface Workspace {
  posts?: Post[]
  id: string
  name: string
  people: Person[]
  projects: Project[]
  tasks: Task[]
}
export interface Context {
  workspace: Workspace
  project: Project
  tasks: Task[]
  me: Person
  canManage: boolean
  demo: boolean
  openTask: (task: Task) => void
  createTask: () => void
  go: (page: string, projectId?: string) => void
  savePost?: (post: Post) => Promise<void>
  saveProject?: (project: Project) => Promise<void>
  saveTasks: (tasks: Task[]) => Promise<void>
  notify: (message: string) => void
  createProject: () => void
}
export const limits = {
  workspaces: 3,
  projects: 10,
  people: 25,
  tasks: 500,
  rows: 200,
  bytes: 1000000,
  description: 3000,
  comments: 100,
}
export const priorities: Priority[] = ['Low', 'Medium', 'High', 'Critical']
export const statuses: Status[] = ['To Do', 'In Progress', 'In Review', 'Done']
export const uid = () => crypto.randomUUID()
export function dateKey(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')
}
export function today(offset = 0) {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  return dateKey(date)
}
export function newTask(project: Project, me: Person, code: string): Task {
  return {
    id: uid(),
    code,
    projectId: project.id,
    name: '',
    description: '',
    assignee: '',
    priority: 'Medium',
    status: 'To Do',
    start: today(),
    due: '',
    duration: 1,
    hours: 6,
    category: '',
    depends: [],
    review: project.review,
    blocker: '',
    comments: [],
    submissions: [],
    checklist: [],
    archived: false,
    version: 0,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    updatedBy: me.id,
    type: 'Task',
    labels: '',
    parent: '',
    points: 0,
    sprint: '',
  }
}
export function waiting(task: Task, tasks: Task[]) {
  return task.depends.filter((id) => !tasks.some((t) => t.id === id && t.status === 'Done' && !t.archived))
}
export function safeUrl(raw: string) {
  try {
    const url = new URL(raw)
    return url.protocol === 'https:' && !url.username && !url.password
  } catch {
    return false
  }
}
