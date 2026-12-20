import * as admin from 'firebase-admin';
import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { FieldValue } from 'firebase-admin/firestore';

admin.initializeApp();
const db = admin.firestore();

export type UserRole =
  | 'hospital_admin'
  | 'operations_manager'
  | 'doctor'
  | 'housekeeping_supervisor'
  | 'housekeeping_staff'
  | 'resource_manager';

const VALID_ROLES: UserRole[] = [
  'hospital_admin',
  'operations_manager',
  'doctor',
  'housekeeping_supervisor',
  'housekeeping_staff',
  'resource_manager',
];

async function writeAuditLog(params: {
  module: string;
  action: string;
  entityId: string;
  summary: string;
  actorUid: string;
  actorEmail: string;
  actorRole: UserRole;
}) {
  await db.collection('audit_logs').add({
    ...params,
    createdAt: FieldValue.serverTimestamp(),
  });
}

async function assertRole(uid: string, allowedRoles: UserRole[]): Promise<UserRole> {
  const userSnap = await db.collection('users').doc(uid).get();
  if (!userSnap.exists) {
    throw new HttpsError('permission-denied', 'User profile not found.');
  }
  const userData = userSnap.data()!;
  if (!userData.active || !userData.authorized) {
    throw new HttpsError('permission-denied', 'Account is not authorized or is inactive.');
  }
  const role = userData.role as UserRole;
  if (!allowedRoles.includes(role)) {
    throw new HttpsError('permission-denied', `Role '${role}' is not permitted for this operation.`);
  }
  return role;
}

/**
 * Verifies Google sign-in on the server side.
 * Grants hospital_admin ONLY if verified email matches process.env.TEST_ADMIN_EMAIL.
 * All other accounts must already be authorized in Firestore `users` (or pre-provisioned in `staff` by email).
 */
export const syncUserOnSignIn = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Authentication required.');
  }

  const { uid, token } = request.auth;
  const email = (token.email || '').toLowerCase().trim();
  const emailVerified = Boolean(token.email_verified);
  const displayName = (token.name as string) || email.split('@')[0] || 'Hospital User';
  const photoURL = (token.picture as string) || '';

  if (!email) {
    throw new HttpsError('invalid-argument', 'Authenticated account has no email.');
  }

  const testAdminEmail = (process.env.TEST_ADMIN_EMAIL || '').toLowerCase().trim();
  const isTestAdmin = Boolean(testAdminEmail && emailVerified && email === testAdminEmail);

  const userRef = db.collection('users').doc(uid);
  const userSnap = await userRef.get();

  let role: UserRole | null = null;
  let authorized = false;
  let active = false;
  let department = 'Administration';
  let staffId: string | undefined;

  if (isTestAdmin) {
    role = 'hospital_admin';
    authorized = true;
    active = true;
    department = 'Administration';

    // Idempotently ensure the testing admin has a staff directory record without duplicates
    const existingStaff = await db.collection('staff').where('email', '==', email).limit(1).get();
    if (existingStaff.empty) {
      const adminStaffRef = db.collection('staff').doc('stf-adm-00');
      staffId = adminStaffRef.id;
      await adminStaffRef.set(
        {
          id: adminStaffRef.id,
          employeeCode: 'EMP-1000',
          fullName: displayName || 'Shyam Devesh',
          email,
          department: 'Administration',
          designation: 'Hospital Administrator',
          role: 'hospital_admin',
          phone: '',
          shiftLabel: 'Day (07:00–19:00)',
          shiftStatus: 'On Duty',
          employmentStatus: 'Full-time',
          activeTasksCount: 0,
          completedTasksCount: 0,
          active: true,
          createdAt: FieldValue.serverTimestamp(),
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
    } else {
      staffId = existingStaff.docs[0].id;
      await existingStaff.docs[0].ref.set(
        { role: 'hospital_admin', active: true, updatedAt: FieldValue.serverTimestamp() },
        { merge: true }
      );
    }
  } else if (userSnap.exists) {
    const existing = userSnap.data()!;
    role = existing.role as UserRole;
    authorized = Boolean(existing.authorized);
    active = Boolean(existing.active);
    department = existing.department || 'General';
    staffId = existing.staffId;
  } else {
    // Check if an administrator pre-registered this email in `staff`
    const staffQuery = await db.collection('staff').where('email', '==', email).limit(1).get();
    if (!staffQuery.empty) {
      const staffDoc = staffQuery.docs[0];
      const staffData = staffDoc.data();
      if (staffData.active !== false) {
        role = (staffData.role as UserRole) || 'housekeeping_staff';
        authorized = true;
        active = true;
        department = staffData.department || 'General';
        staffId = staffDoc.id;
      }
    }
  }

  if (!authorized || !active || !role) {
    await writeAuditLog({
      module: 'auth',
      action: 'login_denied',
      entityId: uid,
      summary: `Unauthorized sign-in attempt by ${email}`,
      actorUid: uid,
      actorEmail: email,
      actorRole: 'housekeeping_staff',
    });
    return {
      authorized: false,
      active: false,
      role: null,
      message: 'Your Google account is not yet authorized for SmartCare OS. Contact your Hospital Administrator.',
    };
  }

  await admin.auth().setCustomUserClaims(uid, { role, authorized: true });

  await userRef.set(
    {
      id: uid,
      uid,
      email,
      displayName,
      photoURL,
      role,
      department,
      active: true,
      authorized: true,
      ...(staffId ? { staffId } : {}),
      lastLoginAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      ...(userSnap.exists ? {} : { createdAt: FieldValue.serverTimestamp() }),
    },
    { merge: true }
  );

  await writeAuditLog({
    module: 'auth',
    action: 'login_success',
    entityId: uid,
    summary: `${displayName} (${email}) signed in as ${role}`,
    actorUid: uid,
    actorEmail: email,
    actorRole: role,
  });

  return {
    authorized: true,
    active: true,
    role,
    department,
    displayName,
    email,
    photoURL,
    staffId: staffId || null,
  };
});

/**
 * Admin-only: Assign role and authorization to a user.
 */
export const assignUserRole = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Authentication required.');
  const actorRole = await assertRole(request.auth.uid, ['hospital_admin']);

  const { targetUid, role, authorized, active, department } = request.data as {
    targetUid: string;
    role: UserRole;
    authorized: boolean;
    active: boolean;
    department?: string;
  };

  if (!targetUid || !VALID_ROLES.includes(role)) {
    throw new HttpsError('invalid-argument', 'Valid targetUid and role are required.');
  }

  await admin.auth().setCustomUserClaims(targetUid, { role, authorized: Boolean(authorized && active) });

  await db.collection('users').doc(targetUid).set(
    {
      role,
      authorized: Boolean(authorized),
      active: Boolean(active),
      ...(department ? { department } : {}),
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: request.auth.uid,
    },
    { merge: true }
  );

  await writeAuditLog({
    module: 'settings',
    action: 'assign_user_role',
    entityId: targetUid,
    summary: `Updated role to ${role} (authorized=${authorized}, active=${active})`,
    actorUid: request.auth.uid,
    actorEmail: request.auth.token.email || '',
    actorRole,
  });

  return { success: true };
});

/**
 * Transactional Bed Allocation & Patient Admission
 * Prevents concurrent double-allocation of the same bed.
 */
export const allocateBedTransaction = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Authentication required.');
  const actorRole = await assertRole(request.auth.uid, [
    'hospital_admin',
    'operations_manager',
    'doctor',
  ]);

  const { bedId, patientName, mrn, age, gender, acuity, diagnosisSummary, priority, attendingDoctorName } =
    request.data as {
      bedId: string;
      patientName: string;
      mrn: string;
      age: number;
      gender: 'M' | 'F' | 'Other';
      acuity: 'Critical' | 'High' | 'Moderate' | 'Low';
      diagnosisSummary: string;
      priority: 'Emergency' | 'Urgent' | 'Elective';
      attendingDoctorName?: string;
    };

  if (!bedId || !patientName || !mrn) {
    throw new HttpsError('invalid-argument', 'bedId, patientName, and mrn are required.');
  }

  const result = await db.runTransaction(async (tx) => {
    const bedRef = db.collection('beds').doc(bedId);
    const bedSnap = await tx.get(bedRef);
    if (!bedSnap.exists) {
      throw new HttpsError('not-found', `Bed ${bedId} does not exist.`);
    }

    const bedData = bedSnap.data()!;
    if (bedData.status !== 'Available' && bedData.status !== 'Reserved') {
      throw new HttpsError(
        'failed-precondition',
        `Bed ${bedData.bedCode} cannot be allocated because its current status is '${bedData.status}'.`
      );
    }

    if (bedData.admissionId) {
      throw new HttpsError('already-exists', `Bed ${bedData.bedCode} already has an active admission.`);
    }

    const patientRef = db.collection('patients').doc();
    const admissionRef = db.collection('admissions').doc();

    tx.set(patientRef, {
      id: patientRef.id,
      mrn,
      fullName: patientName,
      age: Number(age) || 45,
      gender: gender || 'Other',
      acuity: acuity || 'Moderate',
      diagnosisSummary: diagnosisSummary || 'Clinical observation',
      status: 'Admitted',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: request.auth!.uid,
    });

    tx.set(admissionRef, {
      id: admissionRef.id,
      patientId: patientRef.id,
      patientName,
      bedId: bedRef.id,
      bedCode: bedData.bedCode,
      department: bedData.department,
      wardName: bedData.wardName,
      attendingDoctorName: attendingDoctorName || 'On-Call Attending',
      priority: priority || 'Urgent',
      status: 'Active',
      admittedAt: FieldValue.serverTimestamp(),
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: request.auth!.uid,
    });

    tx.update(bedRef, {
      status: 'Occupied',
      assignedPatientId: patientRef.id,
      assignedPatientName: patientName,
      admissionId: admissionRef.id,
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: request.auth!.uid,
    });

    return { admissionId: admissionRef.id, patientId: patientRef.id, bedCode: bedData.bedCode, department: bedData.department };
  });

  await writeAuditLog({
    module: 'beds',
    action: 'allocate_bed',
    entityId: bedId,
    summary: `Allocated ${result.bedCode} to ${patientName} (${priority})`,
    actorUid: request.auth.uid,
    actorEmail: request.auth.token.email || '',
    actorRole,
  });

  if (priority === 'Emergency') {
    await db.collection('notifications').add({
      title: `Emergency Admission: ${result.bedCode}`,
      message: `${patientName} admitted to ${result.bedCode} (${result.department}).`,
      severity: 'error',
      category: 'emergency',
      targetRoles: ['hospital_admin', 'operations_manager', 'doctor'],
      readBy: [],
      linkPath: '/beds',
      createdAt: FieldValue.serverTimestamp(),
    });
  }

  return result;
});

/**
 * Transactional Patient Discharge -> Automatic Cleaning Request Creation
 */
export const dischargePatientTransaction = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Authentication required.');
  const actorRole = await assertRole(request.auth.uid, [
    'hospital_admin',
    'operations_manager',
    'doctor',
  ]);

  const { bedId, priority } = request.data as {
    bedId: string;
    priority?: 'Urgent' | 'High' | 'Standard';
  };

  if (!bedId) {
    throw new HttpsError('invalid-argument', 'bedId is required.');
  }

  const result = await db.runTransaction(async (tx) => {
    const bedRef = db.collection('beds').doc(bedId);
    const bedSnap = await tx.get(bedRef);
    if (!bedSnap.exists) {
      throw new HttpsError('not-found', 'Bed not found.');
    }

    const bedData = bedSnap.data()!;
    if (bedData.status !== 'Occupied') {
      throw new HttpsError('failed-precondition', `Bed ${bedData.bedCode} is not currently occupied.`);
    }

    const dischargeRef = db.collection('discharges').doc();
    const cleaningRef = db.collection('cleaning_requests').doc();
    const taskCode = `CLN-${Math.floor(100 + Math.random() * 899)}`;

    if (bedData.admissionId) {
      tx.update(db.collection('admissions').doc(bedData.admissionId), {
        status: 'Discharged',
        dischargedAt: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: request.auth!.uid,
      });
    }

    if (bedData.assignedPatientId) {
      tx.update(db.collection('patients').doc(bedData.assignedPatientId), {
        status: 'Discharged',
        updatedAt: FieldValue.serverTimestamp(),
      });
    }

    tx.set(dischargeRef, {
      id: dischargeRef.id,
      bedId: bedRef.id,
      bedCode: bedData.bedCode,
      patientId: bedData.assignedPatientId || null,
      patientName: bedData.assignedPatientName || 'Patient',
      admissionId: bedData.admissionId || null,
      dischargedAt: FieldValue.serverTimestamp(),
      createdAt: FieldValue.serverTimestamp(),
      createdBy: request.auth!.uid,
    });

    tx.update(bedRef, {
      status: 'Under Cleaning',
      assignedPatientId: null,
      assignedPatientName: null,
      admissionId: null,
      updatedAt: FieldValue.serverTimestamp(),
      updatedBy: request.auth!.uid,
    });

    tx.set(cleaningRef, {
      id: cleaningRef.id,
      taskCode,
      bedId: bedRef.id,
      bedCode: bedData.bedCode,
      wardName: bedData.wardName,
      department: bedData.department,
      floor: bedData.floor || 1,
      protocol: bedData.bedType === 'Negative Pressure' || bedData.department === 'Intensive Care'
        ? 'Terminal Clean (Contact Isolation)'
        : 'Standard Discharge Clean',
      priority: priority || (bedData.department === 'Intensive Care' || bedData.department === 'Emergency' ? 'Urgent' : 'High'),
      status: 'Pending',
      assignedTo: null,
      assignedToName: null,
      estimatedMinutes: bedData.department === 'Intensive Care' ? 25 : 20,
      checklist: [
        { id: '1', label: '1. Remove soiled linens & biohazard waste', completed: false },
        { id: '2', label: '2. Disinfect bed rails, IV poles & monitors', completed: false },
        { id: '3', label: '3. Sanitize bathroom & floor', completed: false },
        { id: '4', label: '4. Restock PPE, sanitizer & fresh linens', completed: false },
        { id: '5', label: '5. Final visual & safety check', completed: false },
      ],
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      createdBy: request.auth!.uid,
    });

    return { bedCode: bedData.bedCode, cleaningRequestId: cleaningRef.id, taskCode };
  });

  await writeAuditLog({
    module: 'cleaning',
    action: 'discharge_and_create_cleaning',
    entityId: bedId,
    summary: `Discharged ${result.bedCode} and auto-created cleaning task ${result.taskCode}`,
    actorUid: request.auth.uid,
    actorEmail: request.auth.token.email || '',
    actorRole,
  });

  await db.collection('notifications').add({
    title: `Cleaning Requested: ${result.bedCode}`,
    message: `Patient discharged from ${result.bedCode}. Task ${result.taskCode} is awaiting staff assignment.`,
    severity: 'warning',
    category: 'cleaning',
    targetRoles: ['hospital_admin', 'operations_manager', 'housekeeping_supervisor'],
    readBy: [],
    linkPath: '/cleaning',
    createdAt: FieldValue.serverTimestamp(),
  });

  return result;
});

/**
 * Transactional Supervisor Verification of Cleaning
 * A bed ONLY becomes Available after supervisor verification succeeds.
 */
export const verifyCleaningTransaction = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Authentication required.');
  const actorRole = await assertRole(request.auth.uid, [
    'hospital_admin',
    'operations_manager',
    'housekeeping_supervisor',
  ]);

  const { cleaningRequestId, approved, rejectionReason } = request.data as {
    cleaningRequestId: string;
    approved: boolean;
    rejectionReason?: string;
  };

  if (!cleaningRequestId) {
    throw new HttpsError('invalid-argument', 'cleaningRequestId is required.');
  }

  const result = await db.runTransaction(async (tx) => {
    const cleanRef = db.collection('cleaning_requests').doc(cleaningRequestId);
    const cleanSnap = await tx.get(cleanRef);
    if (!cleanSnap.exists) {
      throw new HttpsError('not-found', 'Cleaning request not found.');
    }

    const cleanData = cleanSnap.data()!;
    const bedRef = db.collection('beds').doc(cleanData.bedId);
    const verificationRef = db.collection('cleaning_verifications').doc();

    if (approved) {
      tx.update(cleanRef, {
        status: 'Verified',
        verifiedAt: FieldValue.serverTimestamp(),
        verifiedBy: request.auth!.uid,
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: request.auth!.uid,
      });

      tx.update(bedRef, {
        status: 'Available',
        lastCleanedAt: FieldValue.serverTimestamp(),
        availableSince: FieldValue.serverTimestamp(),
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: request.auth!.uid,
      });

      tx.set(verificationRef, {
        id: verificationRef.id,
        cleaningRequestId,
        bedId: cleanData.bedId,
        bedCode: cleanData.bedCode,
        outcome: 'Verified',
        verifiedBy: request.auth!.uid,
        createdAt: FieldValue.serverTimestamp(),
      });
    } else {
      tx.update(cleanRef, {
        status: 'Rejected',
        rejectionReason: rejectionReason || 'Re-inspection failed; sanitize high-touch surfaces again.',
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: request.auth!.uid,
      });

      tx.update(bedRef, {
        status: 'Under Cleaning',
        updatedAt: FieldValue.serverTimestamp(),
        updatedBy: request.auth!.uid,
      });

      tx.set(verificationRef, {
        id: verificationRef.id,
        cleaningRequestId,
        bedId: cleanData.bedId,
        bedCode: cleanData.bedCode,
        outcome: 'Rejected',
        rejectionReason: rejectionReason || 'Failed visual check',
        verifiedBy: request.auth!.uid,
        createdAt: FieldValue.serverTimestamp(),
      });
    }

    return { bedCode: cleanData.bedCode, approved };
  });

  await writeAuditLog({
    module: 'cleaning',
    action: approved ? 'verify_cleaning' : 'reject_cleaning',
    entityId: cleaningRequestId,
    summary: approved
      ? `Verified cleaning for ${result.bedCode}; bed marked Available`
      : `Rejected cleaning for ${result.bedCode}: ${rejectionReason || 'Needs re-clean'}`,
    actorUid: request.auth.uid,
    actorEmail: request.auth.token.email || '',
    actorRole,
  });

  if (approved) {
    await db.collection('notifications').add({
      title: `Bed Available: ${result.bedCode}`,
      message: `${result.bedCode} passed supervisor verification and is now Available for admission.`,
      severity: 'success',
      category: 'bed',
      targetRoles: ['hospital_admin', 'operations_manager', 'doctor'],
      readBy: [],
      linkPath: '/beds',
      createdAt: FieldValue.serverTimestamp(),
    });
  }

  return result;
});

/**
 * Admin-only: Revoke all active staff refresh tokens.
 */
export const revokeAllStaffSessions = onCall(async (request) => {
  if (!request.auth) throw new HttpsError('unauthenticated', 'Authentication required.');
  const actorRole = await assertRole(request.auth.uid, ['hospital_admin']);

  const usersSnap = await db.collection('users').where('active', '==', true).get();
  let revokedCount = 0;

  for (const doc of usersSnap.docs) {
    if (doc.id !== request.auth.uid) {
      await admin.auth().revokeRefreshTokens(doc.id);
      revokedCount++;
    }
  }

  await writeAuditLog({
    module: 'settings',
    action: 'revoke_all_sessions',
    entityId: 'system',
    summary: `Revoked refresh tokens for ${revokedCount} active staff sessions`,
    actorUid: request.auth.uid,
    actorEmail: request.auth.token.email || '',
    actorRole,
  });

  return { revokedCount };
});
