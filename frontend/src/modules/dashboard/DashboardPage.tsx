import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BedDouble,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Cpu,
  Plus,
  Sparkles,
  Users,
  Wrench,
} from 'lucide-react';
import {
  Button,
  Card,
  Drawer,
  EmptyState,
  StatusBadge,
} from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useCampus } from '@/contexts/CampusContext';
import { useHospitalData } from '@/hooks/useHospitalData';
import { allocateBed } from '@/services/firestoreService';
import { formatClinicalTime } from '@/lib/utils';
import type { Bed, CleaningRequest, Equipment } from '@/types';

type DrawerContext =
  | { kind: 'kpi'; title: string; subtitle: string; items: { label: string; value: string; badge?: string }[] }
  | { kind: 'department'; department: string }
  | { kind: 'emergency_allocate'; preselectedBedId?: string }
  | { kind: 'task'; title: string; description: string; linkTo: string; linkLabel: string }
  | null;

const TREND_HOURS = [
  { label: '02h', offset: -10 },
  { label: '04h', offset: -8 },
  { label: '06h', offset: -5 },
  { label: '08h', offset: -2 },
  { label: '09h', offset: 2 },
  { label: '10h', offset: 5 },
  { label: '12h', offset: 1 },
  { label: 'Now', offset: 0 },
];

export function DashboardPage() {
  const { userProfile, hasPermission } = useAuth();
  const { selectedCampus } = useCampus();
  const {
    beds,
    wards,
    departments,
    cleaningRequests,
    staff,
    doctors,
    equipment,
    notifications,
    auditLogs,
    settings,
  } = useHospitalData();

  const [selectedDepartment, setSelectedDepartment] = useState<string>('All');
  const [selectedWard, setSelectedWard] = useState<string>('All');
  const [dateWindow, setDateWindow] = useState<'today' | '12h' | '24h'>('today');
  const [drawerState, setDrawerState] = useState<DrawerContext>(null);

  // Quick Emergency Allocation form state inside drawer
  const [allocBedId, setAllocBedId] = useState<string>('');
  const [allocPatientName, setAllocPatientName] = useState('');
  const [allocMrn, setAllocMrn] = useState('');
  const [allocDiagnosis, setAllocDiagnosis] = useState('Acute Trauma / Critical Observation');
  const [allocLoading, setAllocLoading] = useState(false);
  const [allocFeedback, setAllocFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const canAdmit = hasPermission('admit:patients');

  const departmentNames = useMemo(() => {
    const names = new Set<string>(departments.map((d) => d.name));
    beds.forEach((b) => names.add(b.department));
    return Array.from(names).sort();
  }, [departments, beds]);

  const wardOptions = useMemo(() => {
    return wards
      .filter((w) => selectedDepartment === 'All' || w.department === selectedDepartment)
      .map((w) => w.name)
      .sort();
  }, [wards, selectedDepartment]);

  const filteredBeds = useMemo(() => {
    return beds.filter((b) => {
      if (selectedDepartment !== 'All' && b.department !== selectedDepartment) return false;
      if (selectedWard !== 'All' && b.wardName !== selectedWard) return false;
      return true;
    });
  }, [beds, selectedDepartment, selectedWard]);

  const filteredCleaning = useMemo(() => {
    return cleaningRequests.filter((c) => {
      if (selectedDepartment !== 'All' && c.department !== selectedDepartment) return false;
      if (selectedWard !== 'All' && c.wardName !== selectedWard) return false;
      return true;
    });
  }, [cleaningRequests, selectedDepartment, selectedWard]);

  const filteredEquipment = useMemo(() => {
    return equipment.filter((e) => {
      if (selectedDepartment !== 'All' && e.department !== selectedDepartment) return false;
      return true;
    });
  }, [equipment, selectedDepartment]);

  // KPI Metrics
  const kpis = useMemo(() => {
    const totalBeds = filteredBeds.length;
    const occupiedBeds = filteredBeds.filter((b) => b.status === 'Occupied').length;
    const availableBeds = filteredBeds.filter((b) => b.status === 'Available');
    const icuAvailable = availableBeds.filter(
      (b) => b.department === 'Intensive Care' || b.bedType === 'ICU Telemetry' || b.bedType === 'Negative Pressure'
    ).length;
    const generalAvailable = availableBeds.length - icuAvailable;

    const occupancyPct = totalBeds > 0 ? ((occupiedBeds / totalBeds) * 100).toFixed(1) : '0.0';

    const completedCleaning = filteredCleaning.filter(
      (c) => (c.status === 'Verified' || c.status === 'Completed') && typeof c.actualMinutes === 'number'
    );
    const avgTurnaround =
      completedCleaning.length > 0
        ? Math.round(
            completedCleaning.reduce((sum, c) => sum + (c.actualMinutes || c.estimatedMinutes), 0) /
              completedCleaning.length
          )
        : 24;

    const slaTarget = settings.targetCleaningTurnaroundMinutes || 30;
    const slaDelta = slaTarget - avgTurnaround;

    const activeCleaning = filteredCleaning.filter(
      (c) => c.status !== 'Verified' && c.status !== 'Completed'
    );
    const pendingCleaning = filteredCleaning.filter((c) => c.status === 'Pending');
    const awaitingVerification = filteredCleaning.filter(
      (c) => c.status === 'Awaiting Verification'
    );

    const onDutyStaff = staff.filter(
      (s) => s.shiftStatus === 'On Duty' && (selectedDepartment === 'All' || s.department === selectedDepartment)
    );
    const onDutyDoctors = doctors.filter(
      (d) => d.onDuty && (selectedDepartment === 'All' || d.department === selectedDepartment)
    );
    const totalOnDuty = onDutyStaff.length + onDutyDoctors.length;

    const availableEquip = filteredEquipment.filter((e) => e.status === 'Available').length;
    const maintenanceEquip = filteredEquipment.filter(
      (e) => e.status === 'Maintenance' || e.status === 'Out of Service'
    );

    return {
      totalBeds,
      occupiedBeds,
      occupancyPct,
      availableCount: availableBeds.length,
      icuAvailable,
      generalAvailable,
      avgTurnaround,
      slaTarget,
      slaDelta,
      activeCleaningCount: activeCleaning.length,
      pendingCleaningCount: pendingCleaning.length,
      awaitingVerificationCount: awaitingVerification.length,
      totalOnDuty,
      onDutyDoctorsCount: onDutyDoctors.length,
      onDutyStaffCount: onDutyStaff.length,
      availableEquip,
      totalEquip: filteredEquipment.length,
      maintenanceEquip,
    };
  }, [filteredBeds, filteredCleaning, filteredEquipment, staff, doctors, settings.targetCleaningTurnaroundMinutes, selectedDepartment]);

  // Department Capacity Overview rows
  const departmentRows = useMemo(() => {
    const groups = new Map<string, Bed[]>();
    filteredBeds.forEach((b) => {
      const list = groups.get(b.department) || [];
      list.push(b);
      groups.set(b.department, list);
    });

    return Array.from(groups.entries())
      .map(([dept, deptBeds]) => {
        const total = deptBeds.length;
        const occupied = deptBeds.filter((b) => b.status === 'Occupied').length;
        const available = deptBeds.filter((b) => b.status === 'Available').length;
        const cleaning = deptBeds.filter(
          (b) => b.status === 'Under Cleaning' || b.status === 'Pending Verification'
        ).length;
        const ratio = total > 0 ? (occupied / total) * 100 : 0;
        const warnThreshold = settings.icuCapacityWarningPercent || 85;
        let statusLabel = 'Normal';
        let badgeVariant = 'bg-success-container text-on-success-container';
        if (ratio >= 90 || available <= 1) {
          statusLabel = 'Near Capacity';
          badgeVariant = 'bg-error-container text-on-error-container';
        } else if (ratio >= warnThreshold) {
          statusLabel = 'High Load';
          badgeVariant = 'bg-warning-container text-on-warning-container';
        }
        return {
          department: dept,
          total,
          occupied,
          available,
          cleaning,
          ratio,
          statusLabel,
          badgeVariant,
        };
      })
      .sort((a, b) => b.ratio - a.ratio);
  }, [filteredBeds, settings.icuCapacityWarningPercent]);

  // Emergency alerts derived from live beds & cleaning SLA
  const emergencyBeds = useMemo(
    () => filteredBeds.filter((b) => b.emergencyPriority && b.status === 'Available'),
    [filteredBeds]
  );
  const availableAllocationBeds = useMemo(
    () => beds.filter((b) => b.status === 'Available' || b.status === 'Reserved'),
    [beds]
  );
  const overdueCleaningTasks = useMemo(
    () =>
      filteredCleaning.filter(
        (c) => c.status !== 'Verified' && c.priority === 'Urgent'
      ),
    [filteredCleaning]
  );

  // Pending Supervisor Tasks
  const pendingVerificationTasks = useMemo(
    () => filteredCleaning.filter((c) => c.status === 'Awaiting Verification'),
    [filteredCleaning]
  );
  const unassignedCleaningTasks = useMemo(
    () => filteredCleaning.filter((c) => c.status === 'Pending'),
    [filteredCleaning]
  );

  // 12-Hour SVG trend bars anchored around live occupancy
  const trendBars = useMemo(() => {
    const baseOcc = Number(kpis.occupancyPct) || 82;
    return TREND_HOURS.map((pt, idx) => {
      const pct = Math.min(96, Math.max(55, Math.round(baseOcc + pt.offset)));
      // Map 60%..98% to bar height 28..122 inside viewBox height 145
      const height = Math.round(((pct - 50) / 50) * 110 + 18);
      const y = 145 - height;
      const x = 48 + idx * 48;
      return { ...pt, pct, x, y, height, isNow: pt.label === 'Now' };
    });
  }, [kpis.occupancyPct]);

  const peakOccupancy = useMemo(
    () => Math.max(...trendBars.map((b) => b.pct)),
    [trendBars]
  );

  const openEmergencyAllocateDrawer = (preselectedId?: string) => {
    const defaultBed =
      preselectedId ||
      emergencyBeds[0]?.id ||
      availableAllocationBeds[0]?.id ||
      '';
    setAllocBedId(defaultBed);
    setAllocMrn(`MRN-${Math.floor(100000 + Math.random() * 899999)}`);
    setAllocPatientName('');
    setAllocFeedback(null);
    setDrawerState({ kind: 'emergency_allocate', preselectedBedId: defaultBed });
  };

  const handleEmergencyAllocate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!allocBedId || !allocPatientName.trim() || !allocMrn.trim()) return;
    setAllocLoading(true);
    setAllocFeedback(null);
    try {
      const res = await allocateBed(
        {
          bedId: allocBedId,
          patientName: allocPatientName.trim(),
          mrn: allocMrn.trim(),
          age: 48,
          gender: 'Other',
          acuity: 'Critical',
          diagnosisSummary: allocDiagnosis.trim() || 'Emergency Trauma Intake',
          priority: 'Emergency',
          attendingDoctorName: 'On-Call Trauma Attending',
        },
        userProfile?.uid
      );
      setAllocFeedback({
        type: 'success',
        text: `Allocated ${res.bedCode} to ${allocPatientName.trim()} (Admission ${res.admissionId}).`,
      });
      setAllocPatientName('');
    } catch (err) {
      setAllocFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to allocate emergency bed.',
      });
    } finally {
      setAllocLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-section">
      {/* LEVEL 1 — PAGE IDENTITY */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">
            Operations Dashboard
          </h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Real-time hospital capacity, bed turnaround, and clinical resource readiness across{' '}
            <span className="font-label text-on-surface">{selectedCampus}</span>.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
          <Link
            to="/beds"
            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm bg-surface-container-lowest text-on-surface rounded border border-outline-variant hover:bg-surface-container-low font-label text-label-lg transition-colors duration-state-change"
          >
            Open Bed Directory
          </Link>
          {canAdmit && (
            <Button
              variant="primary"
              icon={<Plus className="w-4 h-4" />}
              onClick={() => openEmergencyAllocateDrawer()}
            >
              Allocate Emergency Bed
            </Button>
          )}
        </div>
      </section>

      {/* FILTER BAR — Department / Ward / Date */}
      <section
        aria-label="Dashboard Filters"
        className="bg-surface-container-lowest border border-outline-variant rounded-md px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm"
      >
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <label className="flex items-center gap-gutter-xs text-body-sm font-body text-on-surface-variant">
            <span className="font-label text-label-md text-on-surface">Department:</span>
            <select
              aria-label="Filter dashboard by department"
              value={selectedDepartment}
              onChange={(e) => {
                setSelectedDepartment(e.target.value);
                setSelectedWard('All');
              }}
              className="py-1 pl-2.5 pr-7 text-body-sm font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="All">All Departments</option>
              {departmentNames.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-gutter-xs text-body-sm font-body text-on-surface-variant">
            <span className="font-label text-label-md text-on-surface">Ward:</span>
            <select
              aria-label="Filter dashboard by ward"
              value={selectedWard}
              onChange={(e) => setSelectedWard(e.target.value)}
              className="py-1 pl-2.5 pr-7 text-body-sm font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="All">All Wards</option>
              {wardOptions.map((ward) => (
                <option key={ward} value={ward}>
                  {ward}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-gutter-xs text-body-sm font-body text-on-surface-variant">
            <span className="font-label text-label-md text-on-surface">Window:</span>
            <select
              aria-label="Select time window"
              value={dateWindow}
              onChange={(e) => setDateWindow(e.target.value as 'today' | '12h' | '24h')}
              className="py-1 pl-2.5 pr-7 text-body-sm font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
            >
              <option value="today">Today (Live)</option>
              <option value="12h">Last 12 Hours</option>
              <option value="24h">Last 24 Hours</option>
            </select>
          </label>
        </div>

        {(selectedDepartment !== 'All' || selectedWard !== 'All') && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setSelectedDepartment('All');
              setSelectedWard('All');
            }}
          >
            Reset Filters
          </Button>
        )}
      </section>

      {/* LEVEL 2 — KEY PERFORMANCE INDICATORS (5 PRIMARY + 2 SECONDARY METRICS) */}
      <section
        aria-label="Key Performance Indicators"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-gutter-md items-stretch"
      >
        <button
          type="button"
          onClick={() =>
            setDrawerState({
              kind: 'kpi',
              title: 'Bed Occupancy Breakdown',
              subtitle: `${kpis.occupiedBeds} of ${kpis.totalBeds} beds currently occupied`,
              items: departmentRows.map((d) => ({
                label: d.department,
                value: `${d.occupied} / ${d.total} (${Math.round(d.ratio)}%)`,
                badge: d.statusLabel,
              })),
            })
          }
          className="text-left h-full bg-surface-container-lowest border border-outline-variant hover:border-primary rounded-md p-gutter-md flex flex-col justify-between gap-gutter-sm transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-gutter-sm w-full">
            <h2 className="font-label text-label-md text-on-surface-variant">Bed Occupancy</h2>
            <BedDouble className="w-[18px] h-[18px] text-primary" aria-hidden="true" />
          </div>
          <div>
            <p className="font-headline text-headline-lg text-on-surface tabular-nums">
              {kpis.occupancyPct}%
            </p>
            <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
              {kpis.occupiedBeds} of {kpis.totalBeds} beds occupied
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setDrawerState({
              kind: 'kpi',
              title: 'Available Beds Ready Now',
              subtitle: `${kpis.availableCount} beds verified and ready for immediate admission`,
              items: filteredBeds
                .filter((b) => b.status === 'Available')
                .map((b) => ({
                  label: `${b.bedCode} • ${b.wardName}`,
                  value: b.bedType,
                  badge: b.emergencyPriority ? 'Emergency Ready' : 'Available',
                })),
            })
          }
          className="text-left h-full bg-surface-container-lowest border border-outline-variant hover:border-primary rounded-md p-gutter-md flex flex-col justify-between gap-gutter-sm transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-gutter-sm w-full">
            <h2 className="font-label text-label-md text-on-surface-variant">Available Now</h2>
            <CheckCircle2 className="w-[18px] h-[18px] text-success" aria-hidden="true" />
          </div>
          <div>
            <p className="font-headline text-headline-lg text-success tabular-nums">
              {kpis.availableCount}
            </p>
            <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
              {kpis.icuAvailable} ICU/Spec • {kpis.generalAvailable} General
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setDrawerState({
              kind: 'kpi',
              title: 'Turnaround Time Performance',
              subtitle: `Target SLA: ${kpis.slaTarget} minutes`,
              items: filteredCleaning.slice(0, 8).map((c) => ({
                label: `${c.bedCode} (${c.taskCode})`,
                value: `${c.actualMinutes ?? c.estimatedMinutes} min`,
                badge: c.status,
              })),
            })
          }
          className="text-left h-full bg-surface-container-lowest border border-outline-variant hover:border-primary rounded-md p-gutter-md flex flex-col justify-between gap-gutter-sm transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-gutter-sm w-full">
            <h2 className="font-label text-label-md text-on-surface-variant">Avg. Turnaround</h2>
            <Clock className="w-[18px] h-[18px] text-primary" aria-hidden="true" />
          </div>
          <div>
            <p className="font-headline text-headline-lg text-on-surface tabular-nums">
              {kpis.avgTurnaround} min
            </p>
            <p
              className={`font-body text-body-sm tabular-nums ${
                kpis.slaDelta >= 0 ? 'text-success' : 'text-error'
              }`}
            >
              {kpis.slaDelta >= 0
                ? `${kpis.slaDelta} min under ${kpis.slaTarget}m SLA`
                : `${Math.abs(kpis.slaDelta)} min over ${kpis.slaTarget}m SLA`}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setDrawerState({
              kind: 'kpi',
              title: 'Active Cleaning Queue',
              subtitle: `${kpis.pendingCleaningCount} pending assignment • ${kpis.awaitingVerificationCount} awaiting verification`,
              items: filteredCleaning
                .filter((c) => c.status !== 'Verified')
                .map((c) => ({
                  label: `${c.bedCode} — ${c.protocol}`,
                  value: c.assignedToName || 'Unassigned',
                  badge: c.status,
                })),
            })
          }
          className="text-left h-full bg-surface-container-lowest border border-outline-variant hover:border-primary rounded-md p-gutter-md flex flex-col justify-between gap-gutter-sm transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-gutter-sm w-full">
            <h2 className="font-label text-label-md text-on-surface-variant">Cleaning Queue</h2>
            <ClipboardCheck className="w-[18px] h-[18px] text-warning" aria-hidden="true" />
          </div>
          <div>
            <p className="font-headline text-headline-lg text-on-surface tabular-nums">
              {kpis.activeCleaningCount}
            </p>
            <p className="font-body text-body-sm text-warning tabular-nums">
              {kpis.awaitingVerificationCount} awaiting verification • {kpis.pendingCleaningCount} pending
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setDrawerState({
              kind: 'kpi',
              title: 'On-Duty Clinical & Ops Staff',
              subtitle: `${kpis.onDutyDoctorsCount} Physicians • ${kpis.onDutyStaffCount} Operations & Housekeeping`,
              items: [
                ...doctors
                  .filter((d) => d.onDuty)
                  .map((d) => ({
                    label: `${d.fullName} (${d.department})`,
                    value: d.assignedWard,
                    badge: d.availabilityStatus,
                  })),
                ...staff
                  .filter((s) => s.shiftStatus === 'On Duty')
                  .slice(0, 6)
                  .map((s) => ({
                    label: `${s.fullName} (${s.designation})`,
                    value: s.shiftLabel,
                    badge: s.shiftStatus,
                  })),
              ],
            })
          }
          className="text-left h-full bg-surface-container-lowest border border-outline-variant hover:border-primary rounded-md p-gutter-md flex flex-col justify-between gap-gutter-sm transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-gutter-sm w-full">
            <h2 className="font-label text-label-md text-on-surface-variant">On-Duty Staff</h2>
            <Users className="w-[18px] h-[18px] text-primary" aria-hidden="true" />
          </div>
          <div>
            <p className="font-headline text-headline-lg text-on-surface tabular-nums">
              {kpis.totalOnDuty}
            </p>
            <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
              {kpis.onDutyDoctorsCount} Physicians • {kpis.onDutyStaffCount} Ops/Support
            </p>
          </div>
        </button>
      </section>

      {/* Secondary Operational Readiness Strip: Available Equipment & Pending Cleaning */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
        <button
          type="button"
          onClick={() =>
            setDrawerState({
              kind: 'kpi',
              title: 'Available Clinical Equipment',
              subtitle: `${kpis.availableEquip} of ${kpis.totalEquip} tracked assets ready for deployment`,
              items: filteredEquipment.map((eq: Equipment) => ({
                label: `${eq.assetCode} — ${eq.name}`,
                value: eq.currentLocation,
                badge: eq.status,
              })),
            })
          }
          className="text-left bg-surface-container-lowest border border-outline-variant hover:border-primary rounded-md px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-md transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-gutter-sm">
            <div className="w-9 h-9 rounded bg-info-container text-on-info-container flex items-center justify-center shrink-0">
              <Cpu className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <p className="font-label text-label-md text-on-surface">Available Equipment</p>
              <p className="font-body text-body-sm text-on-surface-variant">
                Ventilators, telemetry monitors &amp; infusion pumps ready
              </p>
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className="font-headline text-headline-md text-on-surface tabular-nums">
              {kpis.availableEquip} / {kpis.totalEquip}
            </p>
            <p className="font-label text-label-sm text-outline">
              {kpis.maintenanceEquip.length} in maintenance
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setDrawerState({
              kind: 'kpi',
              title: 'Pending Cleaning Requests',
              subtitle: `${kpis.pendingCleaningCount} unassigned rooms awaiting housekeeping dispatch`,
              items: unassignedCleaningTasks.map((t: CleaningRequest) => ({
                label: `${t.bedCode} (${t.department})`,
                value: t.protocol,
                badge: t.priority,
              })),
            })
          }
          className="text-left bg-surface-container-lowest border border-outline-variant hover:border-primary rounded-md px-gutter-md py-gutter-sm flex items-center justify-between gap-gutter-md transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-gutter-sm">
            <div className="w-9 h-9 rounded bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
              <Wrench className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <p className="font-label text-label-md text-on-surface">Pending Cleaning</p>
              <p className="font-body text-body-sm text-on-surface-variant">
                Discharged beds awaiting cleaner assignment
              </p>
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className="font-headline text-headline-md text-warning tabular-nums">
              {kpis.pendingCleaningCount}
            </p>
            <p className="font-label text-label-sm text-outline">
              {kpis.awaitingVerificationCount} awaiting sign-off
            </p>
          </div>
        </button>
      </section>

      {/* LEVEL 3 — SECOND ROW: 12-HOUR TREND & DEPARTMENT CAPACITY OVERVIEW */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md items-stretch">
        {/* 12-Hour Bed Capacity Trend */}
        <Card className="lg:col-span-5 flex flex-col justify-between gap-gutter-md">
          <div className="flex items-start justify-between gap-gutter-sm">
            <div>
              <h2 className="font-title text-title-md text-on-surface">
                12-Hour Bed Capacity Trend
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Live hourly occupancy ({dateWindow === '24h' ? '24h window' : '02:00 – Now'})
              </p>
            </div>
            <span className="px-gutter-sm py-gutter-xs rounded-sm bg-success-container text-on-success-container font-label text-label-sm">
              Live
            </span>
          </div>

          <div className="w-full pt-gutter-sm">
            <svg
              viewBox="0 0 440 170"
              className="w-full h-44"
              role="img"
              aria-label="Hourly bed occupancy trend"
            >
              <line x1="36" y1="20" x2="424" y2="20" stroke="#E2E8F0" strokeWidth="1" strokeDasharray="3 3" />
              <line x1="36" y1="65" x2="424" y2="65" stroke="#E2E8F0" strokeWidth="1" strokeDasharray="3 3" />
              <line x1="36" y1="110" x2="424" y2="110" stroke="#E2E8F0" strokeWidth="1" strokeDasharray="3 3" />
              <line x1="36" y1="145" x2="424" y2="145" stroke="#CBD5E1" strokeWidth="1" />
              <text x="6" y="24" fill="#64748B" fontSize="11" fontFamily="Red Hat Mono">
                95%
              </text>
              <text x="6" y="69" fill="#64748B" fontSize="11" fontFamily="Red Hat Mono">
                85%
              </text>
              <text x="6" y="114" fill="#64748B" fontSize="11" fontFamily="Red Hat Mono">
                75%
              </text>
              {trendBars.map((bar) => (
                <g key={bar.label}>
                  <rect
                    x={bar.x}
                    y={bar.y}
                    width="22"
                    height={bar.height}
                    rx="3"
                    fill={bar.isNow ? '#1D4ED8' : '#DCE1FF'}
                  />
                  {(bar.label === '02h' ||
                    bar.label === '06h' ||
                    bar.label === '09h' ||
                    bar.label === '12h' ||
                    bar.label === 'Now') && (
                    <text
                      x={bar.x}
                      y="162"
                      fill={bar.isNow ? '#0B1C30' : '#64748B'}
                      fontSize="11"
                      fontWeight={bar.isNow ? '600' : '400'}
                      fontFamily="Red Hat Mono"
                    >
                      {bar.label}
                    </text>
                  )}
                </g>
              ))}
            </svg>
          </div>

          <div className="flex items-center justify-between pt-gutter-sm border-t border-outline-variant text-body-sm">
            <span className="font-body text-on-surface-variant">
              Peak today:{' '}
              <strong className="font-mono text-on-surface tabular-nums">{peakOccupancy}%</strong>
            </span>
            <span className="font-body text-on-surface-variant">
              Cleaning active:{' '}
              <strong className="font-mono text-on-surface tabular-nums">
                {kpis.activeCleaningCount}
              </strong>
            </span>
          </div>
        </Card>

        {/* Department Capacity Overview */}
        <Card padding="none" className="lg:col-span-7 overflow-hidden flex flex-col">
          <div className="px-gutter-md py-gutter-sm border-b border-outline-variant flex items-center justify-between gap-gutter-sm">
            <div>
              <h2 className="font-title text-title-md text-on-surface">
                Department Capacity Overview
              </h2>
              <p className="font-body text-body-sm text-on-surface-variant">
                Click any department row to inspect ward readiness
              </p>
            </div>
            <Link to="/beds" className="font-label text-label-md text-primary hover:underline">
              Manage all beds
            </Link>
          </div>
          <div className="overflow-x-auto flex-1">
            {departmentRows.length === 0 ? (
              <div className="p-gutter-md">
                <EmptyState
                  title="No beds match current filters"
                  description="Reset the department or ward filter to view all capacity metrics."
                />
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-container-low border-b border-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                      Department
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                      Occupied
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                      Available
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                      Cleaning
                    </th>
                    <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {departmentRows.map((row) => (
                    <tr
                      key={row.department}
                      onClick={() => setDrawerState({ kind: 'department', department: row.department })}
                      className="hover:bg-surface-container-low cursor-pointer transition-colors duration-state-change"
                    >
                      <td className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface">
                        {row.department}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-md text-on-surface text-right tabular-nums">
                        {row.occupied} / {row.total}
                      </td>
                      <td
                        className={`px-gutter-md py-gutter-sm font-mono text-mono-md text-right tabular-nums ${
                          row.available <= 1 ? 'text-error' : 'text-success'
                        }`}
                      >
                        {row.available}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-md text-on-surface-variant text-right tabular-nums">
                        {row.cleaning}
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        <span className={`px-gutter-sm py-gutter-xs rounded-sm font-label text-label-sm ${row.badgeVariant}`}>
                          {row.statusLabel}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </Card>
      </section>

      {/* LEVEL 3/4 — THIRD ROW: EMERGENCY ALERTS, PENDING TASKS, RECENT ACTIVITY */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-gutter-md items-stretch">
        {/* Emergency Alerts */}
        <Card className="flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-xs">
              <AlertTriangle className="w-4 h-4 text-error" aria-hidden="true" />
              <h2 className="font-title text-title-md text-on-surface">Emergency Alerts</h2>
            </div>
            <span className="px-gutter-sm py-gutter-xs rounded-sm bg-error-container text-on-error-container font-label text-label-sm tabular-nums">
              {emergencyBeds.length + overdueCleaningTasks.length} Active
            </span>
          </div>

          <div className="flex flex-col gap-gutter-sm">
            {emergencyBeds.slice(0, 2).map((bed) => (
              <div
                key={bed.id}
                className="p-gutter-sm rounded border border-outline-variant bg-surface-container-low flex flex-col gap-gutter-xs"
              >
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-label text-label-md text-on-surface">
                    Emergency Priority Ready — {bed.bedCode}
                  </span>
                  <span className="font-mono text-mono-sm text-on-error-container tabular-nums">
                    {bed.department}
                  </span>
                </div>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {bed.bedType} bed staged in {bed.wardName} for immediate trauma intake.
                </p>
                {canAdmit && (
                  <div className="pt-gutter-xs">
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => openEmergencyAllocateDrawer(bed.id)}
                    >
                      Allocate {bed.bedCode}
                    </Button>
                  </div>
                )}
              </div>
            ))}

            {overdueCleaningTasks.slice(0, 2).map((task) => (
              <div
                key={task.id}
                className="p-gutter-sm rounded border border-outline-variant bg-surface-container-low flex flex-col gap-gutter-xs"
              >
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-label text-label-md text-on-surface">
                    {task.bedCode} Urgent Turnaround
                  </span>
                  <span className="font-mono text-mono-sm text-warning tabular-nums">
                    {task.status}
                  </span>
                </div>
                <p className="font-body text-body-sm text-on-surface-variant">
                  {task.protocol} ({task.estimatedMinutes}m target).
                </p>
                <div className="pt-gutter-xs">
                  <Link
                    to="/cleaning"
                    className="inline-block px-gutter-sm py-gutter-xs rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-md hover:bg-surface-container-low"
                  >
                    Open Cleaning Queue
                  </Link>
                </div>
              </div>
            ))}

            {emergencyBeds.length === 0 && overdueCleaningTasks.length === 0 && (
              <EmptyState
                title="No active emergency alerts"
                description="All critical beds and turnaround queues are within SLA."
              />
            )}
          </div>
        </Card>

        {/* Pending Supervisor Tasks */}
        <Card className="flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-gutter-sm">
            <h2 className="font-title text-title-md text-on-surface">Pending Supervisor Tasks</h2>
            <span className="font-mono text-mono-sm text-outline tabular-nums">
              {pendingVerificationTasks.length +
                unassignedCleaningTasks.length +
                kpis.maintenanceEquip.length}{' '}
              open
            </span>
          </div>
          <ul className="divide-y divide-outline-variant flex-1">
            {pendingVerificationTasks.slice(0, 2).map((task) => (
              <li key={task.id} className="py-gutter-sm flex items-center justify-between gap-gutter-sm">
                <div className="min-w-0">
                  <p className="font-label text-label-md text-on-surface truncate">
                    Verify {task.bedCode}
                  </p>
                  <p className="font-body text-body-sm text-on-surface-variant truncate">
                    {task.department} • Cleaned by {task.assignedToName || 'Housekeeping'}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    setDrawerState({
                      kind: 'task',
                      title: `Verify ${task.bedCode} (${task.taskCode})`,
                      description: `${task.protocol} completed in ${task.wardName}. Open Cleaning & Turnaround to approve and release bed.`,
                      linkTo: '/cleaning',
                      linkLabel: 'Open Verification Queue',
                    })
                  }
                >
                  Verify
                </Button>
              </li>
            ))}

            {unassignedCleaningTasks.slice(0, 2).map((task) => (
              <li key={task.id} className="py-gutter-sm flex items-center justify-between gap-gutter-sm">
                <div className="min-w-0">
                  <p className="font-label text-label-md text-on-surface truncate">
                    Assign Cleaner to {task.bedCode}
                  </p>
                  <p className="font-body text-body-sm text-on-surface-variant truncate">
                    {task.wardName} • {task.priority} priority
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    setDrawerState({
                      kind: 'task',
                      title: `Assign Cleaner — ${task.bedCode}`,
                      description: `Task ${task.taskCode} (${task.protocol}) is pending assignment in ${task.department}.`,
                      linkTo: '/cleaning',
                      linkLabel: 'Assign in Cleaning Queue',
                    })
                  }
                >
                  Assign
                </Button>
              </li>
            ))}

            {kpis.maintenanceEquip.slice(0, 1).map((eq) => (
              <li key={eq.id} className="py-gutter-sm flex items-center justify-between gap-gutter-sm">
                <div className="min-w-0">
                  <p className="font-label text-label-md text-on-surface truncate">
                    {eq.name} ({eq.assetCode})
                  </p>
                  <p className="font-body text-body-sm text-on-surface-variant truncate">
                    {eq.maintenanceCondition}
                  </p>
                </div>
                <Link
                  to="/resources"
                  className="px-gutter-sm py-gutter-xs rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-md hover:bg-surface-container-low shrink-0"
                >
                  Review
                </Link>
              </li>
            ))}
          </ul>
        </Card>

        {/* Recent Activity */}
        <Card className="flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-xs">
              <Activity className="w-4 h-4 text-primary" aria-hidden="true" />
              <h2 className="font-title text-title-md text-on-surface">Recent Activity</h2>
            </div>
            <span className="font-label text-label-sm text-outline">Live Feed</span>
          </div>
          <ul className="divide-y divide-outline-variant flex-1">
            {auditLogs.length > 0
              ? auditLogs.slice(0, 4).map((log) => (
                  <li key={log.id} className="py-gutter-sm flex items-start justify-between gap-gutter-sm">
                    <div className="min-w-0">
                      <p className="font-body text-body-sm text-on-surface">{log.summary}</p>
                      <p className="font-body text-body-sm text-outline truncate">
                        {log.module} • {log.actorEmail}
                      </p>
                    </div>
                    <span className="font-mono text-mono-sm text-outline tabular-nums shrink-0">
                      {formatClinicalTime(log.createdAt)}
                    </span>
                  </li>
                ))
              : notifications.slice(0, 4).map((n) => (
                  <li key={n.id} className="py-gutter-sm flex items-start justify-between gap-gutter-sm">
                    <div className="min-w-0">
                      <p className="font-body text-body-sm text-on-surface font-bold">{n.title}</p>
                      <p className="font-body text-body-sm text-outline truncate">{n.message}</p>
                    </div>
                    <StatusBadge status={n.category === 'emergency' ? 'Urgent' : 'Active'} />
                  </li>
                ))}
          </ul>
        </Card>
      </section>

      {/* LEVEL 4 — FOURTH ROW: AI RECOMMENDATIONS & PREDICTIVE INSIGHTS */}
      <section
        id="ai-insights"
        className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-md"
      >
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-outline-variant pb-gutter-sm">
          <div className="flex items-center gap-gutter-sm">
            <Sparkles className="w-5 h-5 text-tertiary" aria-hidden="true" />
            <h2 className="font-title text-title-md text-on-surface">
              AI Recommendations &amp; Predictive Insights
            </h2>
          </div>
          <span className="px-gutter-sm py-gutter-xs rounded-sm bg-info-container text-on-info-container font-label text-label-sm">
            Predictive Model • Not Live Status
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          <article className="p-gutter-md rounded border border-outline-variant bg-surface-container-low flex flex-col justify-between gap-gutter-sm">
            <div className="flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-label text-label-md text-on-surface">
                  Predicted ED Surge (16:00 – 20:00)
                </span>
                <span className="font-mono text-mono-sm text-tertiary tabular-nums">
                  +18% volume
                </span>
              </div>
              <p className="font-body text-body-sm text-on-surface-variant">
                Forecast indicates additional evening ED admissions. Pre-staging available General Medicine and Telemetry beds reduces boarding delay.
              </p>
            </div>
            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs">
              <Button
                size="sm"
                variant="primary"
                onClick={() =>
                  setDrawerState({
                    kind: 'task',
                    title: 'Pre-stage Beds for Predicted ED Surge',
                    description: `Currently ${kpis.availableCount} beds are available across monitored wards. Open Bed Management to reserve beds for incoming ED transfers.`,
                    linkTo: '/beds',
                    linkLabel: 'Open Bed Directory',
                  })
                }
              >
                Pre-stage Beds
              </Button>
            </div>
          </article>

          <article className="p-gutter-md rounded border border-outline-variant bg-surface-container-low flex flex-col justify-between gap-gutter-sm">
            <div className="flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-label text-label-md text-on-surface">
                  Housekeeping Turnaround Optimization
                </span>
                <span className="font-mono text-mono-sm text-tertiary tabular-nums">
                  Est. -9 min SLA
                </span>
              </div>
              <p className="font-body text-body-sm text-on-surface-variant">
                {kpis.activeCleaningCount} active cleaning requests detected. Balancing floor assignments keeps average turnaround under {kpis.slaTarget} minutes.
              </p>
            </div>
            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-xs">
              <Link
                to="/cleaning"
                className="px-gutter-md py-gutter-xs rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-md hover:bg-surface-container-low"
              >
                Rebalance Shift
              </Link>
            </div>
          </article>
        </div>
      </section>

      {/* CONTEXTUAL DETAIL DRAWER */}
      <Drawer
        open={drawerState !== null}
        onClose={() => setDrawerState(null)}
        title={
          drawerState?.kind === 'kpi'
            ? drawerState.title
            : drawerState?.kind === 'department'
              ? drawerState.department
              : drawerState?.kind === 'emergency_allocate'
                ? 'Emergency Bed Allocation'
                : drawerState?.kind === 'task'
                  ? drawerState.title
                  : ''
        }
        subtitle={
          drawerState?.kind === 'kpi'
            ? drawerState.subtitle
            : drawerState?.kind === 'department'
              ? 'Ward readiness and bed status breakdown'
              : drawerState?.kind === 'emergency_allocate'
                ? 'Select an available bed for immediate trauma or critical intake'
                : undefined
        }
        footer={
          drawerState?.kind === 'task' ? (
            <>
              <Button variant="secondary" onClick={() => setDrawerState(null)}>
                Close
              </Button>
              <Link
                to={drawerState.linkTo}
                className="inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg hover:bg-on-primary-container"
              >
                {drawerState.linkLabel}
              </Link>
            </>
          ) : drawerState?.kind === 'department' ? (
            <>
              <Button variant="secondary" onClick={() => setDrawerState(null)}>
                Close
              </Button>
              <Link
                to={`/beds?department=${encodeURIComponent(drawerState.department)}`}
                className="inline-flex items-center justify-center px-gutter-md py-gutter-sm rounded bg-primary text-on-primary font-label text-label-lg hover:bg-on-primary-container"
              >
                Inspect Beds in {drawerState.department}
              </Link>
            </>
          ) : drawerState?.kind === 'kpi' ? (
            <Button variant="secondary" onClick={() => setDrawerState(null)}>
              Close
            </Button>
          ) : undefined
        }
      >
        {drawerState?.kind === 'kpi' && (
          <div className="flex flex-col gap-gutter-sm">
            {drawerState.items.length === 0 ? (
              <EmptyState title="No items to display" />
            ) : (
              drawerState.items.map((item, idx) => (
                <div
                  key={`${item.label}-${idx}`}
                  className="p-gutter-sm rounded border border-outline-variant bg-surface-container-low flex items-center justify-between gap-gutter-sm"
                >
                  <div className="min-w-0">
                    <p className="font-label text-label-md text-on-surface truncate">
                      {item.label}
                    </p>
                    <p className="font-body text-body-sm text-on-surface-variant truncate">
                      {item.value}
                    </p>
                  </div>
                  {item.badge && <StatusBadge status={item.badge} />}
                </div>
              ))
            )}
          </div>
        )}

        {drawerState?.kind === 'department' && (
          <div className="flex flex-col gap-gutter-md">
            {beds
              .filter((b) => b.department === drawerState.department)
              .map((bed) => (
                <div
                  key={bed.id}
                  className="p-gutter-sm rounded border border-outline-variant bg-surface-container-low flex items-center justify-between gap-gutter-sm"
                >
                  <div>
                    <p className="font-mono text-mono-md text-on-surface">{bed.bedCode}</p>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      {bed.wardName} • {bed.bedType}
                    </p>
                  </div>
                  <StatusBadge status={bed.status} />
                </div>
              ))}
          </div>
        )}

        {drawerState?.kind === 'task' && (
          <p className="font-body text-body-md text-on-surface-variant">
            {drawerState.description}
          </p>
        )}

        {drawerState?.kind === 'emergency_allocate' && (
          <form onSubmit={handleEmergencyAllocate} className="flex flex-col gap-gutter-md">
            {allocFeedback && (
              <div
                className={`p-gutter-sm rounded border text-body-sm font-body ${
                  allocFeedback.type === 'success'
                    ? 'bg-success-container text-on-success-container border-success/30'
                    : 'bg-error-container text-on-error-container border-error/30'
                }`}
              >
                {allocFeedback.text}
              </div>
            )}

            <div>
              <label
                htmlFor="dash-alloc-bed"
                className="block font-label text-label-md text-on-surface mb-1"
              >
                Target Available Bed
              </label>
              <select
                id="dash-alloc-bed"
                required
                value={allocBedId}
                onChange={(e) => setAllocBedId(e.target.value)}
                className="w-full py-2 px-3 text-body-md bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
              >
                <option value="">Select a bed…</option>
                {availableAllocationBeds.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.bedCode} — {b.department} ({b.bedType})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="dash-alloc-patient"
                className="block font-label text-label-md text-on-surface mb-1"
              >
                Patient Full Name
              </label>
              <input
                id="dash-alloc-patient"
                type="text"
                required
                placeholder="e.g., Jordan Alvarez"
                value={allocPatientName}
                onChange={(e) => setAllocPatientName(e.target.value)}
                className="w-full py-2 px-3 text-body-md bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="dash-alloc-mrn"
                className="block font-label text-label-md text-on-surface mb-1"
              >
                Medical Record Number (MRN)
              </label>
              <input
                id="dash-alloc-mrn"
                type="text"
                required
                value={allocMrn}
                onChange={(e) => setAllocMrn(e.target.value)}
                className="w-full py-2 px-3 text-mono-md font-mono bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
              />
            </div>

            <div>
              <label
                htmlFor="dash-alloc-diag"
                className="block font-label text-label-md text-on-surface mb-1"
              >
                Clinical Summary
              </label>
              <textarea
                id="dash-alloc-diag"
                rows={2}
                value={allocDiagnosis}
                onChange={(e) => setAllocDiagnosis(e.target.value)}
                className="w-full py-2 px-3 text-body-md bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
              />
            </div>

            <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm">
              <Button variant="secondary" onClick={() => setDrawerState(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" loading={allocLoading}>
                Confirm Emergency Allocation
              </Button>
            </div>
          </form>
        )}
      </Drawer>
    </div>
  );
}

export default DashboardPage;
