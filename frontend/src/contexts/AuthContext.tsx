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
import {
  auth,
  db,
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

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isUnauthorized, setIsUnauthorized] = useState(false);

  const resolveUserProfile = useCallback(async (user: User) => {
    setAuthError(null);
    setIsUnauthorized(false);

    const userEmail = (user.email || '').toLowerCase().trim();

    // Spark-plan authorization: verify strictly against Firestore `users/{uid}` or pre-provisioned `staff` docs.
    // Users can never self-assign admin roles; initial hospital_admin must be provisioned via Firebase Console.
    try {
      const userSnap = await getDoc(doc(db, 'users', user.uid));
      if (userSnap.exists()) {
        const existing = userSnap.data() as UserProfile;
        if (existing.authorized && existing.active && existing.role) {
          setUserProfile({ ...existing, id: user.uid, uid: user.uid });
          try {
            await setDoc(
              doc(db, 'users', user.uid),
              { lastLoginAt: serverTimestamp(), updatedAt: serverTimestamp() },
              { merge: true }
            );
          } catch {
            // Non-blocking login timestamp update
          }
          return;
        }
      }
    } catch {
      // Fall through to staff directory lookup
    }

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
              // Firestore rules may require admin-managed users/{uid} creation
            }
            return;
          }
        }
      } catch {
        // Query denied or failed; deny access below
      }
    }

    // Account is not provisioned in Firestore `users` or `staff`
    setUserProfile(null);
    setIsUnauthorized(true);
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
