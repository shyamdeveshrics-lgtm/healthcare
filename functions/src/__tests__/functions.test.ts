import { describe, it, expect, vi, beforeEach } from 'vitest';

const {
  store,
  resetStore,
  ensureCollection,
  resetAutoId,
  mockSetCustomUserClaims,
  mockRevokeRefreshTokens,
  mockDb,
} = vi.hoisted(() => {
  type DocData = Record<string, unknown>;
  const store: Record<string, Record<string, DocData>> = {};

  function resetStore() {
    for (const key of Object.keys(store)) {
      delete store[key];
    }
  }

  function ensureCollection(name: string): Record<string, DocData> {
    if (!store[name]) store[name] = {};
    return store[name];
  }

  let autoIdCounter = 1;
  function nextId(prefix = 'auto') {
    return `${prefix}-${autoIdCounter++}`;
  }
  function resetAutoId() {
    autoIdCounter = 1;
  }

  const mockSetCustomUserClaims = vi.fn().mockResolvedValue(undefined);
  const mockRevokeRefreshTokens = vi.fn().mockResolvedValue(undefined);

  function makeDocRef(colName: string, docId: string) {
    return {
      id: docId,
      get: async () => {
        const col = ensureCollection(colName);
        const data = col[docId];
        return {
          id: docId,
          exists: Boolean(data),
          data: () => (data ? { ...data } : undefined),
        };
      },
      set: async (data: DocData, options?: { merge?: boolean }) => {
        const col = ensureCollection(colName);
        if (options?.merge && col[docId]) {
          col[docId] = { ...col[docId], ...data };
        } else {
          col[docId] = { ...data };
        }
      },
      update: async (data: DocData) => {
        const col = ensureCollection(colName);
        if (!col[docId]) {
          throw new Error(`Document ${colName}/${docId} does not exist`);
        }
        col[docId] = { ...col[docId], ...data };
      },
    };
  }

  function makeQuery(
    colName: string,
    filters: Array<{ field: string; op: string; value: unknown }> = [],
    limitVal?: number
  ) {
    return {
      where: (field: string, op: string, value: unknown) =>
        makeQuery(colName, [...filters, { field, op, value }], limitVal),
      limit: (n: number) => makeQuery(colName, filters, n),
      get: async () => {
        const col = ensureCollection(colName);
        let entries = Object.entries(col).filter(([, data]) =>
          filters.every((f) => {
            if (f.op === '==') return data[f.field] === f.value;
            return true;
          })
        );
        if (typeof limitVal === 'number') {
          entries = entries.slice(0, limitVal);
        }
        const docs = entries.map(([id, data]) => ({
          id,
          exists: true,
          data: () => ({ ...data }),
        }));
        return {
          empty: docs.length === 0,
          docs,
        };
      },
    };
  }

  const mockDb = {
    collection: (colName: string) => ({
      doc: (docId?: string) => makeDocRef(colName, docId || nextId(colName.slice(0, 3))),
      add: async (data: DocData) => {
        const id = nextId(colName.slice(0, 3));
        ensureCollection(colName)[id] = { ...data };
        return makeDocRef(colName, id);
      },
      where: (field: string, op: string, value: unknown) =>
        makeQuery(colName, [{ field, op, value }]),
    }),
    runTransaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> => {
      const tx = {
        get: async (ref: ReturnType<typeof makeDocRef>) => ref.get(),
        set: (ref: ReturnType<typeof makeDocRef>, data: DocData, options?: { merge?: boolean }) => {
          void ref.set(data, options);
        },
        update: (ref: ReturnType<typeof makeDocRef>, data: DocData) => {
          void ref.update(data);
        },
      };
      return fn(tx);
    },
  };

  return {
    store,
    resetStore,
    ensureCollection,
    resetAutoId,
    mockSetCustomUserClaims,
    mockRevokeRefreshTokens,
    mockDb,
  };
});

vi.mock('firebase-admin', () => ({
  initializeApp: vi.fn(),
  firestore: () => mockDb,
  auth: () => ({
    setCustomUserClaims: mockSetCustomUserClaims,
    revokeRefreshTokens: mockRevokeRefreshTokens,
  }),
}));

vi.mock('firebase-admin/firestore', () => ({
  FieldValue: {
    serverTimestamp: () => 'SERVER_TIMESTAMP',
  },
}));

vi.mock('firebase-functions/v2/https', () => {
  class HttpsError extends Error {
    code: string;
    constructor(code: string, message: string) {
      super(message);
      this.code = code;
      this.name = 'HttpsError';
    }
  }
  return {
    HttpsError,
    onCall: (handler: (req: unknown) => Promise<unknown>) => handler,
  };
});

import {
  syncUserOnSignIn,
  assignUserRole,
  allocateBedTransaction,
  dischargePatientTransaction,
  verifyCleaningTransaction,
  revokeAllStaffSessions,
} from '../index';

type CallableHandler = (req: {
  auth?: { uid: string; token: Record<string, unknown> } | null;
  data?: Record<string, unknown>;
}) => Promise<Record<string, unknown>>;

const callSyncUser = syncUserOnSignIn as unknown as CallableHandler;
const callAssignRole = assignUserRole as unknown as CallableHandler;
const callAllocateBed = allocateBedTransaction as unknown as CallableHandler;
const callDischargePatient = dischargePatientTransaction as unknown as CallableHandler;
const callVerifyCleaning = verifyCleaningTransaction as unknown as CallableHandler;
const callRevokeSessions = revokeAllStaffSessions as unknown as CallableHandler;

describe('SmartCare OS Cloud Functions', () => {
  beforeEach(() => {
    resetStore();
    resetAutoId();
    vi.clearAllMocks();
    delete process.env.TEST_ADMIN_EMAIL;
  });

  describe('syncUserOnSignIn', () => {
    it('rejects unauthenticated requests', async () => {
      await expect(callSyncUser({ auth: null })).rejects.toThrow('Authentication required.');
    });

    it('grants hospital_admin when verified email matches TEST_ADMIN_EMAIL', async () => {
      process.env.TEST_ADMIN_EMAIL = 'admin@smartcare.org';
      const res = await callSyncUser({
        auth: {
          uid: 'uid-admin',
          token: { email: 'admin@smartcare.org', email_verified: true, name: 'Dr. Admin' },
        },
      });

      expect(res.authorized).toBe(true);
      expect(res.role).toBe('hospital_admin');
      expect(mockSetCustomUserClaims).toHaveBeenCalledWith('uid-admin', {
        role: 'hospital_admin',
        authorized: true,
      });
      expect(store.users['uid-admin'].role).toBe('hospital_admin');
    });

    it('denies unauthorized users not in users or staff collections', async () => {
      const res = await callSyncUser({
        auth: {
          uid: 'uid-stranger',
          token: { email: 'stranger@gmail.com', email_verified: true, name: 'Stranger' },
        },
      });

      expect(res.authorized).toBe(false);
      expect(res.role).toBeNull();
      expect(Object.keys(store.audit_logs || {}).length).toBe(1);
    });

    it('authorizes pre-registered active staff by email', async () => {
      ensureCollection('staff')['staff-1'] = {
        email: 'nurse@smartcare.org',
        role: 'housekeeping_supervisor',
        department: 'Housekeeping',
        active: true,
      };

      const res = await callSyncUser({
        auth: {
          uid: 'uid-staff',
          token: { email: 'nurse@smartcare.org', email_verified: true, name: 'Supervisor' },
        },
      });

      expect(res.authorized).toBe(true);
      expect(res.role).toBe('housekeeping_supervisor');
      expect(res.staffId).toBe('staff-1');
    });
  });

  describe('assignUserRole', () => {
    it('allows hospital_admin to assign a valid role', async () => {
      ensureCollection('users')['admin-1'] = {
        role: 'hospital_admin',
        active: true,
        authorized: true,
      };

      const res = await callAssignRole({
        auth: { uid: 'admin-1', token: { email: 'admin@smartcare.org' } },
        data: { targetUid: 'user-2', role: 'doctor', authorized: true, active: true, department: 'Cardiology' },
      });

      expect(res.success).toBe(true);
      expect(mockSetCustomUserClaims).toHaveBeenCalledWith('user-2', { role: 'doctor', authorized: true });
      expect(store.users['user-2'].role).toBe('doctor');
    });

    it('rejects non-admin callers', async () => {
      ensureCollection('users')['doc-1'] = {
        role: 'doctor',
        active: true,
        authorized: true,
      };

      await expect(
        callAssignRole({
          auth: { uid: 'doc-1', token: { email: 'doc@smartcare.org' } },
          data: { targetUid: 'user-2', role: 'doctor', authorized: true, active: true },
        })
      ).rejects.toThrow("Role 'doctor' is not permitted");
    });
  });

  describe('allocateBedTransaction', () => {
    it('allocates an Available bed, creates patient and admission, and logs emergency notification', async () => {
      ensureCollection('users')['ops-1'] = {
        role: 'operations_manager',
        active: true,
        authorized: true,
      };
      ensureCollection('beds')['bed-1'] = {
        bedCode: 'ICU-101',
        wardName: 'ICU West',
        department: 'Intensive Care',
        status: 'Available',
        admissionId: null,
      };

      const res = await callAllocateBed({
        auth: { uid: 'ops-1', token: { email: 'ops@smartcare.org' } },
        data: {
          bedId: 'bed-1',
          patientName: 'John Doe',
          mrn: 'MRN-9001',
          age: 58,
          gender: 'M',
          acuity: 'Critical',
          diagnosisSummary: 'Acute respiratory distress',
          priority: 'Emergency',
        },
      });

      expect(res.bedCode).toBe('ICU-101');
      expect(store.beds['bed-1'].status).toBe('Occupied');
      expect(store.beds['bed-1'].assignedPatientName).toBe('John Doe');
      expect(Object.keys(store.patients).length).toBe(1);
      expect(Object.keys(store.admissions).length).toBe(1);
      expect(Object.keys(store.notifications).length).toBe(1);
    });

    it('prevents double-allocation when bed is Occupied', async () => {
      ensureCollection('users')['doc-1'] = { role: 'doctor', active: true, authorized: true };
      ensureCollection('beds')['bed-1'] = {
        bedCode: 'ICU-101',
        status: 'Occupied',
        admissionId: 'adm-1',
      };

      await expect(
        callAllocateBed({
          auth: { uid: 'doc-1', token: { email: 'doc@smartcare.org' } },
          data: { bedId: 'bed-1', patientName: 'Jane Doe', mrn: 'MRN-9002' },
        })
      ).rejects.toThrow("cannot be allocated because its current status is 'Occupied'");
    });
  });

  describe('dischargePatientTransaction', () => {
    it('discharges patient, sets bed Under Cleaning, and auto-creates a cleaning request', async () => {
      ensureCollection('users')['doc-1'] = { role: 'doctor', active: true, authorized: true };
      ensureCollection('patients')['pat-1'] = { fullName: 'John Doe', status: 'Admitted' };
      ensureCollection('admissions')['adm-1'] = { status: 'Active' };
      ensureCollection('beds')['bed-1'] = {
        bedCode: 'ICU-101',
        wardName: 'ICU West',
        department: 'Intensive Care',
        bedType: 'Negative Pressure',
        floor: 3,
        status: 'Occupied',
        assignedPatientId: 'pat-1',
        assignedPatientName: 'John Doe',
        admissionId: 'adm-1',
      };

      const res = await callDischargePatient({
        auth: { uid: 'doc-1', token: { email: 'doc@smartcare.org' } },
        data: { bedId: 'bed-1' },
      });

      expect(res.bedCode).toBe('ICU-101');
      expect(store.beds['bed-1'].status).toBe('Under Cleaning');
      expect(store.beds['bed-1'].admissionId).toBeNull();
      expect(store.patients['pat-1'].status).toBe('Discharged');
      expect(store.admissions['adm-1'].status).toBe('Discharged');

      const cleaningRequests = Object.values(store.cleaning_requests);
      expect(cleaningRequests.length).toBe(1);
      expect(cleaningRequests[0].protocol).toBe('Terminal Clean (Contact Isolation)');
      expect(cleaningRequests[0].status).toBe('Pending');
    });
  });

  describe('verifyCleaningTransaction', () => {
    it('marks bed Available when supervisor approves cleaning', async () => {
      ensureCollection('users')['sup-1'] = {
        role: 'housekeeping_supervisor',
        active: true,
        authorized: true,
      };
      ensureCollection('beds')['bed-1'] = { bedCode: 'MED-204', status: 'Pending Verification' };
      ensureCollection('cleaning_requests')['cln-1'] = {
        bedId: 'bed-1',
        bedCode: 'MED-204',
        status: 'Awaiting Verification',
      };

      const res = await callVerifyCleaning({
        auth: { uid: 'sup-1', token: { email: 'sup@smartcare.org' } },
        data: { cleaningRequestId: 'cln-1', approved: true },
      });

      expect(res.approved).toBe(true);
      expect(store.cleaning_requests['cln-1'].status).toBe('Verified');
      expect(store.beds['bed-1'].status).toBe('Available');
      expect(Object.keys(store.cleaning_verifications).length).toBe(1);
      expect(Object.keys(store.notifications).length).toBe(1);
    });

    it('keeps bed Under Cleaning when supervisor rejects cleaning', async () => {
      ensureCollection('users')['sup-1'] = {
        role: 'housekeeping_supervisor',
        active: true,
        authorized: true,
      };
      ensureCollection('beds')['bed-1'] = { bedCode: 'MED-204', status: 'Pending Verification' };
      ensureCollection('cleaning_requests')['cln-1'] = {
        bedId: 'bed-1',
        bedCode: 'MED-204',
        status: 'Awaiting Verification',
      };

      const res = await callVerifyCleaning({
        auth: { uid: 'sup-1', token: { email: 'sup@smartcare.org' } },
        data: { cleaningRequestId: 'cln-1', approved: false, rejectionReason: 'Rails not sanitized' },
      });

      expect(res.approved).toBe(false);
      expect(store.cleaning_requests['cln-1'].status).toBe('Rejected');
      expect(store.beds['bed-1'].status).toBe('Under Cleaning');
    });
  });

  describe('revokeAllStaffSessions', () => {
    it('revokes refresh tokens for all active users except the calling admin', async () => {
      ensureCollection('users')['admin-1'] = { role: 'hospital_admin', active: true, authorized: true };
      ensureCollection('users')['staff-1'] = { role: 'doctor', active: true, authorized: true };
      ensureCollection('users')['staff-2'] = { role: 'housekeeping_staff', active: true, authorized: true };

      const res = await callRevokeSessions({
        auth: { uid: 'admin-1', token: { email: 'admin@smartcare.org' } },
      });

      expect(res.revokedCount).toBe(2);
      expect(mockRevokeRefreshTokens).toHaveBeenCalledTimes(2);
      expect(mockRevokeRefreshTokens).not.toHaveBeenCalledWith('admin-1');
    });
  });
});
