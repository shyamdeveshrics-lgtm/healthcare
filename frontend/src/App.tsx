import { lazy, Suspense, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { CampusProvider } from '@/contexts/CampusContext';
import { AppLayout } from '@/layouts/AppLayout';
import type { AppModule } from '@/lib/rbac';
import { LoginPage } from '@/pages/LoginPage';
import { UnauthorizedPage } from '@/pages/UnauthorizedPage';

const DashboardPage = lazy(() =>
  import('@/modules/dashboard/DashboardPage').then((m) => ({
    default: m.DashboardPage ?? m.default,
  }))
);
const BedManagementPage = lazy(() =>
  import('@/modules/beds/BedManagementPage').then((m) => ({
    default: m.BedManagementPage ?? m.default,
  }))
);
const CleaningTurnaroundPage = lazy(() =>
  import('@/modules/cleaning/CleaningTurnaroundPage').then((m) => ({
    default: m.CleaningTurnaroundPage ?? m.default,
  }))
);
const HousekeepingMobilePage = lazy(() =>
  import('@/modules/housekeeping/HousekeepingMobilePage').then((m) => ({
    default: m.HousekeepingMobilePage ?? m.default,
  }))
);
const ResourceManagementPage = lazy(() =>
  import('@/modules/resources/ResourceManagementPage').then((m) => ({
    default: m.ResourceManagementPage ?? m.default,
  }))
);
const StaffManagementPage = lazy(() =>
  import('@/modules/staff/StaffManagementPage').then((m) => ({
    default: m.StaffManagementPage ?? m.default,
  }))
);
const SettingsPage = lazy(() =>
  import('@/modules/settings/SettingsPage').then((m) => ({
    default: m.SettingsPage ?? m.default,
  }))
);
const DoctorDashboardPage = lazy(() =>
  import('@/modules/doctor/DoctorDashboardPage').then((m) => ({
    default: m.DoctorDashboardPage,
  }))
);
const PatientDashboardPage = lazy(() =>
  import('@/modules/patient/PatientDashboardPage').then((m) => ({
    default: m.PatientDashboardPage,
  }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

function FullPageLoader() {
  return (
    <div className="min-h-screen bg-surface flex items-center justify-center">
      <div className="flex flex-col items-center gap-gutter-sm">
        <div className="w-8 h-8 rounded-full border-2 border-primary border-t-transparent animate-spin" />
        <p className="font-body text-body-sm text-on-surface-variant">
          Loading SmartCare OS…
        </p>
      </div>
    </div>
  );
}

function ProtectedRoute({
  module,
  children,
}: {
  module?: AppModule;
  children: ReactNode;
}) {
  const { loading, isAuthenticated, isAuthorized, isUnauthorized, canAccessModule, defaultRoute } =
    useAuth();

  if (loading) {
    return <FullPageLoader />;
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (isUnauthorized || !isAuthorized) {
    return <Navigate to="/unauthorized" replace />;
  }

  if (module && !canAccessModule(module)) {
    return <Navigate to={defaultRoute} replace />;
  }

  return <>{children}</>;
}

export function AppRoutes() {
  return (
    <Suspense fallback={<FullPageLoader />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/unauthorized" element={<UnauthorizedPage />} />
        <Route path="/doctor/dashboard" element={<DoctorDashboardPage />} />
        <Route path="/patient/dashboard" element={<PatientDashboardPage />} />

        <Route
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route
            path="/"
            element={
              <ProtectedRoute module="dashboard">
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/dashboard"
            element={
              <ProtectedRoute module="dashboard">
                <DashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/beds"
            element={
              <ProtectedRoute module="beds">
                <BedManagementPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/cleaning"
            element={
              <ProtectedRoute module="cleaning">
                <CleaningTurnaroundPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/housekeeping"
            element={
              <ProtectedRoute module="housekeeping">
                <HousekeepingMobilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/resources"
            element={
              <ProtectedRoute module="resources">
                <ResourceManagementPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/staff"
            element={
              <ProtectedRoute module="staff">
                <StaffManagementPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/settings"
            element={
              <ProtectedRoute module="settings">
                <SettingsPage />
              </ProtectedRoute>
            }
          />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <CampusProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </CampusProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}

export default App;
