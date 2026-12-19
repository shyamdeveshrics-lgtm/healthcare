import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Plus,
  Search,
  Smartphone,
  UserPlus,
  XCircle,
} from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Drawer,
  EmptyState,
  Modal,
  StatusBadge,
} from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useHospitalData } from '@/hooks/useHospitalData';
import { cn } from '@/lib/utils';
import {
  createCleaningTask,
  updateDocument,
  verifyCleaning,
} from '@/services/firestoreService';
import type {
  Bed,
  CleaningPriority,
  CleaningRequest,
  CleaningStatus,
  StaffMember,
} from '@/types';

type FilterStage =
  | 'All'
  | 'Pending'
  | 'Assigned'
  | 'In Progress'
  | 'Awaiting Verification'
  | 'Completed';

const CLEANING_PROTOCOLS = [
  'Standard Discharge Turnaround',
  'Terminal Isolation & Negative Pressure Sanitization',
  'ICU Telemetry Terminal Clean',
  'OR / Procedure Room Sanitization',
];

const STATUS_CARDS: Array<{
  stage: Exclude<FilterStage, 'All'>;
  label: string;
  accentClass: string;
}> = [
  { stage: 'Pending', label: '1. Pending', accentClass: 'text-on-surface' },
  { stage: 'Assigned', label: '2. Assigned', accentClass: 'text-info' },
  { stage: 'In Progress', label: '3. In Progress', accentClass: 'text-warning' },
  {
    stage: 'Awaiting Verification',
    label: '4. Awaiting Verification',
    accentClass: 'text-primary',
  },
  { stage: 'Completed', label: '5. Completed', accentClass: 'text-success' },
];

function matchesFilterStage(status: CleaningStatus, filter: FilterStage): boolean {
  if (filter === 'All') return true;
  if (filter === 'Completed') {
    return status === 'Completed' || status === 'Verified';
  }
  return status === filter;
}

function isTaskOverdue(task: CleaningRequest, slaMinutes: number): boolean {
  if (task.status === 'Verified' || task.status === 'Completed') return false;
  if (task.actualMinutes && task.actualMinutes > slaMinutes) return true;
  return task.estimatedMinutes > slaMinutes;
}

export function CleaningTurnaroundPage() {
  const { userProfile, hasPermission } = useAuth();
  const { beds, cleaningRequests, staff, settings, loading } = useHospitalData();

  const canManage = hasPermission('manage:cleaning');
  const canVerify = hasPermission('verify:cleaning');
  const canAccessMobile = hasPermission('view:housekeeping_mobile');

  const [statusFilter, setStatusFilter] = useState<FilterStage>('All');
  const [searchQuery, setSearchQuery] = useState('');

  // Drawer & Modal states
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [assignTask, setAssignTask] = useState<CleaningRequest | null>(null);

  // Verification drawer state
  const [rejectMode, setRejectMode] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [actionFeedback, setActionFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Create Task form state
  const [newBedId, setNewBedId] = useState('');
  const [newProtocol, setNewProtocol] = useState(CLEANING_PROTOCOLS[0]);
  const [newPriority, setNewPriority] = useState<CleaningPriority>('High');
  const [newAssigneeId, setNewAssigneeId] = useState('');
  const [creating, setCreating] = useState(false);

  // Assign Staff modal state
  const [selectedStaffId, setSelectedStaffId] = useState('');
  const [assigning, setAssigning] = useState(false);

  const selectedTask = useMemo(
    () => cleaningRequests.find((t) => t.id === selectedTaskId) ?? null,
    [cleaningRequests, selectedTaskId]
  );

  const housekeepingStaff = useMemo(
    () =>
      staff.filter(
        (s) =>
          s.active &&
          (s.role === 'housekeeping_staff' || s.role === 'housekeeping_supervisor')
      ),
    [staff]
  );

  const stageCounts = useMemo(() => {
    const counts: Record<Exclude<FilterStage, 'All'>, number> = {
      Pending: 0,
      Assigned: 0,
      'In Progress': 0,
      'Awaiting Verification': 0,
      Completed: 0,
    };
    for (const req of cleaningRequests) {
      if (req.status === 'Pending' || req.status === 'Rejected') {
        counts.Pending += 1;
      } else if (req.status === 'Assigned') {
        counts.Assigned += 1;
      } else if (req.status === 'In Progress') {
        counts['In Progress'] += 1;
      } else if (req.status === 'Awaiting Verification') {
        counts['Awaiting Verification'] += 1;
      } else if (req.status === 'Completed' || req.status === 'Verified') {
        counts.Completed += 1;
      }
    }
    return counts;
  }, [cleaningRequests]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cleaningRequests.filter((task) => {
      const stageMatch =
        statusFilter === 'Pending'
          ? task.status === 'Pending' || task.status === 'Rejected'
          : matchesFilterStage(task.status, statusFilter);
      if (!stageMatch) return false;
      if (!q) return true;
      return (
        task.bedCode.toLowerCase().includes(q) ||
        task.taskCode.toLowerCase().includes(q) ||
        task.wardName.toLowerCase().includes(q) ||
        (task.assignedToName ?? 'unassigned').toLowerCase().includes(q)
      );
    });
  }, [cleaningRequests, searchQuery, statusFilter]);

  const slaTarget = settings.targetCleaningTurnaroundMinutes || 30;
  const slaGrace = settings.overdueGraceMinutes || 10;

  // Turnaround Analytics
  const analytics = useMemo(() => {
    const withDuration = cleaningRequests.filter(
      (r) => typeof r.actualMinutes === 'number' && r.actualMinutes > 0
    );
    const avgDuration =
      withDuration.length > 0
        ? Math.round(
            withDuration.reduce((sum, r) => sum + (r.actualMinutes ?? 0), 0) /
              withDuration.length
          )
        : Math.round(
            cleaningRequests.reduce((sum, r) => sum + r.estimatedMinutes, 0) /
              Math.max(cleaningRequests.length, 1)
          );

    const overdueCount = cleaningRequests.filter((r) =>
      isTaskOverdue(r, slaTarget + slaGrace)
    ).length;

    const wardMap = new Map<
      string,
      { wardName: string; total: number; active: number; verified: number; totalMins: number }
    >();
    for (const r of cleaningRequests) {
      const entry = wardMap.get(r.wardName) ?? {
        wardName: r.wardName,
        total: 0,
        active: 0,
        verified: 0,
        totalMins: 0,
      };
      entry.total += 1;
      if (r.status === 'Verified' || r.status === 'Completed') {
        entry.verified += 1;
      } else {
        entry.active += 1;
      }
      entry.totalMins += r.actualMinutes ?? r.estimatedMinutes;
      wardMap.set(r.wardName, entry);
    }

    const wardPerformance = Array.from(wardMap.values()).map((w) => ({
      ...w,
      avgMinutes: Math.round(w.totalMins / Math.max(w.total, 1)),
    }));

    return { avgDuration, overdueCount, wardPerformance };
  }, [cleaningRequests, slaGrace, slaTarget]);

  const availableBedsForCleaning = useMemo(() => {
    return beds.filter((b) => b.status !== 'Under Cleaning');
  }, [beds]);

  const openDrawer = (task: CleaningRequest) => {
    setSelectedTaskId(task.id);
    setRejectMode(false);
    setRejectionReason('');
    setActionFeedback(null);
  };

  const openAssignModal = (task: CleaningRequest) => {
    setAssignTask(task);
    setSelectedStaffId(task.assignedTo ?? housekeepingStaff[0]?.id ?? '');
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    const bed: Bed | undefined = beds.find((b) => b.id === newBedId);
    if (!bed) return;

    const assignee: StaffMember | undefined = housekeepingStaff.find(
      (s) => s.id === newAssigneeId
    );

    setCreating(true);
    try {
      await createCleaningTask(
        {
          bed,
          protocol: newProtocol,
          priority: newPriority,
          assignedTo: assignee?.id ?? null,
          assignedToName: assignee?.fullName ?? null,
        },
        userProfile?.uid
      );
      setCreateModalOpen(false);
      setNewBedId('');
      setNewAssigneeId('');
      setActionFeedback({
        type: 'success',
        message: `Cleaning task created for ${bed.bedCode}.`,
      });
    } catch (err) {
      setActionFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to create cleaning task.',
      });
    } finally {
      setCreating(false);
    }
  };

  const handleAssignStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTask || !selectedStaffId) return;
    const staffMember = housekeepingStaff.find((s) => s.id === selectedStaffId);
    if (!staffMember) return;

    setAssigning(true);
    try {
      await updateDocument(
        'cleaning_requests',
        assignTask.id,
        {
          assignedTo: staffMember.id,
          assignedToName: staffMember.fullName,
          status:
            assignTask.status === 'Pending' || assignTask.status === 'Rejected'
              ? 'Assigned'
              : assignTask.status,
        },
        userProfile?.uid
      );
      setAssignTask(null);
      setActionFeedback({
        type: 'success',
        message: `Assigned ${staffMember.fullName} to ${assignTask.bedCode}.`,
      });
    } catch (err) {
      setActionFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to assign cleaner.',
      });
    } finally {
      setAssigning(false);
    }
  };

  const handleVerify = async (approved: boolean) => {
    if (!selectedTask) return;
    if (!approved && !rejectionReason.trim()) {
      setActionFeedback({
        type: 'error',
        message: 'Please enter a rejection reason for re-sanitization.',
      });
      return;
    }

    setVerifying(true);
    setActionFeedback(null);
    try {
      await verifyCleaning(
        {
          cleaningRequestId: selectedTask.id,
          approved,
          ...(approved ? {} : { rejectionReason: rejectionReason.trim() }),
        },
        userProfile?.uid
      );
      setActionFeedback({
        type: 'success',
        message: approved
          ? `${selectedTask.bedCode} verified and marked Available.`
          : `${selectedTask.bedCode} rejected and returned for re-cleaning.`,
      });
      setRejectMode(false);
      setRejectionReason('');
      setSelectedTaskId(null);
    } catch (err) {
      setActionFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'Verification transaction failed.',
      });
    } finally {
      setVerifying(false);
    }
  };

  const getRowActionLabel = (task: CleaningRequest) => {
    if (task.status === 'Pending' || task.status === 'Rejected') return 'Assign Cleaner';
    if (task.status === 'Assigned') return 'View';
    if (task.status === 'In Progress') return 'Track';
    if (task.status === 'Awaiting Verification' || task.status === 'Completed') {
      return 'Verify Room';
    }
    return 'Audit Log';
  };

  return (
    <div className="flex flex-col gap-section">
      {/* LEVEL 1 — PAGE IDENTITY */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">
            Cleaning &amp; Turnaround
          </h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Track room sanitization across five workflow stages, assign housekeeping
            staff, and verify turnaround readiness.
          </p>
        </div>

        <div className="flex items-center gap-gutter-sm shrink-0">
          {canAccessMobile && (
            <Link
              to="/housekeeping"
              className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-outline-variant bg-surface-container-lowest text-on-surface font-label text-label-md hover:bg-surface-container-low"
            >
              <Smartphone className="w-4 h-4 text-primary" aria-hidden="true" />
              <span>Mobile Staff View</span>
            </Link>
          )}
          {canManage && (
            <Button
              variant="primary"
              icon={<Plus className="w-4 h-4" />}
              onClick={() => {
                setNewBedId(availableBedsForCleaning[0]?.id ?? beds[0]?.id ?? '');
                setCreateModalOpen(true);
              }}
            >
              Create Cleaning Task
            </Button>
          )}
        </div>
      </section>

      {actionFeedback && (
        <div
          role="status"
          className={cn(
            'p-gutter-md rounded-md border flex items-center justify-between gap-gutter-sm',
            actionFeedback.type === 'success'
              ? 'bg-success-container text-on-success-container border-success'
              : 'bg-error-container text-on-error-container border-error'
          )}
        >
          <span className="font-label text-label-md">{actionFeedback.message}</span>
          <button
            type="button"
            onClick={() => setActionFeedback(null)}
            className="font-label text-label-sm underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* LEVEL 2 — FIVE IDENTIFIABLE STATUSES */}
      <section
        aria-label="Cleaning Status Filter Cards"
        className="grid grid-cols-2 sm:grid-cols-5 gap-gutter-md items-stretch"
      >
        {STATUS_CARDS.map((card) => {
          const isActive = statusFilter === card.stage;
          return (
            <button
              key={card.stage}
              type="button"
              onClick={() =>
                setStatusFilter((prev) => (prev === card.stage ? 'All' : card.stage))
              }
              aria-pressed={isActive}
              className={cn(
                'text-left bg-surface-container-lowest border rounded-md p-gutter-md flex flex-col justify-between gap-gutter-xs cursor-pointer transition-colors duration-state-change',
                isActive
                  ? 'border-primary ring-2 ring-primary/20 bg-primary-container/20'
                  : 'border-outline-variant hover:border-primary'
              )}
            >
              <span className="font-label text-label-md text-on-surface-variant">
                {card.label}
              </span>
              <p
                className={cn(
                  'font-headline text-headline-lg tabular-nums',
                  card.accentClass
                )}
              >
                {stageCounts[card.stage]}
              </p>
            </button>
          );
        })}
      </section>

      {/* LEVEL 3 — TASK QUEUE TABLE */}
      <section className="bg-surface-container-lowest border border-outline-variant rounded-md overflow-hidden">
        <div className="p-gutter-md border-b border-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-gutter-sm flex-wrap">
            <h2 className="font-title text-title-md text-on-surface">
              Active Turnaround Queue
            </h2>
            <button
              type="button"
              onClick={() => setStatusFilter('All')}
              className={cn(
                'px-gutter-sm py-gutter-xs rounded border font-label text-label-sm cursor-pointer transition-colors',
                statusFilter === 'All'
                  ? 'border-primary bg-primary-container text-on-primary-container'
                  : 'border-outline-variant bg-surface-container-low text-on-surface hover:bg-surface-container'
              )}
            >
              Show All
            </button>
            <span className="font-body text-body-sm text-on-surface-variant">
              {statusFilter === 'All'
                ? 'Showing all 5 workflow stages'
                : `Filtered by: ${statusFilter} (${filteredTasks.length})`}
            </span>
          </div>

          <div className="relative w-full sm:w-64">
            <Search
              className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search bed, task, cleaner…"
              aria-label="Search cleaning tasks"
              className="w-full pl-9 pr-3 py-1.5 rounded border border-outline-variant bg-surface-container-lowest text-body-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {loading && cleaningRequests.length === 0 ? (
          <div className="p-gutter-lg text-center font-body text-body-md text-on-surface-variant">
            Loading turnaround queue…
          </div>
        ) : filteredTasks.length === 0 ? (
          <EmptyState
            icon={<ClipboardCheck className="w-6 h-6" />}
            title="No cleaning tasks match this filter"
            description="Try clearing the status filter or search query, or create a new cleaning task."
            action={
              statusFilter !== 'All' || searchQuery ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setStatusFilter('All');
                    setSearchQuery('');
                  }}
                >
                  Reset Filters
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="bg-surface-container-low border-b border-outline-variant">
                <tr>
                  <th
                    scope="col"
                    className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant"
                  >
                    Bed ID
                  </th>
                  <th
                    scope="col"
                    className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant"
                  >
                    Employee
                  </th>
                  <th
                    scope="col"
                    className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant"
                  >
                    Priority
                  </th>
                  <th
                    scope="col"
                    className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant"
                  >
                    Workflow Status
                  </th>
                  <th
                    scope="col"
                    className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant"
                  >
                    Est. Completion
                  </th>
                  <th
                    scope="col"
                    className="px-gutter-md py-gutter-sm font-label text-label-md text-on-surface-variant text-right"
                  >
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {filteredTasks.map((task) => {
                  const overdue = isTaskOverdue(task, slaTarget + slaGrace);
                  const actionLabel = getRowActionLabel(task);
                  return (
                    <tr
                      key={task.id}
                      onClick={() => openDrawer(task)}
                      className="hover:bg-surface-container-low cursor-pointer transition-colors"
                    >
                      <td className="px-gutter-md py-gutter-sm">
                        <div className="font-mono text-mono-md text-on-surface">
                          {task.bedCode}
                        </div>
                        <div className="font-body text-body-sm text-outline">
                          {task.taskCode} • {task.wardName}
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-body text-body-md">
                        {task.assignedToName ? (
                          <span className="text-on-surface">{task.assignedToName}</span>
                        ) : (
                          <span className="text-outline">Unassigned</span>
                        )}
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        <StatusBadge status={task.priority} />
                      </td>
                      <td className="px-gutter-md py-gutter-sm">
                        <StatusBadge status={task.status} />
                      </td>
                      <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm tabular-nums">
                        {task.status === 'Verified' || task.status === 'Completed' ? (
                          <span className="text-success">
                            {task.actualMinutes ?? task.estimatedMinutes}m (Done)
                          </span>
                        ) : overdue ? (
                          <span className="text-error">
                            {task.estimatedMinutes}m (Overdue)
                          </span>
                        ) : task.status === 'Awaiting Verification' ? (
                          <span className="text-primary">
                            {task.actualMinutes ?? task.estimatedMinutes}m (Ready)
                          </span>
                        ) : (
                          <span className="text-on-surface-variant">
                            {task.estimatedMinutes}m est.
                          </span>
                        )}
                      </td>
                      <td className="px-gutter-md py-gutter-sm text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (
                              canManage &&
                              (task.status === 'Pending' || task.status === 'Rejected')
                            ) {
                              openAssignModal(task);
                            } else {
                              openDrawer(task);
                            }
                          }}
                          className={cn(
                            'font-label text-label-md hover:underline cursor-pointer',
                            actionLabel === 'Assign Cleaner' ||
                              actionLabel === 'Verify Room'
                              ? 'text-primary'
                              : 'text-on-surface'
                          )}
                        >
                          {actionLabel}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* LEVEL 4 — TURNAROUND ANALYTICS SUMMARY */}
      <section aria-label="Turnaround Analytics Summary" className="flex flex-col gap-gutter-md">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-md">
          <Card>
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-on-surface-variant">
                Avg. Cleaning Duration
              </span>
              <Clock className="w-4 h-4 text-primary" aria-hidden="true" />
            </div>
            <p className="font-headline text-headline-lg text-on-surface mt-gutter-xs tabular-nums">
              {analytics.avgDuration} min
            </p>
            <p className="font-body text-body-sm text-outline mt-1">
              Target SLA: {slaTarget} min
            </p>
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-on-surface-variant">
                Overdue Tasks
              </span>
              <AlertTriangle className="w-4 h-4 text-warning" aria-hidden="true" />
            </div>
            <p
              className={cn(
                'font-headline text-headline-lg mt-gutter-xs tabular-nums',
                analytics.overdueCount > 0 ? 'text-error' : 'text-success'
              )}
            >
              {analytics.overdueCount}
            </p>
            <p className="font-body text-body-sm text-outline mt-1">
              Grace threshold: +{slaGrace} min
            </p>
          </Card>

          <Card>
            <div className="flex items-center justify-between">
              <span className="font-label text-label-md text-on-surface-variant">
                Active Housekeeping Staff
              </span>
              <CheckCircle2 className="w-4 h-4 text-success" aria-hidden="true" />
            </div>
            <p className="font-headline text-headline-lg text-on-surface mt-gutter-xs tabular-nums">
              {housekeepingStaff.filter((s) => s.shiftStatus === 'On Duty').length} /{' '}
              {housekeepingStaff.length}
            </p>
            <p className="font-body text-body-sm text-outline mt-1">
              On-duty EVS technicians &amp; supervisors
            </p>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
          <Card>
            <CardHeader
              title="Staff Performance"
              subtitle="Active workload and completed cleanings by EVS team member"
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="border-b border-outline-variant">
                  <tr>
                    <th className="py-2 font-label text-label-sm text-on-surface-variant">
                      Staff Member
                    </th>
                    <th className="py-2 font-label text-label-sm text-on-surface-variant">
                      Shift
                    </th>
                    <th className="py-2 font-label text-label-sm text-on-surface-variant text-right">
                      Active
                    </th>
                    <th className="py-2 font-label text-label-sm text-on-surface-variant text-right">
                      Completed
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {housekeepingStaff.map((member) => (
                    <tr key={member.id}>
                      <td className="py-2">
                        <div className="font-body text-body-sm text-on-surface">
                          {member.fullName}
                        </div>
                        <div className="font-body text-label-sm text-outline">
                          {member.designation}
                        </div>
                      </td>
                      <td className="py-2">
                        <StatusBadge status={member.shiftStatus} />
                      </td>
                      <td className="py-2 font-mono text-mono-sm text-on-surface text-right tabular-nums">
                        {member.activeTasksCount}
                      </td>
                      <td className="py-2 font-mono text-mono-sm text-success text-right tabular-nums">
                        {member.completedTasksCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Ward Turnaround Performance"
              subtitle="Sanitization volume and average turnaround by ward"
            />
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="border-b border-outline-variant">
                  <tr>
                    <th className="py-2 font-label text-label-sm text-on-surface-variant">
                      Ward
                    </th>
                    <th className="py-2 font-label text-label-sm text-on-surface-variant text-right">
                      Active
                    </th>
                    <th className="py-2 font-label text-label-sm text-on-surface-variant text-right">
                      Verified
                    </th>
                    <th className="py-2 font-label text-label-sm text-on-surface-variant text-right">
                      Avg. Time
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {analytics.wardPerformance.map((ward) => (
                    <tr key={ward.wardName}>
                      <td className="py-2 font-body text-body-sm text-on-surface">
                        {ward.wardName}
                      </td>
                      <td className="py-2 font-mono text-mono-sm text-warning text-right tabular-nums">
                        {ward.active}
                      </td>
                      <td className="py-2 font-mono text-mono-sm text-success text-right tabular-nums">
                        {ward.verified}
                      </td>
                      <td className="py-2 font-mono text-mono-sm text-on-surface text-right tabular-nums">
                        {ward.avgMinutes}m
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      </section>

      {/* STEP-BY-STEP VERIFICATION DRAWER */}
      <Drawer
        open={Boolean(selectedTask)}
        onClose={() => setSelectedTaskId(null)}
        width="sm"
        title={
          selectedTask
            ? `${selectedTask.bedCode} (${selectedTask.priority})`
            : 'Task Details'
        }
        subtitle={
          selectedTask
            ? `Task ${selectedTask.taskCode} • ${
                selectedTask.assignedToName ?? 'Unassigned'
              }`
            : undefined
        }
        footer={
          selectedTask ? (
            <div className="w-full flex flex-col gap-gutter-sm">
              {rejectMode && (
                <div className="flex flex-col gap-gutter-xs">
                  <label
                    htmlFor="rejection-reason"
                    className="font-label text-label-sm text-on-surface"
                  >
                    Rejection Reason (required)
                  </label>
                  <textarea
                    id="rejection-reason"
                    rows={2}
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="Specify area requiring re-sanitization…"
                    className="w-full rounded border border-outline-variant bg-surface-container-lowest p-2 text-body-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-gutter-sm flex-wrap">
                <Button
                  variant="secondary"
                  onClick={() => setSelectedTaskId(null)}
                  disabled={verifying}
                >
                  Close
                </Button>

                {canManage &&
                  (selectedTask.status === 'Pending' ||
                    selectedTask.status === 'Rejected' ||
                    !selectedTask.assignedTo) && (
                    <Button
                      variant="secondary"
                      icon={<UserPlus className="w-4 h-4" />}
                      onClick={() => openAssignModal(selectedTask)}
                    >
                      Assign Staff
                    </Button>
                  )}

                {canVerify &&
                  selectedTask.status !== 'Verified' &&
                  (selectedTask.status === 'Awaiting Verification' ||
                    selectedTask.status === 'Completed') && (
                    <>
                      {!rejectMode ? (
                        <Button
                          variant="danger"
                          icon={<XCircle className="w-4 h-4" />}
                          onClick={() => setRejectMode(true)}
                          disabled={verifying}
                        >
                          Reject
                        </Button>
                      ) : (
                        <Button
                          variant="danger"
                          loading={verifying}
                          onClick={() => handleVerify(false)}
                        >
                          Confirm Reject
                        </Button>
                      )}
                      <Button
                        variant="primary"
                        loading={verifying}
                        icon={<CheckCircle2 className="w-4 h-4" />}
                        onClick={() => handleVerify(true)}
                      >
                        Approve &amp; Mark Available
                      </Button>
                    </>
                  )}
              </div>
            </div>
          ) : undefined
        }
      >
        {selectedTask && (
          <div className="flex flex-col gap-gutter-md">
            <div className="p-gutter-sm rounded border border-outline-variant bg-surface-container-low flex flex-col gap-1">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-label text-label-sm text-outline">
                  Location &amp; Protocol
                </span>
                <StatusBadge status={selectedTask.status} />
              </div>
              <p className="font-body text-body-md text-on-surface">
                {selectedTask.wardName} • Floor {selectedTask.floor} •{' '}
                {selectedTask.department}
              </p>
              <p className="font-body text-body-sm text-on-surface-variant">
                {selectedTask.protocol}
              </p>
              <p className="font-mono text-mono-sm text-outline tabular-nums">
                Est. {selectedTask.estimatedMinutes} min
                {selectedTask.actualMinutes
                  ? ` • Actual ${selectedTask.actualMinutes} min`
                  : ''}
              </p>
            </div>

            {selectedTask.rejectionReason && (
              <div className="p-gutter-sm rounded border border-error bg-error-container text-on-error-container">
                <p className="font-label text-label-sm">Previous Rejection Note</p>
                <p className="font-body text-body-sm">
                  {selectedTask.rejectionReason}
                </p>
              </div>
            )}

            <div className="flex flex-col gap-gutter-sm">
              <h3 className="font-label text-label-md text-on-surface">
                Step-by-Step Turnaround Workflow
              </h3>
              <ol className="flex flex-col gap-gutter-sm">
                {selectedTask.checklist.map((item, idx) => (
                  <li
                    key={item.id}
                    className="p-gutter-sm rounded border border-outline-variant bg-surface-container-low flex items-center justify-between gap-gutter-sm"
                  >
                    <span className="font-body text-body-sm text-on-surface">
                      {idx + 1}. {item.label}
                    </span>
                    <Badge variant={item.completed ? 'success' : 'default'}>
                      {item.completed ? 'Done' : 'Pending'}
                    </Badge>
                  </li>
                ))}
                <li
                  className={cn(
                    'p-gutter-sm rounded border flex items-center justify-between gap-gutter-sm',
                    selectedTask.status === 'Verified'
                      ? 'border-success bg-success-container/30'
                      : 'border-primary bg-primary-container/30'
                  )}
                >
                  <span className="font-label text-label-md text-on-surface">
                    {selectedTask.checklist.length + 1}. Supervisor Verification
                  </span>
                  <span
                    className={cn(
                      'font-label text-label-sm',
                      selectedTask.status === 'Verified'
                        ? 'text-success'
                        : 'text-primary'
                    )}
                  >
                    {selectedTask.status === 'Verified'
                      ? 'Verified'
                      : selectedTask.status === 'Awaiting Verification'
                      ? 'Awaiting'
                      : selectedTask.status}
                  </span>
                </li>
              </ol>
            </div>
          </div>
        )}
      </Drawer>

      {/* CREATE CLEANING TASK MODAL */}
      <Modal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="Create Cleaning Task"
        subtitle="Schedule room sanitization and optionally assign an EVS technician."
        size="md"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setCreateModalOpen(false)}
              disabled={creating}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="create-cleaning-form"
              variant="primary"
              loading={creating}
              disabled={!newBedId}
            >
              Create Task
            </Button>
          </>
        }
      >
        <form
          id="create-cleaning-form"
          onSubmit={handleCreateTask}
          className="flex flex-col gap-gutter-md"
        >
          <div>
            <label
              htmlFor="create-bed"
              className="block font-label text-label-md text-on-surface mb-1"
            >
              Target Bed
            </label>
            <select
              id="create-bed"
              value={newBedId}
              onChange={(e) => setNewBedId(e.target.value)}
              required
              className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="">Select a bed…</option>
              {beds.map((bed) => (
                <option key={bed.id} value={bed.id}>
                  {bed.bedCode} — {bed.wardName} ({bed.status})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="create-protocol"
              className="block font-label text-label-md text-on-surface mb-1"
            >
              Sanitization Protocol
            </label>
            <select
              id="create-protocol"
              value={newProtocol}
              onChange={(e) => setNewProtocol(e.target.value)}
              className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:border-primary focus:outline-none"
            >
              {CLEANING_PROTOCOLS.map((proto) => (
                <option key={proto} value={proto}>
                  {proto}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <div>
              <label
                htmlFor="create-priority"
                className="block font-label text-label-md text-on-surface mb-1"
              >
                Priority
              </label>
              <select
                id="create-priority"
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as CleaningPriority)}
                className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:border-primary focus:outline-none"
              >
                <option value="Urgent">Urgent</option>
                <option value="High">High</option>
                <option value="Standard">Standard</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="create-assignee"
                className="block font-label text-label-md text-on-surface mb-1"
              >
                Assign Staff (Optional)
              </label>
              <select
                id="create-assignee"
                value={newAssigneeId}
                onChange={(e) => setNewAssigneeId(e.target.value)}
                className="w-full rounded border border-outline-variant bg-surface-container-lowest px-3 py-2 text-body-md text-on-surface focus:border-primary focus:outline-none"
              >
                <option value="">Leave Pending (Unassigned)</option>
                {housekeepingStaff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.fullName} ({s.shiftStatus} • {s.activeTasksCount} active)
                  </option>
                ))}
              </select>
            </div>
          </div>
        </form>
      </Modal>

      {/* ASSIGN HOUSEKEEPING STAFF MODAL */}
      <Modal
        open={Boolean(assignTask)}
        onClose={() => setAssignTask(null)}
        title={
          assignTask
            ? `Assign Housekeeping Staff — ${assignTask.bedCode}`
            : 'Assign Staff'
        }
        subtitle={
          assignTask
            ? `${assignTask.taskCode} • ${assignTask.protocol}`
            : undefined
        }
        size="md"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setAssignTask(null)}
              disabled={assigning}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="assign-staff-form"
              variant="primary"
              loading={assigning}
              disabled={!selectedStaffId}
            >
              Assign Cleaner
            </Button>
          </>
        }
      >
        <form
          id="assign-staff-form"
          onSubmit={handleAssignStaff}
          className="flex flex-col gap-gutter-sm"
        >
          <p className="font-body text-body-sm text-on-surface-variant">
            Select an environmental services team member to dispatch for this room:
          </p>
          <div className="flex flex-col gap-gutter-xs">
            {housekeepingStaff.map((member) => {
              const checked = selectedStaffId === member.id;
              return (
                <label
                  key={member.id}
                  className={cn(
                    'flex items-center justify-between gap-gutter-sm p-gutter-sm rounded border cursor-pointer transition-colors',
                    checked
                      ? 'border-primary bg-primary-container/20'
                      : 'border-outline-variant hover:bg-surface-container-low'
                  )}
                >
                  <div className="flex items-center gap-gutter-sm">
                    <input
                      type="radio"
                      name="staff-assignee"
                      value={member.id}
                      checked={checked}
                      onChange={() => setSelectedStaffId(member.id)}
                      className="text-primary focus:ring-primary"
                    />
                    <div>
                      <div className="font-label text-label-md text-on-surface">
                        {member.fullName}
                      </div>
                      <div className="font-body text-body-sm text-outline">
                        {member.designation} • {member.shiftLabel}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-gutter-xs shrink-0">
                    <Badge variant="outline">{member.activeTasksCount} active</Badge>
                    <StatusBadge status={member.shiftStatus} />
                  </div>
                </label>
              );
            })}
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default CleaningTurnaroundPage;
