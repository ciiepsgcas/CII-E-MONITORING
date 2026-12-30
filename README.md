# CII&E Monitoring: setting up in Google AI Studio

## Step 1. Put this project on GitHub
1. Sign in at github.com and create a new repository. Choose **Private**.
2. Unzip this file on your computer.
3. In the repository, choose **Add file > Upload files** and drag in everything inside the `ciie-monitoring` folder, including the `src` folder.
4. Commit. Do not upload the backup file: it holds staff names, a photo and attendance.

## Step 2. Open it in AI Studio
1. Go to aistudio.google.com and open **Build**.
2. Press **+** (Add files) in the prompt box, choose **Import from GitHub**, and pick the repository.
3. Send Prompt 1. The app should open and work. At this stage records are saved only in that browser.

**Prompt 1**

> This is a finished app built with Vite and plain JavaScript. Run it as it is. Do not convert it to React, do not change the design, wording or features, and do not add AI features.

## Step 3. Connect the shared database
Send Prompt 2, with your own email addresses in place of the examples. When the Firebase card appears, press **Enable Firebase**.

**Prompt 2**

> Add Firebase to this app: Firestore for storage and Google sign-in.
> - `src/store.js` already has all the Firestore and sign-in code. Use it. Do not create a second data layer.
> - It reads `firebase-applet-config.json` in the project root. Fill in `apiKey`, `authDomain`, `projectId`, `appId` and `firestoreDatabaseId` there.
> - Keep these top-level collections: `staff`, `tasks`, `items`, `incubatees`, `reviews`, `attendance`, `settings`.
> - Use the existing `firestore.rules`. All allowed people share the same records, so do not change the rules to per-user access. Put these addresses in the allowed list: `first@example.com`, `second@example.com`. Everyone else must be refused.
> - Deploy the rules, then confirm that a Google account outside the list cannot read anything.

## Step 4. Bring in your records
1. Sign in to the app with an allowed account.
2. On **Home**, scroll to **Backup**, press **Restore backup** and choose `CIIE Monitoring backup 2026-12-30.json`.

## Step 5. Publish
Use **Share > Publish** in AI Studio. Publishing uses Google Cloud Run, which may cost money, so check the billing notice first.
If sign-in fails on the published address, add that address in the Firebase console under **Authentication > Settings > Authorized domains**.

## Files
| File | What it is |
| --- | --- |
| `index.html` | Page shell |
| `src/main.js` | All screens and actions |
| `src/style.css` | Design for phone and desktop |
| `src/store.js` | Saving records: Firestore, or this browser when Firebase is not connected |
| `firebase-applet-config.json` | Firebase connection details, empty until Step 3 |
| `firestore.rules` | Who may read and write |

To run it on a computer with Node.js: `npm install`, then `npm run dev`.
