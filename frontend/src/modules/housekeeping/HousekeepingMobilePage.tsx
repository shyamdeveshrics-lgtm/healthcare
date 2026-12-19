import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  CheckCircle2,
  ClipboardList,
  History,
  Sparkles,
} from 'lucide-react';
import { Badge, EmptyState, StatusBadge } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useCampus } from '@/contexts/CampusContext';
import { useHospitalData } from '@/hooks/useHospitalData';
import { cn } from '@/lib/utils';
import { markNotificationRead, updateDocument } from '@/services/firestoreService';
import type { CleaningChecklistItem, CleaningPriority, CleaningRequest } from '@/types';

type MobileTab = 'queue' | 'history';

const PRIORITY_RANK: Record<CleaningPriority, number> = {
  Urgent: 0,
  High: 1,
  Standard: 2,
};

const FALLBACK_CHECKLIST: CleaningChecklistItem[] = [
  { id: 'chk-1', label: 'Remove soiled linens & biohazard waste', completed: false },
  { id: 'chk-2', label: 'Disinfect bed rails, IV poles & monitors', completed: false },
  { id: 'chk-3', label: 'Sanitize bathroom & floor', completed: false },
  { id: 'chk-4', label: 'Restock PPE, sanitizer & fresh linens', completed: false },
  { id: 'chk-5', label: 'Final visual & safety check', completed: false },
];

export function HousekeepingMobilePage() {
  const { userProfile, role } = useAuth();
  const { formattedClinicalClock } = useCampus();
  const { cleaningRequests, staff, notifications } = useHospitalData();

  const [activeTab, setActiveTab] = useState<MobileTab>('queue');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [staffFilterId, setStaffFilterId] = useState<string>('all');
  const [submitting, setSubmitting] = useState(false);
  const [submittedBanner, setSubmittedBanner] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const isSupervisorOrAdmin =
    role === 'hospital_admin' ||
    role === 'operations_manager' ||
    role === 'housekeeping_supervisor';

  const housekeepingStaff = useMemo(
    () =>
      staff.filter(
        (s) =>
          s.active &&
          (s.role === 'housekeeping_staff' || s.role === 'housekeeping_supervisor')
      ),
    [staff]
  );

  // Resolve current staff profile for header display
  const currentStaffMember = useMemo(() => {
    if (userProfile?.staffId) {
      const byId = staff.find((s) => s.id === userProfile.staffId);
      if (byId) return byId;
    }
    if (userProfile?.email) {
      const byEmail = staff.find(
        (s) => s.email.toLowerCase() === userProfile.email.toLowerCase()
      );
      if (byEmail) return byEmail;
    }
    return housekeepingStaff[0] ?? null;
  }, [housekeepingStaff, staff, userProfile]);

  const effectiveStaffId = useMemo(() => {
    if (isSupervisorOrAdmin) return staffFilterId;
    return currentStaffMember?.id ?? 'all';
  }, [currentStaffMember?.id, isSupervisorOrAdmin, staffFilterId]);

  const scopedTasks = useMemo(() => {
    if (effectiveStaffId === 'all') return cleaningRequests;
    return cleaningRequests.filter(
      (t) => t.assignedTo === effectiveStaffId || !t.assignedTo
    );
  }, [cleaningRequests, effectiveStaffId]);

  const activeQueue = useMemo(() => {
    return scopedTasks
      .filter(
        (t) =>
          t.status === 'Pending' ||
          t.status === 'Assigned' ||
          t.status === 'In Progress' ||
          t.status === 'Rejected'
      )
      .sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);
  }, [scopedTasks]);

  const historyTasks = useMemo(() => {
    return scopedTasks.filter(
      (t) =>
        t.status === 'Awaiting Verification' ||
        t.status === 'Completed' ||
        t.status === 'Verified'
    );
  }, [scopedTasks]);

  const cleaningNotifications = useMemo(() => {
    return notifications.filter(
      (n) => n.category === 'cleaning' || n.category === 'emergency'
    );
  }, [notifications]);

  const unreadNotifCount = useMemo(() => {
    const uid = userProfile?.uid ?? '';
    return cleaningNotifications.filter((n) => !n.readBy.includes(uid)).length;
  }, [cleaningNotifications, userProfile?.uid]);

  const selectedTask: CleaningRequest | null = useMemo(
    () => cleaningRequests.find((t) => t.id === selectedTaskId) ?? null,
    [cleaningRequests, selectedTaskId]
  );

  // Local optimistic checklist state while editing a task
  const [localChecklist, setLocalChecklist] = useState<CleaningChecklistItem[] | null>(
    null
  );

  const activeChecklist = useMemo(() => {
    if (localChecklist) return localChecklist;
    if (selectedTask?.checklist?.length) return selectedTask.checklist;
    return FALLBACK_CHECKLIST;
  }, [localChecklist, selectedTask]);

  const checkedCount = useMemo(
    () => activeChecklist.filter((c) => c.completed).length,
    [activeChecklist]
  );

  const openTaskDetail = (task: CleaningRequest) => {
    setSelectedTaskId(task.id);
    setLocalChecklist(
      task.checklist?.length ? task.checklist.map((c) => ({ ...c })) : FALLBACK_CHECKLIST
    );
    setSubmittedBanner(false);
    setActionError(null);
  };

  const backToTasks = () => {
    setSelectedTaskId(null);
    setLocalChecklist(null);
    setSubmittedBanner(false);
    setActionError(null);
  };

  const handleStartCleaning = async () => {
    if (!selectedTask) return;
    setSubmitting(true);
    setActionError(null);
    try {
      await updateDocument(
        'cleaning_requests',
        selectedTask.id,
        {
          status: 'In Progress',
          assignedTo: selectedTask.assignedTo ?? currentStaffMember?.id ?? null,
          assignedToName:
            selectedTask.assignedToName ??
            currentStaffMember?.fullName ??
            userProfile?.displayName ??
            'Housekeeping Staff',
          startedAt: new Date().toISOString(),
        },
        userProfile?.uid
      );
      await updateDocument(
        'beds',
        selectedTask.bedId,
        { status: 'Under Cleaning' },
        userProfile?.uid
      );
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to start cleaning task.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleChecklistItem = async (itemId: string) => {
    if (!selectedTask) return;
    const updated = activeChecklist.map((item) =>
      item.id === itemId ? { ...item, completed: !item.completed } : item
    );
    setLocalChecklist(updated);
    try {
      await updateDocument(
        'cleaning_requests',
        selectedTask.id,
        { checklist: updated },
        userProfile?.uid
      );
    } catch {
      // Keep local state responsive even if offline
    }
  };

  const handleSubmitVerification = async () => {
    if (!selectedTask || checkedCount < activeChecklist.length) return;
    setSubmitting(true);
    setActionError(null);
    try {
      await updateDocument(
        'cleaning_requests',
        selectedTask.id,
        {
          status: 'Awaiting Verification',
          checklist: activeChecklist,
          actualMinutes: selectedTask.estimatedMinutes,
          completedAt: new Date().toISOString(),
        },
        userProfile?.uid
      );
      await updateDocument(
        'beds',
        selectedTask.bedId,
        { status: 'Pending Verification' },
        userProfile?.uid
      );
      setSubmittedBanner(true);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to submit for verification.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleMarkNotificationRead = async (notifId: string) => {
    if (!userProfile?.uid) return;
    try {
      await markNotificationRead(notifId, userProfile.uid);
    } catch {
      // Ignore if offline
    }
  };

  const headerName =
    userProfile?.displayName || currentStaffMember?.fullName || 'Housekeeping Staff';
  const headerShift = currentStaffMember?.shiftLabel || 'Shift A';

  return (
    <div className="min-h-[calc(100vh-8rem)] flex flex-col max-w-md mx-auto bg-surface border border-outline-variant rounded-lg overflow-hidden shadow-sm">
      {/* Simplified Mobile Header */}
      <header className="bg-surface-container-lowest border-b border-outline-variant px-gutter-md py-gutter-md flex items-center justify-between gap-gutter-sm sticky top-0 z-10">
        <div className="flex items-center gap-gutter-sm min-w-0">
          <div className="w-10 h-10 rounded bg-primary text-on-primary flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="font-title text-title-md text-on-surface leading-tight truncate">
              My Tasks
            </h1>
            <p className="font-body text-body-sm text-on-surface-variant truncate">
              {headerName} • {headerShift}
            </p>
          </div>
        </div>
        <span className="px-gutter-sm py-gutter-xs rounded-full bg-primary-container text-on-primary-container font-label text-label-md tabular-nums shrink-0">
          {activeQueue.length} Active
        </span>
      </header>

      {/* Mobile Tab Bar (48px min touch targets) */}
      {!selectedTask && (
        <nav
          aria-label="Housekeeping mobile views"
          className="grid grid-cols-2 bg-surface-container-lowest border-b border-outline-variant"
        >
          <button
            type="button"
            onClick={() => setActiveTab('queue')}
            className={cn(
              'min-h-[48px] flex items-center justify-center gap-gutter-xs font-label text-label-md border-b-2 cursor-pointer transition-colors',
              activeTab === 'queue'
                ? 'border-primary text-primary bg-primary-container/15'
                : 'border-transparent text-on-surface-variant hover:bg-surface-container-low'
            )}
          >
            <ClipboardList className="w-4 h-4" aria-hidden="true" />
            <span>Priority Queue ({activeQueue.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={cn(
              'min-h-[48px] flex items-center justify-center gap-gutter-xs font-label text-label-md border-b-2 cursor-pointer transition-colors',
              activeTab === 'history'
                ? 'border-primary text-primary bg-primary-container/15'
                : 'border-transparent text-on-surface-variant hover:bg-surface-container-low'
            )}
          >
            <History className="w-4 h-4" aria-hidden="true" />
            <span>History &amp; Alerts</span>
            {unreadNotifCount > 0 && (
              <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-error text-on-error font-label text-label-sm tabular-nums">
                {unreadNotifCount}
              </span>
            )}
          </button>
        </nav>
      )}

      <main className="flex-1 p-gutter-md flex flex-col gap-gutter-md">
        {/* VIEW 1: PRIORITY QUEUE */}
        {!selectedTask && activeTab === 'queue' && (
          <section aria-label="Priority Queue" className="flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-label text-label-md text-on-surface-variant uppercase">
                Priority Queue
              </h2>
              <span className="font-mono text-mono-sm text-outline tabular-nums">
                Updated {formattedClinicalClock}
              </span>
            </div>

            {isSupervisorOrAdmin && (
              <div>
                <label
                  htmlFor="mobile-staff-filter"
                  className="block font-label text-label-sm text-outline mb-1"
                >
                  Preview Staff Queue
                </label>
                <select
                  id="mobile-staff-filter"
                  value={staffFilterId}
                  onChange={(e) => setStaffFilterId(e.target.value)}
                  className="w-full min-h-[48px] rounded border border-outline-variant bg-surface-container-lowest px-3 text-body-md text-on-surface focus:border-primary focus:outline-none"
                >
                  <option value="all">All Active Cleaners</option>
                  {housekeepingStaff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.fullName}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {activeQueue.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="w-6 h-6" />}
                title="All assigned rooms are clean"
                description="No pending or in-progress cleaning tasks in your queue right now."
              />
            ) : (
              activeQueue.map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => openTaskDetail(task)}
                  className="w-full text-left bg-surface-container-lowest border border-outline-variant hover:border-primary rounded-md p-gutter-md flex flex-col gap-gutter-sm min-h-[48px] cursor-pointer transition-colors"
                >
                  <div className="flex items-center justify-between gap-gutter-sm">
                    <span className="font-mono text-headline-md text-on-surface">
                      {task.bedCode}
                    </span>
                    <div className="flex items-center gap-gutter-xs">
                      <StatusBadge status={task.priority} />
                      <StatusBadge status={task.status} />
                    </div>
                  </div>
                  <p className="font-body text-body-md text-on-surface-variant">
                    {task.wardName} • Floor {task.floor} • {task.protocol}
                  </p>
                  {task.status === 'Rejected' && task.rejectionReason && (
                    <p className="font-body text-body-sm text-error bg-error-container/50 px-2 py-1 rounded">
                      Re-clean: {task.rejectionReason}
                    </p>
                  )}
                  <div className="flex items-center justify-between pt-gutter-xs border-t border-outline-variant">
                    <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                      Est. {task.estimatedMinutes} min
                    </span>
                    <span className="inline-flex items-center gap-1 font-label text-label-md text-primary">
                      Open Task
                      <ArrowRight className="w-4 h-4" aria-hidden="true" />
                    </span>
                  </div>
                </button>
              ))
            )}
          </section>
        )}

        {/* VIEW 2: TASK DETAILS + START CLEANING + 5-STEP CHECKLIST */}
        {selectedTask && (
          <section aria-label="Task Details" className="flex flex-col gap-gutter-md">
            <button
              type="button"
              onClick={backToTasks}
              className="inline-flex items-center gap-gutter-xs text-primary font-label text-label-lg min-h-[48px] px-2 -ml-2 w-fit cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" aria-hidden="true" />
              <span>Back to My Tasks</span>
            </button>

            {actionError && (
              <div className="p-gutter-sm rounded border border-error bg-error-container text-on-error-container font-body text-body-sm">
                {actionError}
              </div>
            )}

            <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between gap-gutter-sm border-b border-outline-variant pb-gutter-sm">
                <div>
                  <h2 className="font-mono text-headline-lg text-on-surface">
                    {selectedTask.bedCode}
                  </h2>
                  <p className="font-mono text-mono-sm text-outline">
                    {selectedTask.taskCode}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <StatusBadge status={selectedTask.priority} />
                  <StatusBadge status={selectedTask.status} />
                </div>
              </div>

              <dl className="flex flex-col gap-gutter-sm">
                <div>
                  <dt className="font-label text-label-sm text-outline">Location</dt>
                  <dd className="font-body text-body-md text-on-surface">
                    {selectedTask.wardName}, Floor {selectedTask.floor} •{' '}
                    {selectedTask.department}
                  </dd>
                </div>
                <div>
                  <dt className="font-label text-label-sm text-outline">Protocol</dt>
                  <dd className="font-body text-body-md text-on-surface">
                    {selectedTask.protocol}
                  </dd>
                </div>
                <div>
                  <dt className="font-label text-label-sm text-outline">
                    Estimated Time
                  </dt>
                  <dd className="font-mono text-mono-md text-on-surface tabular-nums">
                    {selectedTask.estimatedMinutes} min
                  </dd>
                </div>
              </dl>

              {selectedTask.status === 'Rejected' && selectedTask.rejectionReason && (
                <div className="p-gutter-sm rounded border border-error bg-error-container text-on-error-container">
                  <p className="font-label text-label-sm">Supervisor Rejection Note</p>
                  <p className="font-body text-body-sm">
                    {selectedTask.rejectionReason}
                  </p>
                </div>
              )}

              {(selectedTask.status === 'Pending' ||
                selectedTask.status === 'Assigned' ||
                selectedTask.status === 'Rejected') && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleStartCleaning}
                  className="w-full min-h-[48px] bg-primary text-on-primary rounded font-label text-label-lg hover:bg-on-primary-container cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Starting…' : 'Start Cleaning'}
                </button>
              )}
            </article>

            {/* Interactive 5-Step Cleaning Checklist */}
            {selectedTask.status === 'In Progress' && !submittedBanner && (
              <article className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-md">
                <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-sm">
                  <h3 className="font-title text-title-md text-on-surface">
                    Cleaning Checklist
                  </h3>
                  <span className="font-mono text-mono-sm text-primary tabular-nums">
                    {checkedCount} / {activeChecklist.length}
                  </span>
                </div>

                <div className="flex flex-col gap-gutter-sm">
                  {activeChecklist.map((item, idx) => (
                    <label
                      key={item.id}
                      className={cn(
                        'flex items-center gap-gutter-md p-gutter-sm rounded border min-h-[48px] cursor-pointer transition-colors',
                        item.completed
                          ? 'border-success bg-success-container/20'
                          : 'border-outline-variant hover:bg-surface-container-low'
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={item.completed}
                        onChange={() => handleToggleChecklistItem(item.id)}
                        className="w-5 h-5 rounded border-outline text-primary focus:ring-primary shrink-0"
                      />
                      <span className="font-body text-body-md text-on-surface">
                        {idx + 1}. {item.label}
                      </span>
                    </label>
                  ))}
                </div>

                <button
                  type="button"
                  disabled={checkedCount < activeChecklist.length || submitting}
                  onClick={handleSubmitVerification}
                  className={cn(
                    'w-full min-h-[48px] rounded font-label text-label-lg transition-colors',
                    checkedCount === activeChecklist.length && !submitting
                      ? 'bg-primary text-on-primary hover:bg-on-primary-container cursor-pointer'
                      : 'bg-surface-container text-outline cursor-not-allowed'
                  )}
                >
                  {submitting ? 'Submitting…' : 'Submit for Verification'}
                </button>
              </article>
            )}

            {(submittedBanner ||
              selectedTask.status === 'Awaiting Verification' ||
              selectedTask.status === 'Verified') && (
              <div
                role="status"
                className="p-gutter-md rounded-md bg-success-container text-on-success-container border border-success flex items-center gap-gutter-sm"
              >
                <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                <span className="font-label text-label-md">
                  {selectedTask.status === 'Verified'
                    ? 'Verified! Room marked Available by supervisor.'
                    : 'Submitted! Supervisor notified for room verification.'}
                </span>
              </div>
            )}
          </section>
        )}

        {/* TAB 2: TASK HISTORY & NOTIFICATIONS */}
        {!selectedTask && activeTab === 'history' && (
          <section
            aria-label="Task History and Notifications"
            className="flex flex-col gap-gutter-lg"
          >
            <div className="flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between">
                <h2 className="font-label text-label-md text-on-surface-variant uppercase flex items-center gap-1.5">
                  <Bell className="w-4 h-4" aria-hidden="true" />
                  <span>Alerts &amp; Notifications</span>
                </h2>
                <Badge variant="outline">{cleaningNotifications.length}</Badge>
              </div>

              {cleaningNotifications.length === 0 ? (
                <p className="font-body text-body-sm text-outline p-gutter-sm bg-surface-container-lowest border border-outline-variant rounded-md">
                  No recent housekeeping alerts.
                </p>
              ) : (
                cleaningNotifications.map((notif) => {
                  const isRead = userProfile?.uid
                    ? notif.readBy.includes(userProfile.uid)
                    : false;
                  return (
                    <div
                      key={notif.id}
                      className={cn(
                        'p-gutter-sm rounded-md border flex flex-col gap-1',
                        isRead
                          ? 'bg-surface-container-lowest border-outline-variant'
                          : 'bg-primary-container/20 border-primary'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-label text-label-md text-on-surface">
                          {notif.title}
                        </span>
                        {!isRead && <Badge variant="primary">New</Badge>}
                      </div>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        {notif.message}
                      </p>
                      {!isRead && (
                        <button
                          type="button"
                          onClick={() => handleMarkNotificationRead(notif.id)}
                          className="self-end min-h-[48px] px-2 font-label text-label-sm text-primary hover:underline cursor-pointer"
                        >
                          Mark as read
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex flex-col gap-gutter-sm">
              <h2 className="font-label text-label-md text-on-surface-variant uppercase">
                Completed &amp; Submitted Tasks ({historyTasks.length})
              </h2>

              {historyTasks.length === 0 ? (
                <p className="font-body text-body-sm text-outline p-gutter-sm bg-surface-container-lowest border border-outline-variant rounded-md">
                  No completed tasks yet for this shift.
                </p>
              ) : (
                historyTasks.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => openTaskDetail(task)}
                    className="w-full text-left p-gutter-md rounded-md border border-outline-variant bg-surface-container-lowest hover:border-primary min-h-[48px] flex items-center justify-between gap-gutter-sm cursor-pointer"
                  >
                    <div>
                      <div className="font-mono text-mono-md text-on-surface">
                        {task.bedCode} • {task.taskCode}
                      </div>
                      <div className="font-body text-body-sm text-outline">
                        {task.wardName} • {task.actualMinutes ?? task.estimatedMinutes}m
                      </div>
                    </div>
                    <StatusBadge status={task.status} />
                  </button>
                ))
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

export default HousekeepingMobilePage;
