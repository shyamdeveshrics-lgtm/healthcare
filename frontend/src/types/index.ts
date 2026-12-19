export type UserRole =
  | 'hospital_admin'
  | 'operations_manager'
  | 'doctor'
  | 'housekeeping_supervisor'
  | 'housekeeping_staff'
  | 'resource_manager';

export type BedStatus =
  | 'Available'
  | 'Occupied'
  | 'Reserved'
  | 'Under Cleaning'
  | 'Pending Verification'
  | 'Maintenance';

export type BedType = 'Negative Pressure' | 'ICU Telemetry' | 'Standard' | 'Isolation';

export type CleaningStatus =
  | 'Pending'
  | 'Assigned'
  | 'In Progress'
  | 'Completed'
  | 'Awaiting Verification'
  | 'Verified'
  | 'Rejected';

export type CleaningPriority = 'Urgent' | 'High' | 'Standard';

export type EquipmentStatus = 'Available' | 'In Use' | 'Maintenance' | 'Out of Service';

export type StaffShiftStatus = 'On Duty' | 'Off Shift' | 'On Leave';

export type DoctorAvailabilityStatus = 'On Floor' | 'In Surgery' | 'On Call' | 'Off Duty';

export interface BaseAuditFields {
  id: string;
  createdAt?: unknown;
  updatedAt?: unknown;
  createdBy?: string;
  updatedBy?: string;
}

export interface UserProfile extends BaseAuditFields {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  role: UserRole;
  department?: string;
  active: boolean;
  authorized: boolean;
  lastLoginAt?: unknown;
  staffId?: string;
}

export interface Department extends BaseAuditFields {
  name: string;
  code: string;
  campus: string;
  headOfDepartment?: string;
  status: 'Active' | 'Inactive';
}

export interface Ward extends BaseAuditFields {
  name: string;
  department: string;
  floor: number;
  tower: string;
  capacity: number;
  status: 'Active' | 'Inactive';
}

export interface Bed extends BaseAuditFields {
  bedCode: string;
  wardId: string;
  wardName: string;
  department: string;
  floor: number;
  bedType: BedType;
  status: BedStatus;
  assignedPatientId?: string | null;
  assignedPatientName?: string | null;
  admissionId?: string | null;
  lastCleanedAt?: unknown;
  availableSince?: unknown;
  emergencyPriority?: boolean;
  notes?: string;
}

export interface Patient extends BaseAuditFields {
  mrn: string;
  fullName: string;
  age: number;
  gender: 'M' | 'F' | 'Other';
  acuity: 'Critical' | 'High' | 'Moderate' | 'Low';
  diagnosisSummary: string;
  status: 'Admitted' | 'Discharged' | 'Pending Admission';
}

export interface Admission extends BaseAuditFields {
  patientId: string;
  patientName: string;
  bedId: string;
  bedCode: string;
  department: string;
  wardName: string;
  attendingDoctorId?: string;
  attendingDoctorName?: string;
  priority: 'Emergency' | 'Urgent' | 'Elective';
  status: 'Active' | 'Transferred' | 'Discharged';
  admittedAt?: unknown;
  dischargedAt?: unknown;
}

export interface BedTransfer extends BaseAuditFields {
  admissionId: string;
  patientId: string;
  patientName: string;
  fromBedId: string;
  fromBedCode: string;
  toBedId: string;
  toBedCode: string;
  reason: string;
  status: 'Completed';
}

export interface CleaningChecklistItem {
  id: string;
  label: string;
  completed: boolean;
}

export interface CleaningRequest extends BaseAuditFields {
  taskCode: string;
  bedId: string;
  bedCode: string;
  wardName: string;
  department: string;
  floor: number;
  protocol: string;
  priority: CleaningPriority;
  status: CleaningStatus;
  assignedTo?: string | null;
  assignedToName?: string | null;
  startedAt?: unknown;
  completedAt?: unknown;
  verifiedAt?: unknown;
  verifiedBy?: string | null;
  rejectionReason?: string | null;
  estimatedMinutes: number;
  actualMinutes?: number | null;
  checklist: CleaningChecklistItem[];
}

export interface StaffMember extends BaseAuditFields {
  employeeCode: string;
  fullName: string;
  email: string;
  department: string;
  designation: string;
  role: UserRole;
  phone: string;
  shiftLabel: string;
  shiftStatus: StaffShiftStatus;
  employmentStatus: 'Full-time' | 'Per Diem' | 'Contract';
  activeTasksCount: number;
  completedTasksCount: number;
  active: boolean;
}

export interface Doctor extends BaseAuditFields {
  doctorCode: string;
  fullName: string;
  specialty: string;
  department: string;
  assignedWard: string;
  shiftHours: string;
  availabilityStatus: DoctorAvailabilityStatus;
  onDuty: boolean;
}

export interface Equipment extends BaseAuditFields {
  assetCode: string;
  name: string;
  category: string;
  department: string;
  currentLocation: string;
  status: EquipmentStatus;
  assignedTo?: string | null;
  maintenanceCondition: string;
  lastMaintenanceDate: string;
  nextMaintenanceDate: string;
  rfidTagId?: string;
}

export interface EquipmentAllocation extends BaseAuditFields {
  equipmentId: string;
  assetCode: string;
  equipmentName: string;
  allocatedTo: string;
  department: string;
  location: string;
  status: 'Active' | 'Returned';
  isSimulatedRfid?: boolean;
}

export interface EquipmentMaintenance extends BaseAuditFields {
  equipmentId: string;
  assetCode: string;
  issueSummary: string;
  severity: 'Low' | 'Medium' | 'Critical';
  status: 'Open' | 'In Progress' | 'Resolved';
  reportedByName: string;
}

export interface AppNotification extends BaseAuditFields {
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'error' | 'success';
  category: 'bed' | 'cleaning' | 'equipment' | 'staff' | 'emergency';
  targetRoles: UserRole[];
  readBy: string[];
  linkPath?: string;
}

export interface AuditLog extends BaseAuditFields {
  module: string;
  action: string;
  entityId: string;
  summary: string;
  actorUid: string;
  actorEmail: string;
  actorRole: UserRole;
}

export interface HospitalSettings {
  id: string;
  hospitalName: string;
  facilityCode: string;
  campusOptions: string[];
  timezone: string;
  timeFormat: '24h' | '12h';
  autoRefreshLiveTables: boolean;
  targetCleaningTurnaroundMinutes: number;
  overdueGraceMinutes: number;
  icuCapacityWarningPercent: number;
  verificationPolicy: 'isolation_icu' | 'all_beds';
  emergencyPriorityEnabled: boolean;
  notifyEmergencyBedRequests: boolean;
  notifyAwaitingVerification: boolean;
  notifyPredictiveDigest: boolean;
  defaultChecklistItems: string[];
  updatedAt?: unknown;
  updatedBy?: string;
}
