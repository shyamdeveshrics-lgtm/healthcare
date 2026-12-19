import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { Badge, Button, Card, Drawer, EmptyState, Modal, StatusBadge } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useHospitalData } from '@/hooks/useHospitalData';
import { ROLE_LABELS, ROLE_PERMISSIONS } from '@/lib/rbac';
import { saveStaffMember } from '@/services/firestoreService';
import type { StaffMember, StaffShiftStatus, UserRole } from '@/types';

const ALL_ROLES = Object.keys(ROLE_LABELS) as UserRole[];
const SHIFT_PRESETS = [
  'Day (07:00 – 19:00)',
  'Shift A (06:00 – 14:30)',
  'Shift B (14:00 – 22:30)',
  'Night (19:00 – 07:00)',
  'Medical Leave',
];

export function StaffManagementPage() {
  const { userProfile, hasPermission } = useAuth();
  const canManageStaff = hasPermission('manage:staff');
  const { staff, departments } = useHospitalData();

  const [searchQuery, setSearchQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'All' | StaffShiftStatus>('All');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Add Staff Modal
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newStaff, setNewStaff] = useState({
    fullName: '',
    email: '',
    employeeCode: '',
    department: 'Intensive Care',
    designation: 'Charge Nurse',
    role: 'housekeeping_supervisor' as UserRole,
    phone: '',
    shiftLabel: 'Day (07:00 – 19:00)',
    shiftStatus: 'On Duty' as StaffShiftStatus,
    employmentStatus: 'Full-time' as 'Full-time' | 'Per Diem' | 'Contract',
  });

  // Staff Detail & Permissions Drawer
  const [selectedStaff, setSelectedStaff] = useState<StaffMember | null>(null);
  const [drawerForm, setDrawerForm] = useState<{
    role: UserRole;
    shiftLabel: string;
    shiftStatus: StaffShiftStatus;
    department: string;
  }>({
    role: 'housekeeping_staff',
    shiftLabel: 'Day (07:00 – 19:00)',
    shiftStatus: 'On Duty',
    department: 'Housekeeping',
  });

  const departmentOptions = useMemo(() => {
    const names = new Set<string>();
    departments.forEach((d) => names.add(d.name));
    staff.forEach((s) => names.add(s.department));
    return ['All', ...Array.from(names).filter(Boolean).sort()];
  }, [departments, staff]);

  const filteredStaff = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return staff.filter((member) => {
      const matchesQuery =
        !q ||
        member.fullName.toLowerCase().includes(q) ||
        member.employeeCode.toLowerCase().includes(q) ||
        member.designation.toLowerCase().includes(q) ||
        member.email.toLowerCase().includes(q) ||
        ROLE_LABELS[member.role]?.toLowerCase().includes(q);
      const matchesDept =
        departmentFilter === 'All' || member.department === departmentFilter;
      const matchesStatus =
        statusFilter === 'All' || member.shiftStatus === statusFilter;
      return matchesQuery && matchesDept && matchesStatus;
    });
  }, [staff, searchQuery, departmentFilter, statusFilter]);

  const kpis = useMemo(() => {
    const activeMembers = staff.filter((s) => s.active);
    const fullTimeCount = activeMembers.filter((s) => s.employmentStatus === 'Full-time').length;
    const perDiemCount = activeMembers.length - fullTimeCount;
    const onDutyCount = activeMembers.filter((s) => s.shiftStatus === 'On Duty').length;
    const openGaps = staff.filter(
      (s) => s.shiftStatus === 'On Leave' || !s.active
    ).length;
    const credentialReviews = staff.filter(
      (s) => s.employmentStatus === 'Contract' || s.shiftStatus === 'On Leave'
    ).length;
    return {
      totalActive: activeMembers.length,
      fullTimeCount,
      perDiemCount,
      onDutyCount,
      openGaps,
      credentialReviews,
    };
  }, [staff]);

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 3500);
  };

  const openAddModal = () => {
    setNewStaff({
      fullName: '',
      email: '',
      employeeCode: `EMP-${Math.floor(4000 + Math.random() * 5000)}`,
      department: 'Intensive Care',
      designation: 'Charge Nurse',
      role: 'housekeeping_supervisor',
      phone: '',
      shiftLabel: 'Day (07:00 – 19:00)',
      shiftStatus: 'On Duty',
      employmentStatus: 'Full-time',
    });
    setAddModalOpen(true);
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStaff.fullName.trim() || !newStaff.email.trim()) return;
    setSubmitting(true);
    try {
      await saveStaffMember(
        {
          employeeCode: newStaff.employeeCode.trim() || `EMP-${Date.now().toString().slice(-4)}`,
          fullName: newStaff.fullName.trim(),
          email: newStaff.email.trim().toLowerCase(),
          department: newStaff.department,
          designation: newStaff.designation.trim() || ROLE_LABELS[newStaff.role],
          role: newStaff.role,
          phone: newStaff.phone.trim() || '555-0199',
          shiftLabel: newStaff.shiftLabel,
          shiftStatus: newStaff.shiftStatus,
          employmentStatus: newStaff.employmentStatus,
          activeTasksCount: 0,
          completedTasksCount: 0,
          active: true,
        },
        userProfile?.uid
      );
      setAddModalOpen(false);
      showToast(`Added ${newStaff.fullName.trim()} to staff directory.`);
    } finally {
      setSubmitting(false);
    }
  };

  const openStaffDrawer = (member: StaffMember) => {
    setSelectedStaff(member);
    setDrawerForm({
      role: member.role,
      shiftLabel: member.shiftLabel,
      shiftStatus: member.shiftStatus,
      department: member.department,
    });
  };

  const handleSaveDrawerChanges = async () => {
    if (!selectedStaff) return;
    setSubmitting(true);
    try {
      await saveStaffMember(
        {
          id: selectedStaff.id,
          role: drawerForm.role,
          shiftLabel: drawerForm.shiftLabel,
          shiftStatus: drawerForm.shiftStatus,
          department: drawerForm.department,
        },
        userProfile?.uid
      );
      showToast(`Updated role and shift assignment for ${selectedStaff.fullName}.`);
      setSelectedStaff(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async () => {
    if (!selectedStaff) return;
    setSubmitting(true);
    try {
      const nextActive = !selectedStaff.active;
      await saveStaffMember(
        {
          id: selectedStaff.id,
          active: nextActive,
          shiftStatus: nextActive ? selectedStaff.shiftStatus : 'Off Shift',
        },
        userProfile?.uid
      );
      showToast(
        nextActive
          ? `Reactivated ${selectedStaff.fullName}.`
          : `Deactivated ${selectedStaff.fullName}.`
      );
      setSelectedStaff(null);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-section">
      {/* LEVEL 1 — PAGE IDENTITY */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">Staff Management</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Manage hospital personnel, shift coverage, and SmartCare OS role permissions.
          </p>
        </div>
        {canManageStaff && (
          <Button variant="primary" onClick={openAddModal}>
            <UserPlus className="w-4 h-4" />
            Add Staff Member
          </Button>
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

      {/* LEVEL 2 — KEY INFORMATION (4 KPI CARDS) */}
      <section
        aria-label="Staffing Summary"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch"
      >
        <Card className="h-full flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-on-surface-variant">Total Active Staff</h2>
            <Users className="w-4 h-4 text-primary" />
          </header>
          <div>
            <p className="font-headline text-headline-lg text-on-surface tabular-nums">
              {kpis.totalActive}
            </p>
            <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
              {kpis.fullTimeCount} Full-time • {kpis.perDiemCount} Per Diem / Contract
            </p>
          </div>
        </Card>

        <Card className="h-full flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-on-surface-variant">On Duty Now</h2>
            <CheckCircle2 className="w-4 h-4 text-success" />
          </header>
          <div>
            <p className="font-headline text-headline-lg text-success tabular-nums">
              {kpis.onDutyCount}
            </p>
            <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
              Day Shift A (07:00 – 19:00)
            </p>
          </div>
        </Card>

        <Card className="h-full flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-on-surface-variant">Open Shift Gaps</h2>
            <Clock className="w-4 h-4 text-warning" />
          </header>
          <div>
            <p className="font-headline text-headline-lg text-warning tabular-nums">
              {kpis.openGaps}
            </p>
            <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
              On leave or unassigned slots
            </p>
          </div>
        </Card>

        <Card className="h-full flex flex-col justify-between gap-gutter-sm">
          <header className="flex items-center justify-between">
            <h2 className="font-label text-label-md text-on-surface-variant">
              Credential Reviews
            </h2>
            <ShieldCheck className="w-4 h-4 text-primary" />
          </header>
          <div>
            <p className="font-headline text-headline-lg text-on-surface tabular-nums">
              {kpis.credentialReviews}
            </p>
            <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
              Due within 14 days
            </p>
          </div>
        </Card>
      </section>

      {/* LEVEL 3 — STAFF DIRECTORY TABLE */}
      <Card padding="none" className="overflow-hidden">
        <div className="p-gutter-md border-b border-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <div className="relative w-64">
              <Search className="w-4 h-4 text-outline absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, ID, or role..."
                aria-label="Search staff"
                className="w-full pl-8 pr-3 py-1.5 text-body-sm font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
              />
            </div>

            <select
              aria-label="Filter by department"
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="py-1.5 pl-3 pr-8 text-body-sm font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
            >
              {departmentOptions.map((dept) => (
                <option key={dept} value={dept}>
                  {dept === 'All' ? 'All Departments' : dept}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by shift status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'All' | StaffShiftStatus)}
              className="py-1.5 pl-3 pr-8 text-body-sm font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
            >
              <option value="All">All Statuses</option>
              <option value="On Duty">On Duty</option>
              <option value="Off Shift">Off Shift</option>
              <option value="On Leave">On Leave</option>
            </select>
          </div>
          <span className="font-body text-body-sm text-on-surface-variant tabular-nums">
            Showing {filteredStaff.length} of {staff.length} staff
          </span>
        </div>

        {filteredStaff.length === 0 ? (
          <EmptyState
            title="No staff members match filters"
            description="Adjust department, shift status, or search criteria."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-surface-container-low border-b border-outline-variant">
                <tr>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                    Employee
                  </th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                    Role & Access
                  </th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                    Department
                  </th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                    Shift Schedule
                  </th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                    Workload
                  </th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant">
                    Status
                  </th>
                  <th className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {filteredStaff.map((member) => (
                  <tr
                    key={member.id}
                    onClick={() => openStaffDrawer(member)}
                    className="hover:bg-surface-container-low cursor-pointer"
                  >
                    <td className="px-gutter-md py-gutter-sm">
                      <p className="font-label text-label-md text-on-surface">{member.fullName}</p>
                      <p className="font-mono text-mono-sm text-outline tabular-nums">
                        {member.employeeCode}
                      </p>
                    </td>
                    <td className="px-gutter-md py-gutter-sm">
                      <p className="font-body text-body-md text-on-surface-variant">
                        {member.designation}
                      </p>
                      <p className="font-body text-body-sm text-outline">
                        {ROLE_LABELS[member.role]}
                      </p>
                    </td>
                    <td className="px-gutter-md py-gutter-sm font-body text-body-md text-on-surface-variant">
                      {member.department}
                    </td>
                    <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-on-surface-variant tabular-nums">
                      {member.shiftLabel}
                    </td>
                    <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-on-surface-variant tabular-nums">
                      {member.activeTasksCount} active • {member.completedTasksCount} done
                    </td>
                    <td className="px-gutter-md py-gutter-sm">
                      <div className="flex items-center gap-gutter-xs">
                        <StatusBadge status={member.shiftStatus} />
                        {!member.active && <Badge variant="error">Inactive</Badge>}
                      </div>
                    </td>
                    <td className="px-gutter-md py-gutter-sm text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openStaffDrawer(member);
                        }}
                        className="text-primary font-label text-label-md hover:underline cursor-pointer"
                      >
                        Manage
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* LEVEL 4 — STAFF DETAIL & PERMISSIONS DRAWER */}
      <Drawer
        open={Boolean(selectedStaff)}
        onClose={() => setSelectedStaff(null)}
        title={selectedStaff?.fullName || 'Staff Member'}
        subtitle={
          selectedStaff
            ? `${selectedStaff.employeeCode} • ${selectedStaff.email}`
            : undefined
        }
        footer={
          selectedStaff && (
            <div className="flex items-center justify-between gap-gutter-sm w-full">
              {canManageStaff ? (
                <Button
                  variant={selectedStaff.active ? 'danger' : 'secondary'}
                  onClick={handleToggleActive}
                  loading={submitting}
                >
                  {selectedStaff.active ? 'Deactivate' : 'Reactivate'}
                </Button>
              ) : (
                <div />
              )}
              <div className="flex items-center gap-gutter-sm">
                <Button variant="secondary" onClick={() => setSelectedStaff(null)}>
                  Cancel
                </Button>
                {canManageStaff && (
                  <Button variant="primary" onClick={handleSaveDrawerChanges} loading={submitting}>
                    Save Changes
                  </Button>
                )}
              </div>
            </div>
          )
        }
      >
        {selectedStaff && (
          <div className="flex flex-col gap-gutter-md">
            <dl className="grid grid-cols-2 gap-gutter-md bg-surface-container-low p-gutter-md rounded border border-outline-variant">
              <div>
                <dt className="font-label text-label-sm text-outline">Designation</dt>
                <dd className="font-body text-body-md text-on-surface mt-0.5">
                  {selectedStaff.designation}
                </dd>
              </div>
              <div>
                <dt className="font-label text-label-sm text-outline">Employment</dt>
                <dd className="font-body text-body-md text-on-surface mt-0.5">
                  {selectedStaff.employmentStatus}
                </dd>
              </div>
              <div>
                <dt className="font-label text-label-sm text-outline">Active Tasks</dt>
                <dd className="font-mono text-mono-md text-on-surface mt-0.5 tabular-nums">
                  {selectedStaff.activeTasksCount}
                </dd>
              </div>
              <div>
                <dt className="font-label text-label-sm text-outline">Completed Tasks</dt>
                <dd className="font-mono text-mono-md text-on-surface mt-0.5 tabular-nums">
                  {selectedStaff.completedTasksCount}
                </dd>
              </div>
            </dl>

            <div className="flex flex-col gap-gutter-sm">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Department</span>
                <input
                  type="text"
                  disabled={!canManageStaff}
                  value={drawerForm.department}
                  onChange={(e) => setDrawerForm({ ...drawerForm, department: e.target.value })}
                  className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Shift Assignment</span>
                <select
                  disabled={!canManageStaff}
                  value={drawerForm.shiftLabel}
                  onChange={(e) => setDrawerForm({ ...drawerForm, shiftLabel: e.target.value })}
                  className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
                >
                  {!SHIFT_PRESETS.includes(drawerForm.shiftLabel) && (
                    <option value={drawerForm.shiftLabel}>{drawerForm.shiftLabel}</option>
                  )}
                  {SHIFT_PRESETS.map((shift) => (
                    <option key={shift} value={shift}>
                      {shift}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Shift Status</span>
                <select
                  disabled={!canManageStaff}
                  value={drawerForm.shiftStatus}
                  onChange={(e) =>
                    setDrawerForm({
                      ...drawerForm,
                      shiftStatus: e.target.value as StaffShiftStatus,
                    })
                  }
                  className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
                >
                  <option value="On Duty">On Duty</option>
                  <option value="Off Shift">Off Shift</option>
                  <option value="On Leave">On Leave</option>
                </select>
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  Assigned Access Role
                </span>
                <select
                  disabled={!canManageStaff}
                  value={drawerForm.role}
                  onChange={(e) =>
                    setDrawerForm({ ...drawerForm, role: e.target.value as UserRole })
                  }
                  className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
                >
                  {ALL_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="flex flex-col gap-gutter-xs border-t border-outline-variant pt-gutter-md">
              <span className="font-label text-label-md text-on-surface">
                Effective RBAC Permissions ({ROLE_LABELS[drawerForm.role]})
              </span>
              <div className="flex flex-wrap gap-1.5">
                {ROLE_PERMISSIONS[drawerForm.role].map((perm) => (
                  <Badge key={perm} variant="info">
                    {perm}
                  </Badge>
                ))}
              </div>
            </div>
          </div>
        )}
      </Drawer>

      {/* ADD STAFF MODAL */}
      <Modal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Add Staff Member"
        subtitle="Pre-register hospital personnel for SmartCare OS access"
      >
        <form onSubmit={handleCreateStaff} className="flex flex-col gap-gutter-sm">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Full Name</span>
              <input
                type="text"
                required
                placeholder="e.g., Jordan Lee, RN"
                value={newStaff.fullName}
                onChange={(e) => setNewStaff({ ...newStaff, fullName: e.target.value })}
                className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Employee Code</span>
              <input
                type="text"
                required
                value={newStaff.employeeCode}
                onChange={(e) => setNewStaff({ ...newStaff, employeeCode: e.target.value })}
                className="py-2 px-3 text-mono-md font-mono bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
              />
            </label>
          </div>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Hospital Email</span>
            <input
              type="email"
              required
              placeholder="jordan.lee@smartcare.org"
              value={newStaff.email}
              onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })}
              className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
            />
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Department</span>
              <input
                type="text"
                required
                value={newStaff.department}
                onChange={(e) => setNewStaff({ ...newStaff, department: e.target.value })}
                className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
              />
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Designation</span>
              <input
                type="text"
                required
                value={newStaff.designation}
                onChange={(e) => setNewStaff({ ...newStaff, designation: e.target.value })}
                className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Access Role</span>
              <select
                value={newStaff.role}
                onChange={(e) => setNewStaff({ ...newStaff, role: e.target.value as UserRole })}
                className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
              >
                {ALL_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Shift Schedule</span>
              <select
                value={newStaff.shiftLabel}
                onChange={(e) => setNewStaff({ ...newStaff, shiftLabel: e.target.value })}
                className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
              >
                {SHIFT_PRESETS.map((shift) => (
                  <option key={shift} value={shift}>
                    {shift}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-md border-t border-outline-variant">
            <Button type="button" variant="secondary" onClick={() => setAddModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              Create Account
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default StaffManagementPage;
