# SmartCare OS

Real-time hospital bed management, cleaning turnaround, housekeeping mobile execution, and clinical resource operations platform built with **React 19 + TypeScript + Vite + Tailwind CSS** and **Firebase (Auth, Firestore, Cloud Functions v2, Storage, Hosting)**.

---

## Documentation
- [System Architecture](docs/architecture.md)
- [Firestore Database Schema](docs/database-schema.md)
- [Operational & Clinical Workflows](docs/workflows.md)
- [Security & RBAC Model](docs/security.md)

---

## Prerequisites
- **Node.js** 20+ and **npm** 10+
- **Firebase CLI**: `npm install -g firebase-tools`
- A Firebase project (default alias in `.firebaserc`: `smartcare-os-dev`) with:
  - **Authentication** -> Google Sign-In provider enabled
  - **Cloud Firestore** database created
  - **Cloud Storage** bucket enabled
  - **Cloud Functions** (Blaze plan for production deployment; free in local Emulator Suite)

---

## Environment Setup

1. **Copy `.env.example`** to create local environment files:
   - `frontend/.env.local`
   - `functions/.env`

2. **Configure `frontend/.env.local`**:
   ```env
   VITE_FIREBASE_API_KEY=your_firebase_api_key
   VITE_FIREBASE_AUTH_DOMAIN=your_project_id.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=your_project_id
   VITE_FIREBASE_STORAGE_BUCKET=your_project_id.firebasestorage.app
   VITE_FIREBASE_MESSAGING_SENDER_ID=your_messaging_sender_id
   VITE_FIREBASE_APP_ID=your_firebase_app_id
   VITE_FIREBASE_VAPID_KEY=your_web_push_vapid_key

   # Set to "true" when using the local Firebase Emulator Suite
   VITE_USE_FIREBASE_EMULATORS=true

   # Optional UI hint for testing admin email
   VITE_TEST_ADMIN_EMAIL=your-admin@gmail.com
   ```

3. **Configure `functions/.env`** (for `TEST_ADMIN_EMAIL` bootstrap):
   ```env
   TEST_ADMIN_EMAIL=your-admin@gmail.com
   ```
   > **Important**: `syncUserOnSignIn` grants `hospital_admin` when the verified Google email matches `TEST_ADMIN_EMAIL`. All other users must be pre-registered in the `staff` collection or authorized by an admin in `users`.

---

## Install Dependencies

```bash
# Frontend
cd SmartCare-OS/frontend
npm install

# Cloud Functions
cd ../functions
npm install
```

---

## Running Locally with Firebase Emulator Suite

1. Start the Firebase emulators (from `SmartCare-OS/`):
   ```bash
   cd SmartCare-OS
   firebase emulators:start
   ```
   Default emulator ports (configured in `firebase.json`):
   - **Emulator UI**: http://localhost:4000
   - **Auth**: `localhost:9099`
   - **Firestore**: `localhost:8080`
   - **Functions**: `localhost:5001`
   - **Storage**: `localhost:9199`
   - **Hosting**: `localhost:5000`

2. Start the frontend dev server (in a second terminal):
   ```bash
   cd SmartCare-OS/frontend
   npm run dev
   ```

3. Sign in with Google (matching `TEST_ADMIN_EMAIL`) and visit **Settings -> Integrations & Security** to click **Seed Demo Hospital Data** for synthetic wards, beds, patients, cleaning requests, staff, doctors, and equipment.

---

## Running Builds & Tests

### Cloud Functions (`SmartCare-OS/functions`)
```bash
npm run build      # TypeScript compile (tsc)
npm test           # Vitest unit tests
```

### Frontend (`SmartCare-OS/frontend`)
```bash
npx tsc --noEmit   # TypeScript typecheck
npm run build      # Production Vite build
npx vitest run     # Vitest + React Testing Library suite
```

---

## Deployment to Firebase

1. Authenticate and select your Firebase project:
   ```bash
   firebase login
   firebase use smartcare-os-dev
   ```
2. Build frontend and functions:
   ```bash
   cd SmartCare-OS/frontend && npm run build
   cd ../functions && npm run build
   ```
3. Deploy rules, indexes, functions, and hosting:
   ```bash
   cd SmartCare-OS
   firebase deploy
   ```
