import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Plus,
  ChevronRight,
  ChevronDown,
  FolderTree,
  Table2,
  AlertTriangle,
  ArrowLeft,
  Warehouse,
} from 'lucide-react';
import { useWarehouseStore } from '../store/useWarehouseStore';
import { ROLES } from '../domain/permissions';
import { getBinSummaries, getWarehouseHierarchyTree } from '../domain/selectors';
import type { BinStatus, HandlingCategory } from '../domain/types';
import { PageHeader, StatusBadge, Modal, Field, getStatusTone } from '../components/ui';

const CATEGORIES: Array<HandlingCategory | 'Any'> = [
  'Any',
  'Ambient',
  'Fragile',
  'ESD / Electronics',
  'Temperature Controlled',
  'Bulk / Heavy',
  'Apparel / Softgoods',
];

const BIN_STATUSES: BinStatus[] = ['Active', 'Hold', 'Quarantine', 'Staging', 'Maintenance', 'Full'];

export function WarehousesPage() {
  const { id } = useParams();
  if (id) return <BinDetailView binId={id} />;
  return <WarehousesExplorer />;
}

function WarehousesExplorer() {
  const state = useWarehouseStore();
  const perms = ROLES[state.roleId].permissions;

  const [viewMode, setViewMode] = useState<'tree' | 'table'>('tree');
  const [whFilter, setWhFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [expandedZones, setExpandedZones] = useState<Record<string, boolean>>({});
  const [binModalOpen, setBinModalOpen] = useState(false);
  const [whModalOpen, setWhModalOpen] = useState(false);
  const [error, setError] = useState('');

  const [binForm, setBinForm] = useState({
    warehouseId: state.warehouses[0]?.id ?? '',
    zone: 'A - Ambient',
    aisle: 'A3',
    rack: 'R1',
    binCode: '',
    capacityUnits: 300,
    allowedCategory: 'Ambient' as HandlingCategory | 'Any',
    isHoldBin: false,
    isStagingBin: false,
    isQuarantineBin: false,
    status: 'Active' as BinStatus,
    notes: '',
  });

  const [whForm, setWhForm] = useState({
    code: '',
    name: '',
    city: '',
    state: 'Tamil Nadu',
    address: '',
    managerName: '',
    active: true,
  });

  const tree = useMemo(
    () => getWarehouseHierarchyTree(state, whFilter || undefined),
    [state, whFilter]
  );

  const binSummaries = useMemo(() => {
    const all = getBinSummaries(state, whFilter || undefined);
    if (!statusFilter) return all;
    return all.filter((b) => b.bin.status === statusFilter);
  }, [state, whFilter, statusFilter]);

  const toggleZone = (key: string) =>
    setExpandedZones((prev) => ({ ...prev, [key]: prev[key] === false ? true : false }));

  const handleAddBin = (e: React.FormEvent) => {
    e.preventDefault();
    const res = state.addBin({
      ...binForm,
      isHoldBin: binForm.status === 'Hold' || binForm.status === 'Quarantine',
      isStagingBin: binForm.status === 'Staging',
      isQuarantineBin: binForm.status === 'Quarantine',
    });
    if (!res.ok) {
      setError(res.error ?? 'Could not create bin.');
      return;
    }
    state.pushToast({ type: 'success', title: 'Bin created', description: `${binForm.binCode.toUpperCase()} added to layout.` });
    setBinModalOpen(false);
    setError('');
  };

  const handleAddWh = (e: React.FormEvent) => {
    e.preventDefault();
    const res = state.addWarehouse(whForm);
    if (!res.ok) {
      setError(res.error ?? 'Could not create warehouse.');
      return;
    }
    state.pushToast({ type: 'success', title: 'Warehouse added', description: `${whForm.name} ready.` });
    setWhModalOpen(false);
    setError('');
  };

  return (
    <div>
      <PageHeader
        title="Warehouse & Bin Layout"
        description="Hierarchical location explorer with live occupancy calculated from inventory lots, hold bins, and capacity warnings."
        actions={
          <>
            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-800">
              <button
                onClick={() => setViewMode('tree')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  viewMode === 'tree' ? 'bg-steel-600 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <FolderTree className="h-3.5 w-3.5" /> Location Tree
              </button>
              <button
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  viewMode === 'table' ? 'bg-steel-600 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" /> Bin Grid
              </button>
            </div>
            {perms.canManageLayout && (
              <>
                <button onClick={() => setWhModalOpen(true)} className="btn-secondary text-xs py-1.5">
                  <Warehouse className="h-3.5 w-3.5" /> Add Warehouse
                </button>
                <button onClick={() => setBinModalOpen(true)} className="btn-primary text-xs py-1.5">
                  <Plus className="h-3.5 w-3.5" /> Add Bin
                </button>
              </>
            )}
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2.5">
        <select
          value={whFilter}
          onChange={(e) => setWhFilter(e.target.value)}
          className="input-field w-auto py-1.5 text-xs"
        >
          <option value="">All Warehouses</option>
          {state.warehouses.map((w) => (
            <option key={w.id} value={w.id}>{w.code} — {w.name}</option>
          ))}
        </select>
        {viewMode === 'table' && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="input-field w-auto py-1.5 text-xs"
          >
            <option value="">All Statuses</option>
            {BIN_STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        )}
      </div>

      {viewMode === 'tree' ? (
        <div className="space-y-4">
          {tree.map((whNode) => (
            <div key={whNode.warehouse.id} className="card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-steel-50/70 px-4 py-3 dark:border-slate-800 dark:bg-steel-900/40">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-steel-700 dark:text-limeaccent-400">{whNode.warehouse.code}</span>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{whNode.warehouse.name}</h2>
                  </div>
                  <p className="text-xs text-slate-500">{whNode.warehouse.address} • Lead: {whNode.warehouse.managerName}</p>
                </div>
                <div className="flex items-center gap-3 text-xs">
                  <div>
                    <span className="text-slate-500">Occupied:</span>{' '}
                    <strong className="text-slate-900 dark:text-white">{whNode.occupied} / {whNode.capacity}</strong>
                  </div>
                  <StatusBadge
                    label={`${whNode.occupancyPct}%`}
                    tone={whNode.occupancyPct > 95 ? 'rose' : whNode.occupancyPct >= 80 ? 'amber' : 'lime'}
                  />
                </div>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {whNode.zones.map((zone) => {
                  const zoneKey = `${whNode.warehouse.id}-${zone.name}`;
                  const isOpen = expandedZones[zoneKey] !== false;
                  return (
                    <div key={zoneKey}>
                      <button
                        onClick={() => toggleZone(zoneKey)}
                        className="flex w-full items-center justify-between px-4 py-2.5 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      >
                        <div className="flex items-center gap-2">
                          {isOpen ? <ChevronDown className="h-4 w-4 text-slate-400" /> : <ChevronRight className="h-4 w-4 text-slate-400" />}
                          <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">{zone.name}</span>
                        </div>
                        <div className="flex items-center gap-3 text-xs">
                          <div className="hidden sm:block w-28 h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${zone.occupancyPct > 95 ? 'bg-rose-500' : zone.occupancyPct >= 80 ? 'bg-amber-500' : 'bg-limeaccent-500'}`}
                              style={{ width: `${Math.min(100, zone.occupancyPct)}%` }}
                            />
                          </div>
                          <span className="font-mono text-slate-600 dark:text-slate-300">{zone.occupied}/{zone.capacity} ({zone.occupancyPct}%)</span>
                        </div>
                      </button>

                      {isOpen && (
                        <div className="bg-slate-50/40 px-4 pb-4 pt-2 dark:bg-slate-900/40">
                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                            {zone.aisles.flatMap((a) =>
                              a.racks.flatMap((r) =>
                                r.bins.map(({ bin, occupiedQty, occupancyPct }) => {
                                  const isWarn = occupancyPct >= 85;
                                  return (
                                    <Link
                                      key={bin.id}
                                      to={`/warehouses/${bin.id}`}
                                      className={`block rounded-lg border p-3 transition hover:shadow-md ${
                                        bin.isQuarantineBin || bin.status === 'Hold'
                                          ? 'border-rose-200 bg-rose-50/40 dark:border-rose-900 dark:bg-rose-950/20'
                                          : isWarn
                                          ? 'border-amber-300 bg-amber-50/30 dark:border-amber-800 dark:bg-amber-950/20'
                                          : 'border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-2">
                                        <span className="font-mono text-xs font-bold text-steel-700 dark:text-limeaccent-400">
                                          {bin.binCode}
                                        </span>
                                        <StatusBadge label={bin.status} tone={getStatusTone(bin.status)} />
                                      </div>
                                      <div className="mt-1 text-[11px] text-slate-500">
                                        Aisle {bin.aisle} • Rack {bin.rack} • {bin.allowedCategory}
                                      </div>
                                      <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                                        <div
                                          className={`h-full rounded-full transition-all ${
                                            occupancyPct > 100
                                              ? 'bg-rose-600'
                                              : occupancyPct >= 85
                                              ? 'bg-amber-500'
                                              : 'bg-steel-600 dark:bg-limeaccent-500'
                                          }`}
                                          style={{ width: `${Math.min(100, occupancyPct)}%` }}
                                        />
                                      </div>
                                      <div className="mt-1.5 flex items-center justify-between text-[11px]">
                                        <span className="font-medium text-slate-700 dark:text-slate-200">
                                          {occupiedQty} / {bin.capacityUnits} units
                                        </span>
                                        <span className="inline-flex items-center gap-1 font-semibold text-slate-600 dark:text-slate-300">
                                          {isWarn && <AlertTriangle className="h-3 w-3 text-amber-500" />}
                                          {occupancyPct}%
                                        </span>
                                      </div>
                                    </Link>
                                  );
                                })
                              )
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
              <tr>
                <th className="table-th">Ref</th>
                <th className="table-th">Warehouse</th>
                <th className="table-th">Zone</th>
                <th className="table-th">Aisle / Rack</th>
                <th className="table-th">Bin</th>
                <th className="table-th">Allowed Category</th>
                <th className="table-th">Occupied / Cap</th>
                <th className="table-th">Status</th>
                <th className="table-th text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {binSummaries.map(({ bin, occupiedQty, occupancyPct }) => {
                const wh = state.warehouses.find((w) => w.id === bin.warehouseId);
                return (
                  <tr key={bin.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="table-td font-mono text-xs text-slate-500">{bin.refId}</td>
                    <td className="table-td">{wh?.code ?? '—'}</td>
                    <td className="table-td text-xs">{bin.zone}</td>
                    <td className="table-td text-xs">{bin.aisle} / {bin.rack}</td>
                    <td className="table-td font-mono font-semibold text-steel-700 dark:text-limeaccent-400">
                      <Link to={`/warehouses/${bin.id}`} className="hover:underline">{bin.binCode}</Link>
                    </td>
                    <td className="table-td text-xs">{bin.allowedCategory}</td>
                    <td className="table-td text-xs">
                      <span className={occupancyPct >= 85 ? 'font-bold text-amber-600' : ''}>
                        {occupiedQty} / {bin.capacityUnits} ({occupancyPct}%)
                      </span>
                    </td>
                    <td className="table-td"><StatusBadge label={bin.status} tone={getStatusTone(bin.status)} /></td>
                    <td className="table-td text-right">
                      <Link to={`/warehouses/${bin.id}`} className="text-xs font-medium text-steel-600 hover:underline dark:text-limeaccent-400">
                        Inspect
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Bin Modal */}
      <Modal open={binModalOpen} onClose={() => setBinModalOpen(false)} title="Add Bin Location">
        <form onSubmit={handleAddBin} className="space-y-3">
          {error && <div className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">{error}</div>}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Warehouse" required>
              <select value={binForm.warehouseId} onChange={(e) => setBinForm({ ...binForm, warehouseId: e.target.value })} className="input-field">
                {state.warehouses.map((w) => <option key={w.id} value={w.id}>{w.code} — {w.name}</option>)}
              </select>
            </Field>
            <Field label="Zone" required>
              <input value={binForm.zone} onChange={(e) => setBinForm({ ...binForm, zone: e.target.value })} className="input-field" required />
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Aisle" required>
              <input value={binForm.aisle} onChange={(e) => setBinForm({ ...binForm, aisle: e.target.value })} className="input-field" required />
            </Field>
            <Field label="Rack" required>
              <input value={binForm.rack} onChange={(e) => setBinForm({ ...binForm, rack: e.target.value })} className="input-field" required />
            </Field>
            <Field label="Bin Code" required>
              <input value={binForm.binCode} onChange={(e) => setBinForm({ ...binForm, binCode: e.target.value })} placeholder="MAA-A3-R1-01" className="input-field font-mono" required />
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Capacity Units" required>
              <input type="number" min="1" value={binForm.capacityUnits} onChange={(e) => setBinForm({ ...binForm, capacityUnits: Number(e.target.value) })} className="input-field" required />
            </Field>
            <Field label="Allowed Category">
              <select value={binForm.allowedCategory} onChange={(e) => setBinForm({ ...binForm, allowedCategory: e.target.value as HandlingCategory | 'Any' })} className="input-field">
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Status">
              <select value={binForm.status} onChange={(e) => setBinForm({ ...binForm, status: e.target.value as BinStatus })} className="input-field">
                {BIN_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setBinModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Create Bin</button>
          </div>
        </form>
      </Modal>

      {/* Add Warehouse Modal */}
      <Modal open={whModalOpen} onClose={() => setWhModalOpen(false)} title="Add Warehouse Site">
        <form onSubmit={handleAddWh} className="space-y-3">
          {error && <div className="rounded-lg bg-rose-50 p-2.5 text-xs text-rose-700">{error}</div>}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Code" required>
              <input value={whForm.code} onChange={(e) => setWhForm({ ...whForm, code: e.target.value })} placeholder="IXM-03" className="input-field font-mono" required />
            </Field>
            <Field label="Name" required>
              <input value={whForm.name} onChange={(e) => setWhForm({ ...whForm, name: e.target.value })} placeholder="Madurai Bypass Hub" className="input-field" required />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="City" required>
              <input value={whForm.city} onChange={(e) => setWhForm({ ...whForm, city: e.target.value })} className="input-field" required />
            </Field>
            <Field label="Manager Name">
              <input value={whForm.managerName} onChange={(e) => setWhForm({ ...whForm, managerName: e.target.value })} className="input-field" />
            </Field>
          </div>
          <Field label="Address">
            <input value={whForm.address} onChange={(e) => setWhForm({ ...whForm, address: e.target.value })} className="input-field" />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setWhModalOpen(false)} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">Create Warehouse</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function BinDetailView({ binId }: { binId: string }) {
  const state = useWarehouseStore();
  const perms = ROLES[state.roleId].permissions;
  const bin = state.bins.find((b) => b.id === binId);
  if (!bin) {
    return (
      <div className="card p-8 text-center">
        <p className="text-sm text-slate-500">Bin not found.</p>
        <Link to="/warehouses" className="btn-secondary mt-4 inline-flex">Back to Layout</Link>
      </div>
    );
  }
  const wh = state.warehouses.find((w) => w.id === bin.warehouseId);
  const lots = state.inventoryLots.filter((l) => l.binId === bin.id && l.quantity > 0);
  const occupied = lots.reduce((s, l) => s + l.quantity, 0);
  const pct = bin.capacityUnits > 0 ? Math.round((occupied / bin.capacityUnits) * 1000) / 10 : 0;

  return (
    <div>
      <Link to="/warehouses" className="mb-3 inline-flex items-center gap-1.5 text-xs font-medium text-steel-600 hover:underline dark:text-steel-300">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to Warehouse &amp; Bin Layout
      </Link>
      <PageHeader
        title={`Bin ${bin.binCode}`}
        description={`${wh?.name ?? ''} • ${bin.zone} • Aisle ${bin.aisle} / Rack ${bin.rack} • Allowed: ${bin.allowedCategory}`}
        actions={
          <>
            <StatusBadge label={bin.status} tone={getStatusTone(bin.status)} />
            {perms.canManageLayout && bin.status !== 'Staging' && (
              <button
                onClick={() => {
                  const nextStatus: BinStatus = bin.status === 'Hold' ? 'Active' : 'Hold';
                  state.updateBin(bin.id, { status: nextStatus, isHoldBin: nextStatus === 'Hold' });
                  state.pushToast({ type: 'info', title: `Bin set to ${nextStatus}`, description: bin.binCode });
                }}
                className="btn-secondary text-xs py-1.5"
              >
                {bin.status === 'Hold' ? 'Release Hold' : 'Place on Hold'}
              </button>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 mb-5">
        <div className="card p-4">
          <div className="text-xs text-slate-500">Capacity Units</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{bin.capacityUnits}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-slate-500">Occupied Units</div>
          <div className="mt-1 text-2xl font-bold text-steel-700 dark:text-limeaccent-400">{occupied}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-slate-500">Occupancy Rate</div>
          <div className={`mt-1 text-2xl font-bold ${pct > 95 ? 'text-rose-600' : pct >= 85 ? 'text-amber-600' : 'text-limeaccent-600'}`}>
            {pct}%
          </div>
        </div>
      </div>

      <div className="card p-4">
        <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">Stored Inventory Lots ({lots.length})</h3>
        {lots.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">This bin is currently empty.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="py-2 pr-3">Client</th>
                  <th className="py-2 pr-3">SKU</th>
                  <th className="py-2 pr-3">Lot #</th>
                  <th className="py-2 pr-3">Quantity</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {lots.map((l) => {
                  const client = state.clients.find((c) => c.id === l.clientId);
                  const sku = state.skus.find((s) => s.id === l.skuId);
                  return (
                    <tr key={l.id}>
                      <td className="py-2 pr-3 font-medium">{client?.alias ?? '—'}</td>
                      <td className="py-2 pr-3">
                        <Link to={`/clients-skus/${l.skuId}`} className="font-semibold text-steel-600 hover:underline dark:text-limeaccent-400">
                          {sku?.skuCode ?? l.skuId}
                        </Link>
                      </td>
                      <td className="py-2 pr-3 font-mono">{l.lotNumber}</td>
                      <td className="py-2 pr-3 font-bold">{l.quantity}</td>
                      <td className="py-2"><StatusBadge label={l.status} tone={getStatusTone(l.status)} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
