import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  Edit3,
  Info,
  Plus,
  Radio,
  Search,
  Stethoscope,
  TrendingUp,
  Wrench,
} from 'lucide-react';
import { Badge, Button, Card, EmptyState, Modal, StatusBadge } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useHospitalData } from '@/hooks/useHospitalData';
import { createDocument, saveDoctor, saveEquipment, updateDocument } from '@/services/firestoreService';
import type {
  Doctor,
  DoctorAvailabilityStatus,
  Equipment,
  EquipmentStatus,
} from '@/types';

type ResourceTab = 'equipment' | 'doctors' | 'utilization' | 'forecast';

const RFID_LOCATIONS = [
  'ICU-104',
  'ED Trauma Bay 1',
  'OR Suite 3',
  'Cardiology Supply',
  'Biomed Bay 2',
  'Med-Surg 4B',
];

const EQUIPMENT_STATUS_OPTIONS: Array<'All' | EquipmentStatus> = [
  'All',
  'Available',
  'In Use',
  'Maintenance',
  'Out of Service',
];

const DOCTOR_AVAILABILITY_OPTIONS: DoctorAvailabilityStatus[] = [
  'On Floor',
  'In Surgery',
  'On Call',
  'Off Duty',
];

const FORECAST_ROWS = [
  {
    department: 'Emergency / Trauma',
    predictedDemand: '+18% admissions',
    projectedGap: '-4 beds',
    gapSeverity: 'text-error',
    recommendedAction: 'Pre-stage 4 General Medicine overflow beds',
  },
  {
    department: 'Intensive Care (ICU)',
    predictedDemand: '95% peak',
    projectedGap: '0 buffer',
    gapSeverity: 'text-warning',
    recommendedAction: 'Expedite 2 step-down transfers to Cardiology',
  },
  {
    department: 'Cardiology',
    predictedDemand: '+9% telemetry',
    projectedGap: '+2 buffer',
    gapSeverity: 'text-success',
    recommendedAction: 'Maintain standard telemetry pump float pool',
  },
  {
    department: 'General Medicine',
    predictedDemand: '84% occupancy',
    projectedGap: '+6 buffer',
    gapSeverity: 'text-success',
    recommendedAction: 'Absorb ED overflow during 16:00–22:00 peak',
  },
];

export function ResourceManagementPage() {
  const { userProfile, hasPermission } = useAuth();
  const canManage = hasPermission('manage:resources');
  const { equipment, doctors, equipmentAllocations, equipmentMaintenance, beds } =
    useHospitalData();

  const [activeTab, setActiveTab] = useState<ResourceTab>('equipment');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | EquipmentStatus>('All');
  const [departmentFilter, setDepartmentFilter] = useState<string>('All');
  const [doctorSearch, setDoctorSearch] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Add / Edit Equipment Modal
  const [equipModalOpen, setEquipModalOpen] = useState(false);
  const [editingEquipment, setEditingEquipment] = useState<Equipment | null>(null);
  const [equipForm, setEquipForm] = useState({
    assetCode: '',
    name: '',
    category: 'Ventilator',
    department: 'Intensive Care',
    currentLocation: 'ICU-104',
    status: 'Available' as EquipmentStatus,
    maintenanceCondition: 'Optimal',
    rfidTagId: '',
  });

  // Allocate / Return Modal
  const [allocModalOpen, setAllocModalOpen] = useState(false);
  const [selectedEquip, setSelectedEquip] = useState<Equipment | null>(null);
  const [allocTarget, setAllocTarget] = useState({
    allocatedTo: '',
    department: 'Intensive Care',
    location: 'ICU-104',
  });

  // Fault / Maintenance Modal
  const [faultModalOpen, setFaultModalOpen] = useState(false);
  const [faultForm, setFaultForm] = useState({
    issueSummary: '',
    severity: 'Medium' as 'Low' | 'Medium' | 'Critical',
    markOutOfService: false,
  });

  // Simulated RFID Event Modal
  const [rfidModalOpen, setRfidModalOpen] = useState(false);
  const [rfidForm, setRfidForm] = useState({
    equipmentId: '',
    location: 'ED Trauma Bay 1',
  });

  const departments = useMemo(() => {
    const set = new Set(equipment.map((e) => e.department).filter(Boolean));
    return ['All', ...Array.from(set).sort()];
  }, [equipment]);

  const filteredEquipment = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return equipment.filter((item) => {
      const matchesQuery =
        !q ||
        item.assetCode.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.currentLocation.toLowerCase().includes(q) ||
        item.department.toLowerCase().includes(q);
      const matchesStatus = statusFilter === 'All' || item.status === statusFilter;
      const matchesDept = departmentFilter === 'All' || item.department === departmentFilter;
      return matchesQuery && matchesStatus && matchesDept;
    });
  }, [equipment, searchQuery, statusFilter, departmentFilter]);

  const filteredDoctors = useMemo(() => {
    const q = doctorSearch.trim().toLowerCase();
    return doctors.filter(
      (doc) =>
        !q ||
        doc.fullName.toLowerCase().includes(q) ||
        doc.specialty.toLowerCase().includes(q) ||
        doc.assignedWard.toLowerCase().includes(q)
    );
  }, [doctors, doctorSearch]);

  const onDutyDoctorsCount = useMemo(
    () => doctors.filter((d) => d.onDuty).length,
    [doctors]
  );

  const simulatedRfidEvents = useMemo(
    () => equipmentAllocations.filter((a) => a.isSimulatedRfid).slice(0, 5),
    [equipmentAllocations]
  );

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3500);
  };

  const openAddEquipment = () => {
    setEditingEquipment(null);
    setEquipForm({
      assetCode: `AST-${Math.floor(200 + Math.random() * 700)}`,
      name: '',
      category: 'Ventilator',
      department: 'Intensive Care',
      currentLocation: 'ICU-104',
      status: 'Available',
      maintenanceCondition: 'Optimal',
      rfidTagId: `RFID-${Math.floor(1000 + Math.random() * 9000)}`,
    });
    setEquipModalOpen(true);
  };

  const openEditEquipment = (item: Equipment) => {
    setEditingEquipment(item);
    setEquipForm({
      assetCode: item.assetCode,
      name: item.name,
      category: item.category,
      department: item.department,
      currentLocation: item.currentLocation,
      status: item.status,
      maintenanceCondition: item.maintenanceCondition,
      rfidTagId: item.rfidTagId || '',
    });
    setEquipModalOpen(true);
  };

  const handleSaveEquipment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!equipForm.name.trim() || !equipForm.assetCode.trim()) return;
    setSubmitting(true);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const nextDate = new Date(Date.now() + 90 * 86400_000).toISOString().slice(0, 10);
      await saveEquipment(
        {
          ...(editingEquipment ? { id: editingEquipment.id } : {}),
          ...equipForm,
          lastMaintenanceDate: editingEquipment?.lastMaintenanceDate || today,
          nextMaintenanceDate: editingEquipment?.nextMaintenanceDate || nextDate,
        },
        userProfile?.uid
      );
      setEquipModalOpen(false);
      showToast(
        editingEquipment
          ? `Updated ${equipForm.assetCode} (${equipForm.name}).`
          : `Added ${equipForm.assetCode} to equipment registry.`
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openAllocateModal = (item: Equipment) => {
    setSelectedEquip(item);
    setAllocTarget({
      allocatedTo: item.assignedTo || 'ICU North Charge Desk',
      department: item.department,
      location: item.currentLocation,
    });
    setAllocModalOpen(true);
  };

  const handleAllocateOrReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEquip) return;
    setSubmitting(true);
    try {
      const isReturning = selectedEquip.status === 'In Use';
      if (isReturning) {
        await updateDocument(
          'equipment',
          selectedEquip.id,
          {
            status: 'Available',
            assignedTo: null,
            currentLocation: allocTarget.location || `${selectedEquip.department} Supply`,
          },
          userProfile?.uid
        );
        await createDocument(
          'equipment_allocations',
          {
            equipmentId: selectedEquip.id,
            assetCode: selectedEquip.assetCode,
            equipmentName: selectedEquip.name,
            allocatedTo: 'Central Supply',
            department: selectedEquip.department,
            location: allocTarget.location || `${selectedEquip.department} Supply`,
            status: 'Returned',
            isSimulatedRfid: false,
          },
          userProfile?.uid
        );
        showToast(`${selectedEquip.assetCode} returned to Available pool.`);
      } else {
        await updateDocument(
          'equipment',
          selectedEquip.id,
          {
            status: 'In Use',
            assignedTo: allocTarget.allocatedTo,
            department: allocTarget.department,
            currentLocation: allocTarget.location,
          },
          userProfile?.uid
        );
        await createDocument(
          'equipment_allocations',
          {
            equipmentId: selectedEquip.id,
            assetCode: selectedEquip.assetCode,
            equipmentName: selectedEquip.name,
            allocatedTo: allocTarget.allocatedTo,
            department: allocTarget.department,
            location: allocTarget.location,
            status: 'Active',
            isSimulatedRfid: false,
          },
          userProfile?.uid
        );
        showToast(`${selectedEquip.assetCode} allocated to ${allocTarget.location}.`);
      }
      setAllocModalOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  const openFaultModal = (item: Equipment) => {
    setSelectedEquip(item);
    setFaultForm({
      issueSummary: '',
      severity: 'Medium',
      markOutOfService: item.status !== 'Out of Service',
    });
    setFaultModalOpen(true);
  };

  const handleReportFault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEquip || !faultForm.issueSummary.trim()) return;
    setSubmitting(true);
    try {
      await createDocument(
        'equipment_maintenance',
        {
          equipmentId: selectedEquip.id,
          assetCode: selectedEquip.assetCode,
          issueSummary: faultForm.issueSummary.trim(),
          severity: faultForm.severity,
          status: 'Open',
          reportedByName: userProfile?.displayName || 'Operations Staff',
        },
        userProfile?.uid
      );
      await updateDocument(
        'equipment',
        selectedEquip.id,
        {
          status: faultForm.markOutOfService ? 'Out of Service' : 'Maintenance',
          maintenanceCondition: `${faultForm.severity} Fault: ${faultForm.issueSummary.trim()}`,
        },
        userProfile?.uid
      );
      setFaultModalOpen(false);
      showToast(`Maintenance fault logged for ${selectedEquip.assetCode}.`);
    } finally {
      setSubmitting(false);
    }
  };

  const openRfidModal = () => {
    setRfidForm({
      equipmentId: equipment[0]?.id || '',
      location: RFID_LOCATIONS[0],
    });
    setRfidModalOpen(true);
  };

  const handleSimulateRfid = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = equipment.find((eq) => eq.id === rfidForm.equipmentId);
    if (!target) return;
    setSubmitting(true);
    try {
      await updateDocument(
        'equipment',
        target.id,
        { currentLocation: rfidForm.location },
        userProfile?.uid
      );
      await createDocument(
        'equipment_allocations',
        {
          equipmentId: target.id,
          assetCode: target.assetCode,
          equipmentName: target.name,
          allocatedTo: `RFID Gate (${target.rfidTagId || target.assetCode})`,
          department: target.department,
          location: rfidForm.location,
          status: target.status === 'In Use' ? 'Active' : 'Returned',
          isSimulatedRfid: true,
        },
        userProfile?.uid
      );
      setRfidModalOpen(false);
      showToast(`Simulated RFID Event: ${target.assetCode} moved to ${rfidForm.location}.`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleDoctorDuty = async (doctor: Doctor) => {
    const nextOnDuty = !doctor.onDuty;
    const nextStatus: DoctorAvailabilityStatus = nextOnDuty ? 'On Floor' : 'Off Duty';
    await saveDoctor(
      {
        id: doctor.id,
        onDuty: nextOnDuty,
        availabilityStatus: nextStatus,
      },
      userProfile?.uid
    );
    showToast(`${doctor.fullName} marked ${nextStatus}.`);
  };

  const handleDoctorStatusChange = async (doctor: Doctor, status: DoctorAvailabilityStatus) => {
    await saveDoctor(
      {
        id: doctor.id,
        availabilityStatus: status,
        onDuty: status !== 'Off Duty',
      },
      userProfile?.uid
    );
    showToast(`${doctor.fullName} availability updated to ${status}.`);
  };

  const equipmentCounts = useMemo(() => {
    const total = equipment.length;
    const available = equipment.filter((e) => e.status === 'Available').length;
    const inUse = equipment.filter((e) => e.status === 'In Use').length;
    const maintenance = equipment.filter(
      (e) => e.status === 'Maintenance' || e.status === 'Out of Service'
    ).length;
    return { total, available, inUse, maintenance };
  }, [equipment]);

  return (
    <div className="flex flex-col gap-section">
      {/* LEVEL 1 — PAGE IDENTITY */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Resource Management</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Manage live medical equipment, physician schedules, historical utilization, and AI demand forecasts.
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
            <Button variant="secondary" onClick={openRfidModal}>
              <Radio className="w-4 h-4" />
              Simulated RFID Event
            </Button>
            <Button variant="primary" onClick={openAddEquipment}>
              <Plus className="w-4 h-4" />
              Add Equipment
            </Button>
          </div>
        )}
      </section>

      {feedback && (
        <div
          role="status"
          className="px-gutter-md py-gutter-sm rounded bg-success-container text-on-success-container border border-success/30 font-label text-label-md flex items-center justify-between"
        >
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 4 SEPARATE TABS */}
      <section className="flex flex-col gap-gutter-md">
        <div
          role="tablist"
          aria-label="Resource Management Sections"
          className="flex flex-wrap items-center gap-gutter-xs border-b border-outline-variant"
        >
          {(
            [
              { id: 'equipment', label: 'Equipment' },
              { id: 'doctors', label: 'Doctor Availability' },
              { id: 'utilization', label: 'Utilization' },
              { id: 'forecast', label: 'Demand Forecast' },
            ] as Array<{ id: ResourceTab; label: string }>
          ).map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                id={`tab-${tab.id}`}
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={
                  selected
                    ? 'px-gutter-md py-gutter-sm border-b-2 border-primary text-primary font-label text-label-lg cursor-pointer'
                    : 'px-gutter-md py-gutter-sm border-b-2 border-transparent text-on-surface-variant hover:text-on-surface font-label text-label-lg cursor-pointer'
                }
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: EQUIPMENT (CURRENT STATUS) */}
        {activeTab === 'equipment' && (
          <div className="flex flex-col gap-gutter-md">
            <Card padding="none" className="overflow-hidden">
              <div className="p-gutter-md border-b border-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm flex-wrap">
                  <Badge variant="success">Current Status</Badge>
                  <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                    Live telemetry • {equipmentCounts.total} tracked clinical assets (
                    {equipmentCounts.available} available, {equipmentCounts.inUse} in use)
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  <div className="relative w-64">
                    <Search className="w-4 h-4 text-outline absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search asset ID or name..."
                      aria-label="Search equipment"
                      className="w-full pl-8 pr-3 py-1.5 text-body-sm font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
                    />
                  </div>
                  <select
                    aria-label="Filter equipment by status"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as 'All' | EquipmentStatus)}
                    className="py-1.5 pl-3 pr-8 text-body-sm font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
                  >
                    {EQUIPMENT_STATUS_OPTIONS.map((status) => (
                      <option key={status} value={status}>
                        {status === 'All' ? 'All Statuses' : status}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Filter equipment by department"
                    value={departmentFilter}
                    onChange={(e) => setDepartmentFilter(e.target.value)}
                    className="py-1.5 pl-3 pr-8 text-body-sm font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
                  >
                    {departments.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept === 'All' ? 'All Departments' : dept}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {filteredEquipment.length === 0 ? (
                <EmptyState
                  title="No matching equipment found"
                  description="Adjust your search or status filters to view clinical assets."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-surface-container-low border-b border-outline-variant">
                      <tr>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                          Asset ID
                        </th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                          Equipment Name
                        </th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                          Location
                        </th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                          Live Status
                        </th>
                        <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                          Maintenance Condition
                        </th>
                        {canManage && (
                          <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                            Actions
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-outline-variant">
                      {filteredEquipment.map((item) => (
                        <tr key={item.id} className="hover:bg-surface-container-low">
                          <td className="px-gutter-md py-gutter-sm">
                            <span className="font-mono text-mono-md text-on-surface block">
                              {item.assetCode}
                            </span>
                            {item.rfidTagId && (
                              <span className="font-mono text-mono-sm text-outline">
                                {item.rfidTagId}
                              </span>
                            )}
                          </td>
                          <td className="px-gutter-md py-gutter-sm">
                            <p className="font-body text-body-md text-on-surface">{item.name}</p>
                            <p className="font-body text-body-sm text-outline">
                              {item.category} • {item.department}
                            </p>
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-body text-body-md text-on-surface-variant">
                            {item.currentLocation}
                          </td>
                          <td className="px-gutter-md py-gutter-sm">
                            <StatusBadge status={item.status} />
                          </td>
                          <td className="px-gutter-md py-gutter-sm font-body text-body-sm">
                            <span
                              className={
                                item.status === 'Out of Service'
                                  ? 'text-error'
                                  : item.status === 'Maintenance'
                                  ? 'text-warning'
                                  : 'text-success'
                              }
                            >
                              {item.maintenanceCondition}
                            </span>
                          </td>
                          {canManage && (
                            <td className="px-gutter-md py-gutter-sm text-right">
                              <div className="inline-flex items-center gap-gutter-xs">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => openEditEquipment(item)}
                                  title="Edit equipment"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  Edit
                                </Button>
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  disabled={
                                    item.status === 'Maintenance' ||
                                    item.status === 'Out of Service'
                                  }
                                  onClick={() => openAllocateModal(item)}
                                >
                                  <ArrowLeftRight className="w-3.5 h-3.5" />
                                  {item.status === 'In Use' ? 'Return' : 'Allocate'}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => openFaultModal(item)}
                                >
                                  <Wrench className="w-3.5 h-3.5 text-warning" />
                                  Fault
                                </Button>
                              </div>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            {/* Simulated RFID Event Log + Open Maintenance Feed */}
            {(simulatedRfidEvents.length > 0 || equipmentMaintenance.length > 0) && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
                <Card>
                  <div className="flex items-center justify-between mb-gutter-sm">
                    <h2 className="font-title text-title-md text-on-surface flex items-center gap-gutter-xs">
                      <Radio className="w-4 h-4 text-info" />
                      Simulated RFID Event Log
                    </h2>
                    <Badge variant="info">Simulated Telemetry</Badge>
                  </div>
                  {simulatedRfidEvents.length === 0 ? (
                    <p className="font-body text-body-sm text-on-surface-variant">
                      No simulated RFID movement events logged yet.
                    </p>
                  ) : (
                    <ul className="divide-y divide-outline-variant">
                      {simulatedRfidEvents.map((ev) => (
                        <li
                          key={ev.id}
                          className="py-gutter-xs flex items-center justify-between text-body-sm"
                        >
                          <span className="font-body text-on-surface">
                            <span className="font-mono text-mono-sm">{ev.assetCode}</span> moved to{' '}
                            <strong>{ev.location}</strong>
                          </span>
                          <Badge variant="info">Simulated RFID Event</Badge>
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>

                <Card>
                  <div className="flex items-center justify-between mb-gutter-sm">
                    <h2 className="font-title text-title-md text-on-surface flex items-center gap-gutter-xs">
                      <AlertTriangle className="w-4 h-4 text-warning" />
                      Recent Fault & Maintenance Reports
                    </h2>
                    <Badge variant="warning">{equipmentMaintenance.length} logged</Badge>
                  </div>
                  {equipmentMaintenance.length === 0 ? (
                    <p className="font-body text-body-sm text-on-surface-variant">
                      No active equipment fault reports.
                    </p>
                  ) : (
                    <ul className="divide-y divide-outline-variant">
                      {equipmentMaintenance.slice(0, 5).map((m) => (
                        <li
                          key={m.id}
                          className="py-gutter-xs flex items-center justify-between text-body-sm"
                        >
                          <span className="font-body text-on-surface">
                            <span className="font-mono text-mono-sm">{m.assetCode}</span>:{' '}
                            {m.issueSummary}
                          </span>
                          <StatusBadge status={m.severity} />
                        </li>
                      ))}
                    </ul>
                  )}
                </Card>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: DOCTOR AVAILABILITY (CURRENT STATUS) */}
        {activeTab === 'doctors' && (
          <Card padding="none" className="overflow-hidden">
            <div className="p-gutter-md border-b border-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <Badge variant="success">Current Status</Badge>
                <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
                  Live shift roster • {onDutyDoctorsCount} attending physicians on duty
                </span>
              </div>
              <div className="relative w-64">
                <Search className="w-4 h-4 text-outline absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={doctorSearch}
                  onChange={(e) => setDoctorSearch(e.target.value)}
                  placeholder="Search physician or ward..."
                  aria-label="Search physicians"
                  className="w-full pl-8 pr-3 py-1.5 text-body-sm font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
                />
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-container-low border-b border-outline-variant">
                  <tr>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                      Physician
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                      Specialty
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                      Assigned Ward
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                      Shift Hours
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                      Availability
                    </th>
                    {canManage && (
                      <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                        On-Duty Toggle
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {filteredDoctors.map((doc) => (
                    <tr key={doc.id} className="hover:bg-surface-container-low">
                      <td className="px-gutter-md py-gutter-sm">
                        <div className="flex items-center gap-gutter-xs">
                          <Stethoscope className="w-4 h-4 text-primary shrink-0" />
                          <div>
                            <p className="font-label text-label-md text-on-surface">
                              {doc.fullName}
                            </p>
                            <p className="font-mono text-mono-sm text-outline">{doc.doctorCode}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-md text-on-surface-variant">
                        {doc.specialty}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-md text-on-surface-variant">
                        {doc.assignedWard}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-on-surface-variant tabular-nums">
                        {doc.shiftHours}
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        {canManage ? (
                          <select
                            aria-label={`Availability for ${doc.fullName}`}
                            value={doc.availabilityStatus}
                            onChange={(e) =>
                              handleDoctorStatusChange(
                                doc,
                                e.target.value as DoctorAvailabilityStatus
                              )
                            }
                            className="py-1 px-2 text-body-sm font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
                          >
                            {DOCTOR_AVAILABILITY_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <StatusBadge status={doc.availabilityStatus} />
                        )}
                      </td>
                      {canManage && (
                        <td className="px-gutter-md py-gutter-sm text-right">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={doc.onDuty}
                            aria-label={`Toggle on-duty for ${doc.fullName}`}
                            onClick={() => handleToggleDoctorDuty(doc)}
                            className={`inline-flex items-center gap-1.5 px-gutter-sm py-1 rounded border font-label text-label-sm cursor-pointer ${
                              doc.onDuty
                                ? 'bg-success-container text-on-success-container border-success/30'
                                : 'bg-surface-container text-on-surface-variant border-outline-variant'
                            }`}
                          >
                            {doc.onDuty ? 'On Duty' : 'Off Duty'}
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* TAB 3: UTILIZATION (HISTORICAL DATA) */}
        {activeTab === 'utilization' && (
          <Card className="flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <Badge variant="default">Historical Data</Badge>
                <span className="font-body text-body-sm text-on-surface-variant">
                  30-Day Rolling Average • Computed across {beds.length} beds &{' '}
                  {equipment.length} assets
                </span>
              </div>
              <Activity className="w-4 h-4 text-outline" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
              <article className="p-gutter-md rounded border border-outline-variant bg-surface-container-low flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface-variant">
                  Ventilator Utilization
                </span>
                <p className="font-headline text-headline-lg text-on-surface tabular-nums">71.4%</p>
                <span className="font-body text-body-sm text-outline">
                  Avg. 18.2 hrs/day per active unit
                </span>
              </article>
              <article className="p-gutter-md rounded border border-outline-variant bg-surface-container-low flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface-variant">
                  OR Suite Utilization
                </span>
                <p className="font-headline text-headline-lg text-on-surface tabular-nums">86.0%</p>
                <span className="font-body text-body-sm text-outline">
                  12 suites • 4.2 cases/day avg
                </span>
              </article>
              <article className="p-gutter-md rounded border border-outline-variant bg-surface-container-low flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface-variant">
                  Imaging (CT / MRI)
                </span>
                <p className="font-headline text-headline-lg text-on-surface tabular-nums">79.5%</p>
                <span className="font-body text-body-sm text-outline">
                  Avg. wait time: 28 minutes
                </span>
              </article>
            </div>
          </Card>
        )}

        {/* TAB 4: DEMAND FORECAST (PREDICTED STATUS) */}
        {activeTab === 'forecast' && (
          <Card className="flex flex-col gap-gutter-md">
            <div className="p-gutter-sm rounded bg-info-container text-on-info-container flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm">
                <Info className="w-5 h-5 shrink-0" />
                <span className="font-label text-label-md">
                  Predicted Status — Statistical Projection (Next 48 Hours). These figures are
                  statistical projections, not confirmed live capacity.
                </span>
              </div>
              <TrendingUp className="w-4 h-4 shrink-0" />
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-container-low border-b border-outline-variant">
                  <tr>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                      Department
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                      Predicted Demand (48h)
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                      Projected Gap
                    </th>
                    <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                      Recommended Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {FORECAST_ROWS.map((row) => (
                    <tr key={row.department} className="hover:bg-surface-container-low">
                      <td className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface">
                        {row.department}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-md text-tertiary text-right tabular-nums">
                        {row.predictedDemand}
                      </td>
                      <td
                        className={`px-gutter-md py-gutter-sm font-mono text-mono-md text-right tabular-nums ${row.gapSeverity}`}
                      >
                        {row.projectedGap}
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-on-surface-variant">
                        {row.recommendedAction}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </section>

      {/* MODAL: ADD / EDIT EQUIPMENT */}
      <Modal
        open={equipModalOpen}
        onClose={() => setEquipModalOpen(false)}
        title={editingEquipment ? 'Edit Clinical Equipment' : 'Add Clinical Equipment'}
        subtitle="Register or update medical asset telemetry and maintenance status"
      >
        <form onSubmit={handleSaveEquipment} className="flex flex-col gap-gutter-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Asset Code</span>
              <input
                type="text"
                required
                value={equipForm.assetCode}
                onChange={(e) => setEquipForm({ ...equipForm, assetCode: e.target.value })}
                className="py-2 px-3 text-mono-md font-mono bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">RFID Tag ID</span>
              <input
                type="text"
                value={equipForm.rfidTagId}
                onChange={(e) => setEquipForm({ ...equipForm, rfidTagId: e.target.value })}
                className="py-2 px-3 text-mono-md font-mono bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
              />
            </label>
          </div>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Equipment Name</span>
            <input
              type="text"
              required
              placeholder="e.g., Dräger Evita V800 Ventilator"
              value={equipForm.name}
              onChange={(e) => setEquipForm({ ...equipForm, name: e.target.value })}
              className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Category</span>
              <select
                value={equipForm.category}
                onChange={(e) => setEquipForm({ ...equipForm, category: e.target.value })}
                className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
              >
                <option value="Ventilator">Ventilator</option>
                <option value="Imaging">Imaging</option>
                <option value="Infusion Pump">Infusion Pump</option>
                <option value="Telemetry Monitor">Telemetry Monitor</option>
                <option value="Defibrillator">Defibrillator</option>
              </select>
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Department</span>
              <input
                type="text"
                required
                value={equipForm.department}
                onChange={(e) => setEquipForm({ ...equipForm, department: e.target.value })}
                className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Current Location</span>
              <input
                type="text"
                required
                value={equipForm.currentLocation}
                onChange={(e) => setEquipForm({ ...equipForm, currentLocation: e.target.value })}
                className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Live Status</span>
              <select
                value={equipForm.status}
                onChange={(e) =>
                  setEquipForm({ ...equipForm, status: e.target.value as EquipmentStatus })
                }
                className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
              >
                <option value="Available">Available</option>
                <option value="In Use">In Use</option>
                <option value="Maintenance">Maintenance</option>
                <option value="Out of Service">Out of Service</option>
              </select>
            </label>
          </div>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Maintenance Condition</span>
            <input
              type="text"
              value={equipForm.maintenanceCondition}
              onChange={(e) =>
                setEquipForm({ ...equipForm, maintenanceCondition: e.target.value })
              }
              className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
            />
          </label>
          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-md border-t border-outline-variant">
            <Button type="button" variant="secondary" onClick={() => setEquipModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              {editingEquipment ? 'Save Equipment' : 'Add Equipment'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL: ALLOCATE / RETURN EQUIPMENT */}
      <Modal
        open={allocModalOpen}
        onClose={() => setAllocModalOpen(false)}
        title={
          selectedEquip?.status === 'In Use' ? 'Return Equipment to Pool' : 'Allocate Equipment'
        }
        subtitle={selectedEquip ? `${selectedEquip.assetCode} — ${selectedEquip.name}` : undefined}
      >
        <form onSubmit={handleAllocateOrReturn} className="flex flex-col gap-gutter-sm">
          {selectedEquip?.status !== 'In Use' && (
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">
                Allocated To (Clinician / Bed)
              </span>
              <input
                type="text"
                required
                value={allocTarget.allocatedTo}
                onChange={(e) => setAllocTarget({ ...allocTarget, allocatedTo: e.target.value })}
                className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
              />
            </label>
          )}
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Department</span>
            <input
              type="text"
              required
              value={allocTarget.department}
              onChange={(e) => setAllocTarget({ ...allocTarget, department: e.target.value })}
              className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">
              {selectedEquip?.status === 'In Use' ? 'Return Bay / Supply Room' : 'Target Location'}
            </span>
            <input
              type="text"
              required
              value={allocTarget.location}
              onChange={(e) => setAllocTarget({ ...allocTarget, location: e.target.value })}
              className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
            />
          </label>
          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-md border-t border-outline-variant">
            <Button type="button" variant="secondary" onClick={() => setAllocModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              {selectedEquip?.status === 'In Use' ? 'Confirm Return' : 'Confirm Allocation'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL: REPORT FAULT / MAINTENANCE */}
      <Modal
        open={faultModalOpen}
        onClose={() => setFaultModalOpen(false)}
        title="Report Equipment Fault"
        subtitle={selectedEquip ? `${selectedEquip.assetCode} — ${selectedEquip.name}` : undefined}
      >
        <form onSubmit={handleReportFault} className="flex flex-col gap-gutter-sm">
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Severity</span>
            <select
              value={faultForm.severity}
              onChange={(e) =>
                setFaultForm({
                  ...faultForm,
                  severity: e.target.value as 'Low' | 'Medium' | 'Critical',
                })
              }
              className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
            >
              <option value="Low">Low — Cosmetic / Minor</option>
              <option value="Medium">Medium — Calibration / Inspection</option>
              <option value="Critical">Critical — Unsafe for Clinical Use</option>
            </select>
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Issue Summary</span>
            <textarea
              required
              rows={3}
              placeholder="Describe fault symptoms, error codes, or biomed requirements..."
              value={faultForm.issueSummary}
              onChange={(e) => setFaultForm({ ...faultForm, issueSummary: e.target.value })}
              className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
            />
          </label>
          <label className="flex items-center gap-gutter-sm cursor-pointer">
            <input
              type="checkbox"
              checked={faultForm.markOutOfService}
              onChange={(e) =>
                setFaultForm({ ...faultForm, markOutOfService: e.target.checked })
              }
              className="w-4 h-4 rounded border-outline text-primary"
            />
            <span className="font-body text-body-sm text-on-surface">
              Take asset Out of Service immediately
            </span>
          </label>
          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-md border-t border-outline-variant">
            <Button type="button" variant="secondary" onClick={() => setFaultModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="danger" loading={submitting}>
              Submit Fault Report
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODAL: SIMULATED RFID EVENT GENERATOR */}
      <Modal
        open={rfidModalOpen}
        onClose={() => setRfidModalOpen(false)}
        title="Simulated RFID Event Generator"
        subtitle="Simulated telemetry for testing real-time asset location updates"
      >
        <form onSubmit={handleSimulateRfid} className="flex flex-col gap-gutter-sm">
          <div className="p-gutter-sm rounded bg-info-container text-on-info-container font-body text-body-sm">
            Clearly labeled <strong>Simulated RFID Event</strong>: Updates asset location and logs a
            movement entry in Firestore.
          </div>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Equipment Asset</span>
            <select
              value={rfidForm.equipmentId}
              onChange={(e) => setRfidForm({ ...rfidForm, equipmentId: e.target.value })}
              className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
            >
              {equipment.map((eq) => (
                <option key={eq.id} value={eq.id}>
                  {eq.assetCode} — {eq.name} ({eq.currentLocation})
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Detected RFID Gate / Zone</span>
            <select
              value={rfidForm.location}
              onChange={(e) => setRfidForm({ ...rfidForm, location: e.target.value })}
              className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
            >
              {RFID_LOCATIONS.map((loc) => (
                <option key={loc} value={loc}>
                  {loc}
                </option>
              ))}
            </select>
          </label>
          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-md border-t border-outline-variant">
            <Button type="button" variant="secondary" onClick={() => setRfidModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              Emit Simulated RFID Event
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default ResourceManagementPage;
