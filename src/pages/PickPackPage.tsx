import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, PackageCheck, Truck, Printer, AlertCircle } from 'lucide-react';
import { useWarehouseStore } from '../store/useWarehouseStore';
import { ROLES, CLIENT_ACCOUNT_DEMO_CLIENT_ID } from '../domain/permissions';
import { exportTableToPdf } from '../utils/exports';
import { PageHeader, StatusBadge, Modal, Field, getStatusTone } from '../components/ui';

export function PickPackPage() {
  const state = useWarehouseStore();
  const perms = ROLES[state.roleId].permissions;

  const [tab, setTab] = useState<'picks' | 'packs'>('picks');
  const [pickModalTaskId, setPickModalTaskId] = useState<string | null>(null);
  const [pickQty, setPickQty] = useState(0);
  const [pickNote, setPickNote] = useState('');

  const [packOrderId, setPackOrderId] = useState<string | null>(null);
  const [cartonCount, setCartonCount] = useState(1);
  const [carrierLabel, setCarrierLabel] = useState(state.settings.dictionaries.carriers[0] ?? 'Demo Express Surface');

  const effectiveClient = state.roleId === 'client_account' ? CLIENT_ACCOUNT_DEMO_CLIENT_ID : '';

  const pickTasks = useMemo(
    () => state.pickTasks.filter((p) => (!effectiveClient || p.clientId === effectiveClient)),
    [state.pickTasks, effectiveClient]
  );

  const manifests = useMemo(
    () => state.packManifests.filter((m) => (!effectiveClient || m.clientId === effectiveClient)),
    [state.packManifests, effectiveClient]
  );

  const packableOrders = useMemo(
    () =>
      state.orders.filter(
        (o) =>
          (!effectiveClient || o.clientId === effectiveClient) &&
          (o.status === 'Picking' || o.status === 'Allocated') &&
          o.lines.some((l) => l.pickedQty > 0)
      ),
    [state.orders, effectiveClient]
  );

  const activePickTask = pickTasks.find((p) => p.id === pickModalTaskId);

  const handleConfirmPick = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePickTask) return;
    const res = state.confirmPick(activePickTask.id, pickQty, pickNote || undefined);
    if (!res.ok) {
      state.pushToast({ type: 'error', title: 'Pick blocked', description: res.error });
      return;
    }
    state.pushToast({ type: 'success', title: 'Pick updated', description: `${activePickTask.taskCode}: ${pickQty}/${activePickTask.expectedQty} picked.` });
    setPickModalTaskId(null);
    setPickNote('');
  };

  const handleCreateManifest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!packOrderId) return;
    const res = state.createPackManifest({ orderId: packOrderId, cartonCount, carrierLabel });
    if (!res.ok) {
      state.pushToast({ type: 'error', title: 'Pack failed', description: res.error });
      return;
    }
    state.pushToast({ type: 'success', title: 'Pack manifest created', description: 'Ready for simulated dispatch.' });
    setPackOrderId(null);
    setTab('packs');
  };

  const handlePrintManifest = (manifestId: string) => {
    const m = state.packManifests.find((x) => x.id === manifestId);
    if (!m) return;
    const order = state.orders.find((o) => o.id === m.orderId);
    const client = state.clients.find((c) => c.id === m.clientId);
    exportTableToPdf({
      title: `Dispatch Manifest (Simulated) — ${m.packId}`,
      subtitle: `Order: ${order?.orderNumber ?? ''} • Client: ${client?.alias ?? ''} • Carrier: ${m.carrierLabel}`,
      filename: `${m.packId}-manifest.pdf`,
      columns: ['Field', 'Value'],
      rows: [
        ['Pack ID', m.packId],
        ['Tracking Ref (Simulated)', m.trackingRef],
        ['Contents', m.contentsSummary],
        ['Carton Count', m.cartonCount],
        ['Total Weight', `${m.totalWeightKg} kg`],
        ['Recipient', `${order?.recipientAlias ?? ''} (${order?.destinationCity ?? ''})`],
        ['Status', m.status],
        ['Dispatch Date', m.dispatchDate ?? 'Pending'],
      ],
      settings: state.settings,
      metaLines: ['Note: Local demonstration manifest — no real external carrier API invoked.'],
    });
  };

  return (
    <div>
      <PageHeader
        title="Pick, Pack & Dispatch"
        description="Double-pick-protected floor picking, carton packing manifests, and clearly labelled simulated dispatch."
        actions={
          perms.canPackDispatch && packableOrders.length > 0 && (
            <button onClick={() => setPackOrderId(packableOrders[0].id)} className="btn-lime text-xs py-1.5">
              <PackageCheck className="h-3.5 w-3.5" /> Pack Order ({packableOrders.length} ready)
            </button>
          )
        }
      />

      <div className="mb-4 flex items-center gap-2 border-b border-slate-200 dark:border-slate-800">
        <button
          onClick={() => setTab('picks')}
          className={`border-b-2 px-4 py-2 text-sm font-medium transition ${
            tab === 'picks'
              ? 'border-steel-600 text-steel-700 dark:border-limeaccent-400 dark:text-limeaccent-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          Pick Queue ({pickTasks.length})
        </button>
        <button
          onClick={() => setTab('packs')}
          className={`border-b-2 px-4 py-2 text-sm font-medium transition ${
            tab === 'packs'
              ? 'border-steel-600 text-steel-700 dark:border-limeaccent-400 dark:text-limeaccent-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          Pack &amp; Dispatch Manifests ({manifests.length})
        </button>
      </div>

      {tab === 'picks' ? (
        <div className="card overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
              <tr>
                <th className="table-th">Pick Task</th>
                <th className="table-th">Order</th>
                <th className="table-th">SKU</th>
                <th className="table-th">Bin</th>
                <th className="table-th">Lot #</th>
                <th className="table-th">Picked / Exp</th>
                <th className="table-th">Status</th>
                <th className="table-th text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {pickTasks.map((pt) => {
                const order = state.orders.find((o) => o.id === pt.orderId);
                const sku = state.skus.find((s) => s.id === pt.skuId);
                const bin = state.bins.find((b) => b.id === pt.binId);
                const canPickRow = perms.canPick && ['Pending', 'In Progress', 'Exception'].includes(pt.status);
                return (
                  <tr key={pt.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="table-td font-mono font-semibold text-steel-700 dark:text-limeaccent-400">{pt.taskCode}</td>
                    <td className="table-td">
                      <Link to={`/orders/${pt.orderId}`} className="font-mono text-xs hover:underline">
                        {order?.orderNumber ?? pt.orderId}
                      </Link>
                    </td>
                    <td className="table-td text-xs">{sku?.skuCode ?? pt.skuId}</td>
                    <td className="table-td font-mono text-xs">{bin?.binCode ?? pt.binId}</td>
                    <td className="table-td font-mono text-xs">{pt.lotNumber}</td>
                    <td className="table-td text-xs font-semibold">{pt.pickedQty} / {pt.expectedQty}</td>
                    <td className="table-td"><StatusBadge label={pt.status} tone={getStatusTone(pt.status)} /></td>
                    <td className="table-td text-right">
                      {canPickRow ? (
                        <button
                          onClick={() => {
                            setPickModalTaskId(pt.id);
                            setPickQty(pt.expectedQty);
                            setPickNote(pt.exceptionNote ?? '');
                          }}
                          className="btn-primary py-1 px-2.5 text-xs"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" /> Confirm Pick
                        </button>
                      ) : (
                        <span className="text-[11px] text-slate-400">Locked</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
            <AlertCircle className="h-4 w-4 shrink-0" />
            Dispatch actions and tracking numbers are <strong>local frontend simulations</strong> only. No external carrier bookings are made.
          </div>
          <div className="card overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
                <tr>
                  <th className="table-th">Pack ID</th>
                  <th className="table-th">Order</th>
                  <th className="table-th">Contents</th>
                  <th className="table-th">Carrier (Demo)</th>
                  <th className="table-th">Tracking Ref</th>
                  <th className="table-th">Status</th>
                  <th className="table-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {manifests.map((m) => {
                  const order = state.orders.find((o) => o.id === m.orderId);
                  const canDispatch = perms.canPackDispatch && m.status !== 'Dispatched (Simulated)';
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="table-td font-mono font-semibold text-steel-700 dark:text-limeaccent-400">{m.packId}</td>
                      <td className="table-td font-mono text-xs">{order?.orderNumber ?? m.orderId}</td>
                      <td className="table-td text-xs max-w-[260px] truncate">{m.contentsSummary}</td>
                      <td className="table-td text-xs">{m.carrierLabel}</td>
                      <td className="table-td font-mono text-xs">{m.trackingRef}</td>
                      <td className="table-td"><StatusBadge label={m.status} tone={getStatusTone(m.status)} /></td>
                      <td className="table-td text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button onClick={() => handlePrintManifest(m.id)} className="btn-secondary py-1 px-2 text-xs">
                            <Printer className="h-3.5 w-3.5" /> PDF
                          </button>
                          {canDispatch && (
                            <button
                              onClick={() => {
                                const res = state.dispatchManifest(m.id);
                                if (!res.ok) state.pushToast({ type: 'error', title: 'Dispatch failed', description: res.error });
                                else state.pushToast({ type: 'success', title: 'Dispatched (Simulated)', description: `${m.packId} marked dispatched.` });
                              }}
                              className="btn-lime py-1 px-2.5 text-xs"
                            >
                              <Truck className="h-3.5 w-3.5" /> Dispatch (Sim)
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Confirm Pick Modal */}
      <Modal
        open={Boolean(activePickTask)}
        onClose={() => setPickModalTaskId(null)}
        title={`Confirm Pick — ${activePickTask?.taskCode ?? ''}`}
        subtitle="Double-picking is prevented once completed."
        size="sm"
      >
        {activePickTask && (
          <form onSubmit={handleConfirmPick} className="space-y-3">
            <div className="rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800">
              Expected Qty: <strong>{activePickTask.expectedQty}</strong> • Already Picked: <strong>{activePickTask.pickedQty}</strong>
            </div>
            <Field label="Picked Amount" required>
              <input
                type="number"
                min="0"
                max={activePickTask.expectedQty}
                value={pickQty}
                onChange={(e) => setPickQty(Number(e.target.value))}
                className="input-field"
                required
              />
            </Field>
            <Field label="Exception Note (optional)">
              <input
                value={pickNote}
                onChange={(e) => setPickNote(e.target.value)}
                placeholder="e.g. Short pick / damaged label"
                className="input-field"
              />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPickModalTaskId(null)} className="btn-secondary">Cancel</button>
              <button type="submit" className="btn-primary">Confirm Pick</button>
            </div>
          </form>
        )}
      </Modal>

      {/* Pack Order Modal */}
      <Modal
        open={Boolean(packOrderId)}
        onClose={() => setPackOrderId(null)}
        title="Create Pack Manifest"
        subtitle="Package picked order lines with simulated carrier label."
        size="sm"
      >
        <form onSubmit={handleCreateManifest} className="space-y-3">
          <Field label="Order" required>
            <select value={packOrderId ?? ''} onChange={(e) => setPackOrderId(e.target.value)} className="input-field">
              {packableOrders.map((o) => (
                <option key={o.id} value={o.id}>{o.orderNumber} — {o.recipientAlias}</option>
              ))}
            </select>
          </Field>
          <Field label="Carton Count" required>
            <input type="number" min="1" value={cartonCount} onChange={(e) => setCartonCount(Number(e.target.value))} className="input-field" required />
          </Field>
          <Field label="Carrier Label (Simulated)" required>
            <select value={carrierLabel} onChange={(e) => setCarrierLabel(e.target.value)} className="input-field">
              {state.settings.dictionaries.carriers.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setPackOrderId(null)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-lime">Create Manifest</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
