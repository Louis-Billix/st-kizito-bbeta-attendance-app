# St Kizito Bbeta Primary School Attendance — No-Cost Setup, Hosting & Install Guide

This app runs completely on the **free Firebase Spark (Starter) plan**—no billing account, no Cloud Functions, and no Secret Manager are required.

Anyone can open the public app link and reach the **password-only** screen. There is no email box, no visible admin address, no account creation link, and no reset link inside the app.

---

## 1. Enable Email/Password Sign-In (One Time)

1. Open the [Firebase Console](https://console.firebase.google.com/) and select project `storied-bonsai-d3zd3`.
2. Go to **Build → Authentication → Sign-in method**.
3. Turn on **Email/Password** (leave **Email link / passwordless sign-in** turned **off**) and click **Save**.

---

## 2. Ensure the Single Fixed School Account Exists (One Time)

A Firebase Authentication **Email/Password** user must exist for the fixed school address configured in `src/firebase.ts` (`INTERNAL_STAFF_EMAIL`).

1. Open `src/firebase.ts` locally and copy the exact value assigned to `INTERNAL_STAFF_EMAIL`. *(Keep this address out of the app UI and public handouts.)*
2. In **Firebase Console → Build → Authentication → Users**, click **Add user**.
3. Enter that fixed school address into the **Email** box.
4. Type your chosen strong **shared school password** into the **Password** box and click **Add user**.
5. Do **not** create extra accounts or enable self-registration. This single account is shared behind the password-only screen.

> **Do not put the password in any code file.** The password is entered only in the Firebase Console and typed by authorized staff when opening the app.

### Changing the shared password later
Open **Firebase Console → Build → Authentication → Users**, open the single staff entry menu (**⋮**), choose **Reset password** or update the password directly, and share the new password with authorized staff.

---

## 3. Deploy Hosting & Firestore Rules (No Billing Required)

1. Install the Firebase CLI once on your computer:
   ```bash
   npm install -g firebase-tools
   firebase login
   ```
2. Copy `.firebaserc.example` to `.firebaserc` and replace `YOUR_FIREBASE_PROJECT_ID` with `storied-bonsai-d3zd3` (or run `firebase use --add`).
3. Build the production PWA:
   ```bash
   npm run build
   ```
4. Deploy **only** Firestore security rules and Hosting:
   ```bash
   firebase deploy --only firestore:rules,hosting
   ```

After deployment, Firebase gives you a public HTTPS address such as:
- `https://storied-bonsai-d3zd3.web.app`
- `https://storied-bonsai-d3zd3.firebaseapp.com`

> **Custom domain note**: The default Firebase Hosting URL always includes `.web.app` or `.firebaseapp.com`. To remove the hosting service name from the web address (for example, `attendance.stkizitobbeta.ac.ug`), connect a domain under **Firebase Console → Build → Hosting → Add custom domain**.

---

## 4. Security Rules & Important Notes

- `firestore.rules` denies all unauthenticated reads and writes by default and only allows access when `request.auth != null`.
- Every document write validates allowed fields, data types, string lengths, class names, date format (`YYYY-MM-DD`), server timestamps, and learner thumbnail size limits (60 KB max).
- Keep the shared password strong and change it whenever a staff member leaves. For stronger individual audit trails later, you can upgrade to separate accounts in the future.
- Please review and test `firestore.rules` in the Firebase Console Rules Playground before sharing the link widely.

---

## 5. Install the App on Phones & Computers (PWA)

- **Android (Chrome / Edge)**: Open the app link, tap **Install App** in the top bar (or menu **⋮ → Install app / Add to Home screen**).
- **iPhone / iPad (Safari)**: Tap **Share → Add to Home Screen → Add**.
- **Windows / Mac (Chrome / Edge)**: Click the **Install** icon in the address bar or tap **Install App** in the header.
- **macOS (Safari)**: Choose **File → Add to Dock**.

---

## 6. Replacing the School Logo Icons

All app icons live inside `public/`:
- `public/school-badge.png` (header, password screen, and print emblem)
- `public/pwa-192x192.png` (192×192 home screen icon)
- `public/pwa-512x512.png` (512×512 app icon & splash screen)
- `public/pwa-maskable-512x512.png` (512×512 adaptive Android icon with navy safe-zone padding)
- `public/apple-touch-icon.png` (180×180 iOS icon)
- `public/favicon.png` (64×64 browser tab icon)

Replace these PNG files with updated logos of the same dimensions and re-run `npm run build && firebase deploy --only hosting`.
