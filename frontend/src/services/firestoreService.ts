import {
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '@/firebase/config';
import type {
  Bed,
  CleaningChecklistItem,
  CleaningPriority,
  CleaningRequest,
  CleaningStatus,
  Doctor,
  Equipment,
  HospitalSettings,
  StaffMember,
  UserRole,
} from '@/types';

function isFunctionsUnavailableError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const code = (err as { code?: string }).code || '';
  const msg = (err as { message?: string }).message || '';
  return (
    code.includes('unavailable') ||
    code.includes('not-found') ||
    code.includes('internal') ||
    msg.includes('Failed to fetch') ||
    msg.includes('ERR_CONNECTION_REFUSED')
  );
}

export async function createDocument<T extends Record<string, unknown>>(
  collectionName: string,
  data: T,
  actorUid?: string
): Promise<string> {
  const ref = await addDoc(collection(db, collectionName), {
    ...data,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...(actorUid ? { createdBy: actorUid, updatedBy: actorUid } : {}),
  });
  await updateDoc(ref, { id: ref.id });
  return ref.id;
}

export async function updateDocument<T extends Record<string, unknown>>(
  collectionName: string,
  id: string,
  data: Partial<T>,
  actorUid?: string
): Promise<void> {
  await updateDoc(doc(db, collectionName, id), {
    ...data,
    updatedAt: serverTimestamp(),
    ...(actorUid ? { updatedBy: actorUid } : {}),
  });
}

export async function upsertDocument<T extends Record<string, unknown>>(
  collectionName: string,
  id: string,
  data: T,
  actorUid?: string
): Promise<void> {
  await setDoc(
    doc(db, collectionName, id),
    {
      ...data,
      id,
      updatedAt: serverTimestamp(),
      ...(actorUid ? { updatedBy: actorUid } : {}),
    },
    { merge: true }
  );
}

export async function removeDocument(collectionName: string, id: string): Promise<void> {
  await deleteDoc(doc(db, collectionName, id));
}

export interface AllocateBedPayload {
  bedId: string;
  patientName: string;
  mrn: string;
  age: number;
  gender: 'M' | 'F' | 'Other';
  acuity: 'Critical' | 'High' | 'Moderate' | 'Low';
  diagnosisSummary: string;
  priority: 'Emergency' | 'Urgent' | 'Elective';
  attendingDoctorId?: string;
  attendingDoctorName?: string;
}

export async function allocateBed(payload: AllocateBedPayload, actorUid?: string) {
  try {
    const fn = httpsCallable<AllocateBedPayload, { admissionId: string; patientId: string; bedCode: string }>(
      functions,
      'allocateBedTransaction'
    );
    const res = await fn(payload);
    return res.data;
  } catch (err) {
    if (!isFunctionsUnavailableError(err)) throw err;

    // Firestore client-transaction fallback when Cloud Functions emulator is offline
    return runTransaction(db, async (tx) => {
      const bedRef = doc(db, 'beds', payload.bedId);
      const bedSnap = await tx.get(bedRef);
      if (!bedSnap.exists()) throw new Error('Bed not found');
      const bed = bedSnap.data() as Bed;
      if (bed.status !== 'Available' && bed.status !== 'Reserved') {
        throw new Error(`Bed ${bed.bedCode} is ${bed.status}`);
      }

      const patientRef = doc(collection(db, 'patients'));
      const admissionRef = doc(collection(db, 'admissions'));

      tx.set(patientRef, {
        id: patientRef.id,
        mrn: payload.mrn,
        fullName: payload.patientName,
        age: payload.age,
        gender: payload.gender,
        acuity: payload.acuity,
        diagnosisSummary: payload.diagnosisSummary,
        status: 'Admitted',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: actorUid || 'local-fallback',
      });

      tx.set(admissionRef, {
        id: admissionRef.id,
        patientId: patientRef.id,
        patientName: payload.patientName,
        bedId: bed.id,
        bedCode: bed.bedCode,
        department: bed.department,
        wardName: bed.wardName,
        attendingDoctorId: payload.attendingDoctorId || '',
        attendingDoctorName: payload.attendingDoctorName || '',
        priority: payload.priority,
        status: 'Active',
        admittedAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(bedRef, {
        status: 'Occupied',
        assignedPatientId: patientRef.id,
        assignedPatientName: payload.patientName,
        admissionId: admissionRef.id,
        updatedAt: serverTimestamp(),
      });

      return { admissionId: admissionRef.id, patientId: patientRef.id, bedCode: bed.bedCode };
    });
  }
}

export async function dischargePatient(bedId: string, actorUid?: string) {
  try {
    const fn = httpsCallable<{ bedId: string }, { cleaningRequestId: string; bedCode: string }>(
      functions,
      'dischargePatientTransaction'
    );
    const res = await fn({ bedId });
    return res.data;
  } catch (err) {
    if (!isFunctionsUnavailableError(err)) throw err;

    return runTransaction(db, async (tx) => {
      const bedRef = doc(db, 'beds', bedId);
      const bedSnap = await tx.get(bedRef);
      if (!bedSnap.exists()) throw new Error('Bed not found');
      const bed = bedSnap.data() as Bed;
      if (bed.status !== 'Occupied') throw new Error('Bed is not currently occupied');

      if (bed.admissionId) {
        tx.update(doc(db, 'admissions', bed.admissionId), {
          status: 'Discharged',
          dischargedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      if (bed.assignedPatientId) {
        tx.update(doc(db, 'patients', bed.assignedPatientId), {
          status: 'Discharged',
          updatedAt: serverTimestamp(),
        });
      }

      const cleaningRef = doc(collection(db, 'cleaning_requests'));
      const taskCode = `CLN-${Math.floor(4000 + Math.random() * 5000)}`;
      tx.set(cleaningRef, {
        id: cleaningRef.id,
        taskCode,
        bedId: bed.id,
        bedCode: bed.bedCode,
        wardName: bed.wardName,
        department: bed.department,
        floor: bed.floor,
        protocol:
          bed.bedType === 'Negative Pressure' || bed.bedType === 'Isolation'
            ? 'Terminal Isolation & Negative Pressure Sanitization'
            : 'Standard Discharge Turnaround',
        priority: bed.emergencyPriority ? 'Urgent' : 'High',
        status: 'Pending',
        assignedTo: null,
        assignedToName: null,
        estimatedMinutes: 30,
        checklist: [
          { id: 'chk-1', label: 'Strip & bag soiled linens', completed: false },
          { id: 'chk-2', label: 'Disinfect bed rails & headboard', completed: false },
          { id: 'chk-3', label: 'Sanitize telemetry & call button', completed: false },
          { id: 'chk-4', label: 'Mop floor with hospital disinfectant', completed: false },
          { id: 'chk-5', label: 'Restock PPE & verify room readiness', completed: false },
        ],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: actorUid || 'local-fallback',
      });

      tx.update(bedRef, {
        status: 'Under Cleaning',
        assignedPatientId: null,
        assignedPatientName: null,
        admissionId: null,
        updatedAt: serverTimestamp(),
      });

      return { cleaningRequestId: cleaningRef.id, bedCode: bed.bedCode };
    });
  }
}

export async function verifyCleaning(params: {
  cleaningRequestId: string;
  approved: boolean;
  rejectionReason?: string;
}, actorUid?: string) {
  try {
    const fn = httpsCallable<typeof params, { status: CleaningStatus }>(
      functions,
      'verifyCleaningTransaction'
    );
    const res = await fn(params);
    return res.data;
  } catch (err) {
    if (!isFunctionsUnavailableError(err)) throw err;

    return runTransaction(db, async (tx) => {
      const reqRef = doc(db, 'cleaning_requests', params.cleaningRequestId);
      const reqSnap = await tx.get(reqRef);
      if (!reqSnap.exists()) throw new Error('Cleaning request not found');
      const reqData = reqSnap.data() as CleaningRequest;

      const newStatus: CleaningStatus = params.approved ? 'Verified' : 'Rejected';
      tx.update(reqRef, {
        status: newStatus,
        verifiedAt: params.approved ? serverTimestamp() : null,
        verifiedBy: actorUid || 'supervisor',
        rejectionReason: params.approved ? null : params.rejectionReason || 'Requires re-sanitization',
        updatedAt: serverTimestamp(),
      });

      tx.update(doc(db, 'beds', reqData.bedId), {
        status: params.approved ? 'Available' : 'Under Cleaning',
        ...(params.approved ? { lastCleanedAt: serverTimestamp(), availableSince: serverTimestamp() } : {}),
        updatedAt: serverTimestamp(),
      });

      return { status: newStatus };
    });
  }
}

export async function assignUserRole(uid: string, role: UserRole, authorized: boolean) {
  try {
    const fn = httpsCallable<{ uid: string; role: UserRole; authorized: boolean }, { success: boolean }>(
      functions,
      'assignUserRole'
    );
    const res = await fn({ uid, role, authorized });
    return res.data;
  } catch (err) {
    if (!isFunctionsUnavailableError(err)) throw err;
    await updateDoc(doc(db, 'users', uid), {
      role,
      authorized,
      active: authorized,
      updatedAt: serverTimestamp(),
    });
    return { success: true };
  }
}

export async function revokeAllStaffSessions() {
  try {
    const fn = httpsCallable<Record<string, never>, { revokedCount: number }>(
      functions,
      'revokeAllStaffSessions'
    );
    const res = await fn({});
    return res.data;
  } catch (err) {
    if (!isFunctionsUnavailableError(err)) throw err;
    return { revokedCount: 0 };
  }
}

export async function createCleaningTask(params: {
  bed: Bed;
  protocol: string;
  priority: CleaningPriority;
  assignedTo?: string | null;
  assignedToName?: string | null;
  checklist?: CleaningChecklistItem[];
}, actorUid?: string) {
  const taskCode = `CLN-${Math.floor(4000 + Math.random() * 5000)}`;
  const id = await createDocument(
    'cleaning_requests',
    {
      taskCode,
      bedId: params.bed.id,
      bedCode: params.bed.bedCode,
      wardName: params.bed.wardName,
      department: params.bed.department,
      floor: params.bed.floor,
      protocol: params.protocol,
      priority: params.priority,
      status: params.assignedTo ? 'Assigned' : 'Pending',
      assignedTo: params.assignedTo || null,
      assignedToName: params.assignedToName || null,
      estimatedMinutes: 30,
      checklist: params.checklist || [
        { id: 'chk-1', label: 'Strip & bag soiled linens', completed: false },
        { id: 'chk-2', label: 'Disinfect bed rails & headboard', completed: false },
        { id: 'chk-3', label: 'Sanitize telemetry & call button', completed: false },
        { id: 'chk-4', label: 'Mop floor with hospital disinfectant', completed: false },
        { id: 'chk-5', label: 'Restock PPE & verify room readiness', completed: false },
      ],
    },
    actorUid
  );
  await updateDocument('beds', params.bed.id, { status: 'Under Cleaning' }, actorUid);
  return id;
}

export async function markNotificationRead(notificationId: string, uid: string) {
  await updateDoc(doc(db, 'notifications', notificationId), {
    readBy: arrayUnion(uid),
    updatedAt: serverTimestamp(),
  });
}

export async function saveHospitalSettings(settings: Partial<HospitalSettings>, actorUid?: string) {
  await upsertDocument('hospital_settings', 'default', settings, actorUid);
}

export async function saveStaffMember(member: Partial<StaffMember> & { id?: string }, actorUid?: string) {
  if (member.id) {
    await updateDocument('staff', member.id, member, actorUid);
    return member.id;
  }
  return createDocument('staff', member, actorUid);
}

export async function saveDoctor(doctor: Partial<Doctor> & { id?: string }, actorUid?: string) {
  if (doctor.id) {
    await updateDocument('doctors', doctor.id, doctor, actorUid);
    return doctor.id;
  }
  return createDocument('doctors', doctor, actorUid);
}

export async function saveEquipment(item: Partial<Equipment> & { id?: string }, actorUid?: string) {
  if (item.id) {
    await updateDocument('equipment', item.id, item, actorUid);
    return item.id;
  }
  return createDocument('equipment', item, actorUid);
}
