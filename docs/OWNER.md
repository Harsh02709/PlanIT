<!-- PlanIT by Harsh Khatri (@Harsh02709) -->

# Site owner setup

The site has one operator. Each team has its own workspace owner. Creating a workspace never grants site access.

## Open the dashboard

Open [Site owner sign-in](https://harsh02709.github.io/PlanIT/#/live/admin) in a regular browser tab. Choose **Continue with Google** and select the Google account assigned in Firebase. **Site overview** confirms owner access. You can also choose **Super admin** from the workspace picker or Settings.

| What you see | What to check |
| --- | --- |
| Google sign-in closes | Allow pop-ups for `harsh02709.github.io` and keep the Google window open. On Android, try the link in a normal Chrome tab. The app checks owner access after sign-in. |
| Access restricted after email sign-in | Choose **Sign out**, then **Continue with Google**. Even the same email address needs a Google session for the dashboard. |
| Access restricted after Google sign-in | Verify the email under **Signed in as**. Copy your UID from **Check my account** and open the [exact owner document](https://console.firebase.google.com/project/planit-027/firestore/databases/-default-/data/~2Fplatform~2Fowner) in the default database. Compare the `uid` string and tap **Check again** after saving. |
| Access denied or a missing authorized domain | Confirm the production domain in Authentication and check that the deployed Firestore rules match this release. Keep the owner check enabled. |

Use the UID from Firebase Authentication. A workspace ID, email address or Google profile ID will fail the check. Only assign a UID that you have verified belongs to your own account.

If the console says **This document does not exist**, the breadcrumb shows the requested path even though there is no saved record. From the direct link, choose **Add document** under **platform**. Enter `owner` as the document ID, add a string field named `uid`, paste the verified UID and save. Open the link again to verify the saved field. A location under a workspace or a name with an extra space can show a matching UID in a filter while the required record is missing. Leave other records in place. Creating the record does not require a rules change or site release.

## Before publishing the site

1. Sign in with the intended Google account. Open [Firebase Users](https://console.firebase.google.com/project/planit-027/authentication/users) and copy the **User UID** for that account. Check the email and Google provider.
2. In [Firestore Data](https://console.firebase.google.com/project/planit-027/firestore/databases/-default-/data), use **Start collection** at the top level. Set collection ID `platform`, document ID `owner`, field `uid`, type **string**, and paste the copied User UID as the value. Do not use an auto-ID. To change or revoke access, update or delete this document in the console. Protect console access with two-step verification.
3. In [Sign-in method](https://console.firebase.google.com/project/planit-027/authentication/providers), enable Google and both Email/Password options, including **Email link**. Check the authorized domain `harsh02709.github.io` and verify that email templates link back to the intended site. Password accounts must verify their email. Passwordless links require the matching address and work once. Check Firebase's current email delivery quotas for Spark before inviting a large team.
4. Back up and review the existing [Firestore rules](https://console.firebase.google.com/project/planit-027/firestore/databases/-default-/rules). For the dedicated PlanIT database, publish the matching [rules file](../firestore.rules) before [publishing the site](RELEASE.md). A Pages deployment cannot change Firestore rules.
5. After the site update, open the dashboard and check that another account sees **Access restricted**. Test suspension and restore with a disposable account. Use a test workspace to check pause and resume.

## Controls

- **Users** shows accounts after a verified visit to this release. Under **Find a Firebase account**, you can also suspend an older UID copied from Firebase Users. Verify it there first. A UID with no visit has no verified directory entry yet. The Firebase console remains the source for all registered identities, provider-level disabling and deletion.
- **Workspaces** lists team names, owners and member counts. Select one to review membership or pause access. A paused team remains visible in its members’ picker, with nested content and invitation access blocked. No team data is deleted. The operator gains no project or task permissions from this role.
- **Activity** lists signed-in visits and broad actions. The chart uses local calendar days. Search filters loaded records. Use **Load more** for older entries. Refresh to see changes.
- **Traffic** offers [optional aggregate analytics](TRAFFIC.md). The app cannot identify signed-out guests.

## Data boundaries

Firestore verifies the Google provider, verified email claim and pinned UID before each privileged operation. No browser can edit `platform/owner`. Only the operator can write or remove `platformBlocks/{uid}`. Suspension denies access to PlanIT data, including with an existing sign-in. Users may still read their own suspension status. Previously downloaded data cannot be recalled.

A verified visit updates `platformUsers/{uid}` with the verified email, provider, display name and server time. Visits include reloading live mode. Directory names can be edited by the person. Only the owner can browse the directory. Each recorded action adds a `platformActivity` entry containing the actor UID, workspace ID when applicable, action type and server timestamp. The rules verify identity, time and applicable membership. The client reports the action label. These records are useful for support and can be incomplete, particularly from older clients. Do not treat them as proof of misconduct. No message text, task descriptions, invitation tokens or page URLs are logged.

Review **Privacy** on the sign-in form and establish a retention period before inviting others. Activity and directory records persist until an authorized console operator removes them. Removing a Firebase Auth account does not clear Firestore records. Check Firestore usage regularly. A visit adds two writes and each recorded workspace action adds one. Access checks and dashboard queries also consume reads. Server keys do not belong in the web app or repository.
