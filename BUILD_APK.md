# EduMatrix Android app: build and install (Part 5 onward)

Parts 1-4 of the PDF guide (Node, MySQL, database, backend `.env`, `start.bat`, firewall rule) stay exactly the same.
This replaces Part 5 and Part 6.

**What changed:** you no longer edit `config.ts` or rebuild when your IP changes. The app has a
**Server** box on the login screen. Type your PC's IPv4 address there once.

---

## Part 5: Build the APK in the cloud (GitHub, about 10 minutes, no Android Studio)

1. Create a free account at github.com. Click **New repository**, name it `edumatrix`, choose **Private**, then click **Create repository**.
2. Click **uploading an existing file**. Drag in everything inside `C:\Edumatrix`: `mobile`, `backend`, `web`, `database`,
   `deploy`, `docs`, the files at the top level, **and the hidden `.github` folder**.
   - If you can't see `.github`, open File Explorer and turn on **View > Show > Hidden items**.
   - Do **NOT** upload `backend\.env` (it contains your passwords) or any `node_modules` folder.
   - Click **Commit changes**.
3. Open the **Actions** tab. If GitHub asks, click the green button to enable workflows.
4. Click **Build Android APK**, then **Run workflow**, then the green **Run workflow** button.
5. Wait for the green check mark (about 10 minutes).
6. Open the finished run, scroll down to **Artifacts**, and download **EduMatrix-apk**. Unzip it to get `app-release.apk`.

If the run shows a red X, open the failed step, copy the last 30 lines and send them to me.

## Part 6: Install and connect

1. Copy `app-release.apk` to your phone (USB, Google Drive, WhatsApp...). Tap it.
   If Android blocks it, allow **Install unknown apps** for the app you opened it from.
2. On the PC: double-click `start.bat` and keep the window open. Run `ipconfig` and note the **IPv4 Address**,
   for example `192.168.0.105`.
3. The phone must be on the **same Wi-Fi** as the PC.
4. Open EduMatrix. Swipe through the 3 intro screens (only shown the first time).
5. On the login screen, tap the **Server** box at the bottom. Type only the IP, `192.168.0.105`, and tap **Test & save**.
   The app adds `http://`, `:5000` and `/api` for you. A green **Connected** pill means it worked.
6. Tap a **Demo accounts** chip (Student, Teacher or Admin) to fill the login, then tap **Sign in**.

If your PC's IP changes later, open **Profile > Server** (or the Server box on the login screen) and type the new IP.
You don't need to rebuild the APK.

## Tour for a demo

| Role | Tabs | Things to show |
|---|---|---|
| Student | Home, My Courses, Live, Library, Profile | Search and category chips, enrol in a free course, play a lesson, mark it watched, then see the progress bar move and the certificate |
| Teacher | Dashboard, Courses, Live, Wallet, Profile | Quick actions: new course, add a lesson (YouTube link), schedule a live class; publish or unpublish |
| Admin | Dashboard, Users, Reports, Profile | Platform stats, block or unblock a user, approve a teacher application, resolve a report |

In **Profile** you can switch **English / বাংলা** and **Light / Dark / System** themes.

## Common problems

- **"Cannot reach the server"**: `start.bat` isn't running, the firewall rule is missing, the phone is on a different Wi-Fi
  (or mobile data), or the IP is wrong. Check by opening `http://<your-IP>:5000` in the phone's browser.
- **Login works on the PC but not the phone**: use the IPv4 address, not `localhost`.
- **Push notifications**: off until you add `google-services.json` (see `mobile/README.md`). The in-app notification inbox works without it.

## Build on your own PC instead (optional)

Needs Android Studio (Android SDK 34) and JDK 17.

    cd mobile
    npm install --legacy-peer-deps
    cd android && gradlew.bat assembleRelease

The APK is at `mobile\android\app\build\outputs\apk\release\app-release.apk`.

## Notes

- The APK is signed with the debug key. That's fine for installing and demos, but the Play Store needs your own keystore.
- Plain `http` is allowed so a home-PC server works. Remove `usesCleartextTraffic` from `AndroidManifest.xml` once you use https.
- For a real online server, follow `docs/DEPLOY.md`, then type `https://yourdomain.com` in the Server box.
