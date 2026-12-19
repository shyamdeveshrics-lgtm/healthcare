# SmartCare OS — Security & RBAC Model

## Authentication
- **Provider**: Google Sign-In via Firebase Authentication (`signInWithPopup`).
- **Server-Side Verification**: Every sign-in invokes `syncUserOnSignIn` (Cloud Functions v2). Unverified or unregistered Google accounts are denied access and routed to `/unauthorized`, with a `login_denied` event recorded in `audit_logs`.
- **Testing Admin Bootstrap (`TEST_ADMIN_EMAIL`)**:
  - Controlled exclusively via `process.env.TEST_ADMIN_EMAIL` in `functions/.env` (and never trusted from client input alone in production).
  - When a verified Google account matches `TEST_ADMIN_EMAIL`, `syncUserOnSignIn` grants `hospital_admin` role and sets custom claims `{ role: 'hospital_admin', authorized: true }`.
- **Session Revocation**: `hospital_admin` can revoke all active staff refresh tokens via `revokeAllStaffSessions` in **Settings -> Integrations & Security**.

## Role-Based Access Control (RBAC)

SmartCare OS defines 6 roles in `frontend/src/lib/rbac.ts` and `functions/src/index.ts`:

| Role | Modules Accessible | Key Permissions |
|---|---|---|
| `hospital_admin` | All (`/`, `/beds`, `/cleaning`, `/housekeeping`, `/resources`, `/staff`, `/settings`) | Full operational, staff, role, and system settings control |
| `operations_manager` | `/`, `/beds`, `/cleaning`, `/resources`, `/staff` | Manage beds, admissions, cleaning, resources, staff |
| `doctor` | `/`, `/beds`, `/resources` | View dashboard/resources, admit/discharge patients |
| `housekeeping_supervisor` | `/`, `/beds`, `/cleaning`, `/housekeeping`, `/staff` | Assign cleaning tasks, verify/reject cleaning, view staff |
| `housekeeping_staff` | `/housekeeping` (default route) | Execute assigned cleaning checklists on mobile view |
| `resource_manager` | `/`, `/resources` | Manage equipment inventory, allocations, maintenance, RFID |

## Defense Layers
1. **Frontend Route Guards (`App.tsx`)**: `ProtectedRoute` checks authentication, authorization, and `canAccessModule(role, module)`.
2. **Cloud Functions (`assertRole`)**: Validates `users/{uid}` exists, `active === true`, `authorized === true`, and `role` is in the endpoint's `allowedRoles`.
3. **Firestore Security Rules (`firestore.rules`)**: Enforces authentication, custom claims (`request.auth.token.role`, `request.auth.token.authorized`), and collection-level read/write permissions across all 24 collections.
4. **Cloud Storage Rules (`storage.rules`)**:
   - `staff_avatars/{userId}/{fileName}`: Authenticated read; owner or `hospital_admin`/`operations_manager` write (< 5 MB image).
   - `hospital_documents/{docId}/{fileName}`: Authenticated read; `hospital_admin`/`operations_manager` write (< 10 MB PDF/image).
   - `operational_attachments/{entityId}/{fileName}`: Authenticated read; admin/ops/resource/housekeeping supervisor write (< 10 MB PDF/image).
   - Default deny on all other paths.
