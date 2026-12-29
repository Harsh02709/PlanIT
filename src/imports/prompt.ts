import type { Person, Project } from '../model'
import { columns, key } from './csv'

export const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
interface Contributor {
  alias: string
  role: string
  skills: string
  hours: number
  include: boolean
}
export interface Brief {
  goal: string
  scope: string
  days: number[]
  start: string
  duration: number
  team: Record<string, Contributor>
  useNames: boolean
}

export function initialBrief(project: Project, people: Person[]): Brief {
  return {
    goal: '',
    scope: '',
    days: project.days,
    start: project.start,
    duration: 10,
    useNames: false,
    team: Object.fromEntries(
      people.map((person, i) => [
        person.id,
        {
          alias: 'Member' + String(i + 1).padStart(2, '0'),
          role: '',
          skills: '',
          hours: person.hours,
          include: person.hours > 0,
        },
      ]),
    ),
  }
}

export function aliases(brief: Brief) {
  return Object.fromEntries(
    Object.entries(brief.team)
      .filter(([, item]) => item.include)
      .map(([id, item]) => [id, item.alias]),
  )
}

export function buildPrompt(brief: Brief, people: Person[]) {
  const { goal, scope, start, duration, days, team, useNames } = brief
  if (!goal.trim() || !scope.trim()) throw Error('Enter the goal and scope to generate instructions.')
  if (!start || !days.length || !Number.isInteger(duration) || duration < 1 || duration > 3650) {
    throw Error('Select a start, a working week and 1–3650 whole days.')
  }
  const members = people.filter((p) => team[p.id]?.include)
  const seen = new Set<string>()
  const names = people.flatMap((p) => [key(p.name), key(p.name).split(' ')[0]])
  const lines = members.map((person) => {
    const item = team[person.id]
    const name = useNames ? person.name : item.alias.trim()
    if (!name || /[,\r\n]/.test(name) || seen.has(key(name)))
      throw Error('Use unique names or aliases without commas.')
    if (!useNames && names.includes(key(name))) throw Error('Choose aliases different from team names.')
    if (!(item.hours > 0 && item.hours <= 24))
      throw Error('Choose up to 24 hours per day or deselect unavailable people.')
    seen.add(key(name))
    return [name, item.role.trim(), item.skills.trim(), item.hours + ' hours/day'].filter(Boolean).join(' · ')
  })
  if (
    /@|:\/\/|www\.|#\/invite|\b(?:Bearer|password|secret|credential|api[-_ ]?key|access[-_ ]?token)\b|-----BEGIN |[\w-]{40,}/i.test(
      [goal, scope, ...lines].join(' '),
    )
  ) {
    throw Error('Remove email addresses, links and credentials before copying.')
  }
  const calendar = [...days]
    .sort((a, b) => a - b)
    .map((d) => weekdays[d])
    .join(', ')
  return `Create an achievable task plan for ${goal.trim()} with scope ${scope.trim()}.
The plan starts ${start}, has ${duration} working days and follows ${calendar}.
Available team aliases, skills and daily hours are ${lines.join(' / ') || 'none. Leave every task unassigned'}.
Return only a UTF-8 CSV file or raw CSV text. No Markdown or surrounding explanation.
Use exactly this header
${columns.join(',')}
Generate at most 200 meaningful tasks. Give each a unique ID T01, T02 and so on.
Use concise action titles and practical descriptions. Use only the supplied aliases or leave assigned_to blank.
Priority must be Low, Medium, High or Critical. Duration must be a positive whole number of working days.
Leave depends_on empty or list earlier task IDs separated by commas inside one quoted field, for example "T01,T02".
Avoid cycles, invented workers and impossible promises. Use a short category. Include planning, execution, testing and handoff where appropriate.
Escape quotes and quote any fields containing commas, quotes or newlines. Never place spreadsheet formulas in any cell.`
}
