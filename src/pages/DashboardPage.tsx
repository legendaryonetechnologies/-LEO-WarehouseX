import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  PackagePlus,
  ClipboardCheck,
  TrendingUp,
  Layers,
  ShieldAlert,
  ArrowUpRight,
  Plus,
  Truck,
  AlertTriangle,
  Warehouse,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';
import { useWarehouseStore } from '../store/useWarehouseStore';
import {
  getDashboardMetrics,
  getWarehouseHierarchyTree,
} from '../domain/selectors';
import { CLIENT_ACCOUNT_DEMO_CLIENT_ID } from '../domain/permissions';
import { formatDateTime, formatInr, formatNumber } from '../domain/format';
import { PageHeader, StatusBadge, getStatusTone } from '../components/ui';

export function DashboardPage() {
  const navigate = useNavigate();
  const state = useWarehouseStore();
  const { roleId } = state;

  const [warehouseFilter, setWarehouseFilter] = useState<string>('');
  const [clientFilter, setClientFilter] = useState<string>(
    roleId === 'client_account' ? CLIENT_ACCOUNT_DEMO_CLIENT_ID : ''
  );

  const effectiveClient = roleId === 'client_account' ? CLIENT_ACCOUNT_DEMO_CLIENT_ID : clientFilter;

  const metrics = useMemo(
    () =>
      getDashboardMetrics(state, {
        warehouseId: warehouseFilter || undefined,
        clientId: effectiveClient || undefined,
      }),
    [state, warehouseFilter, effectiveClient]
  );

  const zoneChartData = useMemo(() => {
    const tree = getWarehouseHierarchyTree(state, warehouseFilter || undefined);
    const agg = new Map<string, { zone: string; occupied: number; capacity: number; pct: number }>();
    for (const wh of tree) {
      for (const z of wh.zones) {
        const cur = agg.get(z.name) ?? { zone: z.name, occupied: 0, capacity: 0, pct: 0 };
        cur.occupied += z.occupied;
        cur.capacity += z.capacity;
        cur.pct = cur.capacity > 0 ? Math.round((cur.occupied / cur.capacity) * 100) : 0;
        agg.set(z.name, cur);
      }
    }
    return Array.from(agg.values());
  }, [state, warehouseFilter]);

  const orderStatusData = useMemo(() => {
    const orders = state.orders.filter(
      (o) =>
        !o.archived &&
        (!warehouseFilter || o.warehouseId === warehouseFilter) &&
        (!effectiveClient || o.clientId === effectiveClient)
    );
    const map = new Map<string, number>();
    for (const o of orders) map.set(o.status, (map.get(o.status) ?? 0) + 1);
    const palette: Record<string, string> = {
      Draft: '#94a3b8',
      'Pending Allocation': '#f59e0b',
      Backordered: '#e11d48',
      Allocated: '#3d74a3',
      Picking: '#0284c7',
      Packed: '#65a30d',
      Dispatched: '#15803d',
      Cancelled: '#64748b',
    };
    return Array.from(map.entries()).map(([status, count]) => ({
      status,
      count,
      color: palette[status] ?? '#3d74a3',
    }));
  }, [state.orders, warehouseFilter, effectiveClient]);

  const queueItems = useMemo(() => {
    const items: Array<{
      id: string;
      kind: string;
      title: string;
      subtitle: string;
      status: string;
      to: string;
      priority: number;
    }> = [];

    for (const r of state.receipts) {
      if (effectiveClient && r.clientId !== effectiveClient) continue;
      if (warehouseFilter && r.warehouseId !== warehouseFilter) continue;
      if (r.status === 'Staged' || r.status === 'Receiving' || r.status === 'Expected') {
        const client = state.clients.find((c) => c.id === r.clientId);
        items.push({
          id: r.id,
          kind: 'Inbound',
          title: `${r.refId} • ${r.inboundReference}`,
          subtitle: `${client?.alias ?? 'Client'} — ${r.status === 'Staged' ? 'Ready for putaway' : 'Dock receiving pending'}`,
          status: r.status,
          to: `/receiving/${r.id}`,
          priority: r.status === 'Staged' ? 1 : 3,
        });
      }
    }
    for (const o of state.orders) {
      if (effectiveClient && o.clientId !== effectiveClient) continue;
      if (warehouseFilter && o.warehouseId !== warehouseFilter) continue;
      if (o.status === 'Backordered' || o.status === 'Pending Allocation') {
        items.push({
          id: o.id,
          kind: 'Order',
          title: `${o.orderNumber} • ${o.recipientAlias}`,
          subtitle: `${o.destinationCity} • Due ${o.dueDate}`,
          status: o.status,
          to: `/orders/${o.id}`,
          priority: o.status === 'Backordered' ? 1 : 2,
        });
      }
    }
    for (const c of state.cycleCounts) {
      if (effectiveClient && c.clientId !== effectiveClient) continue;
      if (warehouseFilter && c.warehouseId !== warehouseFilter) continue;
      if (c.status === 'Pending Review') {
        items.push({
          id: c.id,
          kind: 'Count Review',
          title: `${c.countNumber} • Variance ${c.variance >= 0 ? '+' : ''}${c.variance}`,
          subtitle: c.reason,
          status: c.status,
          to: '/cycle-counts',
          priority: 1,
        });
      }
    }
    return items.sort((a, b) => a.priority - b.priority).slice(0, 8);
  }, [state.receipts, state.orders, state.cycleCounts, state.clients, warehouseFilter, effectiveClient]);

  const kpis = [
    {
      label: 'Stock Accuracy',
      value: `${metrics.stockAccuracyPct}%`,
      sub: `Target: ${state.settings.rules.defaultStockAccuracyTargetPct}%`,
      icon: CheckCircle2,
      to: '/cycle-counts',
      accent: 'text-limeaccent-600 dark:text-limeaccent-400',
    },
    {
      label: 'Receiving Backlog',
      value: `${metrics.receivingBacklogCount}`,
      sub: `${formatNumber(metrics.receivingBacklogUnits)} units pending`,
      icon: PackagePlus,
      to: '/receiving',
      accent: 'text-amber-600 dark:text-amber-400',
    },
    {
      label: 'Pick Progress',
      value: `${metrics.pickProgressPct}%`,
      sub: `${metrics.pickCompletedCount} / ${metrics.pickTotalCount} tasks done`,
      icon: ClipboardCheck,
      to: '/pick-pack',
      accent: 'text-steel-600 dark:text-steel-400',
    },
    {
      label: 'Order Fill Rate',
      value: `${metrics.orderFillRatePct}%`,
      sub: `${metrics.backorderedOrdersCount} backordered`,
      icon: TrendingUp,
      to: '/orders',
      accent: 'text-steel-600 dark:text-steel-400',
    },
    {
      label: 'Location Occupancy',
      value: `${metrics.locationOccupancyPct}%`,
      sub: `${formatNumber(metrics.totalOccupiedUnits)} / ${formatNumber(metrics.totalCapacityUnits)} units`,
      icon: Layers,
      to: '/warehouses',
      accent: metrics.locationOccupancyPct >= 85 ? 'text-amber-600' : 'text-limeaccent-600',
    },
    {
      label: 'Open Exceptions',
      value: `${metrics.openExceptionsCount}`,
      sub: `${metrics.pendingCycleCountApprovals} counts awaiting approval`,
      icon: ShieldAlert,
      to: '/cycle-counts',
      accent: metrics.openExceptionsCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-limeaccent-600',
    },
  ];

  return (
    <div>
      <PageHeader
        title="Operations Command Center"
        description="Real-time warehouse occupancy, receiving backlog, allocation fill rate, and active pick-pack queue."
        actions={
          <>
            <select
              value={warehouseFilter}
              onChange={(e) => setWarehouseFilter(e.target.value)}
              className="input-field w-auto min-w-[170px] py-1.5 text-xs"
              aria-label="Filter by warehouse"
            >
              <option value="">All Warehouses</option>
              {state.warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} — {w.name}
                </option>
              ))}
            </select>
            {roleId !== 'client_account' && (
              <select
                value={clientFilter}
                onChange={(e) => setClientFilter(e.target.value)}
                className="input-field w-auto min-w-[155px] py-1.5 text-xs"
                aria-label="Filter by client"
              >
                <option value="">All Clients</option>
                {state.clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.alias}
                  </option>
                ))}
              </select>
            )}
            <Link to="/receiving" className="btn-lime text-xs py-1.5 px-3">
              <Plus className="h-3.5 w-3.5" /> New Receipt
            </Link>
            <Link to="/orders" className="btn-primary text-xs py-1.5 px-3">
              <Plus className="h-3.5 w-3.5" /> New Order
            </Link>
          </>
        }
      />

      {/* 6 KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 mb-5">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              onClick={() => navigate(kpi.to)}
              className="card group flex flex-col justify-between p-4 text-left transition hover:border-steel-400 hover:shadow-md dark:hover:border-steel-600"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{kpi.label}</span>
                <Icon className={`h-4 w-4 ${kpi.accent}`} />
              </div>
              <div className="mt-2.5 flex items-baseline justify-between">
                <span className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
                  {kpi.value}
                </span>
                <ArrowUpRight className="h-3.5 w-3.5 text-slate-300 transition group-hover:text-steel-600 dark:group-hover:text-limeaccent-400" />
              </div>
              <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate">{kpi.sub}</div>
            </button>
          );
        })}
      </div>

      {/* Main operational grid */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Priority Operational Queue (left / primary) */}
        <div className="card lg:col-span-7 flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Active Operational Queue</h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Staged putaways, backorders, allocations, and pending cycle count approvals
              </p>
            </div>
            <span className="rounded-full bg-steel-100 px-2.5 py-0.5 text-xs font-semibold text-steel-700 dark:bg-steel-900 dark:text-steel-200">
              {queueItems.length} action{queueItems.length === 1 ? '' : 's'}
            </span>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1">
            {queueItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-xs text-slate-500">
                <CheckCircle2 className="mb-2 h-6 w-6 text-limeaccent-500" />
                Queue is clear for the selected filters.
              </div>
            ) : (
              queueItems.map((item) => (
                <Link
                  key={`${item.kind}-${item.id}`}
                  to={item.to}
                  className="flex items-center justify-between gap-3 px-4 py-3 transition hover:bg-slate-50 dark:hover:bg-slate-800/60"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {item.kind}
                      </span>
                      <span className="truncate text-sm font-medium text-slate-900 dark:text-white">{item.title}</span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">{item.subtitle}</p>
                  </div>
                  <StatusBadge label={item.status} tone={getStatusTone(item.status)} />
                </Link>
              ))
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs dark:border-slate-800 dark:bg-slate-900/50">
            <span className="text-slate-600 dark:text-slate-400">
              Demo Inventory Valuation: <strong className="text-slate-900 dark:text-white">{formatInr(metrics.totalInventoryValueInr)}</strong>
            </span>
            <Link to="/pick-pack" className="inline-flex items-center gap-1 font-medium text-steel-600 hover:underline dark:text-limeaccent-400">
              <Truck className="h-3.5 w-3.5" /> Open Pick &amp; Pack Board
            </Link>
          </div>
        </div>

        {/* Zone Occupancy Chart */}
        <div className="card lg:col-span-5 flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Zone Occupancy vs Capacity</h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Calculated directly from live inventory lots</p>
            </div>
            <Link to="/warehouses" className="text-xs font-medium text-steel-600 hover:underline dark:text-limeaccent-400">
              Layout Tree
            </Link>
          </div>
          <div className="h-64 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={zoneChartData} margin={{ top: 8, right: 8, left: -12, bottom: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="zone"
                  tick={{ fontSize: 10, fill: '#64748b' }}
                  interval={0}
                  angle={-15}
                  textAnchor="end"
                  height={45}
                />
                <YAxis tick={{ fontSize: 10, fill: '#64748b' }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="occupied" name="Occupied Units" fill="#2b5b84" radius={[4, 4, 0, 0]} />
                <Bar dataKey="capacity" name="Capacity Units" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="border-t border-slate-200 px-4 py-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400 flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5">
              <Warehouse className="h-3.5 w-3.5 text-steel-600" />
              {state.bins.filter((b) => !warehouseFilter || b.warehouseId === warehouseFilter).length} total bins configured
            </span>
            {metrics.lowStockSkuCount > 0 && (
              <Link to="/clients-skus" className="inline-flex items-center gap-1 font-medium text-amber-600 hover:underline">
                <AlertTriangle className="h-3.5 w-3.5" /> {metrics.lowStockSkuCount} low stock SKU{metrics.lowStockSkuCount > 1 ? 's' : ''}
              </Link>
            )}
          </div>
        </div>

        {/* Order Status Breakdown */}
        <div className="card lg:col-span-5 flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Fulfilment Order Status</h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Click Reports for full fill-rate trends</p>
            </div>
            <Link to="/reports" className="text-xs font-medium text-steel-600 hover:underline dark:text-limeaccent-400">
              Reports
            </Link>
          </div>
          <div className="h-56 p-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={orderStatusData} layout="vertical" margin={{ top: 4, right: 18, left: 20, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis type="category" dataKey="status" width={110} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="count" name="Orders" radius={[0, 4, 4, 0]}>
                  {orderStatusData.map((entry, i) => (
                    <Cell key={i} fill={entry.color} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Recent Activity Feed */}
        <div className="card lg:col-span-7 flex flex-col">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Recent Warehouse Activity</h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Persistent audit trail of mutations</p>
            </div>
            <span className="text-[11px] text-slate-500">{state.ledger.length} ledger postings</span>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto">
            {state.activities.slice(0, 8).map((act) => (
              <div key={act.id} className="flex items-start justify-between gap-3 px-4 py-2.5 text-xs">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-steel-700 dark:text-steel-300">{act.module}</span>
                    <span className="text-slate-400">•</span>
                    <span className="text-slate-500 dark:text-slate-400">{act.actorName}</span>
                  </div>
                  <p className="mt-0.5 text-slate-700 dark:text-slate-200">{act.summary}</p>
                </div>
                <span className="shrink-0 text-[10px] text-slate-400">{formatDateTime(act.timestamp)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
