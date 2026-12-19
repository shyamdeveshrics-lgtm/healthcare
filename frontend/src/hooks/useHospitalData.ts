import { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, query, type QueryConstraint } from 'firebase/firestore';
import { db } from '@/firebase/config';
import {
  SEED_ADMISSIONS,
  SEED_BEDS,
  SEED_CLEANING_REQUESTS,
  SEED_DEPARTMENTS,
  SEED_DOCTORS,
  SEED_EQUIPMENT,
  SEED_HOSPITAL_SETTINGS,
  SEED_NOTIFICATIONS,
  SEED_PATIENTS,
  SEED_STAFF,
  SEED_WARDS,
} from '@/services/seedData';
import type {
  Admission,
  AppNotification,
  AuditLog,
  Bed,
  CleaningRequest,
  Department,
  Doctor,
  Equipment,
  EquipmentAllocation,
  EquipmentMaintenance,
  HospitalSettings,
  Patient,
  StaffMember,
  Ward,
} from '@/types';

export function useFirestoreCollection<T extends { id: string }>(
  collectionName: string,
  fallbackData: T[] = [],
  constraints: QueryConstraint[] = []
) {
  const [data, setData] = useState<T[]>(fallbackData);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    setLoading(true);
    const q = constraints.length
      ? query(collection(db, collectionName), ...constraints)
      : collection(db, collectionName);

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map((d) => ({
          ...(d.data() as Omit<T, 'id'>),
          id: d.id,
        })) as T[];
        setData(items.length > 0 ? items : fallbackData);
        setLoading(false);
        setError(null);
      },
      (err) => {
        setError(err);
        setData((prev) => (prev.length > 0 ? prev : fallbackData));
        setLoading(false);
      }
    );

    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collectionName]);

  return { data, loading, error };
}

export function useHospitalSettings() {
  const [settings, setSettings] = useState<HospitalSettings>(SEED_HOSPITAL_SETTINGS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      doc(db, 'hospital_settings', 'default'),
      (snap) => {
        if (snap.exists()) {
          setSettings({ ...(snap.data() as HospitalSettings), id: snap.id });
        } else {
          setSettings(SEED_HOSPITAL_SETTINGS);
        }
        setLoading(false);
      },
      () => {
        setSettings(SEED_HOSPITAL_SETTINGS);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, []);

  return { settings, loading };
}

export function useHospitalData() {
  const beds = useFirestoreCollection<Bed>('beds', SEED_BEDS);
  const wards = useFirestoreCollection<Ward>('wards', SEED_WARDS);
  const departments = useFirestoreCollection<Department>('departments', SEED_DEPARTMENTS);
  const patients = useFirestoreCollection<Patient>('patients', SEED_PATIENTS);
  const admissions = useFirestoreCollection<Admission>('admissions', SEED_ADMISSIONS);
  const cleaningRequests = useFirestoreCollection<CleaningRequest>(
    'cleaning_requests',
    SEED_CLEANING_REQUESTS
  );
  const staff = useFirestoreCollection<StaffMember>('staff', SEED_STAFF);
  const doctors = useFirestoreCollection<Doctor>('doctors', SEED_DOCTORS);
  const equipment = useFirestoreCollection<Equipment>('equipment', SEED_EQUIPMENT);
  const equipmentAllocations = useFirestoreCollection<EquipmentAllocation>(
    'equipment_allocations',
    []
  );
  const equipmentMaintenance = useFirestoreCollection<EquipmentMaintenance>(
    'equipment_maintenance',
    []
  );
  const notifications = useFirestoreCollection<AppNotification>(
    'notifications',
    SEED_NOTIFICATIONS
  );
  const auditLogs = useFirestoreCollection<AuditLog>('audit_logs', []);
  const hospitalSettings = useHospitalSettings();

  const loading =
    beds.loading ||
    wards.loading ||
    cleaningRequests.loading ||
    staff.loading ||
    equipment.loading;

  return {
    beds: beds.data,
    wards: wards.data,
    departments: departments.data,
    patients: patients.data,
    admissions: admissions.data,
    cleaningRequests: cleaningRequests.data,
    staff: staff.data,
    doctors: doctors.data,
    equipment: equipment.data,
    equipmentAllocations: equipmentAllocations.data,
    equipmentMaintenance: equipmentMaintenance.data,
    notifications: notifications.data,
    auditLogs: auditLogs.data,
    settings: hospitalSettings.settings,
    loading,
  };
}
