import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, ShieldCheck, AlertCircle } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useAuth } from '@/contexts/AuthContext';
import { isFirebaseConfigured, useEmulators } from '@/firebase/config';

export function LoginPage() {
  const {
    isAuthenticated,
    isAuthorized,
    isUnauthorized,
    loading,
    authError,
    signInWithGoogle,
    signInLocalDemo,
    defaultRoute,
  } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (loading) return;
    if (isAuthenticated && isAuthorized) {
      navigate(defaultRoute, { replace: true });
    } else if (isAuthenticated && isUnauthorized) {
      navigate('/unauthorized', { replace: true });
    }
  }, [loading, isAuthenticated, isAuthorized, isUnauthorized, defaultRoute, navigate]);

  const showDemoOption = !isFirebaseConfigured || useEmulators;

  return (
    <div className="min-h-screen bg-surface flex flex-col items-center justify-center p-gutter-lg">
      <div className="w-full max-w-md flex flex-col gap-gutter-lg">
        <div className="flex flex-col items-center text-center gap-gutter-sm">
          <div className="w-12 h-12 rounded-md bg-primary text-on-primary flex items-center justify-center shadow-sm">
            <Building2 className="w-7 h-7" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">
              SmartCare OS
            </h1>
            <p className="font-body text-body-md text-on-surface-variant mt-1">
              Intelligent Hospital Operations &amp; Bed Turnaround Platform
            </p>
          </div>
        </div>

        <Card padding="lg" className="shadow-sm">
          <div className="flex flex-col gap-gutter-md">
            <div className="flex items-start gap-gutter-sm p-gutter-sm rounded bg-info-container/60 border border-info/20">
              <ShieldCheck className="w-5 h-5 text-info shrink-0 mt-0.5" aria-hidden="true" />
              <p className="font-body text-body-sm text-on-info-container">
                Role-based clinical access is verified against your hospital directory account upon sign-in.
              </p>
            </div>

            {authError && (
              <div
                role="alert"
                className="flex items-start gap-gutter-sm p-gutter-sm rounded bg-error-container border border-error/30 text-on-error-container"
              >
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
                <p className="font-body text-body-sm">{authError}</p>
              </div>
            )}

            <Button
              variant="primary"
              size="lg"
              loading={loading}
              onClick={() => void signInWithGoogle()}
              className="w-full"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
                />
              </svg>
              Sign in with Google
            </Button>

            {showDemoOption && (
              <div className="pt-gutter-sm border-t border-outline-variant flex flex-col gap-gutter-xs">
                <p className="font-label text-label-sm text-outline uppercase text-center">
                  Local / Emulator Quick Access
                </p>
                <Button
                  variant="secondary"
                  size="md"
                  onClick={() => signInLocalDemo('hospital_admin')}
                  className="w-full"
                >
                  Continue as Local Admin (Demo)
                </Button>
              </div>
            )}
          </div>
        </Card>

        <p className="text-center font-body text-body-sm text-outline">
          St. Jude Metro General • Clinical Operations Security Gateway
        </p>
      </div>
    </div>
  );
}
