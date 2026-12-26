import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Archive,
  RotateCcw,
  Download,
  Package,
  ArrowLeft,
  Edit3,
  AlertTriangle,
  Building2,
} from 'lucide-react';
import { useWarehouseStore } from '../store/useWarehouseStore';
import { ROLES, CLIENT_ACCOUNT_DEMO_CLIENT_ID } from '../domain/permissions';
import { getSkuStockBreakdown } from '../domain/selectors';
import { formatDateTime, formatInr } from '../domain/format';
import type { HandlingCategory, Sku, StockUnit } from '../domain/types';
import { exportToCsv } from '../utils/exports';
import {
  PageHeader,
  StatusBadge,
  Modal,
  Field,
  EmptyState,
  getStatusTone,
} from '../components/ui';

const UNITS: StockUnit[] = ['PCS', 'BOX', 'CTN', 'PLT', 'KG', 'PKT', 'SET'];
const CATEGORIES: HandlingCategory[] = [
  'Ambient',
  'Fragile',
  'ESD / Electronics',
  'Temperature Controlled',
  'Bulk / Heavy',
  'Apparel / Softgoods',
];

export function ClientsSkusPage() {
  const { id } = useParams();
  if (id) return <SkuDetailView skuId={id} />;
  return <ClientsSkusList />;
}

function ClientsSkusList() {
  const navigate = useNavigate();
  const state = useWarehouseStore();
  const perms = ROLES[state.roleId].permissions;

  const [tab, setTab] = useState<'skus' | 'clients'>('skus');
  const [search, setSearch] = useState('');
  const [clientFilter, setClientFilter] = useState(
    state.roleId === 'client_account' ? CLIENT_ACCOUNT_DEMO_CLIENT_ID : ''
  );
  const [categoryFilter, setCategoryFilter] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [skuModalOpen, setSkuModalOpen] = useState(false);
  const [editingSku, setEditingSku] = useState<Sku | null>(null);
  const [clientModalOpen, setClientModalOpen] = useState(false);

  const [skuForm, setSkuForm] = useState({
    clientId: state.clients[0]?.id ?? '',
    skuCode: '',
    name: '',
    barcode: '',
    unit: 'PCS' as StockUnit,
    dimensions: '20 x 15 x 10 cm',
    weightKg: 0.5,
    handlingCategory: 'Ambient' as HandlingCategory,
    stockThreshold: 25,
    unitValueInr: 500,
    active: true,
    notes: '',
  });
  const [skuError, setSkuError] = useState('');

  const [clientForm, setClientForm] = useState({
    code: '',
    alias: '',
    companyName: '',
    city: 'Chennai',
    state: 'Tamil Nadu',
    contactName: '',
    contactPhone: '+91 98400 00000',
    contactEmail: '',
    storageRatePerUnit: 10,
    handlingFeePerOrder: 80,
    active: true,
  });
  const [clientError, setClientError] = useState('');

  const effectiveClient = state.roleId === 'client_account' ? CLIENT_ACCOUNT_DEMO_CLIENT_ID : clientFilter;

  const filteredSkus = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.skus.filter((s) => {
      if (!showArchived && s.archived) return false;
      if (effectiveClient && s.clientId !== effectiveClient) return false;
      if (categoryFilter && s.handlingCategory !== categoryFilter) return false;
      if (q) {
        const client = state.clients.find((c) => c.id === s.clientId);
        return (
          s.skuCode.toLowerCase().includes(q) ||
          s.name.toLowerCase().includes(q) ||
          s.barcode.toLowerCase().includes(q) ||
          (client?.alias.toLowerCase().includes(q) ?? false)
        );
      }
      return true;
    });
  }, [state.skus, state.clients, search, effectiveClient, categoryFilter, showArchived]);

  const openNewSku = () => {
    setEditingSku(null);
    setSkuError('');
    setSkuForm({
      clientId: state.clients[0]?.id ?? '',
      skuCode: '',
      name: '',
      barcode: `890${Math.floor(1000000000 + Math.random() * 8999999999)}`,
      unit: 'PCS',
      dimensions: '20 x 15 x 10 cm',
      weightKg: 0.5,
      handlingCategory: 'Ambient',
      stockThreshold: 25,
      unitValueInr: 500,
      active: true,
      notes: '',
    });
    setSkuModalOpen(true);
  };

  const openEditSku = (sku: Sku) => {
    setEditingSku(sku);
    setSkuError('');
    setSkuForm({
      clientId: sku.clientId,
      skuCode: sku.skuCode,
      name: sku.name,
      barcode: sku.barcode,
      unit: sku.unit,
      dimensions: sku.dimensions,
      weightKg: sku.weightKg,
      handlingCategory: sku.handlingCategory,
      stockThreshold: sku.stockThreshold,
      unitValueInr: sku.unitValueInr,
      active: sku.active,
      notes: sku.notes ?? '',
    });
    setSkuModalOpen(true);
  };

  const handleSaveSku = (e: React.FormEvent) => {
    e.preventDefault();
    const res = editingSku
      ? state.updateSku(editingSku.id, skuForm)
      : state.addSku(skuForm);
    if (!res.ok) {
      setSkuError(res.error ?? 'Failed to save SKU.');
      return;
    }
    state.pushToast({
      type: 'success',
      title: editingSku ? 'SKU updated' : 'SKU created',
      description: `${skuForm.skuCode.toUpperCase()} saved successfully.`,
    });
    setSkuModalOpen(false);
  };

  const handleSaveClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientForm.code.trim() || !clientForm.alias.trim()) {
      setClientError('Client code and alias are required.');
      return;
    }
    const res = state.addClient(clientForm);
    if (!res.ok) {
      setClientError(res.error ?? 'Could not create client.');
      return;
    }
    state.pushToast({ type: 'success', title: 'Client added', description: `${clientForm.alias} is ready.` });
    setClientModalOpen(false);
    setClientError('');
  };

  const handleExport = () => {
    const rows = filteredSkus.map((s) => {
      const client = state.clients.find((c) => c.id === s.clientId);
      const stock = getSkuStockBreakdown(state, s);
      return {
        RefID: s.refId,
        Client: client?.alias ?? '',
        SKU: s.skuCode,
        Name: s.name,
        Barcode: s.barcode,
        Unit: s.unit,
        Dimensions: s.dimensions,
        WeightKg: s.weightKg,
        Category: s.handlingCategory,
        Available: stock.available,
        Reserved: stock.reserved,
        Quarantine: stock.quarantine,
        Threshold: s.stockThreshold,
        UnitValueINR: s.unitValueInr,
        Status: s.archived ? 'Archived' : s.active ? 'Active' : 'Inactive',
      };
    });
    exportToCsv('leo-warehousex-sku-master.csv', rows);
    state.pushToast({ type: 'success', title: 'CSV exported', description: `${rows.length} SKU rows exported.` });
  };

  return (
    <div>
      <PageHeader
        title="Client & SKU Master"
        description="Maintain separate client inventories with unique SKU-per-client validation, units, and stock thresholds."
        actions={
          <>
            <button onClick={handleExport} className="btn-secondary text-xs py-1.5" disabled={!perms.canExport}>
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
            {perms.canManageMaster && (
              <>
                <button onClick={() => setClientModalOpen(true)} className="btn-secondary text-xs py-1.5">
                  <Building2 className="h-3.5 w-3.5" /> Add Client
                </button>
                <button onClick={openNewSku} className="btn-primary text-xs py-1.5">
                  <Plus className="h-3.5 w-3.5" /> Add SKU
                </button>
              </>
            )}
          </>
        }
      />

      {/* Tabs */}
      <div className="mb-4 flex items-center gap-2 border-b border-slate-200 dark:border-slate-800">
        <button
          onClick={() => setTab('skus')}
          className={`border-b-2 px-4 py-2 text-sm font-medium transition ${
            tab === 'skus'
              ? 'border-steel-600 text-steel-700 dark:border-limeaccent-400 dark:text-limeaccent-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          SKU Catalog ({state.skus.filter((s) => !s.archived).length})
        </button>
        <button
          onClick={() => setTab('clients')}
          className={`border-b-2 px-4 py-2 text-sm font-medium transition ${
            tab === 'clients'
              ? 'border-steel-600 text-steel-700 dark:border-limeaccent-400 dark:text-limeaccent-400'
              : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400'
          }`}
        >
          Client Accounts ({state.clients.length})
        </button>
      </div>

      {tab === 'skus' ? (
        <div className="card">
          <div className="flex flex-wrap items-center gap-2.5 border-b border-slate-200 p-3.5 dark:border-slate-800">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SKU code, name, barcode, or client…"
                className="input-field pl-8 py-1.5 text-xs"
              />
            </div>
            {state.roleId !== 'client_account' && (
              <select
                value={clientFilter}
                onChange={(e) => setClientFilter(e.target.value)}
                className="input-field w-auto py-1.5 text-xs"
              >
                <option value="">All Clients</option>
                {state.clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.alias}</option>
                ))}
              </select>
            )}
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="input-field w-auto py-1.5 text-xs"
            >
              <option value="">All Categories</option>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <label className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={showArchived}
                onChange={(e) => setShowArchived(e.target.checked)}
                className="rounded border-slate-300 text-steel-600 focus:ring-steel-500"
              />
              Show archived
            </label>
          </div>

          {filteredSkus.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Package}
                title="No SKUs match your filters"
                description="Try clearing search criteria or add a new client SKU."
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
                  <tr>
                    <th className="table-th">Ref ID</th>
                    <th className="table-th">Client Alias</th>
                    <th className="table-th">SKU</th>
                    <th className="table-th">Barcode</th>
                    <th className="table-th">Unit</th>
                    <th className="table-th">Dimensions</th>
                    <th className="table-th">Weight</th>
                    <th className="table-th">Available / Res</th>
                    <th className="table-th">Status</th>
                    <th className="table-th text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredSkus.map((sku) => {
                    const client = state.clients.find((c) => c.id === sku.clientId);
                    const stock = getSkuStockBreakdown(state, sku);
                    return (
                      <tr
                        key={sku.id}
                        className="transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="table-td font-mono text-xs text-slate-500">{sku.refId}</td>
                        <td className="table-td font-medium text-slate-900 dark:text-white">{client?.alias ?? '—'}</td>
                        <td className="table-td">
                          <Link to={`/clients-skus/${sku.id}`} className="font-semibold text-steel-700 hover:underline dark:text-limeaccent-400">
                            {sku.skuCode}
                          </Link>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[200px]">{sku.name}</div>
                        </td>
                        <td className="table-td font-mono text-xs">{sku.barcode}</td>
                        <td className="table-td">{sku.unit}</td>
                        <td className="table-td text-xs">{sku.dimensions}</td>
                        <td className="table-td text-xs">{sku.weightKg} kg</td>
                        <td className="table-td">
                          <div className="flex items-center gap-1.5 text-xs">
                            <span className={`font-semibold ${stock.isLowStock ? 'text-amber-600' : 'text-limeaccent-700 dark:text-limeaccent-400'}`}>
                              {stock.available}
                            </span>
                            <span className="text-slate-400">/</span>
                            <span className="text-steel-600 dark:text-steel-300">{stock.reserved}</span>
                            {stock.isLowStock && (
                              <span title={`Below threshold (${sku.stockThreshold})`}>
                                <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="table-td">
                          <StatusBadge
                            label={sku.archived ? 'Archived' : sku.active ? 'Active' : 'Inactive'}
                            tone={sku.archived ? 'slate' : sku.active ? 'lime' : 'amber'}
                          />
                        </td>
                        <td className="table-td text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              onClick={() => navigate(`/clients-skus/${sku.id}`)}
                              className="rounded px-2 py-1 text-xs font-medium text-steel-700 hover:bg-steel-50 dark:text-steel-300 dark:hover:bg-slate-800"
                            >
                              View
                            </button>
                            {perms.canManageMaster && (
                              <>
                                <button
                                  onClick={() => openEditSku(sku)}
                                  className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800"
                                  title="Edit SKU"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => {
                                    state.toggleArchiveSku(sku.id);
                                    state.pushToast({
                                      type: 'info',
                                      title: sku.archived ? 'SKU restored' : 'SKU archived',
                                      description: sku.skuCode,
                                    });
                                  }}
                                  className="rounded p-1 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800"
                                  title={sku.archived ? 'Restore SKU' : 'Archive SKU'}
                                >
                                  {sku.archived ? <RotateCcw className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {state.clients.map((c) => {
            const clientSkus = state.skus.filter((s) => s.clientId === c.id && !s.archived);
            const totalUnits = state.inventoryLots
              .filter((l) => l.clientId === c.id)
              .reduce((sum, l) => sum + l.quantity, 0);
            const activeOrders = state.orders.filter((o) => o.clientId === c.id && o.status !== 'Cancelled' && o.status !== 'Dispatched').length;
            return (
              <div key={c.id} className="card p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="font-mono text-[11px] text-slate-400">{c.code}</span>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-white">{c.alias}</h3>
                    <p className="text-xs text-slate-500">{c.companyName} • {c.city}, {c.state}</p>
                  </div>
                  <StatusBadge label={c.active ? 'Active' : 'Inactive'} tone={c.active ? 'lime' : 'slate'} />
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-center dark:bg-slate-800/60">
                  <div>
                    <div className="text-lg font-bold text-steel-700 dark:text-steel-300">{clientSkus.length}</div>
                    <div className="text-[11px] text-slate-500">Active SKUs</div>
                  </div>
                  <div>
                    <div className="text-lg font-bold text-limeaccent-700 dark:text-limeaccent-400">{totalUnits}</div>
                    <div className="text-[11px] text-slate-500">Units on hand</div>
                  </div>
                  <div>
                    <div className="text-lg font-bold text-slate-800 dark:text-white">{activeOrders}</div>
                    <div className="text-[11px] text-slate-500">Open orders</div>
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
                  <span>{c.contactName} • {c.contactPhone}</span>
                  <span>{formatInr(c.storageRatePerUnit)}/unit/mo (demo)</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* SKU Form Modal */}
      <Modal
        open={skuModalOpen}
        onClose={() => setSkuModalOpen(false)}
        title={editingSku ? `Edit SKU — ${editingSku.skuCode}` : 'Create New Client SKU'}
        subtitle="Unique SKU code enforced per client account."
      >
        <form onSubmit={handleSaveSku} className="space-y-3.5">
          {skuError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
              {skuError}
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Client Alias" required>
              <select
                value={skuForm.clientId}
                onChange={(e) => setSkuForm({ ...skuForm, clientId: e.target.value })}
                className="input-field"
                required
              >
                {state.clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.alias}</option>
                ))}
              </select>
            </Field>
            <Field label="SKU Code" required hint="Must be unique within the client">
              <input
                value={skuForm.skuCode}
                onChange={(e) => setSkuForm({ ...skuForm, skuCode: e.target.value })}
                placeholder="e.g. KAV-CBL-USBC"
                className="input-field font-mono"
                required
              />
            </Field>
          </div>
          <Field label="Item Name" required>
            <input
              value={skuForm.name}
              onChange={(e) => setSkuForm({ ...skuForm, name: e.target.value })}
              placeholder="Braided USB-C Cable (2m)"
              className="input-field"
              required
            />
          </Field>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Barcode" required>
              <input
                value={skuForm.barcode}
                onChange={(e) => setSkuForm({ ...skuForm, barcode: e.target.value })}
                className="input-field font-mono"
                required
              />
            </Field>
            <Field label="Unit" required>
              <select
                value={skuForm.unit}
                onChange={(e) => setSkuForm({ ...skuForm, unit: e.target.value as StockUnit })}
                className="input-field"
              >
                {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
              </select>
            </Field>
            <Field label="Handling Category" required>
              <select
                value={skuForm.handlingCategory}
                onChange={(e) => setSkuForm({ ...skuForm, handlingCategory: e.target.value as HandlingCategory })}
                className="input-field"
              >
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <Field label="Dimensions">
              <input
                value={skuForm.dimensions}
                onChange={(e) => setSkuForm({ ...skuForm, dimensions: e.target.value })}
                className="input-field"
              />
            </Field>
            <Field label="Weight (kg)">
              <input
                type="number"
                step="0.01"
                min="0"
                value={skuForm.weightKg}
                onChange={(e) => setSkuForm({ ...skuForm, weightKg: Number(e.target.value) })}
                className="input-field"
              />
            </Field>
            <Field label="Stock Threshold">
              <input
                type="number"
                min="0"
                value={skuForm.stockThreshold}
                onChange={(e) => setSkuForm({ ...skuForm, stockThreshold: Number(e.target.value) })}
                className="input-field"
              />
            </Field>
            <Field label="Unit Value (INR)">
              <input
                type="number"
                min="0"
                value={skuForm.unitValueInr}
                onChange={(e) => setSkuForm({ ...skuForm, unitValueInr: Number(e.target.value) })}
                className="input-field"
              />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={skuForm.active}
              onChange={(e) => setSkuForm({ ...skuForm, active: e.target.checked })}
              className="rounded border-slate-300 text-steel-600"
            />
            Active for receiving and order allocation
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setSkuModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">{editingSku ? 'Save Changes' : 'Create SKU'}</button>
          </div>
        </form>
      </Modal>

      {/* Client Modal */}
      <Modal
        open={clientModalOpen}
        onClose={() => setClientModalOpen(false)}
        title="Add Client Account"
        subtitle="Each client maintains isolated inventory and SKU codes."
      >
        <form onSubmit={handleSaveClient} className="space-y-3">
          {clientError && <div className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">{clientError}</div>}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Client Code" required>
              <input value={clientForm.code} onChange={(e) => setClientForm({ ...clientForm, code: e.target.value })} placeholder="CLI-TVS" className="input-field font-mono" required />
            </Field>
            <Field label="Client Alias" required>
              <input value={clientForm.alias} onChange={(e) => setClientForm({ ...clientForm, alias: e.target.value })} placeholder="Thanjavur Brass" className="input-field" required />
            </Field>
          </div>
          <Field label="Company Name">
            <input value={clientForm.companyName} onChange={(e) => setClientForm({ ...clientForm, companyName: e.target.value })} className="input-field" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="City">
              <input value={clientForm.city} onChange={(e) => setClientForm({ ...clientForm, city: e.target.value })} className="input-field" />
            </Field>
            <Field label="Contact Name">
              <input value={clientForm.contactName} onChange={(e) => setClientForm({ ...clientForm, contactName: e.target.value })} className="input-field" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Storage Rate (INR/unit/mo)">
              <input type="number" min="0" value={clientForm.storageRatePerUnit} onChange={(e) => setClientForm({ ...clientForm, storageRatePerUnit: Number(e.target.value) })} className="input-field" />
            </Field>
            <Field label="Handling Fee (INR/order)">
              <input type="number" min="0" value={clientForm.handlingFeePerOrder} onChange={(e) => setClientForm({ ...clientForm, handlingFeePerOrder: Number(e.target.value) })} className="input-field" />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setClientModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Add Client</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function SkuDetailView({ skuId }: { skuId: string }) {
  const state = useWarehouseStore();
  const sku = state.skus.find((s) => s.id === skuId);
  if (!sku) {
    return (
      <div className="card p-8 text-center">
        <p className="text-sm text-slate-600">SKU not found.</p>
        <Link to="/clients-skus" className="btn-secondary mt-4 inline-flex">Back to Catalog</Link>
      </div>
    );
  }
  const client = state.clients.find((c) => c.id === sku.clientId);
  const stock = getSkuStockBreakdown(state, sku);
  const lots = state.inventoryLots.filter((l) => l.skuId === sku.id && l.clientId === sku.clientId);
  const ledger = state.ledger.filter((e) => e.skuId === sku.id).slice(0, 12);

  return (
    <div>
      <Link to="/clients-skus" className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-steel-600 hover:underline dark:text-steel-300">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Client &amp; SKU Master
      </Link>
      <PageHeader
        title={`${sku.skuCode} — ${sku.name}`}
        description={`${client?.alias ?? 'Client'} • ${sku.handlingCategory} • Barcode: ${sku.barcode}`}
        actions={<StatusBadge label={sku.archived ? 'Archived' : sku.active ? 'Active' : 'Inactive'} tone={sku.archived ? 'slate' : sku.active ? 'lime' : 'amber'} />}
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 mb-5">
        {[
          { label: 'Available', value: stock.available, color: 'text-limeaccent-700 dark:text-limeaccent-400' },
          { label: 'Reserved', value: stock.reserved, color: 'text-steel-700 dark:text-steel-300' },
          { label: 'Quarantine', value: stock.quarantine, color: 'text-amber-600' },
          { label: 'Damaged', value: stock.damaged, color: 'text-rose-600' },
          { label: 'Returned', value: stock.returned, color: 'text-sky-600' },
        ].map((box) => (
          <div key={box.label} className="card p-3.5">
            <div className="text-[11px] text-slate-500">{box.label}</div>
            <div className={`mt-1 text-xl font-bold ${box.color}`}>{box.value} <span className="text-xs font-normal text-slate-400">{sku.unit}</span></div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="card p-4">
          <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">Live Inventory Lots by Bin</h3>
          {lots.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No inventory lots currently on hand. Create an inbound receipt to stock this SKU.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="py-2 pr-3">Lot #</th>
                    <th className="py-2 pr-3">Bin</th>
                    <th className="py-2 pr-3">Qty</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {lots.map((l) => {
                    const bin = state.bins.find((b) => b.id === l.binId);
                    return (
                      <tr key={l.id}>
                        <td className="py-2 pr-3 font-mono">{l.lotNumber}</td>
                        <td className="py-2 pr-3">
                          <Link to={`/warehouses/${l.binId}`} className="text-steel-600 hover:underline dark:text-limeaccent-400">
                            {bin?.binCode ?? l.binId}
                          </Link>
                        </td>
                        <td className="py-2 pr-3 font-semibold">{l.quantity}</td>
                        <td className="py-2"><StatusBadge label={l.status} tone={getStatusTone(l.status)} /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card p-4">
          <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">Movement Ledger</h3>
          {ledger.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">No movement ledger records yet.</p>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {ledger.map((e) => (
                <div key={e.id} className="rounded-lg border border-slate-100 p-2.5 text-xs dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-steel-700 dark:text-steel-300">{e.action} • {e.referenceCode}</span>
                    <span className="text-[10px] text-slate-400">{formatDateTime(e.timestamp)}</span>
                  </div>
                  <p className="mt-0.5 text-slate-600 dark:text-slate-300">{e.note}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
