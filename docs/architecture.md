# SmartCare OS — System Architecture

SmartCare OS is a real-time hospital bed, cleaning turnaround, housekeeping, and clinical resource operations platform built with **React + TypeScript + Vite** on the frontend and **Firebase (Auth, Cloud Firestore, Cloud Functions v2, Cloud Storage, Hosting)** on the backend.

## High-Level Architecture

```
+-------------------------------------------------------------------------+
|                        Frontend (React 19 + Vite)                       |
|  - React Router v7 + Role-Based Protected Routes (src/lib/rbac.ts)      |
|  - TanStack Query + Real-time Firestore onSnapshot Hooks                |
|  - AuthContext (Google Sign-In + syncUserOnSignIn Cloud Function)       |
|  - CampusContext (Campus selector, clinical clock, notifications)       |
|  - Modules: Dashboard, Beds, Cleaning, Housekeeping Mobile,             |
|             Resources, Staff, Settings                                  |
+------------------------------------+------------------------------------+
                                     |
          HTTPS Callable Functions   |   Real-time WebSocket (onSnapshot)
                                     v
+-------------------------------------------------------------------------+
|                        Firebase Backend Services                        |
|  - Firebase Auth (Google OAuth + Custom Claims: role, authorized)       |
|  - Cloud Functions v2 (Node 20, TypeScript)                             |
|      * syncUserOnSignIn                                                 |
|      * assignUserRole                                                   |
|      * allocateBedTransaction                                           |
|      * dischargePatientTransaction                                      |
|      * verifyCleaningTransaction                                        |
|      * revokeAllStaffSessions                                           |
|  - Cloud Firestore (24 collections, composite indexes, security rules)  |
|  - Cloud Storage (staff avatars, hospital SOPs, maintenance attachments)|
+-------------------------------------------------------------------------+
```

## Directory Structure

```
SmartCare-OS/
├── .env.example                 # Environment variable template
├── .firebaserc                  # Firebase project alias (smartcare-os-dev)
├── firebase.json                # Hosting, Firestore, Storage, Functions, Emulator ports
├── firestore.indexes.json       # Composite Firestore indexes
├── firestore.rules              # Role-based Firestore security rules
├── storage.rules                # Cloud Storage security rules
├── README.md                    # Setup, emulator, and deployment guide
├── docs/
│   ├── architecture.md          # System architecture overview
│   ├── database-schema.md       # Firestore collections & data model
│   ├── workflows.md             # Operational & clinical workflows
│   └── security.md              # Auth, RBAC, and security controls
├── functions/
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts             # Cloud Functions v2 callable endpoints
│       └── __tests__/           # Vitest unit tests for Cloud Functions
└── frontend/
    ├── package.json
    ├── vite.config.ts           # Vite + Vitest (jsdom) configuration
    └── src/
        ├── App.tsx              # Router, providers, and ProtectedRoute guards
        ├── components/ui/       # Shared UI primitives (Badge, Button, Card, Modal, Drawer, etc.)
        ├── contexts/            # AuthContext, CampusContext
        ├── hooks/               # useHospitalData real-time Firestore hooks
        ├── layouts/             # AppLayout (sidebar, top utility bar, notifications)
        ├── lib/                 # firebase.ts, rbac.ts, utils
        ├── modules/             # Feature modules (dashboard, beds, cleaning, housekeeping, resources, staff, settings)
        ├── pages/               # LoginPage, UnauthorizedPage
        ├── services/            # firestoreService.ts, seedData.ts
        ├── types/               # TypeScript domain models
        └── __tests__/           # Vitest + React Testing Library suites
```

## Key Architectural Decisions

1. **Transactional State Transitions via Cloud Functions**:
   Critical multi-document mutations—bed allocation (`allocateBedTransaction`), patient discharge + cleaning request generation (`dischargePatientTransaction`), and supervisor cleaning verification (`verifyCleaningTransaction`)—run inside Firestore transactions in Cloud Functions v2 to prevent race conditions (such as double-allocating a bed) and enforce server-side RBAC.
2. **Real-Time Operational Visibility**:
   Frontend dashboards and queues subscribe to Firestore collections via `onSnapshot` listeners (`useHospitalData.ts`), ensuring bed statuses, cleaning queues, and emergency alerts propagate across all connected terminals without manual refresh.
3. **Defense-in-Depth RBAC**:
   - **Frontend**: `src/lib/rbac.ts` gates routes and UI actions by `UserRole` and `Permission`.
   - **Cloud Functions**: `assertRole()` validates `users/{uid}` authorization and active status on every callable invocation.
   - **Firestore & Storage Rules**: Custom claims (`request.auth.token.role`, `request.auth.token.authorized`) and document checks enforce access at the database layer.
4. **Offline / Emulator Fallback**:
   When running locally without the Functions emulator, `AuthContext` and service helpers provide controlled local fallback behavior for development and testing.
