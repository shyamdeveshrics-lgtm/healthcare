import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  BedDouble,
  Bell,
  CalendarClock,
  ClipboardList,
  FileText,
  Hospital,
  LogOut,
  Menu,
  Stethoscope,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

type DoctorSection =
  | 'overview'
  | 'patients'
  | 'records'
  | 'appointments'
  | 'bed-requests'
  | 'emergency'
  | 'availability'
  | 'notifications'
  | 'profile';

const NAV_ITEMS: { id: DoctorSection; label: string; icon: typeof Activity }[] = [
  { id: 'overview', label: 'Doctor Dashboard', icon: Activity },
  { id: 'patients', label: 'My Patients', icon: Users },
  { id: 'records', label: 'Medical Records', icon: FileText },
  { id: 'appointments', label: 'Appointments', icon: CalendarClock },
  { id: 'bed-requests', label: 'Bed Requests', icon: BedDouble },
  { id: 'emergency', label: 'Emergency Cases', icon: Stethoscope },
  { id: 'availability', label: 'Availability', icon: ClipboardList },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'profile', label: 'Profile', icon: UserCircle },
];

const SAMPLE_PATIENTS = [
  { id: 'PAT-88412', name: 'Arthur Pendelton', bed: 'ICU-401', diagnosis: 'ARDS Monitoring', acuity: 'Critical', updated: '10:24' },
  { id: 'PAT-88419', name: 'Beatrice Holloway', bed: 'CARD-301', diagnosis: 'Post-PCI Follow-up', acuity: 'High', updated: '10:15' },
  { id: 'PAT-88431', name: 'Diana Rosslyn', bed: 'CARD-302', diagnosis: 'AFib w/ RVR', acuity: 'Moderate', updated: '09:40' },
];

const SAMPLE_APPOINTMENTS = [
  { time: '11:00', patient: 'Edward Vance', reason: 'Neuro Telemetry Review', status: 'Confirmed' },
  { time: '11:45', patient: 'Hannah Abbott', reason: 'Admission Consultation', status: 'Waiting' },
  { time: '14:15', patient: 'Fiona Gallagher', reason: 'Post-Op Discharge Check', status: 'Scheduled' },
];

export function DoctorDashboardPage() {
  const { logout } = useAuth();
  const [section, setSection] = useState<DoctorSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [onDuty, setOnDuty] = useState(true);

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
                <span className="font-label text-label-sm text-outline">Doctor Portal</span>
              </div>
            </div>
            <button type="button" onClick={() => setMobileMenuOpen(false)} className="lg:hidden p-1 rounded border border-outline-variant">
              <X className="w-4 h-4" />
            </button>
          </div>

          <nav aria-label="Doctor Navigation" className="p-gutter-sm flex flex-col gap-gutter-xs">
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
            <p className="font-label text-label-md text-on-surface truncate">Dr. Marcus Chen</p>
            <p className="font-body text-body-sm text-outline truncate">Critical Care • DOC-2048</p>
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
          <div className="flex items-center gap-gutter-sm">
            <span className="px-gutter-sm py-gutter-xs rounded-sm bg-info-container text-on-info-container font-label text-label-sm">
              UI Preview • Sample Data
            </span>
            <button
              type="button"
              onClick={() => setOnDuty((prev) => !prev)}
              className={`px-gutter-sm py-1.5 rounded font-label text-label-sm border cursor-pointer ${
                onDuty
                  ? 'bg-success-container text-on-success-container border-success'
                  : 'bg-surface-container text-on-surface-variant border-outline-variant'
              }`}
            >
              {onDuty ? 'On Floor' : 'Off Duty'}
            </button>
          </div>
        </header>

        <main className="flex-1 p-gutter-lg max-w-[1440px] w-full mx-auto flex flex-col gap-section">
          {/* KPI Strip */}
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md">
              <p className="font-label text-label-md text-on-surface-variant">Assigned Patients</p>
              <p className="font-headline text-headline-lg text-on-surface tabular-nums mt-1">12</p>
              <p className="font-body text-body-sm text-on-surface-variant">2 Critical • 4 High Acuity</p>
            </article>
            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md">
              <p className="font-label text-label-md text-on-surface-variant">Today&apos;s Appointments</p>
              <p className="font-headline text-headline-lg text-primary tabular-nums mt-1">7</p>
              <p className="font-body text-body-sm text-on-surface-variant">Next at 11:00</p>
            </article>
            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md">
              <p className="font-label text-label-md text-on-surface-variant">Pending Bed Requests</p>
              <p className="font-headline text-headline-lg text-warning tabular-nums mt-1">2</p>
              <p className="font-body text-body-sm text-on-surface-variant">1 ICU • 1 Telemetry</p>
            </article>
            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md">
              <p className="font-label text-label-md text-on-surface-variant">Emergency Consults</p>
              <p className="font-headline text-headline-lg text-error tabular-nums mt-1">1</p>
              <p className="font-body text-body-sm text-on-surface-variant">ED Trauma Bay 1</p>
            </article>
          </section>

          <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md">
            {/* Patients Table */}
            <div className="lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden">
              <div className="px-gutter-md py-gutter-sm border-b border-outline-variant flex items-center justify-between">
                <h2 className="font-title text-title-md text-on-surface">Active Patient List</h2>
                <span className="font-mono text-mono-sm text-outline">ICU / Cardiology</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="bg-surface-container-low border-b border-outline-variant">
                    <tr>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">Patient</th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">Bed</th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">Diagnosis</th>
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">Acuity</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant">
                    {SAMPLE_PATIENTS.map((p) => (
                      <tr key={p.id} className="hover:bg-surface-container-low">
                        <td className="px-gutter-md py-gutter-sm">
                          <p className="font-label text-label-md text-on-surface">{p.name}</p>
                          <p className="font-mono text-mono-sm text-outline">{p.id}</p>
                        </td>
                        <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-on-surface">{p.bed}</td>
                        <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-on-surface-variant">{p.diagnosis}</td>
                        <td className="px-gutter-md py-gutter-sm">
                          <span className={`px-gutter-sm py-gutter-xs rounded-sm font-label text-label-sm ${
                            p.acuity === 'Critical'
                              ? 'bg-error-container text-on-error-container'
                              : p.acuity === 'High'
                              ? 'bg-warning-container text-on-warning-container'
                              : 'bg-info-container text-on-info-container'
                          }`}>
                            {p.acuity}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Appointments Card */}
            <div className="lg:col-span-5 bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
              <h2 className="font-title text-title-md text-on-surface border-b border-outline-variant pb-gutter-sm">
                Upcoming Appointments
              </h2>
              <ul className="divide-y divide-outline-variant">
                {SAMPLE_APPOINTMENTS.map((a) => (
                  <li key={a.time} className="py-gutter-sm flex items-center justify-between gap-gutter-sm">
                    <div>
                      <p className="font-label text-label-md text-on-surface">{a.patient}</p>
                      <p className="font-body text-body-sm text-on-surface-variant">{a.reason}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-mono-sm text-on-surface tabular-nums">{a.time}</p>
                      <span className="font-label text-label-sm text-primary">{a.status}</span>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
