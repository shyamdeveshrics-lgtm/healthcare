import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import { db } from '@/firebase/config';
import type {
  Admission,
  AppNotification,
  Bed,
  CleaningRequest,
  Department,
  Doctor,
  Equipment,
  HospitalSettings,
  Patient,
  StaffMember,
  Ward,
} from '@/types';

export const SEED_HOSPITAL_SETTINGS: Omit<HospitalSettings, 'updatedAt'> = {
  id: 'default',
  hospitalName: 'St. Jude Metro General',
  facilityCode: 'SJMG-01',
  campusOptions: [
    'St. Jude Metro General — Main',
    'Northside Trauma Center',
    'Westview Specialty Wing',
  ],
  timezone: 'America/New_York',
  timeFormat: '24h',
  autoRefreshLiveTables: true,
  targetCleaningTurnaroundMinutes: 30,
  overdueGraceMinutes: 10,
  icuCapacityWarningPercent: 85,
  verificationPolicy: 'isolation_icu',
  emergencyPriorityEnabled: true,
  notifyEmergencyBedRequests: true,
  notifyAwaitingVerification: true,
  notifyPredictiveDigest: false,
  defaultChecklistItems: [
    'Strip & bag soiled linens (biohazard protocol)',
    'Disinfect bed rails, headboard & IV poles (EPA-registered virucide)',
    'Sanitize telemetry monitors, call button & tray table',
    'Mop floor with hospital-grade disinfectant & verify dry',
    'Restock PPE, hand sanitizer & verify negative-pressure seal',
  ],
  updatedBy: 'system-seed',
};

export const SEED_DEPARTMENTS: Department[] = [
  { id: 'dept-icu', name: 'Intensive Care Unit', code: 'ICU', campus: 'St. Jude Metro General — Main', headOfDepartment: 'Dr. Marcus Chen', status: 'Active' },
  { id: 'dept-ed', name: 'Emergency Department', code: 'ED', campus: 'St. Jude Metro General — Main', headOfDepartment: 'Dr. Sarah Jenkins', status: 'Active' },
  { id: 'dept-cardio', name: 'Cardiology', code: 'CARD', campus: 'St. Jude Metro General — Main', headOfDepartment: 'Dr. Elena Vance', status: 'Active' },
  { id: 'dept-neuro', name: 'Neurology', code: 'NEUR', campus: 'Northside Trauma Center', headOfDepartment: 'Dr. Aris Thorne', status: 'Active' },
  { id: 'dept-ortho', name: 'Orthopedics & Surgery', code: 'ORTH', campus: 'Westview Specialty Wing', headOfDepartment: 'Dr. Priya Patel', status: 'Active' },
];

export const SEED_WARDS: Ward[] = [
  { id: 'ward-icu-a', name: 'ICU Wing A', department: 'Intensive Care Unit', floor: 4, tower: 'North Tower', capacity: 6, status: 'Active' },
  { id: 'ward-ed-trauma', name: 'ED Trauma Bay', department: 'Emergency Department', floor: 1, tower: 'Main Pavilion', capacity: 6, status: 'Active' },
  { id: 'ward-cardio-3b', name: 'Cardiology 3B', department: 'Cardiology', floor: 3, tower: 'East Wing', capacity: 6, status: 'Active' },
  { id: 'ward-neuro-5a', name: 'Neuro Telemetry 5A', department: 'Neurology', floor: 5, tower: 'North Tower', capacity: 4, status: 'Active' },
  { id: 'ward-ortho-2c', name: 'Ortho Recovery 2C', department: 'Orthopedics & Surgery', floor: 2, tower: 'West Wing', capacity: 4, status: 'Active' },
];

export const SEED_PATIENTS: Patient[] = [
  { id: 'pat-1001', mrn: 'MRN-88412', fullName: 'Arthur Pendelton', age: 68, gender: 'M', acuity: 'Critical', diagnosisSummary: 'Acute Respiratory Distress Syndrome', status: 'Admitted' },
  { id: 'pat-1002', mrn: 'MRN-88419', fullName: 'Beatrice Holloway', age: 54, gender: 'F', acuity: 'High', diagnosisSummary: 'NSTEMI / Post-PCI Monitoring', status: 'Admitted' },
  { id: 'pat-1003', mrn: 'MRN-88425', fullName: 'Carlos Mendez', age: 41, gender: 'M', acuity: 'Critical', diagnosisSummary: 'Multi-trauma MVC Stabilization', status: 'Admitted' },
  { id: 'pat-1004', mrn: 'MRN-88431', fullName: 'Diana Rosslyn', age: 72, gender: 'F', acuity: 'Moderate', diagnosisSummary: 'Atrial Fibrillation w/ RVR', status: 'Admitted' },
  { id: 'pat-1005', mrn: 'MRN-88440', fullName: 'Edward Vance', age: 61, gender: 'M', acuity: 'High', diagnosisSummary: 'Ischemic Stroke — Thrombolysis Follow-up', status: 'Admitted' },
  { id: 'pat-1006', mrn: 'MRN-88448', fullName: 'Fiona Gallagher', age: 36, gender: 'F', acuity: 'Low', diagnosisSummary: 'Post-Op ACL Reconstruction', status: 'Admitted' },
  { id: 'pat-1007', mrn: 'MRN-88455', fullName: 'George Kowalski', age: 79, gender: 'M', acuity: 'High', diagnosisSummary: 'Sepsis — Pulmonary Source', status: 'Admitted' },
  { id: 'pat-1008', mrn: 'MRN-88462', fullName: 'Hannah Abbott', age: 29, gender: 'F', acuity: 'Moderate', diagnosisSummary: 'Suspected Bacterial Meningitis (Pending)', status: 'Pending Admission' },
];

export const SEED_BEDS: Bed[] = [
  { id: 'bed-icu-401', bedCode: 'ICU-401', wardId: 'ward-icu-a', wardName: 'ICU Wing A', department: 'Intensive Care Unit', floor: 4, bedType: 'Negative Pressure', status: 'Occupied', assignedPatientId: 'pat-1001', assignedPatientName: 'Arthur Pendelton', admissionId: 'adm-2001', emergencyPriority: true },
  { id: 'bed-icu-402', bedCode: 'ICU-402', wardId: 'ward-icu-a', wardName: 'ICU Wing A', department: 'Intensive Care Unit', floor: 4, bedType: 'ICU Telemetry', status: 'Occupied', assignedPatientId: 'pat-1007', assignedPatientName: 'George Kowalski', admissionId: 'adm-2007' },
  { id: 'bed-icu-403', bedCode: 'ICU-403', wardId: 'ward-icu-a', wardName: 'ICU Wing A', department: 'Intensive Care Unit', floor: 4, bedType: 'Negative Pressure', status: 'Available', assignedPatientId: null, assignedPatientName: null, admissionId: null, emergencyPriority: true },
  { id: 'bed-icu-404', bedCode: 'ICU-404', wardId: 'ward-icu-a', wardName: 'ICU Wing A', department: 'Intensive Care Unit', floor: 4, bedType: 'ICU Telemetry', status: 'Under Cleaning', assignedPatientId: null, assignedPatientName: null, admissionId: null },
  { id: 'bed-ed-101', bedCode: 'ED-101', wardId: 'ward-ed-trauma', wardName: 'ED Trauma Bay', department: 'Emergency Department', floor: 1, bedType: 'ICU Telemetry', status: 'Occupied', assignedPatientId: 'pat-1003', assignedPatientName: 'Carlos Mendez', admissionId: 'adm-2003', emergencyPriority: true },
  { id: 'bed-ed-102', bedCode: 'ED-102', wardId: 'ward-ed-trauma', wardName: 'ED Trauma Bay', department: 'Emergency Department', floor: 1, bedType: 'Negative Pressure', status: 'Pending Verification', assignedPatientId: null, assignedPatientName: null, admissionId: null },
  { id: 'bed-ed-103', bedCode: 'ED-103', wardId: 'ward-ed-trauma', wardName: 'ED Trauma Bay', department: 'Emergency Department', floor: 1, bedType: 'Standard', status: 'Available', assignedPatientId: null, assignedPatientName: null, admissionId: null },
  { id: 'bed-ed-104', bedCode: 'ED-104', wardId: 'ward-ed-trauma', wardName: 'ED Trauma Bay', department: 'Emergency Department', floor: 1, bedType: 'Isolation', status: 'Reserved', assignedPatientId: 'pat-1008', assignedPatientName: 'Hannah Abbott', admissionId: null },
  { id: 'bed-card-301', bedCode: 'CARD-301', wardId: 'ward-cardio-3b', wardName: 'Cardiology 3B', department: 'Cardiology', floor: 3, bedType: 'ICU Telemetry', status: 'Occupied', assignedPatientId: 'pat-1002', assignedPatientName: 'Beatrice Holloway', admissionId: 'adm-2002' },
  { id: 'bed-card-302', bedCode: 'CARD-302', wardId: 'ward-cardio-3b', wardName: 'Cardiology 3B', department: 'Cardiology', floor: 3, bedType: 'Standard', status: 'Occupied', assignedPatientId: 'pat-1004', assignedPatientName: 'Diana Rosslyn', admissionId: 'adm-2004' },
  { id: 'bed-card-303', bedCode: 'CARD-303', wardId: 'ward-cardio-3b', wardName: 'Cardiology 3B', department: 'Cardiology', floor: 3, bedType: 'Standard', status: 'Available', assignedPatientId: null, assignedPatientName: null, admissionId: null },
  { id: 'bed-card-304', bedCode: 'CARD-304', wardId: 'ward-cardio-3b', wardName: 'Cardiology 3B', department: 'Cardiology', floor: 3, bedType: 'Standard', status: 'Under Cleaning', assignedPatientId: null, assignedPatientName: null, admissionId: null },
  { id: 'bed-neur-501', bedCode: 'NEUR-501', wardId: 'ward-neuro-5a', wardName: 'Neuro Telemetry 5A', department: 'Neurology', floor: 5, bedType: 'ICU Telemetry', status: 'Occupied', assignedPatientId: 'pat-1005', assignedPatientName: 'Edward Vance', admissionId: 'adm-2005' },
  { id: 'bed-neur-502', bedCode: 'NEUR-502', wardId: 'ward-neuro-5a', wardName: 'Neuro Telemetry 5A', department: 'Neurology', floor: 5, bedType: 'Standard', status: 'Available', assignedPatientId: null, assignedPatientName: null, admissionId: null },
  { id: 'bed-orth-201', bedCode: 'ORTH-201', wardId: 'ward-ortho-2c', wardName: 'Ortho Recovery 2C', department: 'Orthopedics & Surgery', floor: 2, bedType: 'Standard', status: 'Occupied', assignedPatientId: 'pat-1006', assignedPatientName: 'Fiona Gallagher', admissionId: 'adm-2006' },
  { id: 'bed-orth-202', bedCode: 'ORTH-202', wardId: 'ward-ortho-2c', wardName: 'Ortho Recovery 2C', department: 'Orthopedics & Surgery', floor: 2, bedType: 'Standard', status: 'Maintenance', assignedPatientId: null, assignedPatientName: null, admissionId: null, notes: 'Bed frame actuator calibration scheduled' },
];

export const SEED_ADMISSIONS: Admission[] = [
  { id: 'adm-2001', patientId: 'pat-1001', patientName: 'Arthur Pendelton', bedId: 'bed-icu-401', bedCode: 'ICU-401', department: 'Intensive Care Unit', wardName: 'ICU Wing A', attendingDoctorId: 'doc-01', attendingDoctorName: 'Dr. Marcus Chen', priority: 'Emergency', status: 'Active' },
  { id: 'adm-2002', patientId: 'pat-1002', patientName: 'Beatrice Holloway', bedId: 'bed-card-301', bedCode: 'CARD-301', department: 'Cardiology', wardName: 'Cardiology 3B', attendingDoctorId: 'doc-03', attendingDoctorName: 'Dr. Elena Vance', priority: 'Urgent', status: 'Active' },
  { id: 'adm-2003', patientId: 'pat-1003', patientName: 'Carlos Mendez', bedId: 'bed-ed-101', bedCode: 'ED-101', department: 'Emergency Department', wardName: 'ED Trauma Bay', attendingDoctorId: 'doc-02', attendingDoctorName: 'Dr. Sarah Jenkins', priority: 'Emergency', status: 'Active' },
  { id: 'adm-2004', patientId: 'pat-1004', patientName: 'Diana Rosslyn', bedId: 'bed-card-302', bedCode: 'CARD-302', department: 'Cardiology', wardName: 'Cardiology 3B', attendingDoctorId: 'doc-03', attendingDoctorName: 'Dr. Elena Vance', priority: 'Elective', status: 'Active' },
  { id: 'adm-2005', patientId: 'pat-1005', patientName: 'Edward Vance', bedId: 'bed-neur-501', bedCode: 'NEUR-501', department: 'Neurology', wardName: 'Neuro Telemetry 5A', attendingDoctorId: 'doc-04', attendingDoctorName: 'Dr. Aris Thorne', priority: 'Urgent', status: 'Active' },
  { id: 'adm-2006', patientId: 'pat-1006', patientName: 'Fiona Gallagher', bedId: 'bed-orth-201', bedCode: 'ORTH-201', department: 'Orthopedics & Surgery', wardName: 'Ortho Recovery 2C', attendingDoctorId: 'doc-05', attendingDoctorName: 'Dr. Priya Patel', priority: 'Elective', status: 'Active' },
  { id: 'adm-2007', patientId: 'pat-1007', patientName: 'George Kowalski', bedId: 'bed-icu-402', bedCode: 'ICU-402', department: 'Intensive Care Unit', wardName: 'ICU Wing A', attendingDoctorId: 'doc-01', attendingDoctorName: 'Dr. Marcus Chen', priority: 'Emergency', status: 'Active' },
];

const DEFAULT_CHECKLIST = SEED_HOSPITAL_SETTINGS.defaultChecklistItems.map((label, idx) => ({
  id: `chk-${idx + 1}`,
  label,
  completed: false,
}));

export const SEED_CLEANING_REQUESTS: CleaningRequest[] = [
  {
    id: 'cln-3001',
    taskCode: 'CLN-3001',
    bedId: 'bed-ed-102',
    bedCode: 'ED-102',
    wardName: 'ED Trauma Bay',
    department: 'Emergency Department',
    floor: 1,
    protocol: 'Terminal Isolation & Negative Pressure Sanitization',
    priority: 'Urgent',
    status: 'Awaiting Verification',
    assignedTo: 'stf-hk-01',
    assignedToName: 'Mateo Silva',
    estimatedMinutes: 35,
    actualMinutes: 28,
    checklist: DEFAULT_CHECKLIST.map((c) => ({ ...c, completed: true })),
  },
  {
    id: 'cln-3002',
    taskCode: 'CLN-3002',
    bedId: 'bed-icu-404',
    bedCode: 'ICU-404',
    wardName: 'ICU Wing A',
    department: 'Intensive Care Unit',
    floor: 4,
    protocol: 'ICU Telemetry Terminal Clean',
    priority: 'High',
    status: 'In Progress',
    assignedTo: 'stf-hk-02',
    assignedToName: 'Nadia Okafor',
    estimatedMinutes: 30,
    checklist: DEFAULT_CHECKLIST.map((c, idx) => ({ ...c, completed: idx < 3 })),
  },
  {
    id: 'cln-3003',
    taskCode: 'CLN-3003',
    bedId: 'bed-card-304',
    bedCode: 'CARD-304',
    wardName: 'Cardiology 3B',
    department: 'Cardiology',
    floor: 3,
    protocol: 'Standard Discharge Turnaround',
    priority: 'Standard',
    status: 'Pending',
    assignedTo: null,
    assignedToName: null,
    estimatedMinutes: 25,
    checklist: DEFAULT_CHECKLIST,
  },
];

export const SEED_STAFF: StaffMember[] = [
  { id: 'stf-adm-00', employeeCode: 'EMP-1000', fullName: 'Shyam Devesh', email: 'shyamdeveshrics@gmail.com', department: 'Administration', designation: 'Hospital Administrator', role: 'hospital_admin', phone: '+1 (555) 201-4400', shiftLabel: 'Day (07:00–19:00)', shiftStatus: 'On Duty', employmentStatus: 'Full-time', activeTasksCount: 0, completedTasksCount: 0, active: true },
  { id: 'stf-adm-01', employeeCode: 'EMP-1001', fullName: 'Dr. Elena Vance', email: 'elena.vance@smartcare.org', department: 'Administration', designation: 'Chief Operations Officer', role: 'operations_manager', phone: '+1 (555) 201-4401', shiftLabel: 'Day (07:00–19:00)', shiftStatus: 'On Duty', employmentStatus: 'Full-time', activeTasksCount: 0, completedTasksCount: 14, active: true },
  { id: 'stf-sup-01', employeeCode: 'EMP-2014', fullName: 'Clara Morales', email: 'clara.morales@smartcare.org', department: 'Environmental Services', designation: 'Housekeeping Supervisor', role: 'housekeeping_supervisor', phone: '+1 (555) 201-4412', shiftLabel: 'Day (07:00–19:00)', shiftStatus: 'On Duty', employmentStatus: 'Full-time', activeTasksCount: 2, completedTasksCount: 41, active: true },
  { id: 'stf-hk-01', employeeCode: 'EMP-3021', fullName: 'Mateo Silva', email: 'mateo.silva@smartcare.org', department: 'Environmental Services', designation: 'Lead EVS Technician', role: 'housekeeping_staff', phone: '+1 (555) 201-4421', shiftLabel: 'Day (07:00–15:30)', shiftStatus: 'On Duty', employmentStatus: 'Full-time', activeTasksCount: 1, completedTasksCount: 28, active: true },
  { id: 'stf-hk-02', employeeCode: 'EMP-3022', fullName: 'Nadia Okafor', email: 'nadia.okafor@smartcare.org', department: 'Environmental Services', designation: 'EVS Isolation Specialist', role: 'housekeeping_staff', phone: '+1 (555) 201-4422', shiftLabel: 'Day (07:00–15:30)', shiftStatus: 'On Duty', employmentStatus: 'Full-time', activeTasksCount: 1, completedTasksCount: 33, active: true },
  { id: 'stf-res-01', employeeCode: 'EMP-4010', fullName: 'Liam Gallagher', email: 'liam.gallagher@smartcare.org', department: 'Biomedical Engineering', designation: 'Clinical Resource Manager', role: 'resource_manager', phone: '+1 (555) 201-4450', shiftLabel: 'Day (08:00–16:30)', shiftStatus: 'On Duty', employmentStatus: 'Full-time', activeTasksCount: 3, completedTasksCount: 19, active: true },
];

export const SEED_DOCTORS: Doctor[] = [
  { id: 'doc-01', doctorCode: 'MD-101', fullName: 'Dr. Marcus Chen', specialty: 'Critical Care Pulmonology', department: 'Intensive Care Unit', assignedWard: 'ICU Wing A', shiftHours: '07:00–19:00', availabilityStatus: 'On Floor', onDuty: true },
  { id: 'doc-02', doctorCode: 'MD-102', fullName: 'Dr. Sarah Jenkins', specialty: 'Emergency & Trauma Medicine', department: 'Emergency Department', assignedWard: 'ED Trauma Bay', shiftHours: '07:00–19:00', availabilityStatus: 'On Floor', onDuty: true },
  { id: 'doc-03', doctorCode: 'MD-103', fullName: 'Dr. Elena Vance', specialty: 'Interventional Cardiology', department: 'Cardiology', assignedWard: 'Cardiology 3B', shiftHours: '08:00–18:00', availabilityStatus: 'On Call', onDuty: true },
  { id: 'doc-04', doctorCode: 'MD-104', fullName: 'Dr. Aris Thorne', specialty: 'Neurocritical Care', department: 'Neurology', assignedWard: 'Neuro Telemetry 5A', shiftHours: '07:00–19:00', availabilityStatus: 'On Floor', onDuty: true },
  { id: 'doc-05', doctorCode: 'MD-105', fullName: 'Dr. Priya Patel', specialty: 'Orthopedic Surgery', department: 'Orthopedics & Surgery', assignedWard: 'Ortho Recovery 2C', shiftHours: '06:00–16:00', availabilityStatus: 'In Surgery', onDuty: true },
];

export const SEED_EQUIPMENT: Equipment[] = [
  { id: 'eq-501', assetCode: 'VENT-401', name: 'Puritan Bennett 980 Ventilator', category: 'Respiratory', department: 'Intensive Care Unit', currentLocation: 'ICU-401', status: 'In Use', assignedTo: 'Arthur Pendelton', maintenanceCondition: 'Optimal', lastMaintenanceDate: '2026-10-15', nextMaintenanceDate: '2027-04-15', rfidTagId: 'RFID-9981-A' },
  { id: 'eq-502', assetCode: 'VENT-402', name: 'Dräger Evita V800 Ventilator', category: 'Respiratory', department: 'Intensive Care Unit', currentLocation: 'ICU Clean Core', status: 'Available', assignedTo: null, maintenanceCondition: 'Optimal', lastMaintenanceDate: '2026-11-01', nextMaintenanceDate: '2027-05-01', rfidTagId: 'RFID-9982-B' },
  { id: 'eq-503', assetCode: 'MON-108', name: 'Philips IntelliVue MX800 Monitor', category: 'Telemetry', department: 'Emergency Department', currentLocation: 'ED-101', status: 'In Use', assignedTo: 'Carlos Mendez', maintenanceCondition: 'Optimal', lastMaintenanceDate: '2026-09-20', nextMaintenanceDate: '2027-03-20', rfidTagId: 'RFID-7741-C' },
  { id: 'eq-504', assetCode: 'PUMP-214', name: 'Alaris PCU Infusion Pump (Quad)', category: 'Infusion', department: 'Cardiology', currentLocation: 'Cardiology 3B Alcove', status: 'Available', assignedTo: null, maintenanceCondition: 'Optimal', lastMaintenanceDate: '2026-11-12', nextMaintenanceDate: '2027-05-12', rfidTagId: 'RFID-3310-D' },
  { id: 'eq-505', assetCode: 'DEFIB-09', name: 'Zoll R Series Defibrillator', category: 'Cardiac', department: 'Emergency Department', currentLocation: 'Biomed Workshop', status: 'Maintenance', assignedTo: null, maintenanceCondition: 'Battery Calibration', lastMaintenanceDate: '2026-06-10', nextMaintenanceDate: '2026-12-20', rfidTagId: 'RFID-5509-E' },
];

export const SEED_NOTIFICATIONS: AppNotification[] = [
  {
    id: 'notif-01',
    title: 'Isolation Bed Awaiting Verification',
    message: 'ED-102 terminal cleaning completed by Mateo Silva. Supervisor sign-off required.',
    severity: 'warning',
    category: 'cleaning',
    targetRoles: ['hospital_admin', 'operations_manager', 'housekeeping_supervisor'],
    readBy: [],
    linkPath: '/cleaning',
  },
  {
    id: 'notif-02',
    title: 'ICU Negative Pressure Bed Ready',
    message: 'ICU-403 is verified clean and available for emergency trauma intake.',
    severity: 'info',
    category: 'bed',
    targetRoles: ['hospital_admin', 'operations_manager', 'doctor'],
    readBy: [],
    linkPath: '/beds',
  },
  {
    id: 'notif-03',
    title: 'Equipment Maintenance Due',
    message: 'Zoll R Series Defibrillator (DEFIB-09) is in Biomed Workshop for battery calibration.',
    severity: 'error',
    category: 'equipment',
    targetRoles: ['hospital_admin', 'operations_manager', 'resource_manager'],
    readBy: [],
    linkPath: '/resources',
  },
];

async function collectionHasDocs(collectionName: string): Promise<boolean> {
  const snap = await getDocs(query(collection(db, collectionName), limit(1)));
  return !snap.empty;
}

/**
 * Idempotently seeds SmartCare OS Firestore collections with realistic clinical operations data.
 * Safe to call multiple times: uses deterministic IDs with `{ merge: true }` when `force` is true,
 * or skips if `beds` already contains records when `force` is false.
 */
export async function seedHospitalData(options: { force?: boolean } = {}): Promise<{ seeded: boolean; count: number }> {
  const { force = false } = options;

  if (!force) {
    const alreadySeeded = await collectionHasDocs('beds');
    if (alreadySeeded) {
      return { seeded: false, count: 0 };
    }
  }

  const batch = writeBatch(db);
  let count = 0;

  batch.set(
    doc(db, 'hospital_settings', SEED_HOSPITAL_SETTINGS.id),
    { ...SEED_HOSPITAL_SETTINGS, updatedAt: serverTimestamp() },
    { merge: true }
  );
  count += 1;

  const collectionsToSeed: Array<{ name: string; items: Array<{ id: string }> }> = [
    { name: 'departments', items: SEED_DEPARTMENTS },
    { name: 'wards', items: SEED_WARDS },
    { name: 'patients', items: SEED_PATIENTS },
    { name: 'beds', items: SEED_BEDS },
    { name: 'admissions', items: SEED_ADMISSIONS },
    { name: 'cleaning_requests', items: SEED_CLEANING_REQUESTS },
    { name: 'staff', items: SEED_STAFF },
    { name: 'doctors', items: SEED_DOCTORS },
    { name: 'equipment', items: SEED_EQUIPMENT },
    { name: 'notifications', items: SEED_NOTIFICATIONS },
  ];

  for (const group of collectionsToSeed) {
    for (const item of group.items) {
      batch.set(
        doc(db, group.name, item.id),
        {
          ...item,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
      count += 1;
    }
  }

  await batch.commit();
  return { seeded: true, count };
}
