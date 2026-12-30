# PlanIT by Harsh Khatri ([@Harsh02709](https://github.com/Harsh02709))

**From idea to execution.** [Try the interactive demo](https://harsh02709.github.io/PlanIT/).

Plan-IT helps a team turn a list or CSV into assigned work. Team members can see what is waiting on them, share evidence, and get a decision before the next task starts. Try the local demo or sign in with Google, a verified email and password, or a single-use email link.

![Zero In board showing dependencies, deadlines and review states](docs/board.png)

## Run locally

Use Node 24 and npm. The demo needs no configuration.

```sh
npm ci --ignore-scripts
npm run dev
```

Open the Vite URL under `/PlanIT/`. Select **Explore Demo** and **Take the 90-second tour**. The tour adds two example tasks. As Rahul, assign the first to Priya. Switch to her view, start it, and submit a short note. Return to Rahul to approve. The next task becomes available. **Settings → Reset demo** restores the original 12 people, four projects, and 80 tasks.

Use **Ctrl/Cmd + K** to find a page, project, or task. Open a task for keyboard and touch alternatives to dragging. In a new blank project, try **Import & Plan → Preview sample**, then confirm to create the [seven-task sample](public/Plan-IT-Sample.csv). Inspect the schedule in Timeline.

## Team permissions

| Role           | What you can do                                                                                |
| -------------- | ---------------------------------------------------------------------------------------------- |
| Owner          | Manage projects, grant admin rights, offer a transfer, and export the workspace snapshot.      |
| Admin          | Manage projects, project leaders, and invitations. Remove ordinary members after reassignment. |
| Project leader | Manage membership, tasks, and reviews in assigned projects.                                    |
| Member         | View joined projects, comment, report blockers, and submit assigned work.                      |

A review needs a manager other than the submitter. For individual work, leave approval off when creating a task. A demo role switch only affects the local sample.

## System and checks

```mermaid
flowchart LR
  Browser[React application] --> Domain[Task rules and planning]
  Domain --> Demo[Local demo storage]
  Domain --> Team[Live workspace adapter]
  Team --> Auth[Firebase Authentication]
  Team --> Rules[Firestore security rules]
  Rules --> DB[Firestore]
```

| Command                              | Purpose                                                                 |
| ------------------------------------ | ----------------------------------------------------------------------- |
| `npm test`                           | Domain and component tests                                              |
| `npm run typecheck` / `npm run lint` | TypeScript and lint checks                                              |
| `npm run build` / `npm run preview`  | Build the site in `dist` and serve the result                           |
| `npm run verify`                     | Lint, tests, production build, and Chromium demo flows                  |
| `npm run check:firebase -- planit-027` | Verify public settings and SDK initialization locally without sending data |
| `npm run emulators`                  | Start local Firebase Auth and Firestore for `demo-planit`               |
| `npm run test:firebase`              | Start disposable emulators, verify rules, and test two browser sessions |
| `npm run verify:all`                 | Run both suites with emulator ports 8086 and 9099 free                  |

Install Chromium with `npx playwright install chromium` if a compatible system version is unavailable. Set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` to select another local Chromium. Run `npm run setup:rules` to install the separate Firebase CLI and test SDK before running emulator checks. The pinned emulator suite supports Java 21. Its first run needs access to Google's emulator downloads. Browser automation uses only the local demo and disposable emulator identities.

## Guides

- [System design, trade-offs and five-minute walkthrough](docs/DESIGN.md)
- [CSV format and preview guide](docs/IMPORT.md)
- [Scheduling, capacity, sprints and releases](docs/PLANNING.md)
- [Sign-in, Firestore permissions and maintenance](docs/FIREBASE.md)
- [Site owner setup and access controls](docs/OWNER.md)
- [Optional homepage traffic](docs/TRAFFIC.md)
- [Deployment, backup and rollback](docs/RELEASE.md)

## Current limits

Live mode requires the web configuration, authorized hostname and published Firestore rules. GitHub Pages and Firestore have separate deployment steps. A user's device can cache the static demo after the first successful visit. Live data needs a connection.

In-app reminders update while the app is open. GitHub review states and build checks are manually recorded. The app uses links for evidence, with no file hosting. Workspace JSON is an export of loaded records, not a full recovery image. Manage provider usage, account disabling, and permanent cleanup in Firebase Console.

## Copyright

Copyright © 2026 Harsh Khatri. All rights reserved.

You can review PlanIT here and try the hosted demo. For permission to reuse original PlanIT work, contact [@Harsh02709](https://github.com/Harsh02709). See the [terms](LICENSE) and [third-party notices](public/licenses).
