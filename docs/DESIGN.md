# Product and system design

## Who uses it

A manager starts a blank project, selects a template, or brings a task list. A team member opens My tasks to see assigned work, prerequisites, and dates. A reviewer checks the latest submission, asks for changes, or approves it. A visitor can explore a fictional studio on one device.

## Runtime boundaries

GitHub Pages serves static assets under the repository path. The hash stores the mode, workspace for live links, project, view, and optional task ID. A route identifies what to open. Membership and project queries determine whether the record is accessible. Browser reloads return to the same static entry file.

`src/main.tsx` selects the local or live session. The demo stores versioned sample data under `plan-it:demo:v1` and falls back to in-memory edits if storage fails. Themes and read markers are device preferences. The live entry dynamically imports the modular Firebase client and signs in through a user-initiated Google popup. The interface can switch workspaces without reusing a prior project role.

`src/Shell.tsx` assembles the authorized context. Board, List, Calendar, Reviews, Reports and the task detail dialog all read from that session. The project-specific views use active tasks. Overview and My tasks span accessible active projects. The live adapter waits for committed snapshots. A failed save leaves an error and avoids presenting the change as successful.

## Operations

| Operation            | Checks                                                                                                            | Outcome                                                                                                                                                   |
| -------------------- | ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Save a task          | Project scope, current workspace role, task version, required fields, limits, dependencies, parent and cycle path | The adapter increments the version. A conflicting edit requires reloading.                                                                                |
| Submit evidence      | Current assignee, In Progress, no blockers, nonblank summary, HTTPS link if provided                              | Append a pending submission and move to In Review. An unreviewed task can be completed directly.                                                          |
| Decide a review      | Current manager, latest pending version, a different submitter, feedback for a return                             | Record the reviewer and decision. Approval completes the task. A return goes to In Progress.                                                              |
| Change prerequisites | Same-project records and an acyclic dependency graph                                                              | A graph change advances the project revision as well as task versions. Readiness is derived from prerequisite statuses.                                   |
| Change column labels | Manager, unique display names, all four underlying states                                                         | Board columns change appearance and order. Workflow states stay fixed.                                                                                    |
| Import               | Parse locally, resolve people and dependencies, preview, recheck project access, limits and IDs                   | A transaction commits all rows or none. A project created separately can remain empty after an interrupted import.                                        |
| Duplicate a project  | Admin access, up to 200 active tasks                                                                              | New internal IDs, remapped dependencies and parents, reset assignments and checklists. Discussions, comments and evidence remain private to the original. |

The task editor uses `workflow.ts` for action availability and transitions. The database checks permissions independently. Each submission version stores its own decision. A blocker or unfinished prerequisite is displayed separately from status. Approving a prerequisite releases a successor without writing another task, so a long chain does not require a cascade of updates.

## Design trade-offs and interview notes

**Why two storage modes?** A visitor can change the entire sample without consuming cloud reads or seeing another person's data. Both modes use the same TypeScript planner and editor. Local storage is suitable for a sample. Concurrent live edits require Firestore transactions and server-enforced permissions.

**Why keep current membership on the workspace?** A bounded list supports a single membership lookup, atomic invitations and reusable rule reads. A larger product would need paginated membership records, reconciled counters, and a migration path. Read the [database access matrix](FIREBASE.md) before expanding a query.

**Why keep review history with the task?** One transaction protects a decision against stale versions, and reviewing needs a single task snapshot. The history consumes document space. Comments and submissions have limits. A high-volume team would move history to separately indexed immutable events.

**Where are the hard limits?** Graph validation and scheduling run in the browser. Firestore enforces identities, roles and the review lifecycle. A malicious client cannot elevate a role through a project field. A trusted service would be necessary for independent graph validation, scheduled reminders, private webhooks, or provider-wide reporting.

## Five-minute walkthrough

1. **First minute.** Open the demo. Compare the finished Portfolio project with active work. Open a blocker and identify the prerequisite and its assignee.
2. **Second minute.** Start the guided tour. As the leader, edit the welcome banner and assign Priya. Switch to Priya, start the task, and submit a note.
3. **Third minute.** As the leader, request a change and supply a reason. Submit a second version from Priya’s view. Approve it, inspect the history and open the newly ready task.
4. **Fourth minute.** Create a blank project and preview the sample CSV. Inspect T05, confirm the import, and open Dependencies to follow both incoming edges.
5. **Fifth minute.** Open Timeline to compare forecast and target, then Reports for workload, review waiting time and release readiness. Unrecorded build checks remain unknown.
