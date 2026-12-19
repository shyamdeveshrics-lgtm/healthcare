import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Database,
  ShieldAlert,
} from 'lucide-react';
import { Badge, Button, Card, Modal } from '@/components/ui';
import { useAuth } from '@/contexts/AuthContext';
import { useHospitalSettings } from '@/hooks/useHospitalData';
import { revokeAllStaffSessions, saveHospitalSettings } from '@/services/firestoreService';
import { seedHospitalData } from '@/services/seedData';
import type { HospitalSettings } from '@/types';

type SettingsTab = 'general' | 'slas' | 'alerts' | 'system';

export function SettingsPage() {
  const { userProfile, role, hasPermission } = useAuth();
  const isAdmin = role === 'hospital_admin';
  const canManageSettings = hasPermission('manage:settings');
  const { settings } = useHospitalSettings();

  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [form, setForm] = useState<HospitalSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [revoking, setRevoking] = useState(false);
  const [confirmRevokeOpen, setConfirmRevokeOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; variant: 'success' | 'error' } | null>(
    null
  );

  useEffect(() => {
    setForm(settings);
  }, [settings]);

  const showToast = (message: string, variant: 'success' | 'error' = 'success') => {
    setToast({ message, variant });
    setTimeout(() => setToast(null), 3500);
  };

  const handleSaveSettings = async () => {
    if (!canManageSettings) return;
    setSaving(true);
    try {
      await saveHospitalSettings(form, userProfile?.uid);
      showToast('Settings saved successfully.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSeedDemoData = async () => {
    if (!isAdmin) return;
    setSeeding(true);
    try {
      const result = await seedHospitalData({ force: true });
      showToast(`Seeded ${result.count} demo hospital records into Firestore.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to seed demo data.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleRevokeSessions = async () => {
    if (!isAdmin) return;
    setRevoking(true);
    try {
      const result = await revokeAllStaffSessions();
      setConfirmRevokeOpen(false);
      showToast(
        result.revokedCount > 0
          ? `Revoked ${result.revokedCount} active staff sessions.`
          : 'Session revocation request processed.'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to revoke sessions.', 'error');
    } finally {
      setRevoking(false);
    }
  };

  return (
    <div className="flex flex-col gap-section">
      {/* LEVEL 1 — PAGE IDENTITY */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">System Settings</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Configure hospital campus defaults, turnaround SLAs, alert routing, and system integrations.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
          {toast && (
            <span
              role="status"
              className={`px-gutter-sm py-gutter-xs rounded font-label text-label-md ${
                toast.variant === 'error'
                  ? 'bg-error-container text-on-error-container'
                  : 'bg-success-container text-on-success-container'
              }`}
            >
              {toast.message}
            </span>
          )}
          {canManageSettings && (
            <Button variant="primary" loading={saving} onClick={handleSaveSettings}>
              Save Changes
            </Button>
          )}
        </div>
      </section>

      {/* SETTINGS TABS */}
      <section className="flex flex-col gap-gutter-md">
        <div
          role="tablist"
          aria-label="Settings Categories"
          className="flex flex-wrap items-center gap-gutter-xs border-b border-outline-variant"
        >
          {(
            [
              { id: 'general', label: 'General & Campus' },
              { id: 'slas', label: 'Operational SLAs' },
              { id: 'alerts', label: 'Notifications' },
              { id: 'system', label: 'Integrations & Security' },
            ] as Array<{ id: SettingsTab; label: string }>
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

        {/* PANEL 1: GENERAL & CAMPUS */}
        {activeTab === 'general' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
            <Card className="p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-title text-title-md text-on-surface border-b border-outline-variant pb-gutter-sm">
                Campus Identity
              </h2>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  Primary Hospital Name
                </span>
                <input
                  type="text"
                  disabled={!canManageSettings}
                  value={form.hospitalName}
                  onChange={(e) => setForm({ ...form, hospitalName: e.target.value })}
                  className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Facility Code</span>
                <input
                  type="text"
                  disabled={!canManageSettings}
                  value={form.facilityCode}
                  onChange={(e) => setForm({ ...form, facilityCode: e.target.value })}
                  className="py-2 px-3 text-mono-md font-mono bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  Operational Timezone
                </span>
                <select
                  disabled={!canManageSettings}
                  value={form.timezone}
                  onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                  className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
                >
                  <option value="America/Los_Angeles">America/Los_Angeles (PST / UTC-8)</option>
                  <option value="America/New_York">America/New_York (EST / UTC-5)</option>
                  <option value="UTC">UTC</option>
                </select>
              </label>
            </Card>

            <Card className="p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-title text-title-md text-on-surface border-b border-outline-variant pb-gutter-sm">
                Display & Formatting
              </h2>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Time Format</span>
                <select
                  disabled={!canManageSettings}
                  value={form.timeFormat}
                  onChange={(e) =>
                    setForm({ ...form, timeFormat: e.target.value as '24h' | '12h' })
                  }
                  className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
                >
                  <option value="24h">24-Hour Clinical (13:17)</option>
                  <option value="12h">12-Hour Standard (1:17 PM)</option>
                </select>
              </label>
              <label className="flex items-center justify-between gap-gutter-md p-gutter-sm rounded border border-outline-variant bg-surface-container-low cursor-pointer">
                <div>
                  <span className="font-label text-label-md text-on-surface block">
                    Auto-refresh Live Operational Tables
                  </span>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Sync bed and cleaning status in real time
                  </span>
                </div>
                <input
                  type="checkbox"
                  disabled={!canManageSettings}
                  checked={form.autoRefreshLiveTables}
                  onChange={(e) =>
                    setForm({ ...form, autoRefreshLiveTables: e.target.checked })
                  }
                  className="w-5 h-5 rounded border-outline text-primary focus:ring-primary"
                />
              </label>
            </Card>
          </div>
        )}

        {/* PANEL 2: OPERATIONAL SLAS */}
        {activeTab === 'slas' && (
          <Card className="p-gutter-lg flex flex-col gap-gutter-md max-w-3xl">
            <h2 className="font-title text-title-md text-on-surface border-b border-outline-variant pb-gutter-sm">
              Turnaround & Capacity Thresholds
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  Target Cleaning Turnaround (min)
                </span>
                <input
                  type="number"
                  min={10}
                  max={180}
                  disabled={!canManageSettings}
                  value={form.targetCleaningTurnaroundMinutes}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      targetCleaningTurnaroundMinutes: Number(e.target.value) || 30,
                    })
                  }
                  className="py-2 px-3 text-mono-md font-mono bg-surface-container-lowest border border-outline-variant rounded text-on-surface tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  Overdue Alert Grace Period (min)
                </span>
                <input
                  type="number"
                  min={0}
                  max={60}
                  disabled={!canManageSettings}
                  value={form.overdueGraceMinutes}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      overdueGraceMinutes: Number(e.target.value) || 0,
                    })
                  }
                  className="py-2 px-3 text-mono-md font-mono bg-surface-container-lowest border border-outline-variant rounded text-on-surface tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  ICU Capacity Warning (%)
                </span>
                <input
                  type="number"
                  min={50}
                  max={100}
                  disabled={!canManageSettings}
                  value={form.icuCapacityWarningPercent}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      icuCapacityWarningPercent: Number(e.target.value) || 90,
                    })
                  }
                  className="py-2 px-3 text-mono-md font-mono bg-surface-container-lowest border border-outline-variant rounded text-on-surface tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  Supervisor Verification Required
                </span>
                <select
                  disabled={!canManageSettings}
                  value={form.verificationPolicy}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      verificationPolicy: e.target.value as 'isolation_icu' | 'all_beds',
                    })
                  }
                  className="py-2 px-3 text-body-md font-body bg-surface-container-lowest border border-outline-variant rounded text-on-surface"
                >
                  <option value="isolation_icu">All Isolation & ICU Beds</option>
                  <option value="all_beds">All Hospital Beds</option>
                </select>
              </label>
            </div>
            <label className="flex items-center justify-between gap-gutter-md p-gutter-sm rounded border border-outline-variant bg-surface-container-low cursor-pointer">
              <div>
                <span className="font-label text-label-md text-on-surface block">
                  Emergency Priority Bed Queue
                </span>
                <span className="font-body text-body-sm text-on-surface-variant">
                  Allow trauma and ED admissions to jump cleaning turnaround priority
                </span>
              </div>
              <input
                type="checkbox"
                disabled={!canManageSettings}
                checked={form.emergencyPriorityEnabled}
                onChange={(e) =>
                  setForm({ ...form, emergencyPriorityEnabled: e.target.checked })
                }
                className="w-5 h-5 rounded border-outline text-primary focus:ring-primary"
              />
            </label>
          </Card>
        )}

        {/* PANEL 3: NOTIFICATIONS */}
        {activeTab === 'alerts' && (
          <Card className="p-gutter-lg flex flex-col gap-gutter-md max-w-3xl">
            <h2 className="font-title text-title-md text-on-surface border-b border-outline-variant pb-gutter-sm">
              Alert Routing & Escalation
            </h2>
            <div className="flex flex-col gap-gutter-sm">
              <label className="flex items-center justify-between gap-gutter-md p-gutter-md rounded border border-outline-variant cursor-pointer">
                <div>
                  <span className="font-label text-label-md text-on-surface block">
                    Emergency Trauma Bed Requests
                  </span>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Immediate desktop banner and charge nurse pager alert
                  </span>
                </div>
                <input
                  type="checkbox"
                  disabled={!canManageSettings}
                  checked={form.notifyEmergencyBedRequests}
                  onChange={(e) =>
                    setForm({ ...form, notifyEmergencyBedRequests: e.target.checked })
                  }
                  className="w-5 h-5 rounded border-outline text-primary focus:ring-primary"
                />
              </label>

              <label className="flex items-center justify-between gap-gutter-md p-gutter-md rounded border border-outline-variant cursor-pointer">
                <div>
                  <span className="font-label text-label-md text-on-surface block">
                    Awaiting Verification Queue
                  </span>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Notify floor supervisor when housekeeping submits a checklist
                  </span>
                </div>
                <input
                  type="checkbox"
                  disabled={!canManageSettings}
                  checked={form.notifyAwaitingVerification}
                  onChange={(e) =>
                    setForm({ ...form, notifyAwaitingVerification: e.target.checked })
                  }
                  className="w-5 h-5 rounded border-outline text-primary focus:ring-primary"
                />
              </label>

              <label className="flex items-center justify-between gap-gutter-md p-gutter-md rounded border border-outline-variant cursor-pointer">
                <div>
                  <span className="font-label text-label-md text-on-surface block">
                    Predictive Demand Surge Digest
                  </span>
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Send 48-hour AI forecast summary at 06:00 and 18:00
                  </span>
                </div>
                <input
                  type="checkbox"
                  disabled={!canManageSettings}
                  checked={form.notifyPredictiveDigest}
                  onChange={(e) =>
                    setForm({ ...form, notifyPredictiveDigest: e.target.checked })
                  }
                  className="w-5 h-5 rounded border-outline text-primary focus:ring-primary"
                />
              </label>
            </div>
          </Card>
        )}

        {/* PANEL 4: INTEGRATIONS & SECURITY */}
        {activeTab === 'system' && (
          <div className="flex flex-col gap-gutter-lg max-w-3xl">
            <Card className="p-gutter-lg flex flex-col gap-gutter-md">
              <h2 className="font-title text-title-md text-on-surface border-b border-outline-variant pb-gutter-sm">
                EHR & Telemetry Integrations
              </h2>
              <div className="flex items-center justify-between p-gutter-sm rounded border border-outline-variant bg-surface-container-low">
                <div>
                  <p className="font-label text-label-md text-on-surface">
                    HL7 / FHIR ADT Feed (EpicCare)
                  </p>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Real-time admission/discharge event bridge (demo configuration)
                  </p>
                </div>
                <Badge variant="success">Connected</Badge>
              </div>
              <div className="flex items-center justify-between p-gutter-sm rounded border border-outline-variant bg-surface-container-low">
                <div>
                  <p className="font-label text-label-md text-on-surface">Audit Log Retention</p>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Immutable action logs for clinical compliance
                  </p>
                </div>
                <span className="font-mono text-mono-md text-on-surface tabular-nums">7 Years</span>
              </div>
            </Card>

            {/* Admin-Only Data Seeding & Destructive Security Actions */}
            <Card className="p-gutter-lg border-error flex flex-col gap-gutter-md">
              <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-sm">
                <h2 className="font-title text-title-md text-on-error-container flex items-center gap-gutter-xs">
                  <ShieldAlert className="w-5 h-5 text-error" />
                  Critical System Actions
                </h2>
                <Badge variant="error">Admin Only</Badge>
              </div>

              {!isAdmin && (
                <p className="font-body text-body-sm text-on-surface-variant">
                  Only Hospital Administrators can seed demo data or revoke staff sessions.
                </p>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md pb-gutter-md border-b border-outline-variant">
                <div>
                  <p className="font-label text-label-md text-on-surface">
                    Seed Demo Hospital Data
                  </p>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Populate Firestore with idempotent synthetic wards, beds, patients, staff, and equipment.
                  </p>
                </div>
                <Button
                  variant="secondary"
                  disabled={!isAdmin}
                  loading={seeding}
                  onClick={handleSeedDemoData}
                  className="shrink-0"
                >
                  <Database className="w-4 h-4" />
                  Seed Demo Hospital Data
                </Button>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
                <div>
                  <p className="font-label text-label-md text-on-surface">
                    Revoke All Active Staff Sessions
                  </p>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Forces immediate re-authentication across all desktop and mobile terminals.
                  </p>
                </div>
                <Button
                  variant="danger"
                  disabled={!isAdmin}
                  onClick={() => setConfirmRevokeOpen(true)}
                  className="shrink-0"
                >
                  Revoke All Active Staff Sessions
                </Button>
              </div>
            </Card>
          </div>
        )}
      </section>

      {/* Confirmation Modal */}
      <Modal
        open={confirmRevokeOpen}
        onClose={() => setConfirmRevokeOpen(false)}
        title="Confirm Session Revocation"
        subtitle="Immediate system-wide sign out"
        size="sm"
      >
        <div className="flex flex-col gap-gutter-md">
          <div className="flex items-start gap-gutter-sm p-gutter-sm rounded bg-error-container text-on-error-container">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <p className="font-body text-body-sm">
              This will revoke refresh tokens and sign out all active clinical and housekeeping
              users immediately. Continue?
            </p>
          </div>
          <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
            <Button variant="secondary" onClick={() => setConfirmRevokeOpen(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={revoking} onClick={handleRevokeSessions}>
              Revoke All
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default SettingsPage;
