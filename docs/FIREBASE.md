# Live workspaces

Plan-IT uses the modular Firebase Web SDK for Google sign-in and Firestore. The demo runs separately. It needs neither an account nor a working Firebase project. No analytics, storage bucket, server, payment method or admin key is required.

## Owner setup for planit-027

The Firebase CLI alias `planit` refers to `planit-027`. Commands below use explicit project IDs. Browser builds read Vite variables independently. Use `npm run check:firebase -- planit-027` to verify the local web configuration and initialize both SDK clients without contacting the backend.

1. In Firebase Console, check that **planit-027** is on Spark. Under Project settings → General → Your apps, register a Web app if necessary. Copy its public settings into a local, ignored `.env.local` using `.env.example` for field names. The required fields are `apiKey`, `authDomain`, `projectId` and `appId`. All `VITE_` values are public at build time.
2. Enable Google under Authentication → Sign-in method. Choose the project support email. Under Settings → Authorized domains, add `harsh02709.github.io` for Pages, without a protocol or repository path. Add localhost only if testing actual Google sign-in locally.
3. Create the default Cloud Firestore database in production mode, carefully selecting the region. Keep access denied until rules are ready. Confirm the intended database does not host another application. Publishing these rules replaces its entire ruleset.
4. Sign in to the Firebase CLI locally as the project owner. Review existing indexes first. The current queries need automatic single-field indexes only. Run the local emulator suite before publishing.

```sh
npm ci --ignore-scripts
npm run check:firebase -- planit-027
npm run setup:rules
tests/rules/node_modules/.bin/firebase emulators:exec --project demo-planit --only firestore,auth "node --test tests/rules/*.test.mjs"
tests/rules/node_modules/.bin/firebase login
tests/rules/node_modules/.bin/firebase projects:list
tests/rules/node_modules/.bin/firebase deploy --only firestore:rules,firestore:indexes --project planit-027
```

Alternatively, select **planit-027** in Firebase Console → Firestore Database → Rules, save a copy of the previous rules, then paste the contents of `firestore.rules` and publish. Do not switch to test mode. Do not remove indexes belonging to another application. For rollback, restore the previous reviewed rules and matching web build. Publishing Pages only deploys static files. It never publishes these Firebase rules.

For local multi-user testing, start `tests/rules/node_modules/.bin/firebase emulators:start --only firestore,auth --project demo-planit` and run `VITE_USE_EMULATORS=true npm run dev` in another terminal. Use separate browser profiles, distinct fictional test names and the local URL shown by Vite. This mode uses **demo-planit** and loopback ports 9099 and 8086. Omit the emulator setting for real builds. Only real Google accounts can pass production sign-in. If a popup fails, allow pop-ups on this site and use a regular browser window. Account recovery happens at Google.

## How access works

| Document                                 | Read access                                                                         | Accepted writes                                                                                                                                                                              |
| ---------------------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `workspaces/{w}`                         | Current members. The switcher queries `memberIds array-contains auth.uid`.          | Atomic creation with owner profile. Owner appoints admins and offers a transfer, the nominated member accepts. Admins can remove an ordinary member. Every join requires a valid invitation. |
| `workspaces/{w}/members/{uid}`           | Workspace members                                                                   | Own display name, title, time zone, skills and daily hours. Roles derive from workspace and project lists. Account email remains in Auth.                                                    |
| `invitations/{digest}`                   | A signed-in user with the digest can read its preview. Admins query by exact `wid`. | Owner or admin issues and revokes. A joining identity consumes once with matching workspace and profile writes.                                                                              |
| `workspaces/{w}/projects/{p}`            | Admins and owner see all. Others query `people array-contains auth.uid`.            | Owner/admin creates, archives and assigns leaders. A leader can update settings and membership for that project, with membership restricted to existing workspace people.                    |
| `workspaces/{w}/projects/{p}/posts/{id}` | Project readers                                                                     | Project members can append discussion, replies, links and manual PR status updates. Only server timestamps are accepted. No edits or deletion.                                               |
| `workspaces/{w}/projects/{p}/tasks/{t}`  | The same project readers                                                            | Managers create, assign, reopen and edit. Any project member can append comments. Assignees can update progress and submit. Only another manager may decide an active review.                |

All other paths and physical deletes are denied. Workspace permissions are resolved per request. A project role cannot set workspace privileges. Removed people lose access immediately at the rules boundary. The application requires reassignment and project removal before revoking workspace membership. A retained profile prevents a revoked account from silently rejoining under stale project roles. Reinstatement currently requires owner maintenance.

An invite URL holds two cryptographically random UUIDs in the fragment. Only a SHA-256 digest is stored as the document ID. Share links privately. A link issued in the app expires in 48 hours. The rules cap expiry at seven days and use server time for redemption. There is no public directory.

The app checks the invitation on the server, then updates the invitation, workspace member list and member profile in one atomic batch. Firestore rules recheck the invitation when the batch commits. If the invitation has expired, been revoked or already been claimed, the entire batch fails.

The URL fragment is replaced after acceptance. Invitees start without access to existing projects. Use **Project access** to add them and nominate a leader. A solo worker can switch review off when creating a task. For a task already requiring review, add another leader or ask a workspace admin.

## Writes, costs and limits

- Task decisions replace only the final pending decision fields. Each resubmission appends a version. The rules require a new document version, matching actor and server-generated modification time. Task updates compare the prior version in a transaction. Project saves require an incremented revision. Conflicts require reopening the record. Server timestamps identify authoritative document changes. Dates and embedded activity times are supplied by clients and are unsuitable as an independent audit trail.
- Each import uses one transaction. New rows have version 1. A replay cannot overwrite a prior task because updates require its next version. The transaction checks the project revision. All writes for the same project reference the same workspace and project permissions. This avoids a rule lookup per assignee or dependency. No draft appears in a board before commit. If connectivity fails, reload the board before retrying. Reuse the same IDs.
- Listeners cover the caller's workspaces, the selected roster and visible projects, plus one task query and one recent discussion query per visible project. Admin settings add one invitations listener. The application waits for server snapshots and does not enable persistent Firestore caching. Reloading and switching can incur fresh reads. The client bounds lists to 100 workspaces, 200 profiles including revoked profiles, 50 projects including archived, 500 tasks and the latest 200 discussion entries per project, and 100 invitations. Plan cleanup below these thresholds. Historical records are not automatically purged.
- The app limits active projects, workspace creation, task volume and imports. Firestore checks 25 members per workspace, 100 comments, 50 submission versions, basic field shapes, permissions, status changes and append-only history. Full dependency integrity, planning, checklist details, stable task-code uniqueness, resource estimates, cross-document totals and reassignment checks are client validations. A trusted backend would be needed for authoritative graph constraints, hard aggregate quotas and tamper-proof event history. Keep data small. Firestore limits a document to 1 MiB and a request to 10 MiB. Rule reads are limited to ten per operation and twenty overall for transactions or batches, with repeated reads potentially cached.
- Check usage in Firebase Console under Firestore → Usage. If limits are reached, pause imports, close idle tabs and wait for quota recovery. Demo stays available. Before cleanup, export authorized data privately, review outstanding invitations, archive projects first and verify backups. Do not delete parents without accounting for descendants. For any owner-directed manual deletion, temporarily deny access, inventory task and discussion paths, delete children first in tracked batches, then project documents, matching invitations, profiles and finally the workspace. Resume from the last recorded path and verify no related documents remain before restoring access. Use Firebase Authentication → Users for account management and provider-level disabling. There is no cross-workspace superuser in the browser.
