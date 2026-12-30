// PlanIT by Harsh Khatri (@Harsh02709)
import {
  type Person,
  type Project,
  type Task,
  type Workspace,
  today,
  newTask,
  statuses,
  priorities,
} from './model'

export const demoKey = 'plan-it:demo:v1'
export const roleIds = { Owner: 'harsh', Admin: 'neha', Leader: 'rahul', Member: 'priya' }
const roster = [
  ['Harsh Khatri', 'Owner', 'Product manager', 'Product, Release', '#abd5f3'],
  ['Neha Rao', 'Admin', 'QA lead', 'Testing, Release', '#ffd3c1'],
  ['Rahul Das', 'Member', 'Engineering lead', 'Backend, Engineering', '#a7e3d5'],
  ['Priya Shah', 'Member', 'Product designer', 'Design, Research', '#f6c6d6'],
  ['Aman Jain', 'Member', 'Frontend developer', 'Frontend, Engineering', '#ebdca5'],
  ['Zoya Roy', 'Member', 'Content designer', 'Content, Marketing', '#d3c6fc'],
  ['Sam Li', 'Member', 'Researcher', 'Research, Design', '#f5b8a5'],
  ['Mira Patel', 'Member', 'Developer', 'Backend, Engineering', '#99ddc6'],
  ['Kabir Ali', 'Member', 'Illustrator', 'Illustration, Design', '#f6c6d6'],
  ['Asha Singh', 'Member', 'Project coordinator', 'Planning, Release', '#abd5f3'],
  ['Dev Jain', 'Member', 'QA engineer', 'Testing, Backend', '#a7e3d5'],
  ['Ana Dias', 'Member', 'Brand designer', 'Brand, Marketing', '#e2ccf6'],
] as const
const plans = [
  [
    'Zero In',
    'A focus app that helps people make time for deep work.',
    'Launch the new focus timer.',
    '#7763d7',
    'ZI',
  ],
  ['Release Engine', 'Prepare and validate the next deploy.', 'Run the two release checks.', '#2284c5', 'RE'],
  [
    'Summer Menu',
    'A seasonal menu and campaign for a neighborhood café.',
    'Publish the summer collection.',
    '#df8034',
    'SM',
  ],
  ['Portfolio', 'A new home for the studio’s work.', 'Publish four case studies.', '#158975', 'PF'],
]
const titles = [
  [
    'Design onboarding screens',
    'Build focus timer',
    'Review app icon set',
    'Map user journey',
    'Write welcome email',
    'Connect calendar API',
    'Test mobile navigation',
    'Define brand palette',
    'Create empty states',
    'Fix timer reset bug',
    'Check color contrast',
    'Interview early users',
    'Ship onboarding flow',
    'Polish settings page',
    'Review notification copy',
    'Outline release plan',
    'Create animated prototype',
    'Build weekly summary',
    'Validate dark mode',
    'Prepare launch assets',
  ],
  [
    'Document build process',
    'Test release candidate',
    'Approve release notes',
    'Set version numbers',
    'Update change log',
    'Compare bundle sizes',
    'Review rollback plan',
    'Create build matrix',
    'Record Android build',
    'Record iOS build',
    'Verify crash reporting',
    'Audit dependencies',
    'Set release window',
    'Update signing guide',
    'Run smoke checks',
    'Review build warnings',
    'Triage critical bugs',
    'Draft launch notes',
    'Test upgrade path',
    'Prepare release checklist',
  ],
  [
    'Sketch menu layout',
    'Photograph iced drinks',
    'Review seasonal specials',
    'Confirm recipes',
    'Contact local suppliers',
    'Write tasting notes',
    'Review allergen labels',
    'Select summer colors',
    'Book tasting session',
    'Design window poster',
    'Plan social posts',
    'Order menu prints',
    'Publish menu online',
    'Proofread drinks list',
    'Update display cards',
    'Brief baristas',
    'Schedule newsletter',
    'Create table cards',
    'Check print colors',
    'Launch summer menu',
  ],
  [
    'Choose case studies',
    'Draft studio bio',
    'Plan layout',
    'Define typography',
    'Prepare photo selects',
    'Build grid system',
    'Record product demos',
    'Write project summaries',
    'Set up navigation',
    'Review mobile layouts',
    'Collect client quotes',
    'Optimize image sizes',
    'Build contact form',
    'Audit accessibility',
    'Edit headlines',
    'Add social previews',
    'Proofread case studies',
    'Check links',
    'Test domain routing',
    'Publish portfolio',
  ],
]
export function seed(): Workspace {
  const people: Person[] = roster.map(([name, role, title, skills, color], i) => ({
    id: name.split(' ')[0].toLowerCase(),
    name,
    role,
    title,
    skills,
    color,
    hours: i === 3 ? 4 : 8,
  }))
  const projects: Project[] = plans.map(([name, description, goal, color], i) => ({
    id: 'p' + (i + 1),
    name,
    description,
    goal,
    color,
    start: today(-20),
    due: today(i === 3 ? -2 : 10 + i * 6),
    people: people.map((p) => p.id),
    leaders: [i === 0 ? 'rahul' : ['mira', 'asha', 'ana'][i - 1]],
    archived: false,
    days: [1, 2, 3, 4, 5],
    zone: 'Asia/Kolkata',
    review: i !== 3,
  }))
  const tasks = projects.flatMap((pr, j) =>
    titles[j].map((name, i) => {
      const assignee =
        people[i === 1 && j === 2 ? 0 : [3, 4, 8, 0, 5, 7, 1, 3, 3, 2, 0, 6, 4, 3, 5, 0, 3, 7, 10, 11][i]]
      const status =
        j === 3 || (j === 1 && [4, 6, 8, 9, 14, 17].includes(i))
          ? 'Done'
          : (j === 2 && [3, 7, 11, 14, 19].includes(i)) || (j === 1 && i === 10)
            ? 'To Do'
            : i === 10 && j === 0
              ? 'In Progress'
              : statuses[i % 4]
      const now = Date.now() - (j * 3 + i + 1) * 3600000
      const review = pr.review
      const submitted = review && (status === 'In Review' || status === 'Done')
      const task: Task = {
        ...newTask(pr, people[0], plans[j][4] + '-' + (101 + i)),
        id: pr.id + '-' + i,
        name,
        assignee: i === 0 && j === 0 ? '' : assignee.id,
        category: [
          ['Design', 'Development', 'Branding', 'Research', 'Content', 'Backend', 'Testing', 'Design'],
          ['Release', 'Testing', 'Content', 'Backend'],
          ['Design', 'Photography', 'Content', 'Planning'],
          ['Design', 'Content', 'Planning', 'Branding'],
        ][j][i % (j === 0 ? 8 : 4)],
        priority: priorities[[2, 1, 2, 0, 1, 3, 1, 2][i % 8]],
        status,
        type: i === 9 ? 'Bug' : 'Task',
        start: today(status === 'Done' ? -14 : Math.min(-3, i - 6)),
        due: today(
          status === 'Done'
            ? -1 - (i % 11)
            : [2, 0, 1, 3, 4, -2, 1, 0, 5, 1, -1 + j * 2, 2, 7, 1, 2, 0, 8, 5, 6, 2][i],
        ),
        duration: (i % 3) + 1,
        hours: 6 + (i % 5),
        version: 1,
        updatedAt: now,
        updatedBy: assignee.id,
        createdAt: now - 86400000 * 10,
        depends: i === 12 ? [pr.id + '-0'] : i === 16 ? [pr.id + '-12'] : [],
        blocker: i === 5 && j !== 3 ? 'Waiting for updated access from the integration team.' : '',
        description:
          i === 0 && j === 0
            ? 'Design a short welcome flow that introduces focus sessions and helps a new user set their first goal.'
            : pr.goal,
        checklist:
          i % 5 === 0
            ? [
                { text: 'Review the brief', done: true },
                { text: 'Prepare a first pass', done: status === 'Done' },
                { text: 'Share with the team', done: status === 'Done' },
              ]
            : [],
        comments:
          i % 3 === 0
            ? [
                {
                  by: 'rahul',
                  at: now - 60000,
                  text: 'Please share the final version here so we can review it together.',
                },
              ]
            : [],
        submissions: submitted
          ? [
              {
                by: assignee.id,
                at: now - 7200000,
                note: 'Ready for review. I checked the brief and the latest feedback.',
                link: '',
                decision: status === 'Done' ? 'Approved' : '',
                reviewer: status === 'Done' ? 'neha' : '',
                reason: '',
                reviewedAt: status === 'Done' ? now : 0,
              },
            ]
          : [],
        points: (i % 5) + 1,
        sprint: i < 8 ? 'Sprint 1' : '',
      }
      return task
    }),
  )
  const posts = [
    {
      id: 'welcome',
      projectId: 'p1',
      by: 'rahul',
      at: Date.now() - 3600000,
      parent: '',
      text: 'Can we keep the first session short enough for a quick product tour?',
      link: '',
      state: '' as const,
      taskId: 'p1-0',
    },
    {
      id: 'reply',
      projectId: 'p1',
      by: 'priya',
      at: Date.now() - 1800000,
      parent: 'welcome',
      text: 'Yes. I’ll add a five-minute option to the welcome flow.',
      link: '',
      state: '' as const,
    },
  ]
  return { id: 'harsh-studios', name: 'Harsh Studios', people, projects, tasks, posts }
}
export function readStorage(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
export function writeStorage(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
    return true
  } catch {
    return false
  }
}
export function readWorkspace(): Workspace {
  try {
    const data = JSON.parse(readStorage(demoKey) || 'null')
    if (
      data?.id === 'harsh-studios' &&
      Array.isArray(data.tasks) &&
      data.people?.length &&
      data.projects?.length
    )
      return data
  } catch {
    /* corrupt local session */
  }
  return seed()
}
