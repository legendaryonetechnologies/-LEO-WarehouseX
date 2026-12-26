import React, { useMemo, useState } from 'react';
import { Plus, CheckCircle2, XCircle, ShieldAlert } from 'lucide-react';
import { useWarehouseStore } from '../store/useWarehouseStore';
import { ROLES, CLIENT_ACCOUNT_DEMO_CLIENT_ID } from '../domain/permissions';
import { formatInr, todayIso } from '../domain/format';
import type { ExceptionStatus, ExceptionType } from '../domain/types';
import { PageHeader, StatusBadge, Modal, Field, getStatusTone } from '../components/ui';

export function CycleCountsPage() {
  const state = useWarehouseStore();
  const perms = ROLES[state.roleId].permissions;

  const [tab, setTab] = useState<'counts' | 'exceptions'>('counts');
  const [countModalOpen, setCountModalOpen] = useState(false);
  const [excModalOpen, setExcModalOpen] = useState(false);

  const [countForm, setCountForm] = useState({
    warehouseId: state.warehouses[0]?.id ?? '',
    binId: state.bins[4]?.id ?? state.bins[0]?.id ?? '',
    skuId: state.skus[0]?.id ?? '',
    lotNumber: '',
    countedQty: 0,
    reason: state.settings.dictionaries.exceptionReasons[0] ?? 'Physical shortage during count',
    scheduledDate: todayIso(),
  });

  const [excForm, setExcForm] = useState({
    type: 'Damaged' as ExceptionType,
    clientId: state.clients[0]?.id ?? '',
    skuId: '',
    binId: '',
    quantity: 1,
    estimatedValueInr: 1000,
    slaDueDate: todayIso(),
    description: '',
    owner: ROLES[state.roleId].demoUserName,
  });

  const effectiveClient = state.roleId === 'client_account' ? CLIENT_ACCOUNT_DEMO_CLIENT_ID : '';

  const counts = useMemo(
    () => state.cycleCounts.filter((c) => !effectiveClient || c.clientId === effectiveClient),
    [state.cycleCounts, effectiveClient]
  );

  const exceptions = useMemo(
    () => state.exceptions.filter((e) => !effectiveClient || e.clientId === effectiveClient),
    [state.exceptions, effectiveClient]
  );

  const handleCreateCount = (e: React.FormEvent) => {
    e.preventDefault();
    const res = state.createCycleCount(countForm);
    if (!res.ok) {
      state.pushToast({ type: 'error', title: 'Could not log count', description: res.error });
      return;
    }
    state.pushToast({ type: 'success', title: 'Cycle count submitted', description: 'Awaiting manager approval before stock adjustment.' });
    setCountModalOpen(false);
  };

  const handleCreateExc = (e: React.FormEvent) => {
    e.preventDefault();
    const res = state.createException({
      ...excForm,
      skuId: excForm.skuId || undefined,
      binId: excForm.binId || undefined,
      status: 'Open',
    });
    if (!res.ok) {
      state.pushToast({ type: 'error', title: 'Error', description: res.error });
      return;
    }
    state.pushToast({ type: 'success', title: 'Exception logged', description: 'Added to SLA tracking queue.' });
    setExcModalOpen(false);
  };

  return (
    <div>
      <PageHeader
        title="Cycle Counts & Exceptions"
        description="Approve count discrepancies before stock changes post to inventory. Track lost, damaged, and returned claims with SLA dates."
        actions={
          <>
            {perms.canManageExceptions && (
              <button onClick={() => setExcModalOpen(true)} className="btn-secondary text-xs py-1.5">
                <ShieldAlert className="h-3.5 w-3.5" /> Log Exception
              </button>
            )}
            {perms.canCreateCycleCount && (
              <button onClick={() => setCountModalOpen(true)} className="btn-primary text-xs py-1.5">
                <Plus className="h-3.5 w-3.5" /> New Cycle Count
              </button>
            )}
          </>
        }
      />

      <div className="mb-4 flex items-center gap-2 border-b border-slate-200 dark:border-slate-800">
        <button
          onClick={() => setTab('counts')}
          className={`border-b-2 px-4 py-2 text-sm font-medium transition ${
            tab === 'counts'
              ? 'border-steel-600 text-steel-700 dark:border-limeaccent-400 dark:text-limeaccent-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          Cycle Counts ({counts.length})
        </button>
        <button
          onClick={() => setTab('exceptions')}
          className={`border-b-2 px-4 py-2 text-sm font-medium transition ${
            tab === 'exceptions'
              ? 'border-steel-600 text-steel-700 dark:border-limeaccent-400 dark:text-limeaccent-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          Exceptions &amp; Claims ({exceptions.length})
        </button>
      </div>

      {tab === 'counts' ? (
        <div className="card overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
              <tr>
                <th className="table-th">Count ID</th>
                <th className="table-th">Bin</th>
                <th className="table-th">SKU</th>
                <th className="table-th">Sys Qty</th>
                <th className="table-th">Counted</th>
                <th className="table-th">Variance</th>
                <th className="table-th">Reason</th>
                <th className="table-th">Status</th>
                <th className="table-th text-right">Review</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {counts.map((c) => {
                const bin = state.bins.find((b) => b.id === c.binId);
                const sku = state.skus.find((s) => s.id === c.skuId);
                const canReview = perms.canApproveCycleCount && c.status === 'Pending Review';
                return (
                  <tr key={c.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="table-td font-mono font-semibold text-steel-700 dark:text-limeaccent-400">{c.countNumber}</td>
                    <td className="table-td font-mono text-xs">{bin?.binCode ?? c.binId}</td>
                    <td className="table-td text-xs">{sku?.skuCode ?? c.skuId}</td>
                    <td className="table-td text-xs">{c.systemQty}</td>
                    <td className="table-td text-xs font-semibold">{c.countedQty}</td>
                    <td className={`table-td text-xs font-bold ${c.variance === 0 ? 'text-slate-500' : c.variance > 0 ? 'text-limeaccent-600' : 'text-rose-600'}`}>
                      {c.variance > 0 ? `+${c.variance}` : c.variance}
                    </td>
                    <td className="table-td text-xs max-w-[180px] truncate">{c.reason}</td>
                    <td className="table-td"><StatusBadge label={c.status} tone={getStatusTone(c.status)} /></td>
                    <td className="table-td text-right">
                      {canReview ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => {
                              const res = state.reviewCycleCount(c.id, 'Approved', 'Approved via review queue');
                              if (!res.ok) state.pushToast({ type: 'error', title: 'Error', description: res.error });
                              else state.pushToast({ type: 'success', title: 'Count approved', description: c.variance !== 0 ? `Inventory adjusted by ${c.variance > 0 ? '+' : ''}${c.variance}.` : 'No variance adjustment needed.' });
                            }}
                            className="btn-lime py-1 px-2 text-xs"
                          >
                            <CheckCircle2 className="h-3 w-3" /> Approve
                          </button>
                          <button
                            onClick={() => {
                              state.reviewCycleCount(c.id, 'Rejected', 'Rejected — recount requested');
                              state.pushToast({ type: 'warning', title: 'Count rejected', description: 'No stock change applied.' });
                            }}
                            className="btn-secondary py-1 px-2 text-xs"
                          >
                            <XCircle className="h-3 w-3" /> Reject
                          </button>
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          {c.adjustmentApplied ? 'Adjusted' : c.status === 'Pending Review' ? 'Manager only' : '—'}
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
              <tr>
                <th className="table-th">Ref</th>
                <th className="table-th">Type</th>
                <th className="table-th">Client</th>
                <th className="table-th">Qty</th>
                <th className="table-th">Est. Value</th>
                <th className="table-th">SLA Due</th>
                <th className="table-th">Status</th>
                <th className="table-th">Description</th>
                <th className="table-th text-right">Update</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {exceptions.map((ex) => {
                const client = state.clients.find((c) => c.id === ex.clientId);
                return (
                  <tr key={ex.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="table-td font-mono font-semibold text-steel-700 dark:text-limeaccent-400">{ex.refId}</td>
                    <td className="table-td"><StatusBadge label={ex.type} tone={getStatusTone(ex.type)} /></td>
                    <td className="table-td text-xs font-medium">{client?.alias ?? '—'}</td>
                    <td className="table-td text-xs font-semibold">{ex.quantity}</td>
                    <td className="table-td text-xs">{formatInr(ex.estimatedValueInr)}</td>
                    <td className="table-td text-xs">{ex.slaDueDate}</td>
                    <td className="table-td"><StatusBadge label={ex.status} tone={getStatusTone(ex.status)} /></td>
                    <td className="table-td text-xs max-w-[220px] truncate">{ex.description}</td>
                    <td className="table-td text-right">
                      {perms.canManageExceptions ? (
                        <select
                          value={ex.status}
                          onChange={(e) => {
                            state.updateExceptionStatus(ex.id, e.target.value as ExceptionStatus);
                            state.pushToast({ type: 'info', title: `${ex.refId} updated`, description: `Status set to ${e.target.value}.` });
                          }}
                          className="input-field w-auto py-1 text-xs"
                        >
                          {['Open', 'Investigating', 'Claimed', 'Resolved', 'Closed'].map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-[11px] text-slate-400">Read-only</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* New Cycle Count Modal */}
      <Modal open={countModalOpen} onClose={() => setCountModalOpen(false)} title="Submit Cycle Count" subtitle="Variances require Warehouse Manager approval before inventory changes.">
        <form onSubmit={handleCreateCount} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Warehouse" required>
              <select value={countForm.warehouseId} onChange={(e) => setCountForm({ ...countForm, warehouseId: e.target.value })} className="input-field">
                {state.warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} — {w.name}</option>)}
              </select>
            </Field>
            <Field label="Bin Location" required>
              <select value={countForm.binId} onChange={(e) => setCountForm({ ...countForm, binId: e.target.value })} className="input-field">
                {state.bins.filter((b) => b.warehouseId === countForm.warehouseId).map((b) => (
                  <option key={b.id} value={b.id}>{b.binCode}</option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="SKU" required>
              <select value={countForm.skuId} onChange={(e) => setCountForm({ ...countForm, skuId: e.target.value })} className="input-field">
                {state.skus.filter((s) => !s.archived).map((s) => (
                  <option key={s.id} value={s.id}>{s.skuCode} — {s.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Counted Qty" required>
              <input type="number" min="0" value={countForm.countedQty} onChange={(e) => setCountForm({ ...countForm, countedQty: Number(e.target.value) })} className="input-field" required />
            </Field>
          </div>
          <Field label="Reason">
            <select value={countForm.reason} onChange={(e) => setCountForm({ ...countForm, reason: e.target.value })} className="input-field">
              {state.settings.dictionaries.exceptionReasons.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCountModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Submit Count</button>
          </div>
        </form>
      </Modal>

      {/* New Exception Modal */}
      <Modal open={excModalOpen} onClose={() => setExcModalOpen(false)} title="Log Exception / Claim">
        <form onSubmit={handleCreateExc} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Exception Type" required>
              <select value={excForm.type} onChange={(e) => setExcForm({ ...excForm, type: e.target.value as ExceptionType })} className="input-field">
                {['Damaged', 'Lost', 'Returned', 'Shortage', 'Mis-pick', 'Over-capacity'].map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </Field>
            <Field label="Client" required>
              <select value={excForm.clientId} onChange={(e) => setExcForm({ ...excForm, clientId: e.target.value })} className="input-field">
                {state.clients.map((c) => <option key={c.id} value={c.id}>{c.alias}</option>)}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Quantity" required>
              <input type="number" min="1" value={excForm.quantity} onChange={(e) => setExcForm({ ...excForm, quantity: Number(e.target.value) })} className="input-field" required />
            </Field>
            <Field label="Est. Value (INR)">
              <input type="number" min="0" value={excForm.estimatedValueInr} onChange={(e) => setExcForm({ ...excForm, estimatedValueInr: Number(e.target.value) })} className="input-field" />
            </Field>
            <Field label="SLA Due Date" required>
              <input type="date" value={excForm.slaDueDate} onChange={(e) => setExcForm({ ...excForm, slaDueDate: e.target.value })} className="input-field" required />
            </Field>
          </div>
          <Field label="Description" required>
            <textarea value={excForm.description} onChange={(e) => setExcForm({ ...excForm, description: e.target.value })} rows={3} className="input-field" required />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setExcModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-danger">Log Exception</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
