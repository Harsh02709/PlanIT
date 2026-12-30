# Release and recovery

## GitHub Pages

The [site](https://harsh02709.github.io/PlanIT/) uses GitHub Actions for Pages. A push to main runs checks. Publication is a separate manual workflow. The demo stores edits in the browser. Live accounts require a configured build and matching Firestore rules. Keep local settings out of Git.

For the site dashboard release, follow the [owner setup](OWNER.md) and publish the reviewed Firestore rules **before** deploying the web build. Record the previous rules and release commit. The existing web build can continue using ordinary workspace operations while the new rules are in place.

## One-time setup

1. Keep repository administration and Firebase project ownership with the project owner. Use the owner's accounts for the administration screens. Enable account recovery and two-step verification, review connected applications and remove unused access.
2. Review the [Firebase setup and access matrix](FIREBASE.md). The target is `planit-027`. Verify Google sign-in, the default Firestore database, current rules, and authorized domains. Save existing production rules and confirm the database has no unrelated workloads before replacing anything. Check email/password and email-link settings. No billing or Storage setup is required.
3. In GitHub, check **Harsh02709/PlanIT → Settings → Pages**. Confirm the repository is eligible for Pages on the current plan, and select GitHub Actions as the source. Keep the current visibility. The expected project base path is `/PlanIT/`. Use the hostname shown by Pages in Firebase Authentication's authorized domains. The usual hostname is `harsh02709.github.io`.
4. Under **Settings → Secrets and variables → Actions → Variables**, create the public `VITE_FIREBASE_*` variables listed in [the example file](../.env.example). For a local build copy that file to `.env.local` and fill the same fields there. Use only the public Web app settings. Keep private credentials out of client code and Actions variables. The manual live release checks for the required configuration before uploading.
5. Install Node 24, Java 21 and Chromium. The [README](../README.md) lists verification commands. The workflows build for `/PlanIT/`. For another deployment path set `VITE_BASE` to that path, including both slashes, and update the corresponding Playwright base URLs and workflow.

## Rehearse, then publish

Run `npm run setup:rules`, then `npm run verify:all` with disposable emulators. The rules suite clears the local `demo-planit` Firestore database. Never point it at an environment containing valuable data. The two-person browser test uses mock Google identities accepted only by the local emulator. For a manual production build rehearsal, use `npm run build` followed by `npm run preview` and open the printed URL ending in `/PlanIT/`.

Review and merge the tested code into the approved publishing branch. The included workflow assumes `main`. Pushes and pull requests run checks. Only manual dispatch on `main` with **Publish the tested build to GitHub Pages** selected runs the Pages deployment. Keep protection on that branch and restrict the GitHub Pages environment to approved releases. The deployment artifact contains only `dist`. Firebase security rules need a separate, authorized deployment. The [Firebase guide](FIREBASE.md) contains the CLI and Console procedures.

After deployment, open the URL reported by GitHub Actions on desktop and phone. Confirm the logo and both CSV downloads, a direct board URL and a refresh. Use two authorized accounts in a dedicated test workspace to confirm sign-in, private invitation redemption, review, permission removal and sign-out. Verify the rule publication time and index state in Firebase Console before inviting users. Treat this as a staging checklist until those checks pass.

## Safe updates and rollback

The production build creates a service worker with a versioned list of demo assets. Installation uses public static files without credentials. No runtime requests are added to the cache. The worker ignores unlisted paths, query strings and authorization headers. A new version waits until all old tabs close. Close every Plan-IT tab, reopen the site and check the expected version. Local demo edits persist independently of the cache.

Record the previous working commit and Firebase rules before each change. If a new build fails, revert the release change through normal branch review and rerun the deployment for the verified code. Restore a previously reviewed ruleset only if compatible with the active data model. If in doubt, keep access restricted while investigating. Avoid deleting the database or clearing browser site data to fix a bad deploy.

## Backups, limits, and operations

- In **Settings**, the owner can download JSON with the workspace, visible roster, loaded projects, tasks, and recent project posts. Treat the export as private. Project CSV is a portable task plan and omits review history, comments, and account details. CSV is the only supported import format.
- The JSON export has listener limits. It excludes invitations, private authentication data, older posts, and documents outside the current snapshot. Before cleanup, compare counts to Firebase Console and separately preserve required records. There is no one-click JSON restore.
- Review the last 30 days of notices and 90 days of routine activity before planning cleanup. Do not purge reviews, approvals, or project data on a timer. Prefer archive and restore. The [Firebase guide](FIREBASE.md) describes the manual order for a reviewed deletion of an entire workspace, including child collections.
- Provider administration stays in Firebase Console. Authentication → Users shows account activity and lets the project operator disable abusive accounts. Check Firestore → Usage for actual consumption. If a limit interrupts writes, close idle clients and check the server state before retrying a submission or import. Preserve the original CSV on the user's device until the import succeeds.
- When Firebase is unavailable, existing local demos and the downloaded static resources still work. Live changes require connectivity. There is no permanent background worker for reminders, automatic email, or private GitHub access.
