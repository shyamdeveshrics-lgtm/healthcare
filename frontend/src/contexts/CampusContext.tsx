import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '@/firebase/config';
import { useAuth } from '@/contexts/AuthContext';
import { markNotificationRead } from '@/services/firestoreService';
import { SEED_HOSPITAL_SETTINGS, SEED_NOTIFICATIONS } from '@/services/seedData';
import { formatClinicalDateTime } from '@/lib/utils';
import type { AppNotification } from '@/types';

interface CampusContextValue {
  campusOptions: string[];
  selectedCampus: string;
  setSelectedCampus: (campus: string) => void;
  clinicalNow: Date;
  formattedClinicalClock: string;
  notifications: AppNotification[];
  unreadCount: number;
  markAsRead: (notificationId: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
}

const CampusContext = createContext<CampusContextValue | undefined>(undefined);

const CAMPUS_STORAGE_KEY = 'smartcare_selected_campus';

export function CampusProvider({ children }: { children: ReactNode }) {
  const { userProfile, role } = useAuth();
  const [campusOptions] = useState<string[]>(SEED_HOSPITAL_SETTINGS.campusOptions);
  const [selectedCampus, setSelectedCampusState] = useState<string>(() => {
    return localStorage.getItem(CAMPUS_STORAGE_KEY) || SEED_HOSPITAL_SETTINGS.campusOptions[0];
  });
  const [clinicalNow, setClinicalNow] = useState<Date>(() => new Date());
  const [notifications, setNotifications] = useState<AppNotification[]>(SEED_NOTIFICATIONS);
  const [localReadIds, setLocalReadIds] = useState<string[]>([]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClinicalNow(new Date());
    }, 15_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, 'notifications'),
      (snap) => {
        if (!snap.empty) {
          const items = snap.docs.map((d) => ({
            ...(d.data() as Omit<AppNotification, 'id'>),
            id: d.id,
          }));
          setNotifications(items);
        }
      },
      () => {
        // Keep fallback notifications when offline
      }
    );
    return () => unsubscribe();
  }, []);

  const setSelectedCampus = useCallback((campus: string) => {
    localStorage.setItem(CAMPUS_STORAGE_KEY, campus);
    setSelectedCampusState(campus);
  }, []);

  const visibleNotifications = useMemo(() => {
    if (!role) return notifications;
    return notifications.filter(
      (n) => !n.targetRoles?.length || n.targetRoles.includes(role)
    );
  }, [notifications, role]);

  const uid = userProfile?.uid || 'local-user';

  const unreadCount = useMemo(() => {
    return visibleNotifications.filter(
      (n) => !n.readBy?.includes(uid) && !localReadIds.includes(n.id)
    ).length;
  }, [visibleNotifications, uid, localReadIds]);

  const markAsRead = useCallback(
    async (notificationId: string) => {
      setLocalReadIds((prev) => (prev.includes(notificationId) ? prev : [...prev, notificationId]));
      try {
        await markNotificationRead(notificationId, uid);
      } catch {
        // Local read state already updated
      }
    },
    [uid]
  );

  const markAllAsRead = useCallback(async () => {
    const ids = visibleNotifications.map((n) => n.id);
    setLocalReadIds((prev) => Array.from(new Set([...prev, ...ids])));
    await Promise.allSettled(ids.map((id) => markNotificationRead(id, uid)));
  }, [visibleNotifications, uid]);

  const value = useMemo<CampusContextValue>(
    () => ({
      campusOptions,
      selectedCampus,
      setSelectedCampus,
      clinicalNow,
      formattedClinicalClock: formatClinicalDateTime(clinicalNow),
      notifications: visibleNotifications,
      unreadCount,
      markAsRead,
      markAllAsRead,
    }),
    [
      campusOptions,
      selectedCampus,
      setSelectedCampus,
      clinicalNow,
      visibleNotifications,
      unreadCount,
      markAsRead,
      markAllAsRead,
    ]
  );

  return <CampusContext.Provider value={value}>{children}</CampusContext.Provider>;
}

export function useCampus() {
  const ctx = useContext(CampusContext);
  if (!ctx) {
    throw new Error('useCampus must be used within a CampusProvider');
  }
  return ctx;
}
