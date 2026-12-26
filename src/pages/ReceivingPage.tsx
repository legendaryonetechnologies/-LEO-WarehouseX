import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Plus,
  Search,
  ArrowLeft,
  PackagePlus,
  CheckCircle2,
  Printer,
  XCircle,
  ArrowRight,
} from 'lucide-react';
import { useWarehouseStore } from '../store/useWarehouseStore';
import { ROLES, CLIENT_ACCOUNT_DEMO_CLIENT_ID } from '../domain/permissions';
import { todayIso } from '../domain/format';
import type { ReceiptCondition } from '../domain/types';
import { exportTableToPdf } from '../utils/exports';
import { PageHeader, StatusBadge, Modal, Field, EmptyState, getStatusTone } from '../components/ui';

export function ReceivingPage() {
  const { id } = useParams();
  if (id) return <ReceiptDetailView receiptId={id} />;
  return <ReceivingListView />;
}

function ReceivingListView() {
  const navigate = useNavigate();
  const state = useWarehouseStore();
  const perms = ROLES[state.roleId].permissions;

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    inboundReference: `ASN-${Math.floor(1000 + Math.random() * 8999)}`,
    warehouseId: state.warehouses[0]?.id ?? '',
    clientId: state.clients[0]?.id ?? '',
    supplierAlias: '',
    stagingBinId: state.bins.find((b) => b.isStagingBin)?.id ?? state.bins[0]?.id ?? '',
    expectedDate: todayIso(),
    notes: '',
    skuId: '',
    expectedQty: 50,
    lotNumber: `LOT-${todayIso().replace(/-/g, '')}`,
    condition: 'Good' as ReceiptCondition,
  });

  const clientSkus = useMemo(
    () => state.skus.filter((s) => s.clientId === form.clientId && !s.archived),
    [state.skus, form.clientId]
  );

  const stagingBins = useMemo(
    () => state.bins.filter((b) => b.warehouseId === form.warehouseId && b.isStagingBin),
    [state.bins, form.warehouseId]
  );

  const effectiveClient = state.roleId === 'client_account' ? CLIENT_ACCOUNT_DEMO_CLIENT_ID : '';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.receipts.filter((r) => {
      if (effectiveClient && r.clientId !== effectiveClient) return false;
      if (statusFilter && r.status !== statusFilter) return false;
      if (q) {
        return (
          r.refId.toLowerCase().includes(q) ||
          r.inboundReference.toLowerCase().includes(q) ||
          r.supplierAlias.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [state.receipts, search, statusFilter, effectiveClient]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenSku = form.skuId || clientSkus[0]?.id;
    if (!chosenSku) {
      setError('Selected client has no active SKUs.');
      return;
    }
    const chosenStaging = stagingBins.some((b) => b.id === form.stagingBinId)
      ? form.stagingBinId
      : stagingBins[0]?.id ?? state.bins[0]?.id;
    const res = state.createReceipt({
      inboundReference: form.inboundReference,
      warehouseId: form.warehouseId,
      clientId: form.clientId,
      supplierAlias: form.supplierAlias,
      stagingBinId: chosenStaging,
      expectedDate: form.expectedDate,
      notes: form.notes,
      lines: [
        {
          skuId: chosenSku,
          expectedQty: form.expectedQty,
          lotNumber: form.lotNumber,
          condition: form.condition,
        },
      ],
    });
    if (!res.ok) {
      setError(res.error ?? 'Failed to create receipt.');
      return;
    }
    state.pushToast({ type: 'success', title: 'Inbound receipt scheduled', description: `${form.inboundReference} created.` });
    setModalOpen(false);
    setError('');
    if (res.id) navigate(`/receiving/${res.id}`);
  };

  return (
    <div>
      <PageHeader
        title="Receiving & Putaway"
        description="Receive partial quantities, quarantine damaged goods, stage stock, and execute putaway to storage bins."
        actions={
          perms.canReceivePutaway && (
            <button onClick={() => setModalOpen(true)} className="btn-lime text-xs py-1.5">
              <Plus className="h-3.5 w-3.5" /> New Inbound Receipt
            </button>
          )
        }
      />

      <div className="card">
        <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-200 p-3.5 dark:border-slate-800">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search GRN, ASN reference, or supplier…"
              className="input-field pl-8 py-1.5 text-xs"
            />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field w-auto py-1.5 text-xs">
            <option value="">All Statuses</option>
            {['Expected', 'Receiving', 'Staged', 'Quarantined', 'Putaway Complete', 'Rejected'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState icon={PackagePlus} title="No inbound receipts found" description="Create an inbound receipt to begin dock receiving." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
                <tr>
                  <th className="table-th">Ref ID</th>
                  <th className="table-th">Inbound Ref</th>
                  <th className="table-th">Client</th>
                  <th className="table-th">SKU(s)</th>
                  <th className="table-th">Exp / Rec Qty</th>
                  <th className="table-th">Condition</th>
                  <th className="table-th">Status</th>
                  <th className="table-th">Expected</th>
                  <th className="table-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((r) => {
                  const client = state.clients.find((c) => c.id === r.clientId);
                  const totalExp = r.lines.reduce((s, l) => s + l.expectedQty, 0);
                  const totalRec = r.lines.reduce((s, l) => s + l.receivedQty, 0);
                  const firstSku = state.skus.find((s) => s.id === r.lines[0]?.skuId);
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="table-td font-mono text-xs font-semibold text-steel-700 dark:text-limeaccent-400">
                        <Link to={`/receiving/${r.id}`} className="hover:underline">{r.refId}</Link>
                      </td>
                      <td className="table-td font-mono text-xs">{r.inboundReference}</td>
                      <td className="table-td font-medium">{client?.alias ?? '—'}</td>
                      <td className="table-td text-xs">{firstSku?.skuCode ?? '—'}{r.lines.length > 1 ? ` +${r.lines.length - 1}` : ''}</td>
                      <td className="table-td text-xs">
                        <span className="font-semibold">{totalRec}</span> / {totalExp}
                      </td>
                      <td className="table-td text-xs">{r.lines[0]?.condition ?? '—'}</td>
                      <td className="table-td"><StatusBadge label={r.status} tone={getStatusTone(r.status)} /></td>
                      <td className="table-td text-xs">{r.expectedDate}</td>
                      <td className="table-td text-right">
                        <Link to={`/receiving/${r.id}`} className="inline-flex items-center gap-1 text-xs font-medium text-steel-600 hover:underline dark:text-limeaccent-400">
                          Process <ArrowRight className="h-3 w-3" />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Schedule Inbound Receipt">
        <form onSubmit={handleCreate} className="space-y-3">
          {error && <div className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">{error}</div>}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Inbound Reference (ASN)" required>
              <input value={form.inboundReference} onChange={(e) => setForm({ ...form, inboundReference: e.target.value })} className="input-field font-mono" required />
            </Field>
            <Field label="Expected Date" required>
              <input type="date" value={form.expectedDate} onChange={(e) => setForm({ ...form, expectedDate: e.target.value })} className="input-field" required />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Warehouse" required>
              <select value={form.warehouseId} onChange={(e) => setForm({ ...form, warehouseId: e.target.value })} className="input-field">
                {state.warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} — {w.name}</option>)}
              </select>
            </Field>
            <Field label="Client" required>
              <select value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value, skuId: '' })} className="input-field">
                {state.clients.map((c) => <option key={c.id} value={c.id}>{c.alias}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Supplier Alias" required>
            <input value={form.supplierAlias} onChange={(e) => setForm({ ...form, supplierAlias: e.target.value })} placeholder="e.g. Hosur Acoustics Ltd" className="input-field" required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="SKU (Client-scoped)" required>
              <select value={form.skuId || clientSkus[0]?.id || ''} onChange={(e) => setForm({ ...form, skuId: e.target.value })} className="input-field">
                {clientSkus.map((s) => <option key={s.id} value={s.id}>{s.skuCode} — {s.name}</option>)}
              </select>
            </Field>
            <Field label="Staging Bin" required>
              <select value={form.stagingBinId} onChange={(e) => setForm({ ...form, stagingBinId: e.target.value })} className="input-field">
                {(stagingBins.length > 0 ? stagingBins : state.bins).map((b) => (
                  <option key={b.id} value={b.id}>{b.binCode}</option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Expected Qty" required>
              <input type="number" min="1" value={form.expectedQty} onChange={(e) => setForm({ ...form, expectedQty: Number(e.target.value) })} className="input-field" required />
            </Field>
            <Field label="Lot Number" required>
              <input value={form.lotNumber} onChange={(e) => setForm({ ...form, lotNumber: e.target.value })} className="input-field font-mono" required />
            </Field>
            <Field label="Condition">
              <select value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value as ReceiptCondition })} className="input-field">
                {['Good', 'Partial', 'Damaged', 'Quarantine'].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-lime">Create Receipt</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function ReceiptDetailView({ receiptId }: { receiptId: string }) {
  const state = useWarehouseStore();
  const perms = ROLES[state.roleId].permissions;
  const receipt = state.receipts.find((r) => r.id === receiptId);

  const [receiveInputs, setReceiveInputs] = useState<Record<string, { rec: number; acc: number; qua: number; cond: ReceiptCondition }>>({});
  const [targetBins, setTargetBins] = useState<Record<string, string>>({});

  if (!receipt) {
    return (
      <div className="card p-8 text-center">
        <p className="text-sm text-slate-500">Receipt not found.</p>
        <Link to="/receiving" className="btn-secondary mt-4 inline-flex">Back to Receiving</Link>
      </div>
    );
  }

  const client = state.clients.find((c) => c.id === receipt.clientId);
  const wh = state.warehouses.find((w) => w.id === receipt.warehouseId);
  const stagingBin = state.bins.find((b) => b.id === receipt.stagingBinId);
  const storageBins = state.bins.filter(
    (b) => b.warehouseId === receipt.warehouseId && !b.isStagingBin && !b.isQuarantineBin && b.status !== 'Maintenance'
  );

  const handlePrintGrn = () => {
    exportTableToPdf({
      title: `Goods Received Note (GRN) — ${receipt.refId}`,
      subtitle: `Inbound Ref: ${receipt.inboundReference} • Client: ${client?.alias ?? ''} • Warehouse: ${wh?.name ?? ''}`,
      filename: `${receipt.refId}-GRN.pdf`,
      columns: ['SKU', 'Lot #', 'Expected', 'Received', 'Accepted', 'Quarantined', 'Condition'],
      rows: receipt.lines.map((l) => {
        const sku = state.skus.find((s) => s.id === l.skuId);
        return [sku?.skuCode ?? l.skuId, l.lotNumber, l.expectedQty, l.receivedQty, l.acceptedQty, l.quarantinedQty, l.condition];
      }),
      settings: state.settings,
      metaLines: [`Supplier: ${receipt.supplierAlias} • Staging Bin: ${stagingBin?.binCode ?? ''} • Status: ${receipt.status}`],
    });
  };

  return (
    <div>
      <Link to="/receiving" className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-steel-600 hover:underline dark:text-steel-300">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Receiving &amp; Putaway
      </Link>
      <PageHeader
        title={`${receipt.refId} — ${receipt.inboundReference}`}
        description={`${client?.alias ?? ''} • Supplier: ${receipt.supplierAlias} • Staging: ${stagingBin?.binCode ?? ''}`}
        actions={
          <>
            <StatusBadge label={receipt.status} tone={getStatusTone(receipt.status)} />
            <button onClick={handlePrintGrn} className="btn-secondary text-xs py-1.5">
              <Printer className="h-3.5 w-3.5" /> Print GRN (PDF)
            </button>
            {perms.canReceivePutaway && !['Putaway Complete', 'Rejected'].includes(receipt.status) && (
              <button
                onClick={() => {
                  const res = state.rejectReceipt(receipt.id, 'Rejected at receiving dock review');
                  if (res.ok) state.pushToast({ type: 'warning', title: 'Receipt rejected', description: receipt.refId });
                }}
                className="btn-danger text-xs py-1.5"
              >
                <XCircle className="h-3.5 w-3.5" /> Reject
              </button>
            )}
          </>
        }
      />

      <div className="space-y-4">
        {receipt.lines.map((line) => {
          const sku = state.skus.find((s) => s.id === line.skuId);
          const inp = receiveInputs[line.id] ?? {
            rec: line.receivedQty || line.expectedQty,
            acc: line.acceptedQty || line.expectedQty,
            qua: line.quarantinedQty || 0,
            cond: line.condition,
          };
          const chosenTarget = targetBins[line.id] || line.targetBinId || storageBins[0]?.id || '';

          return (
            <div key={line.id} className="card p-4">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3 dark:border-slate-800">
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {sku?.skuCode} — {sku?.name}
                  </div>
                  <div className="text-xs text-slate-500 font-mono">
                    Lot: {line.lotNumber} • Expected: {line.expectedQty} {sku?.unit} • Received: {line.receivedQty} • Accepted: {line.acceptedQty} • Quarantined: {line.quarantinedQty}
                  </div>
                </div>
                <StatusBadge label={line.condition} tone={getStatusTone(line.condition)} />
              </div>

              {perms.canReceivePutaway && !['Putaway Complete', 'Rejected'].includes(receipt.status) && (
                <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
                  {/* Step 1: Receive into staging */}
                  <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-800/40">
                    <div className="mb-2 text-xs font-semibold text-slate-800 dark:text-slate-100">
                      Step 1: Dock Receive into Staging
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <Field label="Received">
                        <input
                          type="number"
                          min="0"
                          value={inp.rec}
                          onChange={(e) => {
                            const rec = Number(e.target.value);
                            setReceiveInputs({ ...receiveInputs, [line.id]: { ...inp, rec, acc: Math.max(0, rec - inp.qua) } });
                          }}
                          className="input-field py-1.5 text-xs"
                        />
                      </Field>
                      <Field label="Accepted">
                        <input
                          type="number"
                          min="0"
                          value={inp.acc}
                          onChange={(e) => setReceiveInputs({ ...receiveInputs, [line.id]: { ...inp, acc: Number(e.target.value) } })}
                          className="input-field py-1.5 text-xs"
                        />
                      </Field>
                      <Field label="Quarantine">
                        <input
                          type="number"
                          min="0"
                          value={inp.qua}
                          onChange={(e) => {
                            const qua = Number(e.target.value);
                            setReceiveInputs({ ...receiveInputs, [line.id]: { ...inp, qua, acc: Math.max(0, inp.rec - qua) } });
                          }}
                          className="input-field py-1.5 text-xs"
                        />
                      </Field>
                    </div>
                    <button
                      onClick={() => {
                        const res = state.receiveReceiptLine({
                          receiptId: receipt.id,
                          lineId: line.id,
                          receivedQty: inp.rec,
                          acceptedQty: inp.acc,
                          quarantinedQty: inp.qua,
                          condition: inp.qua > 0 ? 'Damaged' : inp.rec < line.expectedQty ? 'Partial' : 'Good',
                        });
                        if (!res.ok) state.pushToast({ type: 'error', title: 'Receive failed', description: res.error });
                        else state.pushToast({ type: 'success', title: 'Dock receipt recorded', description: `Accepted ${inp.acc}, quarantined ${inp.qua}.` });
                      }}
                      className="btn-secondary mt-3 w-full py-1.5 text-xs"
                    >
                      Record Received Quantity
                    </button>
                  </div>

                  {/* Step 2: Putaway to target bin */}
                  <div className="rounded-lg border border-steel-200 bg-steel-50/40 p-3 dark:border-steel-800 dark:bg-steel-950/30">
                    <div className="mb-2 text-xs font-semibold text-steel-900 dark:text-steel-100">
                      Step 2: Putaway Accepted Stock
                    </div>
                    <Field label="Target Storage Bin">
                      <select
                        value={chosenTarget}
                        onChange={(e) => setTargetBins({ ...targetBins, [line.id]: e.target.value })}
                        className="input-field py-1.5 text-xs"
                      >
                        {storageBins.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.binCode} — {b.zone} (Cap: {b.capacityUnits})
                          </option>
                        ))}
                      </select>
                    </Field>
                    <button
                      disabled={line.acceptedQty <= 0}
                      onClick={() => {
                        const res = state.putawayReceipt(receipt.id, { [line.id]: chosenTarget });
                        if (!res.ok) state.pushToast({ type: 'error', title: 'Putaway blocked', description: res.error });
                        else state.pushToast({ type: res.warning ? 'warning' : 'success', title: 'Putaway completed', description: res.warning ?? 'Stock is now Available for allocation.' });
                      }}
                      className="btn-lime mt-3 w-full py-1.5 text-xs"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Confirm Putaway to Bin
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
