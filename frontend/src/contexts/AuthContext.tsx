import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { collection, doc, getDoc, getDocs, limit, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import {
  auth,
  db,
  functions,
  googleProvider,
  isFirebaseConfigured,
  useEmulators,
} from '@/firebase/config';
import {
  canAccessModule,
  getDefaultRouteForRole,
  hasPermission,
  ROLE_LABELS,
  type AppModule,
  type Permission,
} from '@/lib/rbac';
import type { UserProfile, UserRole } from '@/types';

interface SyncUserResponse {
  authorized: boolean;
  active: boolean;
  role: UserRole | null;
  department?: string;
  displayName?: string;
  email?: string;
  photoURL?: string;
  staffId?: string | null;
  message?: string;
}

interface AuthContextValue {
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  loading: boolean;
  authError: string | null;
  isAuthenticated: boolean;
  isAuthorized: boolean;
  isUnauthorized: boolean;
  role: UserRole | null;
  roleLabel: string;
  signInWithGoogle: () => Promise<void>;
  signInLocalDemo: (role?: UserRole) => void;
  logout: () => Promise<void>;
  hasPermission: (permission: Permission) => boolean;
  canAccessModule: (module: AppModule) => boolean;
  defaultRoute: string;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const DEMO_SESSION_KEY = 'smartcare_demo_profile';

function isFunctionsOfflineError(err: unknown): boolean {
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isUnauthorized, setIsUnauthorized] = useState(false);

  const resolveUserProfile = useCallback(async (user: User) => {
    setAuthError(null);
    setIsUnauthorized(false);

    try {
      const syncFn = httpsCallable<Record<string, never>, SyncUserResponse>(
        functions,
        'syncUserOnSignIn'
      );
      const result = await syncFn({});
      const data = result.data;

      if (!data.authorized || !data.active || !data.role) {
        setUserProfile(null);
        setIsUnauthorized(true);
        return;
      }

      setUserProfile({
        id: user.uid,
        uid: user.uid,
        email: data.email || user.email || '',
        displayName: data.displayName || user.displayName || 'Hospital User',
        photoURL: data.photoURL || user.photoURL || '',
        role: data.role,
        department: data.department || 'Administration',
        active: true,
        authorized: true,
        staffId: data.staffId || undefined,
      });
    } catch (err) {
      if (isFunctionsOfflineError(err) || useEmulators || !isFirebaseConfigured) {
        const userEmail = (user.email || '').toLowerCase().trim();

        // Fallback when Functions emulator/backend is offline:
        // 1. Check Firestore `users/{uid}`
        try {
          const userSnap = await getDoc(doc(db, 'users', user.uid));
          if (userSnap.exists()) {
            const existing = userSnap.data() as UserProfile;
            if (existing.authorized && existing.active && existing.role) {
              setUserProfile({ ...existing, id: user.uid, uid: user.uid });
              return;
            }
          }
        } catch {
          // Firestore may be offline or rules may deny until profile exists
        }

        // 2. Check Firestore `staff` collection by verified email
        if (userEmail) {
          try {
            const staffSnap = await getDocs(
              query(collection(db, 'staff'), where('email', '==', userEmail), limit(1))
            );
            if (!staffSnap.empty) {
              const staffDoc = staffSnap.docs[0];
              const staffData = staffDoc.data() as {
                role?: UserRole;
                active?: boolean;
                department?: string;
                fullName?: string;
              };
              if (staffData.active !== false && staffData.role) {
                const staffProfile: UserProfile = {
                  id: user.uid,
                  uid: user.uid,
                  email: userEmail,
                  displayName: user.displayName || staffData.fullName || 'Hospital Staff',
                  photoURL: user.photoURL || '',
                  role: staffData.role,
                  department: staffData.department || 'Administration',
                  active: true,
                  authorized: true,
                  staffId: staffDoc.id,
                };
                setUserProfile(staffProfile);
                try {
                  await setDoc(
                    doc(db, 'users', user.uid),
                    { ...staffProfile, lastLoginAt: serverTimestamp(), updatedAt: serverTimestamp() },
                    { merge: true }
                  );
                } catch {
                  // Ignore write errors if Firestore rules reject client-side role write
                }
                return;
              }
            }
          } catch {
            // Firestore query failed or offline; continue to configured test admin check
          }
        }

        // 3. Check configured testing admin email (VITE_TEST_ADMIN_EMAIL)
        const testAdminEmail = (import.meta.env.VITE_TEST_ADMIN_EMAIL || '').toLowerCase().trim();
        const allowLocalAdmin =
          (testAdminEmail && userEmail === testAdminEmail) ||
          useEmulators ||
          !isFirebaseConfigured;

        if (allowLocalAdmin) {
          const fallbackProfile: UserProfile = {
            id: user.uid,
            uid: user.uid,
            email: user.email || 'admin@smartcare.org',
            displayName: user.displayName || 'Hospital Administrator',
            photoURL: user.photoURL || '',
            role: 'hospital_admin',
            department: 'Administration',
            active: true,
            authorized: true,
          };
          setUserProfile(fallbackProfile);
          try {
            await setDoc(
              doc(db, 'users', user.uid),
              { ...fallbackProfile, lastLoginAt: serverTimestamp(), updatedAt: serverTimestamp() },
              { merge: true }
            );
          } catch {
            // Ignore write errors if Firestore is offline
          }
          return;
        }

        setUserProfile(null);
        setIsUnauthorized(true);
        return;
      }

      setAuthError(
        err instanceof Error ? err.message : 'Unable to verify account authorization.'
      );
      setUserProfile(null);
    }
  }, []);

  useEffect(() => {
    const savedDemo = sessionStorage.getItem(DEMO_SESSION_KEY);
    if (savedDemo && !isFirebaseConfigured) {
      try {
        const parsed = JSON.parse(savedDemo) as UserProfile;
        setUserProfile(parsed);
        setLoading(false);
      } catch {
        sessionStorage.removeItem(DEMO_SESSION_KEY);
      }
    }

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await resolveUserProfile(user);
      } else if (!sessionStorage.getItem(DEMO_SESSION_KEY)) {
        setUserProfile(null);
        setIsUnauthorized(false);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [resolveUserProfile]);

  const signInWithGoogle = useCallback(async () => {
    if (!isFirebaseConfigured && !useEmulators) {
      setAuthError(
        'Firebase credentials are not configured yet. Add your Firebase config to frontend/.env.local (see .env.example) or click "Continue as Local Admin (Demo)" below to explore the app.'
      );
      return;
    }
    setLoading(true);
    setAuthError(null);
    setIsUnauthorized(false);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await resolveUserProfile(cred.user);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Google Sign-In failed. Please try again.';
      setAuthError(message);
    } finally {
      setLoading(false);
    }
  }, [resolveUserProfile]);

  const signInLocalDemo = useCallback((role: UserRole = 'hospital_admin') => {
    const demoProfile: UserProfile = {
      id: `demo-${role}`,
      uid: `demo-${role}`,
      email: `${role.replace('_', '.')}@smartcare.org`,
      displayName:
        role === 'hospital_admin'
          ? 'Dr. Elena Vance'
          : role === 'housekeeping_staff'
          ? 'Mateo Silva'
          : `Demo ${ROLE_LABELS[role]}`,
      role,
      department: role === 'housekeeping_staff' ? 'Environmental Services' : 'Administration',
      active: true,
      authorized: true,
    };
    sessionStorage.setItem(DEMO_SESSION_KEY, JSON.stringify(demoProfile));
    setUserProfile(demoProfile);
    setIsUnauthorized(false);
    setAuthError(null);
  }, []);

  const logout = useCallback(async () => {
    sessionStorage.removeItem(DEMO_SESSION_KEY);
    setUserProfile(null);
    setIsUnauthorized(false);
    setAuthError(null);
    try {
      await signOut(auth);
    } catch {
      // Ignore if in local demo mode
    }
  }, []);

  const role = userProfile?.role ?? null;

  const value = useMemo<AuthContextValue>(
    () => ({
      firebaseUser,
      userProfile,
      loading,
      authError,
      isAuthenticated: Boolean(firebaseUser || userProfile),
      isAuthorized: Boolean(userProfile?.authorized && userProfile?.active),
      isUnauthorized,
      role,
      roleLabel: role ? ROLE_LABELS[role] : 'Guest',
      signInWithGoogle,
      signInLocalDemo,
      logout,
      hasPermission: (permission: Permission) => hasPermission(role, permission),
      canAccessModule: (module: AppModule) => canAccessModule(role, module),
      defaultRoute: getDefaultRouteForRole(role),
    }),
    [
      firebaseUser,
      userProfile,
      loading,
      authError,
      isUnauthorized,
      role,
      signInWithGoogle,
      signInLocalDemo,
      logout,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
