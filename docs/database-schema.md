# SmartCare OS — Firestore Database Schema

SmartCare OS uses **Cloud Firestore** as its real-time operational database. All domain documents inherit standard audit fields (`id`, `createdAt`, `updatedAt`, `createdBy`, `updatedBy`).

## Collections Overview (24 Collections)

| # | Collection | Purpose | Primary Writers |
|---|---|---|---|
| 1 | `users` | Authorized user profiles, roles, and login state | Cloud Functions (`syncUserOnSignIn`, `assignUserRole`) |
| 2 | `roles` | Role metadata and role definitions | `hospital_admin` |
| 3 | `permissions` | Fine-grained permission definitions mapped to roles | `hospital_admin` |
| 4 | `departments` | Clinical & operational departments per campus | `hospital_admin`, `operations_manager` |
| 5 | `wards` | Ward definitions, floors, towers, and bed capacity | `hospital_admin`, `operations_manager` |
| 6 | `beds` | Live bed inventory, status, and active admission link | Cloud Functions, `hospital_admin`, `operations_manager` |
| 7 | `patients` | Admitted/discharged patient demographics and acuity | Cloud Functions (`allocateBedTransaction`), `doctor` |
| 8 | `admissions` | Active, transferred, and discharged admission records | Cloud Functions, `doctor`, `operations_manager` |
| 9 | `discharges` | Immutable discharge log created on patient discharge | Cloud Functions (`dischargePatientTransaction`) |
| 10 | `bed_transfers` | Audit trail of inter-bed patient transfers | `hospital_admin`, `operations_manager`, `doctor` |
| 11 | `cleaning_requests` | Bed turnaround & isolation cleaning queue | Cloud Functions, Supervisors, Housekeeping Staff |
| 12 | `cleaning_assignments` | Housekeeping staff assignment records per cleaning request | `housekeeping_supervisor`, `operations_manager` |
| 13 | `cleaning_checklists` | Standardized 5-step sanitization checklists | `housekeeping_supervisor`, `housekeeping_staff` |
| 14 | `cleaning_verifications` | Supervisor approval/rejection records for completed cleans | Cloud Functions (`verifyCleaningTransaction`) |
| 15 | `staff` | Staff directory, designations, roles, and task counts | `hospital_admin`, `operations_manager` |
| 16 | `staff_shifts` | Shift rosters and duty assignments | `hospital_admin`, `operations_manager`, `housekeeping_supervisor` |
| 17 | `doctors` | Physician directory and specialty metadata | `hospital_admin`, `operations_manager` |
| 18 | `doctor_availability` | Live on-duty/on-call/in-surgery physician availability | `hospital_admin`, `operations_manager`, `doctor` |
| 19 | `equipment` | Medical asset inventory, status, and RFID tag mapping | `hospital_admin`, `operations_manager`, `resource_manager` |
| 20 | `equipment_allocations` | Active and returned equipment checkouts & simulated RFID events | `hospital_admin`, `operations_manager`, `resource_manager` |
| 21 | `equipment_maintenance` | Fault reports and maintenance work orders | `hospital_admin`, `operations_manager`, `resource_manager` |
| 22 | `notifications` | Role-targeted operational alerts and emergency notices | Cloud Functions, authorized staff |
| 23 | `audit_logs` | Immutable security and operational audit trail | Cloud Functions / authenticated services |
| 24 | `hospital_settings` | Facility-wide configuration, SLAs, and alert toggles | `hospital_admin` |

---

## Core Document Schemas

### `users/{uid}`
- `uid: string` — Firebase Auth UID
- `email: string` — Lowercase Google email
- `displayName: string`
- `photoURL?: string`
- `role: 'hospital_admin' | 'operations_manager' | 'doctor' | 'housekeeping_supervisor' | 'housekeeping_staff' | 'resource_manager'`
- `department?: string`
- `active: boolean`
- `authorized: boolean`
- `staffId?: string`
- `lastLoginAt?: Timestamp`

### `beds/{bedId}`
- `bedCode: string` (e.g., `ICU-101`)
- `wardId: string`, `wardName: string`, `department: string`, `floor: number`
- `bedType: 'Negative Pressure' | 'ICU Telemetry' | 'Standard' | 'Isolation'`
- `status: 'Available' | 'Occupied' | 'Reserved' | 'Under Cleaning' | 'Pending Verification' | 'Maintenance'`
- `assignedPatientId?: string | null`
- `assignedPatientName?: string | null`
- `admissionId?: string | null`
- `lastCleanedAt?: Timestamp`
- `availableSince?: Timestamp`
- `emergencyPriority?: boolean`

### `cleaning_requests/{requestId}`
- `taskCode: string` (e.g., `CLN-104`)
- `bedId: string`, `bedCode: string`, `wardName: string`, `department: string`, `floor: number`
- `protocol: string` (e.g., `Terminal Clean (Contact Isolation)` | `Standard Discharge Clean`)
- `priority: 'Urgent' | 'High' | 'Standard'`
- `status: 'Pending' | 'Assigned' | 'In Progress' | 'Completed' | 'Awaiting Verification' | 'Verified' | 'Rejected'`
- `assignedTo?: string | null`, `assignedToName?: string | null`
- `estimatedMinutes: number`, `actualMinutes?: number | null`
- `checklist: Array<{ id: string; label: string; completed: boolean }>`
- `rejectionReason?: string | null`

### `equipment/{equipmentId}`
- `assetCode: string`, `name: string`, `category: string`, `department: string`
- `currentLocation: string`
- `status: 'Available' | 'In Use' | 'Maintenance' | 'Out of Service'`
- `assignedTo?: string | null`
- `maintenanceCondition: string`
- `lastMaintenanceDate: string`, `nextMaintenanceDate: string`
- `rfidTagId?: string`

---

## Composite Indexes (`firestore.indexes.json`)

- `beds`: `(department ASC, status ASC)` and `(wardId ASC, status ASC)`
- `cleaning_requests`: `(status ASC, priority DESC, createdAt DESC)` and `(assignedTo ASC, status ASC)`
- `equipment`: `(department ASC, status ASC)`
- `notifications`: `(targetRoles CONTAINS, createdAt DESC)`
- `audit_logs`: `(module ASC, createdAt DESC)`
