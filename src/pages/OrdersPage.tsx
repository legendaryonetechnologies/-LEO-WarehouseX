import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Plus,
  Search,
  ArrowLeft,
  ClipboardList,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Truck,
} from 'lucide-react';
import { useWarehouseStore } from '../store/useWarehouseStore';
import { ROLES, CLIENT_ACCOUNT_DEMO_CLIENT_ID } from '../domain/permissions';
import { getSkuStockBreakdown } from '../domain/selectors';
import { formatInr, todayIso } from '../domain/format';
import type { OrderPriority } from '../domain/types';
import { PageHeader, StatusBadge, Modal, Field, EmptyState, ConfirmDialog, getStatusTone } from '../components/ui';

export function OrdersPage() {
  const { id } = useParams();
  if (id) return <OrderDetailView orderId={id} />;
  return <OrdersListView />;
}

function OrdersListView() {
  const navigate = useNavigate();
  const state = useWarehouseStore();
  const perms = ROLES[state.roleId].permissions;

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    warehouseId: state.warehouses[0]?.id ?? '',
    clientId: state.clients[0]?.id ?? '',
    recipientAlias: '',
    destinationCity: 'Chennai',
    priority: 'Normal' as OrderPriority,
    dueDate: todayIso(),
    notes: '',
    skuId: '',
    requestedQty: 20,
  });

  const clientSkus = useMemo(
    () => state.skus.filter((s) => s.clientId === form.clientId && !s.archived && s.active),
    [state.skus, form.clientId]
  );

  const effectiveClient = state.roleId === 'client_account' ? CLIENT_ACCOUNT_DEMO_CLIENT_ID : '';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.orders.filter((o) => {
      if (effectiveClient && o.clientId !== effectiveClient) return false;
      if (statusFilter && o.status !== statusFilter) return false;
      if (q) {
        return (
          o.orderNumber.toLowerCase().includes(q) ||
          o.recipientAlias.toLowerCase().includes(q) ||
          o.destinationCity.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [state.orders, search, statusFilter, effectiveClient]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const chosenSku = form.skuId || clientSkus[0]?.id;
    if (!chosenSku) {
      setError('Selected client has no active SKUs.');
      return;
    }
    const res = state.createOrder({
      warehouseId: form.warehouseId,
      clientId: form.clientId,
      recipientAlias: form.recipientAlias,
      destinationCity: form.destinationCity,
      priority: form.priority,
      dueDate: form.dueDate,
      notes: form.notes,
      lines: [{ skuId: chosenSku, requestedQty: form.requestedQty }],
    });
    if (!res.ok) {
      setError(res.error ?? 'Failed to create order.');
      return;
    }
    state.pushToast({ type: 'success', title: 'Order created', description: 'Ready for client-isolated stock allocation.' });
    setModalOpen(false);
    setError('');
    if (res.id) navigate(`/orders/${res.id}`);
  };

  return (
    <div>
      <PageHeader
        title="Fulfilment Orders"
        description="Reserve saleable stock strictly within each client's inventory pool, flag backorder shortages, and generate pick tasks."
        actions={
          perms.canApproveOrders && (
            <button onClick={() => setModalOpen(true)} className="btn-primary text-xs py-1.5">
              <Plus className="h-3.5 w-3.5" /> New Fulfilment Order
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
              placeholder="Search order #, recipient, or destination city…"
              className="input-field pl-8 py-1.5 text-xs"
            />
          </div>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="input-field w-auto py-1.5 text-xs">
            <option value="">All Statuses</option>
            {['Draft', 'Pending Allocation', 'Backordered', 'Allocated', 'Picking', 'Packed', 'Dispatched', 'Cancelled'].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </div>

        {filtered.length === 0 ? (
          <div className="p-6">
            <EmptyState icon={ClipboardList} title="No fulfilment orders found" description="Create an order to reserve client inventory." />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
                <tr>
                  <th className="table-th">Order #</th>
                  <th className="table-th">Client</th>
                  <th className="table-th">Recipient</th>
                  <th className="table-th">Req / Alloc Qty</th>
                  <th className="table-th">Priority</th>
                  <th className="table-th">Due Date</th>
                  <th className="table-th">Status</th>
                  <th className="table-th text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((o) => {
                  const client = state.clients.find((c) => c.id === o.clientId);
                  const req = o.lines.reduce((s, l) => s + l.requestedQty, 0);
                  const alloc = o.lines.reduce((s, l) => s + l.allocatedQty, 0);
                  return (
                    <tr key={o.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="table-td font-mono font-semibold text-steel-700 dark:text-limeaccent-400">
                        <Link to={`/orders/${o.id}`} className="hover:underline">{o.orderNumber}</Link>
                      </td>
                      <td className="table-td font-medium">{client?.alias ?? '—'}</td>
                      <td className="table-td text-xs">
                        <div className="font-medium text-slate-900 dark:text-white">{o.recipientAlias}</div>
                        <div className="text-slate-500">{o.destinationCity}</div>
                      </td>
                      <td className="table-td text-xs">
                        <span className="font-semibold">{alloc}</span> / {req}
                      </td>
                      <td className="table-td"><StatusBadge label={o.priority} tone={getStatusTone(o.priority)} /></td>
                      <td className="table-td text-xs">{o.dueDate}</td>
                      <td className="table-td"><StatusBadge label={o.status} tone={getStatusTone(o.status)} /></td>
                      <td className="table-td text-right">
                        <Link to={`/orders/${o.id}`} className="text-xs font-medium text-steel-600 hover:underline dark:text-limeaccent-400">
                          Manage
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Fulfilment Order" subtitle="Cross-client SKU allocation is strictly blocked.">
        <form onSubmit={handleCreate} className="space-y-3">
          {error && <div className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">{error}</div>}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Client Account" required>
              <select value={form.clientId} onChange={(e) => setForm({ ...form, clientId: e.target.value, skuId: '' })} className="input-field">
                {state.clients.map((c) => <option key={c.id} value={c.id}>{c.alias}</option>)}
              </select>
            </Field>
            <Field label="Warehouse" required>
              <select value={form.warehouseId} onChange={(e) => setForm({ ...form, warehouseId: e.target.value })} className="input-field">
                {state.warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} — {w.name}</option>)}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Recipient Alias" required>
              <input value={form.recipientAlias} onChange={(e) => setForm({ ...form, recipientAlias: e.target.value })} placeholder="e.g. Velachery Retail Store" className="input-field" required />
            </Field>
            <Field label="Destination City" required>
              <input value={form.destinationCity} onChange={(e) => setForm({ ...form, destinationCity: e.target.value })} className="input-field" required />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="SKU (Client-scoped)" required>
              <select value={form.skuId || clientSkus[0]?.id || ''} onChange={(e) => setForm({ ...form, skuId: e.target.value })} className="input-field">
                {clientSkus.map((s) => {
                  const stock = getSkuStockBreakdown(state, s);
                  return (
                    <option key={s.id} value={s.id}>
                      {s.skuCode} (Avail: {stock.available} {s.unit})
                    </option>
                  );
                })}
              </select>
            </Field>
            <Field label="Requested Qty" required>
              <input type="number" min="1" value={form.requestedQty} onChange={(e) => setForm({ ...form, requestedQty: Number(e.target.value) })} className="input-field" required />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Priority">
              <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value as OrderPriority })} className="input-field">
                {['Low', 'Normal', 'High', 'Urgent'].map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </Field>
            <Field label="Due Date" required>
              <input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} className="input-field" required />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Create Order</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function OrderDetailView({ orderId }: { orderId: string }) {
  const state = useWarehouseStore();
  const perms = ROLES[state.roleId].permissions;
  const order = state.orders.find((o) => o.id === orderId);
  const [cancelOpen, setCancelOpen] = useState(false);

  if (!order) {
    return (
      <div className="card p-8 text-center">
        <p className="text-sm text-slate-500">Order not found.</p>
        <Link to="/orders" className="btn-secondary mt-4 inline-flex">Back to Orders</Link>
      </div>
    );
  }

  const client = state.clients.find((c) => c.id === order.clientId);
  const wh = state.warehouses.find((w) => w.id === order.warehouseId);
  const pickTasks = state.pickTasks.filter((p) => p.orderId === order.id);

  const canAllocate = perms.canApproveOrders && ['Draft', 'Pending Allocation', 'Backordered'].includes(order.status);
  const canCancel = perms.canApproveOrders && !['Dispatched', 'Cancelled'].includes(order.status);

  return (
    <div>
      <Link to="/orders" className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-steel-600 hover:underline dark:text-steel-300">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Fulfilment Orders
      </Link>
      <PageHeader
        title={`${order.orderNumber} — ${order.recipientAlias}`}
        description={`${client?.alias ?? ''} • ${wh?.name ?? ''} • Destination: ${order.destinationCity} • Due: ${order.dueDate} • Handling fee snapshot: ${formatInr(order.handlingFeeSnapshotInr)}`}
        actions={
          <>
            <StatusBadge label={order.status} tone={getStatusTone(order.status)} />
            {canAllocate && (
              <button
                onClick={() => {
                  const res = state.allocateOrder(order.id);
                  if (!res.ok) state.pushToast({ type: 'error', title: 'Allocation failed', description: res.error });
                  else state.pushToast({ type: res.warning ? 'warning' : 'success', title: res.warning ? 'Partial allocation (Backordered)' : 'Stock allocated & pick tasks created', description: res.warning });
                }}
                className="btn-lime text-xs py-1.5"
              >
                <CheckCircle2 className="h-3.5 w-3.5" /> Allocate Stock (FIFO)
              </button>
            )}
            {canCancel && (
              <button onClick={() => setCancelOpen(true)} className="btn-danger text-xs py-1.5">
                <XCircle className="h-3.5 w-3.5" /> Cancel Order
              </button>
            )}
          </>
        }
      />

      <div className="card p-4 mb-5">
        <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">Order Lines</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="py-2 pr-3">SKU</th>
                <th className="py-2 pr-3">Requested</th>
                <th className="py-2 pr-3">Allocated</th>
                <th className="py-2 pr-3">Backordered</th>
                <th className="py-2 pr-3">Picked</th>
                <th className="py-2">Packed</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {order.lines.map((l) => {
                const sku = state.skus.find((s) => s.id === l.skuId);
                return (
                  <tr key={l.id}>
                    <td className="py-2 pr-3 font-semibold text-steel-700 dark:text-limeaccent-400">
                      <Link to={`/clients-skus/${l.skuId}`} className="hover:underline">{sku?.skuCode ?? l.skuId}</Link>
                      <div className="font-normal text-slate-500">{sku?.name}</div>
                    </td>
                    <td className="py-2 pr-3">{l.requestedQty}</td>
                    <td className="py-2 pr-3 font-semibold text-steel-700 dark:text-steel-300">{l.allocatedQty}</td>
                    <td className="py-2 pr-3">
                      {l.backorderQty > 0 ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-rose-600">
                          <AlertTriangle className="h-3 w-3" /> {l.backorderQty}
                        </span>
                      ) : '0'}
                    </td>
                    <td className="py-2 pr-3">{l.pickedQty}</td>
                    <td className="py-2">{l.packedQty}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Linked Pick Tasks ({pickTasks.length})</h3>
          <Link to="/pick-pack" className="inline-flex items-center gap-1 text-xs font-medium text-steel-600 hover:underline dark:text-limeaccent-400">
            <Truck className="h-3.5 w-3.5" /> Open Pick &amp; Pack Board
          </Link>
        </div>
        {pickTasks.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">No pick tasks yet. Allocate stock to generate pick tasks automatically.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Task</th>
                  <th className="py-2 pr-3">Bin</th>
                  <th className="py-2 pr-3">Lot #</th>
                  <th className="py-2 pr-3">Picked / Exp</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {pickTasks.map((pt) => {
                  const bin = state.bins.find((b) => b.id === pt.binId);
                  return (
                    <tr key={pt.id}>
                      <td className="py-2 pr-3 font-mono font-semibold">{pt.taskCode}</td>
                      <td className="py-2 pr-3 font-mono">{bin?.binCode ?? pt.binId}</td>
                      <td className="py-2 pr-3 font-mono">{pt.lotNumber}</td>
                      <td className="py-2 pr-3">{pt.pickedQty} / {pt.expectedQty}</td>
                      <td className="py-2"><StatusBadge label={pt.status} tone={getStatusTone(pt.status)} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={cancelOpen}
        title={`Cancel ${order.orderNumber}?`}
        message="This will cancel all open pick tasks and release any unpicked reserved stock back to Available inventory."
        confirmLabel="Cancel Order"
        danger
        onCancel={() => setCancelOpen(false)}
        onConfirm={() => {
          state.cancelOrder(order.id, 'Cancelled by user');
          setCancelOpen(false);
          state.pushToast({ type: 'warning', title: 'Order cancelled', description: 'Reserved stock returned to Available.' });
        }}
      />
    </div>
  );
}
