import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeftRight,
  BedDouble,
  CheckCircle2,
  Grid2x2,
  LogOut,
  Plus,
  Search,
  Table2,
  UserPlus,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Drawer,
  EmptyState,
  Modal,
  StatusBadge,
} from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useHospitalData } from '@/hooks/useHospitalData';
import {
  allocateBed,
  createDocument,
  dischargePatient,
  updateDocument,
} from '@/services/firestoreService';
import { formatClinicalTime } from '@/lib/utils';
import type { Bed, BedStatus, BedType } from '@/types';

const BED_TYPES: BedType[] = ['Negative Pressure', 'ICU Telemetry', 'Standard', 'Isolation'];
const BED_STATUSES: BedStatus[] = [
  'Available',
  'Occupied',
  'Reserved',
  'Under Cleaning',
  'Pending Verification',
  'Maintenance',
];

export function BedManagementPage() {
  const [searchParams] = useSearchParams();
  const { userProfile, hasPermission } = useAuth();
  const { beds, wards, departments, doctors } = useHospitalData();

  const canManageBeds = hasPermission('manage:beds');
  const canAdmit = hasPermission('admit:patients');

  const [viewMode, setViewMode] = useState<'directory' | 'ward'>('directory');
  const [searchQuery, setSearchQuery] = useState('');
  const [deptFilter, setDeptFilter] = useState<string>(searchParams.get('department') || 'All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [typeFilter, setTypeFilter] = useState<string>('All');
  const [selectedBed, setSelectedBed] = useState<Bed | null>(null);
  const [actionMode, setActionMode] = useState<'inspect' | 'admit' | 'transfer'>('inspect');
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  // Add Bed Modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newBedCode, setNewBedCode] = useState('');
  const [newBedWardId, setNewBedWardId] = useState('');
  const [newBedType, setNewBedType] = useState<BedType>('Standard');
  const [newBedEmergency, setNewBedEmergency] = useState(false);
  const [newBedNotes, setNewBedNotes] = useState('');
  const [addBedBusy, setAddBedBusy] = useState(false);

  // Admit / Allocate form state
  const [patientName, setPatientName] = useState('');
  const [mrn, setMrn] = useState('');
  const [patientAge, setPatientAge] = useState('52');
  const [patientGender, setPatientGender] = useState<'M' | 'F' | 'Other'>('M');
  const [patientAcuity, setPatientAcuity] = useState<'Critical' | 'High' | 'Moderate' | 'Low'>(
    'High'
  );
  const [admissionPriority, setAdmissionPriority] = useState<'Emergency' | 'Urgent' | 'Elective'>(
    'Urgent'
  );
  const [diagnosisSummary, setDiagnosisSummary] = useState('');
  const [attendingDoctorId, setAttendingDoctorId] = useState('');

  // Transfer form state
  const [transferTargetBedId, setTransferTargetBedId] = useState('');
  const [transferReason, setTransferReason] = useState('Clinical escalation / step-down');

  // Keep department filter synced with query param if navigated from Dashboard
  useEffect(() => {
    const paramDept = searchParams.get('department');
    if (paramDept) {
      setDeptFilter(paramDept);
    }
  }, [searchParams]);

  // Keep selectedBed synced with real-time snapshot updates
  const activeBed = useMemo(() => {
    if (!selectedBed) return null;
    return beds.find((b) => b.id === selectedBed.id) || selectedBed;
  }, [beds, selectedBed]);

  const departmentNames = useMemo(() => {
    const names = new Set<string>(departments.map((d) => d.name));
    beds.forEach((b) => names.add(b.department));
    return Array.from(names).sort();
  }, [departments, beds]);

  const statusCounts = useMemo(() => {
    const total = beds.length;
    const occupied = beds.filter((b) => b.status === 'Occupied').length;
    const available = beds.filter((b) => b.status === 'Available').length;
    const cleaning = beds.filter(
      (b) => b.status === 'Under Cleaning' || b.status === 'Pending Verification'
    ).length;
    const reserved = beds.filter((b) => b.status === 'Reserved').length;
    const maintenance = beds.filter((b) => b.status === 'Maintenance').length;
    const emergencyQueue = beds.filter(
      (b) => b.emergencyPriority && (b.status === 'Available' || b.status === 'Reserved')
    ).length;

    return { total, occupied, available, cleaning, reserved, maintenance, emergencyQueue };
  }, [beds]);

  const filteredBeds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return beds.filter((b) => {
      if (deptFilter !== 'All' && b.department !== deptFilter) return false;
      if (statusFilter !== 'All') {
        if (statusFilter === 'Cleaning') {
          if (b.status !== 'Under Cleaning' && b.status !== 'Pending Verification') return false;
        } else if (b.status !== statusFilter) {
          return false;
        }
      }
      if (typeFilter !== 'All' && b.bedType !== typeFilter) return false;
      if (q) {
        const hay = `${b.bedCode} ${b.wardName} ${b.department} ${b.assignedPatientName || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [beds, deptFilter, statusFilter, typeFilter, searchQuery]);

  const wardGroups = useMemo(() => {
    const map = new Map<string, { wardName: string; department: string; floor: number; beds: Bed[] }>();
    filteredBeds.forEach((b) => {
      const key = `${b.department} — ${b.wardName}`;
      const existing = map.get(key) || {
        wardName: b.wardName,
        department: b.department,
        floor: b.floor,
        beds: [],
      };
      existing.beds.push(b);
      map.set(key, existing);
    });
    return Array.from(map.values()).sort((a, b) => a.floor - b.floor || a.wardName.localeCompare(b.wardName));
  }, [filteredBeds]);

  const transferableBeds = useMemo(
    () =>
      beds.filter(
        (b) =>
          b.id !== activeBed?.id && (b.status === 'Available' || b.status === 'Reserved')
      ),
    [beds, activeBed?.id]
  );

  const openBedDrawer = (bed: Bed, mode: 'inspect' | 'admit' | 'transfer' = 'inspect') => {
    setSelectedBed(bed);
    setActionMode(mode);
    setActionFeedback(null);
    setMrn(`MRN-${Math.floor(100000 + Math.random() * 899999)}`);
    setPatientName('');
    setDiagnosisSummary('');
    setTransferTargetBedId(
      beds.find((b) => b.id !== bed.id && b.status === 'Available')?.id || ''
    );
  };

  const openEmergencyAllocation = () => {
    const emergencyBed =
      beds.find((b) => b.emergencyPriority && b.status === 'Available') ||
      beds.find((b) => b.status === 'Available') ||
      beds[0];
    if (emergencyBed) {
      setAdmissionPriority('Emergency');
      setPatientAcuity('Critical');
      openBedDrawer(emergencyBed, 'admit');
    }
  };

  const handleAdmitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBed || !patientName.trim() || !mrn.trim()) return;
    setActionBusy(true);
    setActionFeedback(null);
    const attendingDoc = doctors.find((d) => d.id === attendingDoctorId);
    try {
      const res = await allocateBed(
        {
          bedId: activeBed.id,
          patientName: patientName.trim(),
          mrn: mrn.trim(),
          age: Number(patientAge) || 45,
          gender: patientGender,
          acuity: patientAcuity,
          diagnosisSummary: diagnosisSummary.trim() || 'Clinical observation',
          priority: admissionPriority,
          attendingDoctorId: attendingDoc?.id,
          attendingDoctorName: attendingDoc?.fullName || 'On-Call Attending',
        },
        userProfile?.uid
      );
      setActionFeedback({
        type: 'success',
        text: `Bed ${res.bedCode} allocated to ${patientName.trim()}.`,
      });
      setActionMode('inspect');
      setPatientName('');
      setDiagnosisSummary('');
    } catch (err) {
      setActionFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to allocate bed.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleDischarge = async () => {
    if (!activeBed) return;
    setActionBusy(true);
    setActionFeedback(null);
    try {
      const res = await dischargePatient(activeBed.id, userProfile?.uid);
      setActionFeedback({
        type: 'success',
        text: `${res.bedCode} discharged. Cleaning task auto-created.`,
      });
    } catch (err) {
      setActionFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to discharge patient.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBed || !transferTargetBedId) return;
    const targetBed = beds.find((b) => b.id === transferTargetBedId);
    if (!targetBed) return;

    setActionBusy(true);
    setActionFeedback(null);
    try {
      const patientLabel = activeBed.assignedPatientName || 'Transferred Patient';
      await updateDocument(
        'beds',
        targetBed.id,
        {
          status: 'Occupied',
          assignedPatientId: activeBed.assignedPatientId || null,
          assignedPatientName: patientLabel,
          admissionId: activeBed.admissionId || null,
        },
        userProfile?.uid
      );
      await updateDocument(
        'beds',
        activeBed.id,
        {
          status: 'Under Cleaning',
          assignedPatientId: null,
          assignedPatientName: null,
          admissionId: null,
        },
        userProfile?.uid
      );
      await createDocument(
        'bed_transfers',
        {
          admissionId: activeBed.admissionId || '',
          patientId: activeBed.assignedPatientId || '',
          patientName: patientLabel,
          fromBedId: activeBed.id,
          fromBedCode: activeBed.bedCode,
          toBedId: targetBed.id,
          toBedCode: targetBed.bedCode,
          reason: transferReason.trim() || 'Clinical transfer',
          status: 'Completed',
        },
        userProfile?.uid
      );
      setActionFeedback({
        type: 'success',
        text: `Transferred ${patientLabel} from ${activeBed.bedCode} to ${targetBed.bedCode}. Source bed queued for cleaning.`,
      });
      setActionMode('inspect');
    } catch (err) {
      setActionFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to transfer patient.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleQuickStatusUpdate = async (newStatus: BedStatus) => {
    if (!activeBed) return;
    setActionBusy(true);
    setActionFeedback(null);
    try {
      await updateDocument('beds', activeBed.id, { status: newStatus }, userProfile?.uid);
      setActionFeedback({
        type: 'success',
        text: `${activeBed.bedCode} status updated to ${newStatus}.`,
      });
    } catch (err) {
      setActionFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to update bed status.',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleAddBedSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ward = wards.find((w) => w.id === newBedWardId) || wards[0];
    if (!newBedCode.trim() || !ward) return;
    setAddBedBusy(true);
    try {
      await createDocument(
        'beds',
        {
          bedCode: newBedCode.trim().toUpperCase(),
          wardId: ward.id,
          wardName: ward.name,
          department: ward.department,
          floor: ward.floor,
          bedType: newBedType,
          status: 'Available' as BedStatus,
          assignedPatientId: null,
          assignedPatientName: null,
          admissionId: null,
          emergencyPriority: newBedEmergency,
          notes: newBedNotes.trim(),
        },
        userProfile?.uid
      );
      setAddModalOpen(false);
      setNewBedCode('');
      setNewBedNotes('');
      setNewBedEmergency(false);
    } finally {
      setAddBedBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-section">
      {/* LEVEL 1 — PAGE IDENTITY */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Bed Management</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Monitor bed availability across all departments, allocate rooms, and inspect ward layouts.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
          {canManageBeds && (
            <Button
              variant="secondary"
              icon={<Plus className="w-4 h-4" />}
              onClick={() => {
                setNewBedWardId(wards[0]?.id || '');
                setAddModalOpen(true);
              }}
            >
              Add Bed
            </Button>
          )}
          {canAdmit && (
            <Button
              variant="primary"
              icon={<AlertCircle className="w-4 h-4" />}
              onClick={openEmergencyAllocation}
            >
              Emergency Allocation ({statusCounts.emergencyQueue})
            </Button>
          )}
        </div>
      </section>

      {/* LEVEL 2 — 6 STATUS CARDS */}
      <section
        aria-label="Bed Status Overview"
        className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-gutter-md items-stretch"
      >
        {[
          { label: 'Total Beds', value: statusCounts.total, color: 'text-on-surface', filter: 'All' },
          { label: 'Occupied', value: statusCounts.occupied, color: 'text-error', filter: 'Occupied' },
          { label: 'Available', value: statusCounts.available, color: 'text-success', filter: 'Available' },
          { label: 'Cleaning', value: statusCounts.cleaning, color: 'text-warning', filter: 'Cleaning' },
          { label: 'Reserved', value: statusCounts.reserved, color: 'text-info', filter: 'Reserved' },
          {
            label: 'Maintenance',
            value: statusCounts.maintenance,
            color: 'text-on-surface-variant',
            filter: 'Maintenance',
          },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={() => setStatusFilter(card.filter)}
            className={`text-left bg-surface-container-lowest border rounded-md p-gutter-md flex flex-col justify-between gap-gutter-xs transition-colors cursor-pointer ${
              statusFilter === card.filter
                ? 'border-primary ring-1 ring-primary/20'
                : 'border-outline-variant hover:border-primary/60'
            }`}
          >
            <span className="font-label text-label-md text-on-surface-variant">{card.label}</span>
            <p className={`font-headline text-headline-lg tabular-nums ${card.color}`}>
              {card.value}
            </p>
          </button>
        ))}
      </section>

      {/* View Switcher & Emergency Queue Indicator */}
      <section className="flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div
            role="tablist"
            aria-label="Bed management views"
            className="inline-flex items-center gap-gutter-xs p-gutter-xs bg-surface-container-low rounded-md border border-outline-variant"
          >
            <button
              role="tab"
              type="button"
              id="tab-directory"
              aria-selected={viewMode === 'directory'}
              aria-controls="panel-directory"
              onClick={() => setViewMode('directory')}
              className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-sm font-label text-label-md cursor-pointer transition-colors ${
                viewMode === 'directory'
                  ? 'bg-surface-container-lowest text-on-surface border border-outline-variant'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Table2 className="w-4 h-4" aria-hidden="true" />
              <span>Bed Directory</span>
            </button>
            <button
              role="tab"
              type="button"
              id="tab-ward"
              aria-selected={viewMode === 'ward'}
              aria-controls="panel-ward"
              onClick={() => setViewMode('ward')}
              className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded-sm font-label text-label-md cursor-pointer transition-colors ${
                viewMode === 'ward'
                  ? 'bg-surface-container-lowest text-on-surface border border-outline-variant'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <Grid2x2 className="w-4 h-4" aria-hidden="true" />
              <span>Ward View</span>
            </button>
          </div>

          <div className="flex items-center gap-gutter-sm px-gutter-md py-gutter-xs rounded border border-outline-variant bg-surface-container-lowest">
            <span className="w-2 h-2 rounded-full bg-error shrink-0" aria-hidden="true" />
            <span className="font-body text-body-sm text-on-surface">
              Emergency Queue:{' '}
              <strong className="font-mono tabular-nums">{statusCounts.emergencyQueue}</strong>{' '}
              priority Trauma/ICU beds staged
            </span>
          </div>
        </div>

        {/* Shared Search & Filter Toolbar */}
        <Card padding="none" className="overflow-hidden">
          <div className="p-gutter-md border-b border-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <div className="relative w-64">
                <Search
                  className="w-4 h-4 text-outline absolute left-2.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Search beds"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search bed ID, ward, or patient…"
                  className="w-full pl-9 pr-3 py-1.5 text-body-sm font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface focus:border-primary focus:ring-1 focus:ring-primary"
                />
              </div>

              <select
                aria-label="Filter by department"
                value={deptFilter}
                onChange={(e) => setDeptFilter(e.target.value)}
                className="py-1.5 pl-3 pr-8 text-body-sm font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
              >
                <option value="All">All Departments</option>
                {departmentNames.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </select>

              <select
                aria-label="Filter by bed status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="py-1.5 pl-3 pr-8 text-body-sm font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
              >
                <option value="All">All Statuses</option>
                <option value="Available">Available</option>
                <option value="Occupied">Occupied</option>
                <option value="Cleaning">Cleaning / Verification</option>
                <option value="Reserved">Reserved</option>
                <option value="Maintenance">Maintenance</option>
              </select>

              <select
                aria-label="Filter by bed type"
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="py-1.5 pl-3 pr-8 text-body-sm font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
              >
                <option value="All">All Bed Types</option>
                {BED_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
              Showing {filteredBeds.length} of {beds.length} beds
            </span>
          </div>

          {/* B. BED DIRECTORY PANEL */}
          {viewMode === 'directory' && (
            <div role="tabpanel" id="panel-directory" aria-labelledby="tab-directory">
              {filteredBeds.length === 0 ? (
                <div className="p-gutter-lg">
                  <EmptyState
                    icon={<BedDouble className="w-6 h-6" />}
                    title="No beds match your filters"
                    description="Adjust your search query or reset status/department filters."
                    action={
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setSearchQuery('');
                          setDeptFilter('All');
                          setStatusFilter('All');
                          setTypeFilter('All');
                        }}
                      >
                        Reset Filters
                      </Button>
                    }
                  />
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-surface-container-low border-b border-outline-variant sticky top-0 z-10">
                      <tr>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                          Bed ID
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                          Department / Ward
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                          Bed Type
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                          Status
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                          Patient
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                          Last Updated
                        </th>
                        <th scope="col" className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                          Action
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant">
                      {filteredBeds.map((bed) => (
                        <tr
                          key={bed.id}
                          onClick={() => openBedDrawer(bed, 'inspect')}
                          className="hover:bg-surface-container-low cursor-pointer transition-colors duration-state-change"
                        >
                          <td className="px-gutter-md py-gutter-sm">
                            <div className="flex items-center gap-gutter-xs">
                              <span className="font-mono text-mono-md text-on-surface font-medium">
                                {bed.bedCode}
                              </span>
                              {bed.emergencyPriority && (
                                <Badge variant="error">ER</Badge>
                              )}
                            </div>
                          </td>
                          <td className="px-gutter-md py-gutter-sm">
                            <p className="font-body text-body-md text-on-surface">
                              {bed.department}
                            </p>
                            <p className="font-body text-body-sm text-outline">
                              {bed.wardName} • Fl. {bed.floor}
                            </p>
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-body text-body-md text-on-surface-variant">
                            {bed.bedType}
                          </td>
                          <td className="px-gutter-md py-gutter-sm">
                            <StatusBadge status={bed.status} />
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-on-surface-variant">
                            {bed.assignedPatientName || '—'}
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-outline tabular-nums">
                            {formatClinicalTime(bed.updatedAt || bed.lastCleanedAt)}
                          </td>
                          <td className="px-gutter-md py-gutter-sm text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openBedDrawer(
                                  bed,
                                  (bed.status === 'Available' || bed.status === 'Reserved') && canAdmit
                                    ? 'admit'
                                    : 'inspect'
                                );
                              }}
                              className={`font-label text-label-md hover:underline cursor-pointer ${
                                (bed.status === 'Available' || bed.status === 'Reserved') && canAdmit
                                  ? 'text-primary'
                                  : 'text-on-surface'
                              }`}
                            >
                              {(bed.status === 'Available' || bed.status === 'Reserved') && canAdmit
                                ? 'Allocate'
                                : 'Inspect'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* C. WARD VIEW PANEL */}
          {viewMode === 'ward' && (
            <div
              role="tabpanel"
              id="panel-ward"
              aria-labelledby="tab-ward"
              className="p-gutter-md flex flex-col gap-gutter-md bg-surface"
            >
              {wardGroups.length === 0 ? (
                <EmptyState
                  icon={<Grid2x2 className="w-6 h-6" />}
                  title="No wards match your filters"
                />
              ) : (
                wardGroups.map((group) => (
                  <div
                    key={`${group.department}-${group.wardName}`}
                    className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-md"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-gutter-xs border-b border-outline-variant pb-gutter-sm">
                      <h2 className="font-title text-title-md text-on-surface">
                        {group.department} — {group.wardName} (Floor {group.floor})
                      </h2>
                      <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                        {group.beds.filter((b) => b.status === 'Available').length} available of{' '}
                        {group.beds.length}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-gutter-md">
                      {group.beds.map((bed) => {
                        const dotColor =
                          bed.status === 'Available'
                            ? 'bg-success'
                            : bed.status === 'Occupied'
                              ? 'bg-error'
                              : bed.status === 'Reserved'
                                ? 'bg-info'
                                : bed.status === 'Maintenance'
                                  ? 'bg-outline'
                                  : 'bg-warning';
                        return (
                          <button
                            key={bed.id}
                            type="button"
                            onClick={() => openBedDrawer(bed, 'inspect')}
                            className="p-gutter-sm rounded border border-outline-variant bg-surface-container-lowest hover:border-primary text-left flex flex-col gap-gutter-xs cursor-pointer transition-colors"
                          >
                            <div className="flex items-center justify-between gap-1 w-full">
                              <span className="font-mono text-mono-md text-on-surface font-medium">
                                {bed.bedCode}
                              </span>
                              <span className={`w-2 h-2 rounded-full shrink-0 ${dotColor}`} />
                            </div>
                            <StatusBadge status={bed.status} />
                            <span className="font-body text-body-sm text-outline truncate">
                              {bed.assignedPatientName || bed.bedType}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </Card>
      </section>

      {/* BED DETAIL & ACTIONS DRAWER */}
      <Drawer
        open={activeBed !== null}
        onClose={() => setSelectedBed(null)}
        title={activeBed ? activeBed.bedCode : 'Bed Details'}
        subtitle={
          activeBed
            ? `${activeBed.department} • ${activeBed.wardName} (Floor ${activeBed.floor})`
            : undefined
        }
        footer={
          actionMode === 'inspect' ? (
            <Button variant="secondary" onClick={() => setSelectedBed(null)}>
              Close
            </Button>
          ) : (
            <Button variant="secondary" onClick={() => setActionMode('inspect')}>
              Back to Details
            </Button>
          )
        }
      >
        {activeBed && (
          <div className="flex flex-col gap-gutter-md">
            {actionFeedback && (
              <div
                className={`p-gutter-sm rounded border text-body-sm font-body ${
                  actionFeedback.type === 'success'
                    ? 'bg-success-container text-on-success-container border-success/30'
                    : 'bg-error-container text-on-error-container border-error/30'
                }`}
              >
                {actionFeedback.text}
              </div>
            )}

            <dl className="grid grid-cols-2 gap-gutter-md bg-surface-container-low p-gutter-md rounded border border-outline-variant">
              <div>
                <dt className="font-label text-label-sm text-outline">Current Status</dt>
                <dd className="mt-1">
                  <StatusBadge status={activeBed.status} />
                </dd>
              </div>
              <div>
                <dt className="font-label text-label-sm text-outline">Bed Type</dt>
                <dd className="font-body text-body-md text-on-surface mt-0.5">
                  {activeBed.bedType}
                </dd>
              </div>
              <div>
                <dt className="font-label text-label-sm text-outline">Assigned Patient</dt>
                <dd className="font-body text-body-md text-on-surface mt-0.5">
                  {activeBed.assignedPatientName || 'Unassigned'}
                </dd>
              </div>
              <div>
                <dt className="font-label text-label-sm text-outline">Last Sanitized</dt>
                <dd className="font-mono text-mono-sm text-on-surface mt-0.5 tabular-nums">
                  {formatClinicalTime(activeBed.lastCleanedAt)}
                </dd>
              </div>
            </dl>

            {/* INSPECT MODE ACTIONS */}
            {actionMode === 'inspect' && (
              <div className="flex flex-col gap-gutter-sm">
                {(activeBed.status === 'Available' || activeBed.status === 'Reserved') &&
                  canAdmit && (
                    <Button
                      variant="primary"
                      icon={<UserPlus className="w-4 h-4" />}
                      onClick={() => setActionMode('admit')}
                    >
                      Admit Patient / Allocate Bed
                    </Button>
                  )}

                {activeBed.status === 'Occupied' && canAdmit && (
                  <>
                    <Button
                      variant="secondary"
                      icon={<ArrowLeftRight className="w-4 h-4" />}
                      onClick={() => setActionMode('transfer')}
                    >
                      Transfer Patient to Another Bed
                    </Button>
                    <Button
                      variant="danger"
                      icon={<LogOut className="w-4 h-4" />}
                      loading={actionBusy}
                      onClick={handleDischarge}
                    >
                      Discharge Patient &amp; Request Cleaning
                    </Button>
                  </>
                )}

                {canManageBeds && (
                  <div className="pt-gutter-sm border-t border-outline-variant flex flex-col gap-gutter-xs">
                    <p className="font-label text-label-sm text-outline uppercase">
                      Quick Status Override
                    </p>
                    <div className="flex flex-wrap gap-gutter-xs">
                      {BED_STATUSES.filter((s) => s !== activeBed.status && s !== 'Occupied').map(
                        (st) => (
                          <Button
                            key={st}
                            size="sm"
                            variant="secondary"
                            disabled={actionBusy}
                            onClick={() => handleQuickStatusUpdate(st)}
                          >
                            {st}
                          </Button>
                        )
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ADMIT / ALLOCATE FORM */}
            {actionMode === 'admit' && (
              <form onSubmit={handleAdmitSubmit} className="flex flex-col gap-gutter-sm">
                <h3 className="font-title text-title-md text-on-surface flex items-center gap-gutter-xs">
                  <CheckCircle2 className="w-4 h-4 text-primary" aria-hidden="true" />
                  Admit &amp; Allocate {activeBed.bedCode}
                </h3>

                <div>
                  <label
                    htmlFor="admit-name"
                    className="block font-label text-label-md text-on-surface mb-1"
                  >
                    Patient Full Name
                  </label>
                  <input
                    id="admit-name"
                    type="text"
                    required
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    placeholder="e.g., Maya Patel"
                    className="w-full py-2 px-3 text-body-md bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
                  />
                </div>

                <div className="grid grid-cols-2 gap-gutter-sm">
                  <div>
                    <label
                      htmlFor="admit-mrn"
                      className="block font-label text-label-md text-on-surface mb-1"
                    >
                      MRN
                    </label>
                    <input
                      id="admit-mrn"
                      type="text"
                      required
                      value={mrn}
                      onChange={(e) => setMrn(e.target.value)}
                      className="w-full py-2 px-3 font-mono text-mono-md bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="admit-age"
                      className="block font-label text-label-md text-on-surface mb-1"
                    >
                      Age
                    </label>
                    <input
                      id="admit-age"
                      type="number"
                      min={0}
                      max={120}
                      value={patientAge}
                      onChange={(e) => setPatientAge(e.target.value)}
                      className="w-full py-2 px-3 text-body-md bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-gutter-sm">
                  <div>
                    <label
                      htmlFor="admit-gender"
                      className="block font-label text-label-md text-on-surface mb-1"
                    >
                      Gender
                    </label>
                    <select
                      id="admit-gender"
                      value={patientGender}
                      onChange={(e) => setPatientGender(e.target.value as 'M' | 'F' | 'Other')}
                      className="w-full py-2 px-2 text-body-sm bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
                    >
                      <option value="M">M</option>
                      <option value="F">F</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="admit-acuity"
                      className="block font-label text-label-md text-on-surface mb-1"
                    >
                      Acuity
                    </label>
                    <select
                      id="admit-acuity"
                      value={patientAcuity}
                      onChange={(e) =>
                        setPatientAcuity(
                          e.target.value as 'Critical' | 'High' | 'Moderate' | 'Low'
                        )
                      }
                      className="w-full py-2 px-2 text-body-sm bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
                    >
                      <option value="Critical">Critical</option>
                      <option value="High">High</option>
                      <option value="Moderate">Moderate</option>
                      <option value="Low">Low</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="admit-priority"
                      className="block font-label text-label-md text-on-surface mb-1"
                    >
                      Priority
                    </label>
                    <select
                      id="admit-priority"
                      value={admissionPriority}
                      onChange={(e) =>
                        setAdmissionPriority(
                          e.target.value as 'Emergency' | 'Urgent' | 'Elective'
                        )
                      }
                      className="w-full py-2 px-2 text-body-sm bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
                    >
                      <option value="Emergency">Emergency</option>
                      <option value="Urgent">Urgent</option>
                      <option value="Elective">Elective</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="admit-doctor"
                    className="block font-label text-label-md text-on-surface mb-1"
                  >
                    Attending Physician
                  </label>
                  <select
                    id="admit-doctor"
                    value={attendingDoctorId}
                    onChange={(e) => setAttendingDoctorId(e.target.value)}
                    className="w-full py-2 px-3 text-body-sm bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
                  >
                    <option value="">On-Call Attending</option>
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.fullName} — {d.specialty}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="admit-diagnosis"
                    className="block font-label text-label-md text-on-surface mb-1"
                  >
                    Diagnosis Summary
                  </label>
                  <textarea
                    id="admit-diagnosis"
                    rows={2}
                    value={diagnosisSummary}
                    onChange={(e) => setDiagnosisSummary(e.target.value)}
                    placeholder="Reason for admission…"
                    className="w-full py-2 px-3 text-body-md bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
                  />
                </div>

                <Button type="submit" variant="primary" loading={actionBusy} className="mt-2">
                  Confirm Allocation
                </Button>
              </form>
            )}

            {/* TRANSFER FORM */}
            {actionMode === 'transfer' && (
              <form onSubmit={handleTransferSubmit} className="flex flex-col gap-gutter-sm">
                <h3 className="font-title text-title-md text-on-surface">
                  Transfer {activeBed.assignedPatientName || 'Patient'}
                </h3>

                <div>
                  <label
                    htmlFor="transfer-target"
                    className="block font-label text-label-md text-on-surface mb-1"
                  >
                    Destination Bed
                  </label>
                  <select
                    id="transfer-target"
                    required
                    value={transferTargetBedId}
                    onChange={(e) => setTransferTargetBedId(e.target.value)}
                    className="w-full py-2 px-3 text-body-sm bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
                  >
                    <option value="">Select available bed…</option>
                    {transferableBeds.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.bedCode} — {b.department} ({b.bedType})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="transfer-reason"
                    className="block font-label text-label-md text-on-surface mb-1"
                  >
                    Transfer Reason
                  </label>
                  <input
                    id="transfer-reason"
                    type="text"
                    required
                    value={transferReason}
                    onChange={(e) => setTransferReason(e.target.value)}
                    className="w-full py-2 px-3 text-body-md bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
                  />
                </div>

                <Button type="submit" variant="primary" loading={actionBusy} className="mt-2">
                  Confirm Patient Transfer
                </Button>
              </form>
            )}
          </div>
        )}
      </Drawer>

      {/* ADD BED MODAL */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Add New Hospital Bed"
        subtitle="Register a new bed asset into live hospital capacity tracking."
        footer={
          <>
            <Button variant="secondary" onClick={() => setAddModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="add-bed-form"
              variant="primary"
              loading={addBedBusy}
            >
              Create Bed
            </Button>
          </>
        }
      >
        <form id="add-bed-form" onSubmit={handleAddBedSubmit} className="flex flex-col gap-gutter-md">
          <div>
            <label
              htmlFor="new-bed-code"
              className="block font-label text-label-md text-on-surface mb-1"
            >
              Bed Code
            </label>
            <input
              id="new-bed-code"
              type="text"
              required
              placeholder="e.g., ICU-112"
              value={newBedCode}
              onChange={(e) => setNewBedCode(e.target.value)}
              className="w-full py-2 px-3 font-mono text-mono-md bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <div>
              <label
                htmlFor="new-bed-ward"
                className="block font-label text-label-md text-on-surface mb-1"
              >
                Ward &amp; Department
              </label>
              <select
                id="new-bed-ward"
                required
                value={newBedWardId}
                onChange={(e) => setNewBedWardId(e.target.value)}
                className="w-full py-2 px-3 text-body-sm bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
              >
                {wards.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.department} — {w.name} (Fl. {w.floor})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="new-bed-type"
                className="block font-label text-label-md text-on-surface mb-1"
              >
                Bed Type
              </label>
              <select
                id="new-bed-type"
                value={newBedType}
                onChange={(e) => setNewBedType(e.target.value as BedType)}
                className="w-full py-2 px-3 text-body-sm bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
              >
                {BED_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="inline-flex items-center gap-gutter-sm font-body text-body-sm text-on-surface cursor-pointer">
            <input
              type="checkbox"
              checked={newBedEmergency}
              onChange={(e) => setNewBedEmergency(e.target.checked)}
              className="rounded border-outline-variant text-primary focus:ring-primary"
            />
            Mark as Emergency Priority (Trauma / Rapid Intake Ready)
          </label>

          <div>
            <label
              htmlFor="new-bed-notes"
              className="block font-label text-label-md text-on-surface mb-1"
            >
              Equipment Notes (Optional)
            </label>
            <textarea
              id="new-bed-notes"
              rows={2}
              value={newBedNotes}
              onChange={(e) => setNewBedNotes(e.target.value)}
              placeholder="e.g., Negative pressure verified, wall suction ready"
              className="w-full py-2 px-3 text-body-md bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default BedManagementPage;
