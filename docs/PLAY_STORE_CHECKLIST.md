# Google Play checklist for Edumatrix

Status: **backend ready; mobile code type-checks (`npm run typecheck` passes) but has never been built into an Android app.**

## Before you can build
- [ ] `android/` is not in the repo: create it with the steps in `mobile/README.md` (React Native 0.73.6), then `npm run android` on an emulator.
- [ ] Set `PROD_API_URL` in `mobile/src/config.ts` to `https://your-domain/api`. Release builds use it; debug builds use `10.0.2.2:5000`.
- [ ] Choose a permanent package name (`applicationId`, e.g. `com.yourorg.edumatrix`). It can never change after publishing.
- [ ] App icon, splash, `versionCode` 1, `versionName` 1.0.0. Disable cleartext traffic in release.
- [ ] Create an upload keystore, back it up in two places (losing it blocks updates), build the signed bundle: `cd android && ./gradlew bundleRelease`.
- [ ] Test the **release** build on a real phone against the real server.

## Play Console
- [ ] Developer account (one-time fee). New personal accounts must run a closed test with at least 12 testers opted in for 14 days in a row before applying for production; organisation accounts are exempt. Recruit 15-20 testers. Confirm the current rules and the required target API level in the Console.
- [ ] Privacy policy URL: `https://your-domain/privacy` (edit the text in `backend/routes/pages.js`; have it reviewed).
- [ ] Account deletion: in-app `Profile > Delete my account` + web URL `https://your-domain/delete-account`.
- [ ] **App access:** reviewers need working logins. Create one student and one teacher on the production server and give them in the form.
- [ ] Target audience: choose 13+ (or 18+); do not target children (it triggers the Families policy).
- [ ] Content rating questionnaire: educational app, user reviews (user-generated content) with a report button.
- [ ] Ads: none. Store listing: 2+ phone screenshots, 512x512 icon, 1024x500 feature graphic, short + full description.

## Data safety form (matches what the code collects)
| Data | Collected | Why | Shared |
|---|---|---|---|
| Name, e-mail | yes, required | account, certificates | no (processors only: hosting, e-mail) |
| Course progress, enrolments, reviews, live-class attendance | yes | app functionality | no; teachers see names of their live-class attendees |
| Push token (device ID) | only if Firebase is enabled | notifications | Google (FCM) as a service provider |
| Support messages / reports | yes, optional | support | no |
| Purchase history (books) | yes | app functionality | no |
| Location, contacts, photos, microphone, camera | no | | |
Encrypted in transit: yes (HTTPS). Users can request deletion: yes (in-app and web). Payments: none inside the app in v1.

## Payments
Keep paid courses off for v1 (the API answers 402 "coming soon"). Digital content bought inside an Android app generally has to use Google Play Billing, so bKash/Nagad inside the app may break the policy: decide and check Google's payments policy before building it.

## Live classes
Classes open an external meeting link (Meet/Zoom/Teams/Jitsi/Whereby) in the browser or that app. Edumatrix does not stream video, so the app needs no camera or microphone permission.
