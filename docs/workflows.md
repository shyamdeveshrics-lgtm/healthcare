# SmartCare OS — Operational & Clinical Workflows

## 1. Bed Allocation & Patient Admission
1. **Initiation**: A `doctor`, `operations_manager`, or `hospital_admin` selects an `Available` or `Reserved` bed in **Bed Management** (`/beds`) and submits the Admit/Allocate form (`patientName`, `mrn`, `age`, `gender`, `acuity`, `diagnosisSummary`, `priority`).
2. **Atomic Transaction (`allocateBedTransaction`)**:
   - Verifies the bed exists and is `Available` or `Reserved` with no active `admissionId`.
   - Creates a new `patients` document (`status: 'Admitted'`) and `admissions` document (`status: 'Active'`).
   - Updates `beds/{bedId}` to `status: 'Occupied'`, linking `assignedPatientId`, `assignedPatientName`, and `admissionId`.
3. **Audit & Alerts**:
   - Writes an `audit_logs` entry (`module: 'beds'`, `action: 'allocate_bed'`).
   - If `priority === 'Emergency'`, creates a high-severity `notifications` document targeting `hospital_admin`, `operations_manager`, and `doctor`.

## 2. Patient Discharge & Automatic Cleaning Turnaround
1. **Initiation**: Authorized clinical/ops staff trigger **Discharge Patient** on an `Occupied` bed.
2. **Atomic Transaction (`dischargePatientTransaction`)**:
   - Marks the active `admissions` record as `Discharged` (`dischargedAt` timestamp) and updates the `patients` record to `Discharged`.
   - Creates an immutable record in `discharges`.
   - Transitions `beds/{bedId}` to `status: 'Under Cleaning'` and clears `assignedPatientId`, `assignedPatientName`, and `admissionId`.
   - Automatically generates a `cleaning_requests` document (`status: 'Pending'`) with a 5-step sanitization checklist and protocol (`Terminal Clean (Contact Isolation)` for ICU/Negative Pressure beds, or `Standard Discharge Clean`).
3. **Notification**: Notifies `hospital_admin`, `operations_manager`, and `housekeeping_supervisor` that a new cleaning task is awaiting assignment.

## 3. Housekeeping Execution & Mobile Checklist (`/housekeeping`)
1. **Assignment**: A `housekeeping_supervisor` assigns a `Pending` cleaning request to a `housekeeping_staff` member (`status: 'Assigned'`).
2. **Execution**: On the mobile-first `/housekeeping` interface, the assigned staff member taps **Start Cleaning** (`status: 'In Progress'`), completes each of the 5 sanitization checklist steps, and taps **Submit for Verification** (`status: 'Awaiting Verification'`, bed status `Pending Verification`).

## 4. Supervisor Verification (`verifyCleaningTransaction`)
- **Approve**:
  - `cleaning_requests/{id}` -> `status: 'Verified'`, `verifiedAt`, `verifiedBy`.
  - `beds/{bedId}` -> `status: 'Available'`, `lastCleanedAt`, `availableSince`.
  - Creates a `cleaning_verifications` record (`outcome: 'Verified'`) and notifies clinical/ops roles that the bed is ready for admission.
- **Reject**:
  - `cleaning_requests/{id}` -> `status: 'Rejected'` with `rejectionReason`.
  - `beds/{bedId}` remains `Under Cleaning` until re-cleaned and re-verified.

## 5. Equipment & Simulated RFID Tracking (`/resources`)
- `resource_manager`, `operations_manager`, and `hospital_admin` can allocate/return equipment, log maintenance faults (`equipment_maintenance`), toggle doctor availability, and trigger a clearly labeled **Simulated RFID Event** to test real-time location telemetry updates.

## 6. Authentication & Onboarding Flow
1. User clicks **Sign in with Google** on `/login`.
2. Firebase Auth returns a Google OAuth token; frontend calls `syncUserOnSignIn`.
3. Server checks:
   - Does `email` match `process.env.TEST_ADMIN_EMAIL` (with `email_verified === true`)? If yes -> `hospital_admin`.
   - Otherwise, does `users/{uid}` exist with `authorized: true && active: true`, or is `email` pre-registered in `staff` (`active !== false`)?
   - If unauthorized -> logs `login_denied` in `audit_logs` and redirects user to `/unauthorized`.
   - If authorized -> sets Firebase Auth Custom Claims (`role`, `authorized: true`), updates `users/{uid}`, and logs `login_success`.
