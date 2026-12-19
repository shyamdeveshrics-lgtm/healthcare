import { useNavigate } from 'react-router-dom';
import { ShieldAlert, LogOut } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useAuth } from '@/contexts/AuthContext';

export function UnauthorizedPage() {
  const { firebaseUser, userProfile, logout } = useAuth();
  const navigate = useNavigate();

  const email = firebaseUser?.email || userProfile?.email || 'this account';

  const handleSignOut = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-screen bg-surface flex items-center justify-center p-gutter-lg">
      <Card padding="lg" className="max-w-md w-full text-center shadow-sm">
        <div className="flex flex-col items-center gap-gutter-md">
          <div className="w-12 h-12 rounded-full bg-error-container text-on-error-container flex items-center justify-center">
            <ShieldAlert className="w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">
              Account Not Authorized
            </h1>
            <p className="font-body text-body-md text-on-surface-variant mt-2">
              <span className="font-label text-on-surface">{email}</span> is not yet provisioned for SmartCare OS clinical access.
            </p>
            <p className="font-body text-body-sm text-outline mt-2">
              Please contact your Hospital Administrator to assign your staff role and activate access.
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() => void handleSignOut()}
            icon={<LogOut className="w-4 h-4" />}
            className="w-full"
          >
            Sign Out &amp; Switch Account
          </Button>
        </div>
      </Card>
    </div>
  );
}
