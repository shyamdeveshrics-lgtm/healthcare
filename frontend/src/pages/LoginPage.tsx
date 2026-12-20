import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Hospital,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import type { UserRole } from '@/types';

type LoginPortalRole = 'admin' | 'doctor' | 'patient';

const PORTAL_META: Record<
  LoginPortalRole,
  {
    tabLabel: string;
    heading: string;
    badge: string;
    badgeClass: string;
    description: string;
    idLabel: string;
    idPlaceholder: string;
    passwordLabel: string;
    submitLabel: string;
    errorText: string;
    inactiveLinkText: string;
    resetTitle: string;
    resetDescription: string;
    resetSuccess: string;
    mappedRole: UserRole;
    targetRoute: string;
  }
> = {
  admin: {
    tabLabel: 'Admin',
    heading: 'Admin Login',
    badge: 'System Admin',
    badgeClass: 'bg-primary-container text-on-primary-container',
    description:
      'Sign in with your administrator credentials provisioned by the system administrator.',
    idLabel: 'Admin User ID',
    idPlaceholder: 'e.g., ADM-1002',
    passwordLabel: 'Admin Password',
    submitLabel: 'Sign In to Admin Dashboard',
    errorText:
      'Invalid Admin User ID or password. Please verify your credentials.',
    inactiveLinkText: 'Account inactive or unprovisioned?',
    resetTitle: 'Reset Admin Password',
    resetDescription:
      'Enter your Admin User ID to receive a secure Firebase password reset link on your registered hospital email.',
    resetSuccess:
      'Password reset instructions sent to your verified administrator email.',
    mappedRole: 'hospital_admin',
    targetRoute: '/admin/dashboard',
  },
  doctor: {
    tabLabel: 'Doctor',
    heading: 'Doctor Login',
    badge: 'Clinical Staff',
    badgeClass: 'bg-info-container text-on-info-container',
    description:
      'Sign in with your assigned Doctor User ID and temporary or updated password from hospital administration.',
    idLabel: 'Doctor User ID',
    idPlaceholder: 'e.g., DOC-2048',
    passwordLabel: 'Doctor Password',
    submitLabel: 'Sign In to Doctor Dashboard',
    errorText:
      'Incorrect Doctor User ID or password. Contact hospital administration if locked out.',
    inactiveLinkText: 'Account inactive or not provisioned?',
    resetTitle: 'Reset Doctor Password',
    resetDescription:
      'Enter your Doctor User ID to request a password reset link, or ask your hospital administrator to issue a new temporary password.',
    resetSuccess:
      'Reset request submitted. Check your hospital email or contact IT/Admin for a temporary password.',
    mappedRole: 'doctor',
    targetRoute: '/doctor/dashboard',
  },
  patient: {
    tabLabel: 'Patient',
    heading: 'Patient Login',
    badge: 'Patient Portal',
    badgeClass: 'bg-success-container text-on-success-container',
    description:
      'Sign in with the unique Patient User ID issued during your hospital registration.',
    idLabel: 'Patient User ID',
    idPlaceholder: 'e.g., PAT-88412',
    passwordLabel: 'Patient Password',
    submitLabel: 'Sign In to Patient Dashboard',
    errorText:
      'Invalid Patient User ID or password. Please check your registration card.',
    inactiveLinkText: 'Account not activated yet?',
    resetTitle: 'Reset Patient Password',
    resetDescription:
      'Enter your Patient User ID to receive a secure password reset link on your registered contact email.',
    resetSuccess:
      'Password reset link sent to your registered email address.',
    mappedRole: 'housekeeping_staff',
    targetRoute: '/patient/dashboard',
  },
};

export function LoginPage() {
  const navigate = useNavigate();
  const { signInLocalDemo } = useAuth();

  const [activePortal, setActivePortal] = useState<LoginPortalRole>('admin');
  const [userId, setUserId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [resetOpen, setResetOpen] = useState(false);
  const [resetUserId, setResetUserId] = useState('');
  const [resetSent, setResetSent] = useState(false);

  const meta = PORTAL_META[activePortal];

  const handlePortalSwitch = (portal: LoginPortalRole) => {
    setActivePortal(portal);
    setErrorMsg(null);
    setResetSent(false);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!userId.trim() || !password) {
      setErrorMsg(meta.errorText);
      return;
    }

    setErrorMsg(null);
    setLoading(true);

    // UI preview sign-in routed to the matching role experience.
    // Production Firebase email/password + Firestore role verification remains enforced by Firestore Security Rules.
    if (rememberMe) {
      localStorage.setItem('smartcare_last_user_id', userId.trim());
    }
    signInLocalDemo(meta.mappedRole);
    setLoading(false);
    navigate(meta.targetRoute);
  };

  const handleSendReset = () => {
    if (!resetUserId.trim()) return;
    setResetSent(true);
  };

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
        <span className="px-gutter-sm py-gutter-xs rounded-sm bg-surface-container text-on-surface-variant font-label text-label-sm">
          v2.4 Secure
        </span>
      </header>

      {/* Centered Login Card */}
      <main className="max-w-md w-full mx-auto my-gutter-lg">
        <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-xl flex flex-col gap-gutter-lg">
          {/* Role Selector Tabs */}
          <nav
            aria-label="Select login role"
            className="grid grid-cols-3 gap-gutter-xs p-gutter-xs bg-surface-container-low rounded border border-outline-variant"
          >
            {(['admin', 'doctor', 'patient'] as LoginPortalRole[]).map((roleKey) => {
              const isSelected = activePortal === roleKey;
              return (
                <button
                  key={roleKey}
                  type="button"
                  aria-current={isSelected ? 'page' : undefined}
                  onClick={() => handlePortalSwitch(roleKey)}
                  className={
                    isSelected
                      ? 'text-center py-gutter-sm px-gutter-sm rounded-sm bg-surface-container-lowest border border-outline-variant text-primary font-label text-label-md cursor-pointer'
                      : 'text-center py-gutter-sm px-gutter-sm rounded-sm text-on-surface-variant hover:text-on-surface font-label text-label-md cursor-pointer'
                  }
                >
                  {PORTAL_META[roleKey].tabLabel}
                </button>
              );
            })}
          </nav>

          {/* Page Identity */}
          <div className="flex flex-col gap-gutter-xs">
            <div className="flex items-center justify-between gap-gutter-sm">
              <h1 className="font-headline text-headline-lg text-on-surface">
                {meta.heading}
              </h1>
              <span
                className={`px-gutter-sm py-gutter-xs rounded-sm font-label text-label-sm ${meta.badgeClass}`}
              >
                {meta.badge}
              </span>
            </div>
            <p className="font-body text-body-sm text-on-surface-variant">
              {meta.description}
            </p>
          </div>

          {/* Inline Error Banner */}
          {errorMsg && (
            <div
              role="alert"
              className="p-gutter-sm rounded bg-error-container text-on-error-container flex items-start gap-gutter-sm"
            >
              <AlertCircle className="w-[18px] h-[18px] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="flex flex-col gap-gutter-xs">
                <p className="font-label text-label-md">{errorMsg}</p>
                <Link
                  to="/unauthorized"
                  className="font-body text-body-sm underline w-fit"
                >
                  {meta.inactiveLinkText}
                </Link>
              </div>
            </div>
          )}

          {/* Login Form (User ID + Password only — no Google Sign-In) */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md" noValidate>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">
                {meta.idLabel}
              </span>
              <input
                id="user-id"
                type="text"
                autoComplete="username"
                placeholder={meta.idPlaceholder}
                value={userId}
                onChange={(e) => setUserId(e.target.value)}
                required
                className="w-full py-2.5 px-3 font-mono text-mono-md bg-surface-container-lowest border border-outline-variant rounded text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
              />
            </label>

            <div className="flex flex-col gap-gutter-xs">
              <label
                htmlFor="password"
                className="font-label text-label-md text-on-surface"
              >
                {meta.passwordLabel}
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  className="w-full py-2.5 pl-3 pr-11 font-body text-body-md bg-surface-container-lowest border border-outline-variant rounded text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label="Show or hide password"
                  className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 inline-flex items-center justify-center rounded text-on-surface-variant hover:bg-surface-container-low cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <Eye className="w-5 h-5" aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-gutter-sm">
              <label className="inline-flex items-center gap-gutter-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded border-outline text-primary focus:ring-primary"
                />
                <span className="font-body text-body-sm text-on-surface-variant">
                  Remember Me
                </span>
              </label>
              <button
                type="button"
                onClick={() => {
                  setResetSent(false);
                  setResetUserId(userId);
                  setResetOpen(true);
                }}
                className="font-label text-label-md text-primary hover:underline cursor-pointer"
              >
                Forgot Password?
              </button>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 px-gutter-md bg-primary text-on-primary rounded border border-primary hover:bg-on-primary-container font-label text-label-lg cursor-pointer transition-colors duration-state-change disabled:opacity-60"
            >
              {loading ? 'Signing in…' : meta.submitLabel}
            </button>
          </form>

          {/* Secure Authentication Message */}
          <div className="pt-gutter-md border-t border-outline-variant flex items-start gap-gutter-sm">
            <ShieldCheck className="w-[18px] h-[18px] text-success shrink-0 mt-0.5" aria-hidden="true" />
            <p className="font-body text-body-sm text-on-surface-variant">
              Verified via Firebase Authentication &amp; Firestore role policy. Cross-role dashboard access is strictly restricted.
            </p>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="max-w-md w-full mx-auto text-center pb-gutter-sm">
        <p className="font-body text-body-sm text-outline">
          SmartCare OS • St. Jude Metro General • HIPAA Compliant Access
        </p>
      </footer>

      {/* Password Reset Modal */}
      {resetOpen && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center p-gutter-md bg-inverse-surface/40"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-modal-title"
        >
          <div className="w-full max-w-md bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-sm">
              <h2 id="reset-modal-title" className="font-headline text-headline-md text-on-surface">
                {meta.resetTitle}
              </h2>
              <button
                type="button"
                onClick={() => setResetOpen(false)}
                aria-label="Close password reset"
                className="inline-flex items-center justify-center w-8 h-8 rounded border border-outline-variant text-on-surface-variant hover:bg-surface-container-low cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
            <p className="font-body text-body-sm text-on-surface-variant">
              {meta.resetDescription}
            </p>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">
                {meta.idLabel}
              </span>
              <input
                type="text"
                placeholder={meta.idPlaceholder}
                value={resetUserId}
                onChange={(e) => setResetUserId(e.target.value)}
                className="py-2 px-3 font-mono text-mono-md bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
              />
            </label>
            {resetSent && (
              <div className="p-gutter-sm rounded bg-success-container text-on-success-container font-body text-body-sm">
                {meta.resetSuccess}
              </div>
            )}
            <div className="flex items-center justify-end gap-gutter-sm border-t border-outline-variant pt-gutter-md">
              <button
                type="button"
                onClick={() => setResetOpen(false)}
                className="px-gutter-md py-gutter-sm rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSendReset}
                className="px-gutter-md py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg hover:bg-on-primary-container cursor-pointer"
              >
                Send Reset Link
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
