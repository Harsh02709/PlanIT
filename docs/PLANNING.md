# Project planning

## Reading the schedule

Choose a template when creating a project, add a few tasks or import the sample CSV. In **Dependencies**, select a task to see what must finish first and what it unlocks. Open a task to change its prerequisites. A dependency always points to a task in the same project.

**Timeline** shows a forecast and leaves the saved start and due dates in place. Expand a row to inspect effort, proposed dates, available slack and blockers. The unassigned filter helps a manager review suggestions. The person only receives the task when a manager selects **Assign to**. A skill match takes priority, followed by remaining hours and a stable identifier. The suggestion includes potential delays and does not replace an existing assignment. If a deadline is at risk, reassign work, split a task or negotiate a later due date.

**Calendar** shows saved deadlines. Select a day to see the tasks and open their details. A task without a due date appears below the month. The time zone is the project's time zone.

## Calculation rules

- Dates are local YYYY-MM-DD calendar days. Event times are absolute timestamps converted to project dates using Intl. The working calendar stores weekdays as Sunday 0 through Saturday 6. Indexing whole weeks from a Sunday avoids daylight-saving arithmetic.
- Duration counts both endpoints. A one-day task starting on a working Monday ends that day. A successor can start the next working day. Non-working dates roll forward. Holidays and individual leave calendars are outside this model.
- A depth-first traversal in `src/planning/schedule.ts` produces prerequisite order and detects cycles using the active traversal stack. Unknown, cross-project and archived prerequisites invalidate the forecast. The shared task editor also checks the parent hierarchy before saving.
- A forward pass computes the longest path ending at each task. A backward pass computes the latest finish allowing the overall path duration to stay constant. Slack is latest minus earliest finish. Every zero-slack task is critical. The graph can highlight one longest chain when several paths tie. The critical duration includes completed tasks and assumes unconstrained resources.
- The separate working forecast reserves daily hours in dependency order with ties resolved by priority, due date, task code and identifier. Each task can spend up to estimated hours divided by planned days per day. Parallel work can share leftover hours. For example, six hours of work on one planned day requires two days at three available hours per day. This greedy calculation can miss a better schedule.
- An open task starts no earlier than the project start, its saved start, the forecast date and the next workday after its last prerequisite. Timeline uses today in the project zone. Import previews use project start. Open items reserve their full estimate because partial time spent is unavailable. Completed items reserve no capacity. Their finish is the last approval time or, for unreviewed work, the last update as an approximation.
- The forecast warns about required assumptions. A pending review assumes same-day approval. Unassigned work assumes full availability. A blocker or unavailable assignee leaves completion unknown for affected tasks and the overall project. Deadlines and staffing are never overwritten by recalculation. Capacity estimates cover one project at a time.
- Task versions protect saved edits. The graph algorithm is a browser check. A trusted service would be needed to validate arbitrary graph-wide invariants independently of the browser.

## Sprints, reports and release

**Backlog & Sprints** groups tasks by sprint name. A manager can create a sprint, add a goal, record review notes and a retrospective, move selected tasks and carry unfinished work forward. Open a task to edit its estimate. Switching a sprint to board view uses the same underlying task statuses and permissions. The approval burndown uses recorded approvals for today's sprint membership. It cannot reconstruct historical changes in scope or completion times for unreviewed work.

**Reports** computes completion from non-archived tasks. Blocked work includes unfinished prerequisites. Queue capacity compares effort outside review with five working days per person. Review wait uses outstanding submission timestamps. Lead time measures creation through final approval, excluding items without a recorded approval. It does not measure time from first start.

Release readiness requires completed tasks, checked checklist items, required approvals and two distinct, passing builds with HTTPS evidence recorded since the latest task update. A manager enters results from **Reports → Record builds**. Updating a result replaces its previous entry. Links to GitHub issues and pull requests in submissions appear with the corresponding review decision. The build interface has no connected engine or automated polling. Unavailable, outdated or malformed checks cannot produce a ready result. Managers attest to those results. The app cannot verify them independently.

The optional project fields `sprints` and `builds` store the sprint summaries and current manual results. Read validation and release checks are in `src/planning/records.ts`. Run `npm test -- tests/planning.test.ts tests/planning-ui.test.ts` to exercise the scheduler, templates, reports and views.
