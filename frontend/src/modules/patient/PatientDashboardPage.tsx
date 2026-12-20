import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  BedDouble,
  Bell,
  CalendarClock,
  FileText,
  HelpCircle,
  Hospital,
  LogOut,
  Menu,
  Pill,
  UserCircle,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

type PatientSection =
  | 'overview'
  | 'profile'
  | 'appointments'
  | 'records'
  | 'prescriptions'
  | 'admission'
  | 'notifications'
  | 'support';

const NAV_ITEMS: { id: PatientSection; label: string; icon: typeof Activity }[] = [
  { id: 'overview', label: 'Patient Dashboard', icon: Activity },
  { id: 'profile', label: 'My Profile', icon: UserCircle },
  { id: 'appointments', label: 'Appointments', icon: CalendarClock },
  { id: 'records', label: 'Medical Records', icon: FileText },
  { id: 'prescriptions', label: 'Prescriptions', icon: Pill },
  { id: 'admission', label: 'Admission & Bed', icon: BedDouble },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'support', label: 'Help & Support', icon: HelpCircle },
];

export function PatientDashboardPage() {
  const { logout } = useAuth();
  const [section, setSection] = useState<PatientSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen bg-surface text-on-surface font-body antialiased flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className={`${mobileMenuOpen ? 'flex' : 'hidden'} lg:flex w-full lg:w-60 shrink-0 bg-surface-container-lowest border-b lg:border-b-0 lg:border-r border-outline-variant flex-col justify-between`}>
        <div>
          <div className="h-16 px-gutter-md border-b border-outline-variant flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <div className="w-8 h-8 rounded bg-primary text-on-primary flex items-center justify-center shrink-0">
                <Hospital className="w-4 h-4" />
              </div>
              <div>
                <span className="font-title text-title-md text-on-surface block leading-none">SmartCare OS</span>
                <span className="font-label text-label-sm text-outline">Patient Portal</span>
              </div>
            </div>
            <button type="button" onClick={() => setMobileMenuOpen(false)} className="lg:hidden p-1 rounded border border-outline-variant">
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav aria-label="Patient Navigation" className="p-gutter-sm flex flex-col gap-gutter-xs">
            {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
              const active = section === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setSection(id);
                    setMobileMenuOpen(false);
                  }}
                  className={
                    active
                      ? 'flex items-center gap-gutter-sm px-gutter-sm py-gutter-sm rounded bg-primary-container text-on-primary-container font-label text-label-md text-left cursor-pointer'
                      : 'flex items-center gap-gutter-sm px-gutter-sm py-gutter-sm rounded text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface font-body text-body-md text-left cursor-pointer'
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-gutter-md border-t border-outline-variant flex items-center justify-between gap-gutter-sm">
          <div className="min-w-0">
            <p className="font-label text-label-md text-on-surface truncate">Beatrice Holloway</p>
            <p className="font-mono text-mono-sm text-outline truncate">PAT-88412</p>
          </div>
          <Link
            to="/login"
            onClick={() => void logout()}
            title="Sign out"
            className="p-2 rounded border border-outline-variant text-on-surface-variant hover:bg-surface-container-low"
          >
            <LogOut className="w-4 h-4" />
          </Link>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-surface-container-lowest border-b border-outline-variant px-gutter-lg flex items-center justify-between gap-gutter-md sticky top-0 z-20">
          <div className="flex items-center gap-gutter-sm">
            <button type="button" onClick={() => setMobileMenuOpen(true)} className="lg:hidden p-2 rounded border border-outline-variant">
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="font-title text-title-md text-on-surface">
              {NAV_ITEMS.find((n) => n.id === section)?.label}
            </h1>
          </div>
          <span className="px-gutter-sm py-gutter-xs rounded-sm bg-success-container text-on-success-container font-label text-label-sm">
            UI Preview • Sample Data
          </span>
        </header>

        <main className="flex-1 p-gutter-lg max-w-[1440px] w-full mx-auto flex flex-col gap-section">
          {/* Summary Cards */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md">
              <p className="font-label text-label-md text-on-surface-variant">Admission Status</p>
              <p className="font-headline text-headline-md text-success mt-1">Admitted</p>
              <p className="font-mono text-mono-sm text-outline">Cardiology 3B • CARD-301</p>
            </article>
            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md">
              <p className="font-label text-label-md text-on-surface-variant">Attending Physician</p>
              <p className="font-headline text-headline-md text-on-surface mt-1">Dr. Elena Vance</p>
              <p className="font-body text-body-sm text-on-surface-variant">Interventional Cardiology</p>
            </article>
            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md">
              <p className="font-label text-label-md text-on-surface-variant">Next Appointment</p>
              <p className="font-headline text-headline-md text-primary mt-1 tabular-nums">Dec 22 • 10:30</p>
              <p className="font-body text-body-sm text-on-surface-variant">Post-PCI Follow-up</p>
            </article>
            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md">
              <p className="font-label text-label-md text-on-surface-variant">Active Prescriptions</p>
              <p className="font-headline text-headline-md text-on-surface mt-1 tabular-nums">3</p>
              <p className="font-body text-body-sm text-on-surface-variant">Last updated today</p>
            </article>
          </section>

          <section className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
              <h2 className="font-title text-title-md text-on-surface border-b border-outline-variant pb-gutter-sm">
                Active Prescriptions
              </h2>
              <ul className="divide-y divide-outline-variant">
                <li className="py-gutter-sm flex items-center justify-between">
                  <div>
                    <p className="font-label text-label-md text-on-surface">Aspirin 81 mg</p>
                    <p className="font-body text-body-sm text-on-surface-variant">Once daily with breakfast</p>
                  </div>
                  <span className="px-gutter-sm py-gutter-xs rounded-sm bg-success-container text-on-success-container font-label text-label-sm">Active</span>
                </li>
                <li className="py-gutter-sm flex items-center justify-between">
                  <div>
                    <p className="font-label text-label-md text-on-surface">Atorvastatin 40 mg</p>
                    <p className="font-body text-body-sm text-on-surface-variant">Once daily at bedtime</p>
                  </div>
                  <span className="px-gutter-sm py-gutter-xs rounded-sm bg-success-container text-on-success-container font-label text-label-sm">Active</span>
                </li>
                <li className="py-gutter-sm flex items-center justify-between">
                  <div>
                    <p className="font-label text-label-md text-on-surface">Metoprolol 25 mg</p>
                    <p className="font-body text-body-sm text-on-surface-variant">Twice daily</p>
                  </div>
                  <span className="px-gutter-sm py-gutter-xs rounded-sm bg-success-container text-on-success-container font-label text-label-sm">Active</span>
                </li>
              </ul>
            </article>

            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
              <h2 className="font-title text-title-md text-on-surface border-b border-outline-variant pb-gutter-sm">
                Recent Medical Records
              </h2>
              <ul className="divide-y divide-outline-variant">
                <li className="py-gutter-sm flex items-center justify-between">
                  <div>
                    <p className="font-label text-label-md text-on-surface">12-Lead ECG Summary</p>
                    <p className="font-body text-body-sm text-on-surface-variant">Cardiology Lab • Verified</p>
                  </div>
                  <span className="font-mono text-mono-sm text-outline tabular-nums">Dec 19</span>
                </li>
                <li className="py-gutter-sm flex items-center justify-between">
                  <div>
                    <p className="font-label text-label-md text-on-surface">Lipid Panel &amp; CBC</p>
                    <p className="font-body text-body-sm text-on-surface-variant">Clinical Pathology • Normal Range</p>
                  </div>
                  <span className="font-mono text-mono-sm text-outline tabular-nums">Dec 18</span>
                </li>
              </ul>
            </article>
          </section>
        </main>
      </div>
    </div>
  );
}
