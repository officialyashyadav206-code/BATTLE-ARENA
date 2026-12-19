# Battle Arena Android MVP

React + Vite + Supabase app packaged for Android using Capacitor.

## Important
- This is a source project, not a precompiled APK.
- The app uses virtual community coins only. No cash betting, cash deposits or cash withdrawals.
- Ad reward crediting is deliberately disabled until a signed ad-network reward callback is implemented and verified server-side.
- Never put a Supabase service-role key in this app.
- Admin access is granted in the database to `officialyashyadav206@gmail.com` after that email registers.

## 1. Create the Supabase backend
1. Open https://supabase.com and create a new project.
2. Save the database password securely.
3. Open **SQL Editor** in the Supabase dashboard.
4. Open `supabase/migrations/001_battle_arena.sql` from this project, copy all SQL, and run it.
5. Open **Project Settings → API** (or API Keys).
6. Copy the Project URL and the publishable/anon key.

## 2. Set the admin account
1. Open the app after backend setup and sign up using `officialyashyadav206@gmail.com`.
2. Confirm that email if confirmation is enabled.
3. In Supabase SQL Editor, run:

```sql
update public.users u
set role = 'admin'
from auth.users a
where a.id = u.uid
  and lower(a.email) = lower('officialyashyadav206@gmail.com');
```

4. Log out and log in again. The Admin tab should appear.
5. Do not share the admin login or database service-role key.

## 3. Install the build tools
Install:
- Node.js LTS (https://nodejs.org/)
- Android Studio (https://developer.android.com/studio)
- Android SDK and a JDK version supported by your installed Android Gradle Plugin.

Unzip this project on a computer. Android Studio is needed to compile the APK. A phone alone is not enough for the normal local Capacitor build process.

## 4. Configure the app
In the project folder:
1. Copy `.env.example` to `.env`.
2. Fill in your Supabase project URL and publishable/anon key.
3. Open a terminal in this folder and run:

```bash
npm install
npm run build
npx cap add android
npx cap sync android
npx cap open android
```

Android Studio opens the native project. Wait for Gradle sync to finish.

## 5. Build the APK
In Android Studio:
1. Select **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
2. Wait for the build to finish.
3. The debug APK is normally created at `android/app/build/outputs/apk/debug/app-debug.apk`.
4. For a release APK, use **Build → Generate Signed Bundle / APK → APK**, create and safely back up a signing key, then build the release version.

Do not lose the release signing key; future app updates must use the same key.

## 6. Test before sharing
- Create two normal test accounts and one admin account.
- Check that a normal user cannot open Admin functions.
- Check concurrent joins and full-match rejection.
- Check that room details are hidden until the 15-minute window.
- Cancel a test match and verify each player receives exactly one refund.
- Test banned-user behavior.
- Test that a user cannot edit coins, role, ban status or room credentials.
- Do not enable ad rewards until server-side ad verification is complete.

## Current MVP functionality
- Email/password signup and login
- Profile creation from signup metadata
- Upcoming match list and Solo/Duo/Squad filters
- Atomic join RPC with slot locking and coin deduction
- My Matches
- Secure room reveal RPC
- Virtual coin balance and transaction history
- Admin match creation, room updates and cancellation/refunds

## Still to implement before production
- Ad network SDK and signed server-side reward verification
- Admin result entry, dispute workflow and prize distribution
- Notifications
- Profile edit UI and password reset
- Full audit log and operational monitoring
- Production privacy policy and tournament rules
