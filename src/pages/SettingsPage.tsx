import React, { useRef, useState } from 'react';
import { Save, Download, Upload, RotateCcw, ShieldCheck } from 'lucide-react';
import { useWarehouseStore } from '../store/useWarehouseStore';
import { ROLES, ROLE_LIST } from '../domain/permissions';
import { validateStateSnapshot } from '../data/storage';
import { exportToJson } from '../utils/exports';
import { PageHeader, Field, ConfirmDialog, StatusBadge } from '../components/ui';

export function SettingsPage() {
  const state = useWarehouseStore();
  const perms = ROLES[state.roleId].permissions;
  const fileRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<'profile' | 'rules' | 'roles' | 'data'>('profile');
  const [profile, setProfile] = useState({ ...state.settings });
  const [resetOpen, setResetOpen] = useState(false);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    state.updateSettings(profile);
    state.pushToast({ type: 'success', title: 'Settings saved', description: 'Business profile and rules persisted locally.' });
  };

  const handleExportBackup = () => {
    const snapshot = {
      schemaVersion: 1 as const,
      seededAt: state.seededAt,
      clients: state.clients,
      skus: state.skus,
      warehouses: state.warehouses,
      bins: state.bins,
      inventoryLots: state.inventoryLots,
      receipts: state.receipts,
      orders: state.orders,
      pickTasks: state.pickTasks,
      packManifests: state.packManifests,
      cycleCounts: state.cycleCounts,
      exceptions: state.exceptions,
      ledger: state.ledger,
      activities: state.activities,
      settings: state.settings,
    };
    exportToJson(`leo-warehousex-backup-${new Date().toISOString().slice(0, 10)}.json`, snapshot);
    state.pushToast({ type: 'success', title: 'JSON backup exported', description: 'All local records saved to file.' });
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const check = validateStateSnapshot(parsed);
        if (!check.ok || !check.state) {
          state.pushToast({
            type: 'error',
            title: 'Invalid backup file (no data overwritten)',
            description: check.errors[0] ?? 'Schema validation failed.',
          });
          return;
        }
        state.restoreSnapshot(check.state);
        state.pushToast({ type: 'success', title: 'Backup restored', description: 'Validated snapshot loaded into local storage.' });
      } catch {
        state.pushToast({ type: 'error', title: 'Import failed', description: 'File is not valid JSON.' });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div>
      <PageHeader
        title="Settings & Data Management"
        description="Configure business profile, numbering prefixes, capacity rules, simulated role permissions, and JSON backups."
      />

      <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800">
        {[
          { id: 'profile', label: 'Business Profile' },
          { id: 'rules', label: 'Operational Rules' },
          { id: 'roles', label: 'Roles & Permissions' },
          { id: 'data', label: 'Backup & Reset' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as typeof tab)}
            className={`border-b-2 px-4 py-2 text-sm font-medium transition ${
              tab === t.id
                ? 'border-steel-600 text-steel-700 dark:border-limeaccent-400 dark:text-limeaccent-400'
                : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'profile' && (
        <form onSubmit={handleSaveProfile} className="card max-w-3xl p-5 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Company Display Name">
              <input value={profile.companyName} onChange={(e) => setProfile({ ...profile, companyName: e.target.value })} className="input-field" disabled={!perms.canManageSettings} />
            </Field>
            <Field label="Legal Entity (Demo)">
              <input value={profile.legalName} onChange={(e) => setProfile({ ...profile, legalName: e.target.value })} className="input-field" disabled={!perms.canManageSettings} />
            </Field>
          </div>
          <Field label="Address">
            <input value={profile.address} onChange={(e) => setProfile({ ...profile, address: e.target.value })} className="input-field" disabled={!perms.canManageSettings} />
          </Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="City">
              <input value={profile.city} onChange={(e) => setProfile({ ...profile, city: e.target.value })} className="input-field" disabled={!perms.canManageSettings} />
            </Field>
            <Field label="State">
              <input value={profile.state} onChange={(e) => setProfile({ ...profile, state: e.target.value })} className="input-field" disabled={!perms.canManageSettings} />
            </Field>
            <Field label="Pincode">
              <input value={profile.pincode} onChange={(e) => setProfile({ ...profile, pincode: e.target.value })} className="input-field" disabled={!perms.canManageSettings} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Phone (Demo)">
              <input value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} className="input-field" disabled={!perms.canManageSettings} />
            </Field>
            <Field label="Email (Demo)">
              <input value={profile.email} onChange={(e) => setProfile({ ...profile, email: e.target.value })} className="input-field" disabled={!perms.canManageSettings} />
            </Field>
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={!perms.canManageSettings} className="btn-primary">
              <Save className="h-4 w-4" /> Save Profile
            </button>
          </div>
        </form>
      )}

      {tab === 'rules' && (
        <form onSubmit={handleSaveProfile} className="card max-w-3xl p-5 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Stock Accuracy Target (%)">
              <input
                type="number"
                step="0.1"
                value={profile.rules.defaultStockAccuracyTargetPct}
                onChange={(e) => setProfile({ ...profile, rules: { ...profile.rules, defaultStockAccuracyTargetPct: Number(e.target.value) } })}
                className="input-field"
                disabled={!perms.canManageSettings}
              />
            </Field>
            <Field label="Exception SLA Target (hours)">
              <input
                type="number"
                value={profile.rules.defaultSlaHoursException}
                onChange={(e) => setProfile({ ...profile, rules: { ...profile.rules, defaultSlaHoursException: Number(e.target.value) } })}
                className="input-field"
                disabled={!perms.canManageSettings}
              />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={profile.rules.blockOverCapacityPutaway}
              onChange={(e) => setProfile({ ...profile, rules: { ...profile.rules, blockOverCapacityPutaway: e.target.checked } })}
              disabled={!perms.canManageSettings}
              className="rounded border-slate-300 text-steel-600"
            />
            Block putaway when projected occupancy exceeds bin capacity
          </label>
          <div className="flex justify-end">
            <button type="submit" disabled={!perms.canManageSettings} className="btn-primary">
              <Save className="h-4 w-4" /> Save Rules
            </button>
          </div>
        </form>
      )}

      {tab === 'roles' && (
        <div className="card overflow-x-auto">
          <div className="border-b border-slate-200 px-4 py-3 text-xs text-slate-500 dark:border-slate-800 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-steel-600" />
            Simulated frontend role-permission matrix (not production authentication).
          </div>
          <table className="w-full text-left border-collapse text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
              <tr>
                <th className="table-th">Role</th>
                <th className="table-th">Master</th>
                <th className="table-th">Layout</th>
                <th className="table-th">Receive</th>
                <th className="table-th">Orders</th>
                <th className="table-th">Pick</th>
                <th className="table-th">Pack/Disp</th>
                <th className="table-th">Approve CC</th>
                <th className="table-th">Settings</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {ROLE_LIST.map((r) => (
                <tr key={r.id} className={r.id === state.roleId ? 'bg-steel-50/50 dark:bg-steel-900/30' : ''}>
                  <td className="table-td font-semibold">
                    {r.label}{' '}
                    {r.id === state.roleId && <StatusBadge label="Active" tone="lime" />}
                  </td>
                  <td className="table-td">{r.permissions.canManageMaster ? '✓' : '—'}</td>
                  <td className="table-td">{r.permissions.canManageLayout ? '✓' : '—'}</td>
                  <td className="table-td">{r.permissions.canReceivePutaway ? '✓' : '—'}</td>
                  <td className="table-td">{r.permissions.canApproveOrders ? '✓' : '—'}</td>
                  <td className="table-td">{r.permissions.canPick ? '✓' : '—'}</td>
                  <td className="table-td">{r.permissions.canPackDispatch ? '✓' : '—'}</td>
                  <td className="table-td">{r.permissions.canApproveCycleCount ? '✓' : '—'}</td>
                  <td className="table-td">{r.permissions.canManageSettings ? '✓' : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'data' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 max-w-4xl">
          <div className="card p-5 space-y-3">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Export / Restore JSON Backup</h3>
            <p className="text-xs text-slate-500">
              All operational records persist in browser <code>localStorage</code>. Restoring validates schema &amp; foreign-key links before overwriting existing data.
            </p>
            <div className="flex flex-wrap gap-2">
              <button onClick={handleExportBackup} className="btn-primary text-xs">
                <Download className="h-3.5 w-3.5" /> Export Backup JSON
              </button>
              <button onClick={() => fileRef.current?.click()} className="btn-secondary text-xs">
                <Upload className="h-3.5 w-3.5" /> Restore JSON
              </button>
              <input ref={fileRef} type="file" accept="application/json" className="hidden" onChange={handleImportFile} />
            </div>
          </div>

          <div className="card border-rose-200 p-5 space-y-3 dark:border-rose-900">
            <h3 className="text-sm font-semibold text-rose-700 dark:text-rose-400">Reset Demo Data</h3>
            <p className="text-xs text-slate-500">
              Clears all local changes and restores the default synthetic Tamil Nadu fulfilment dataset.
            </p>
            <button onClick={() => setResetOpen(true)} className="btn-danger text-xs">
              <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
            </button>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={resetOpen}
        title="Reset all demo data?"
        message="This will permanently erase any records you created in this browser and restore the initial seed dataset."
        confirmLabel="Yes, Reset Data"
        danger
        onCancel={() => setResetOpen(false)}
        onConfirm={() => {
          state.resetDemoData();
          setResetOpen(false);
        }}
      />
    </div>
  );
}
