import { Link } from 'react-router-dom';
import { Hospital, ShieldX } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

export function UnauthorizedPage() {
  const { logout } = useAuth();

  return (
    <div className="min-h-screen bg-surface text-on-surface font-body antialiased flex flex-col justify-between p-gutter-lg">
      {/* Top Brand Header */}
      <header className="max-w-md w-full mx-auto flex items-center justify-between pt-gutter-sm">
        <div className="flex items-center gap-gutter-sm">
          <div className="w-9 h-9 rounded bg-primary text-on-primary flex items-center justify-center shrink-0">
            <Hospital className="w-5 h-5" aria-hidden="true" />
          </div>
          <div>
            <span className="font-title text-title-md text-on-surface block leading-none">
              SmartCare OS
            </span>
            <span className="font-label text-label-sm text-outline">
              Hospital Operations Platform
            </span>
          </div>
        </div>
        <span className="px-gutter-sm py-gutter-xs rounded-sm bg-error-container text-on-error-container font-label text-label-sm">
          Access Restricted
        </span>
      </header>

      {/* Centered Authorization Error Card */}
      <main className="max-w-md w-full mx-auto my-gutter-lg">
        <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-lg">
          <div className="w-12 h-12 rounded-md bg-error-container text-on-error-container flex items-center justify-center">
            <ShieldX className="w-7 h-7" aria-hidden="true" />
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg text-on-surface">
              Account Not Authorized
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              This User ID is currently inactive, unprovisioned, or lacks verified permissions for the requested role dashboard in Firestore.
            </p>
          </div>

          <dl className="bg-surface-container-low border border-outline-variant rounded p-gutter-md flex flex-col gap-gutter-sm">
            <div className="flex items-center justify-between gap-gutter-sm">
              <dt className="font-label text-label-sm text-outline">Status Code</dt>
              <dd className="font-mono text-mono-sm text-on-error-container">
                AUTH_ROLE_UNPROVISIONED
              </dd>
            </div>
            <div className="flex items-center justify-between gap-gutter-sm">
              <dt className="font-label text-label-sm text-outline">Verification</dt>
              <dd className="font-body text-body-sm text-on-surface">
                Firebase Auth / Firestore Policy
              </dd>
            </div>
          </dl>

          <div className="flex flex-col gap-gutter-sm">
            <p className="font-label text-label-md text-on-surface">
              What to do next:
            </p>
            <ul className="flex flex-col gap-gutter-xs font-body text-body-sm text-on-surface-variant">
              <li>
                • <strong>Doctors &amp; Staff:</strong> Contact your hospital administrator to provision your User ID and reset your temporary password.
              </li>
              <li>
                • <strong>Patients:</strong> Confirm your Patient User ID from your registration summary or visit the front desk.
              </li>
            </ul>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
            <Link
              to="/login"
              onClick={() => void logout()}
              className="flex-1 text-center py-2.5 px-gutter-md bg-primary text-on-primary rounded border border-primary hover:bg-on-primary-container font-label text-label-lg"
            >
              Return to Login
            </Link>
            <Link
              to="/login"
              className="flex-1 text-center py-2.5 px-gutter-md bg-surface-container-lowest text-on-surface rounded border border-outline-variant hover:bg-surface-container-low font-label text-label-lg"
            >
              Switch Role
            </Link>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="max-w-md w-full mx-auto text-center pb-gutter-sm">
        <p className="font-body text-body-sm text-outline">
          SmartCare OS • St. Jude Metro General • HIPAA Compliant Access
        </p>
      </footer>
    </div>
  );
}
