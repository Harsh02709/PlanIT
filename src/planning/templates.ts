// PlanIT by Harsh Khatri (@Harsh02709)
import { newTask, type Person, type Project, type Task } from '../model'
import { schedule } from './schedule'

type Step = [title: string, category: string, days: number, ...requires: number[]]
const library: Record<string, Step[]> = {
  'E-commerce': [
    ['Confirm products and shipping zones', 'Operations', 1],
    ['Photograph sample products', 'Photography', 2, 1],
    ['Design catalog and checkout flow', 'Design', 2, 1],
    ['Build product pages', 'Frontend', 3, 2, 3],
    ['Connect test payments and shipping rates', 'Backend', 2, 3],
    ['Test a purchase, return and refund', 'Testing', 2, 4, 5],
    ['Publish store and check receipts', 'Release', 1, 6],
  ],
  'Game development': [
    ['Write rules and success criteria', 'Game design', 1],
    ['Prototype the core loop', 'Engineering', 3, 1],
    ['Sketch characters and environment', 'Art', 2, 1],
    ['Create a playable level', 'Level design', 3, 2, 3],
    ['Run playtests and tune difficulty', 'Testing', 2, 4],
    ['Package and test the release build', 'Release', 1, 5],
  ],
  Website: [
    ['Map visitor journeys', 'Research', 1],
    ['Write navigation and page copy', 'Content', 2, 1],
    ['Design responsive layouts', 'Design', 2, 1],
    ['Develop the templates', 'Frontend', 3, 2, 3],
    ['Check links, accessibility and page speed', 'Testing', 1, 4],
    ['Publish and verify the domain', 'Release', 1, 5],
  ],
  'Mobile app': [
    ['Define target devices and app flows', 'Product', 1],
    ['Prototype onboarding', 'Design', 2, 1],
    ['Define the API contract', 'Backend', 2, 1],
    ['Implement the main user journey', 'Mobile', 4, 2, 3],
    ['Run device and accessibility checks', 'Testing', 2, 4],
    ['Prepare store listing and release notes', 'Release', 1, 5],
  ],
  SaaS: [
    ['Validate the customer problem', 'Research', 2],
    ['Prototype the first-run flow', 'Design', 2, 1],
    ['Design tenant access controls', 'Security', 2, 1],
    ['Build a workspace onboarding flow', 'Engineering', 4, 2, 3],
    ['Verify access boundaries and billing states', 'Testing', 2, 4],
    ['Launch a pilot and collect feedback', 'Product', 2, 5],
  ],
  'College project': [
    ['Review the rubric and assign roles', 'Planning', 1],
    ['Collect sources and citations', 'Research', 3, 1],
    ['Draft an outline and methodology', 'Writing', 1, 1],
    ['Produce the report and visuals', 'Writing', 3, 2, 3],
    ['Rehearse the presentation', 'Speaking', 1, 4],
    ['Proofread and submit the final files', 'Review', 1, 5],
  ],
  'Marketing campaign': [
    ['Agree on audience and campaign target', 'Strategy', 1],
    ['Draft the offer and channel copy', 'Content', 2, 1],
    ['Produce creative variants', 'Design', 2, 1],
    ['Prepare landing page and tracking', 'Frontend', 2, 2, 3],
    ['Test links and schedule posts', 'Marketing', 1, 4],
    ['Review early results and adjust copy', 'Analytics', 2, 5],
  ],
  'Event management': [
    ['Set budget, dates and headcount', 'Planning', 1],
    ['Confirm venue and suppliers', 'Operations', 3, 1],
    ['Book speakers and prepare the agenda', 'Program', 3, 1],
    ['Open registration and share the agenda', 'Marketing', 2, 2, 3],
    ['Send attendee details and rehearse', 'Operations', 1, 4],
    ['Run the event and collect feedback', 'Program', 1, 5],
  ],
}

export const templates = Object.keys(library)
export function fromTemplate(name: string, project: Project, me: Person): Task[] {
  if (!Object.hasOwn(library, name)) return []
  const result: Task[] = []
  for (const [title, category, duration, ...requires] of library[name]) {
    const task = newTask(project, me, 'T' + String(result.length + 1).padStart(2, '0'))
    result.push({
      ...task,
      name: title,
      category,
      start: project.start,
      duration,
      hours: duration * 6,
      description: 'Suggested lead — ' + category,
      depends: requires.map((n) => result[n - 1].id),
    })
  }
  const plan = schedule(result, project, [])
  return result.map((t) => ({ ...t, start: plan.byId[t.id].start, due: plan.byId[t.id].finish }))
}
