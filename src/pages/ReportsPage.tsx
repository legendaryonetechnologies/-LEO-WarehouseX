import { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, FileText } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { useWarehouseStore } from '../store/useWarehouseStore';
import { CLIENT_ACCOUNT_DEMO_CLIENT_ID, ROLES } from '../domain/permissions';
import { getDashboardMetrics, getSkuStockBreakdown } from '../domain/selectors';
import { formatInr, formatNumber } from '../domain/format';
import { exportToCsv, exportToExcel, exportTableToPdf } from '../utils/exports';
import { PageHeader, StatusBadge, getStatusTone } from '../components/ui';

export function ReportsPage() {
  const state = useWarehouseStore();
  const perms = ROLES[state.roleId].permissions;

  const [tab, setTab] = useState<'inventory' | 'orders' | 'billing' | 'exceptions'>('inventory');
  const [clientFilter, setClientFilter] = useState(
    state.roleId === 'client_account' ? CLIENT_ACCOUNT_DEMO_CLIENT_ID : ''
  );

  const effectiveClient = state.roleId === 'client_account' ? CLIENT_ACCOUNT_DEMO_CLIENT_ID : clientFilter;
  const metrics = useMemo(() => getDashboardMetrics(state, { clientId: effectiveClient || undefined }), [state, effectiveClient]);

  const inventoryRows = useMemo(() => {
    return state.skus
      .filter((s) => !s.archived && (!effectiveClient || s.clientId === effectiveClient))
      .map((sku) => {
        const client = state.clients.find((c) => c.id === sku.clientId);
        const st = getSkuStockBreakdown(state, sku);
        return {
          refId: sku.refId,
          client: client?.alias ?? '—',
          skuCode: sku.skuCode,
          name: sku.name,
          unit: sku.unit,
          available: st.available,
          reserved: st.reserved,
          quarantine: st.quarantine,
          damaged: st.damaged,
          returned: st.returned,
          totalOnHand: st.totalOnHand,
          valueInr: st.totalOnHand * sku.unitValueInr,
        };
      });
  }, [state, effectiveClient]);

  const billingRows = useMemo(() => {
    return state.clients
      .filter((c) => !effectiveClient || c.id === effectiveClient)
      .map((c) => {
        const onHandUnits = state.inventoryLots
          .filter((l) => l.clientId === c.id)
          .reduce((s, l) => s + l.quantity, 0);
        const clientOrders = state.orders.filter((o) => o.clientId === c.id && o.status !== 'Cancelled');
        const storageFee = onHandUnits * c.storageRatePerUnit;
        const handlingFee = clientOrders.reduce((s, o) => s + o.handlingFeeSnapshotInr, 0);
        return {
          client: c.alias,
          onHandUnits,
          storageRate: c.storageRatePerUnit,
          storageFee,
          ordersCount: clientOrders.length,
          handlingFee,
          totalDemoInr: storageFee + handlingFee,
        };
      });
  }, [state.clients, state.inventoryLots, state.orders, effectiveClient]);

  const exceptionRows = useMemo(() => {
    return state.exceptions
      .filter((e) => !effectiveClient || e.clientId === effectiveClient)
      .map((e) => ({
        refId: e.refId,
        type: e.type,
        client: state.clients.find((c) => c.id === e.clientId)?.alias ?? '—',
        quantity: e.quantity,
        valueInr: e.estimatedValueInr,
        status: e.status,
        slaDueDate: e.slaDueDate,
      }));
  }, [state.exceptions, state.clients, effectiveClient]);

  const chartData = useMemo(() => {
    return billingRows.map((r) => ({
      client: r.client,
      Units: r.onHandUnits,
      Orders: r.ordersCount,
    }));
  }, [billingRows]);

  const handleExportCsv = () => {
    if (tab === 'inventory') exportToCsv('warehousex-inventory-report.csv', inventoryRows);
    else if (tab === 'billing') exportToCsv('warehousex-demo-billing.csv', billingRows);
    else if (tab === 'exceptions') exportToCsv('warehousex-exceptions.csv', exceptionRows);
    else exportToCsv('warehousex-orders.csv', state.orders.filter((o) => !effectiveClient || o.clientId === effectiveClient).map((o) => ({ Order: o.orderNumber, Status: o.status, Priority: o.priority, DueDate: o.dueDate, City: o.destinationCity })));
    state.pushToast({ type: 'success', title: 'CSV exported', description: 'Generated from current report selection.' });
  };

  const handleExportExcel = () => {
    if (tab === 'inventory') exportToExcel('warehousex-inventory-report.xlsx', 'Inventory', inventoryRows);
    else if (tab === 'billing') exportToExcel('warehousex-demo-billing.xlsx', 'Billing (Demo)', billingRows);
    else if (tab === 'exceptions') exportToExcel('warehousex-exceptions.xlsx', 'Exceptions', exceptionRows);
    else exportToExcel('warehousex-orders.xlsx', 'Orders', state.orders.filter((o) => !effectiveClient || o.clientId === effectiveClient).map((o) => ({ Order: o.orderNumber, Status: o.status, Priority: o.priority, DueDate: o.dueDate, City: o.destinationCity })));
    state.pushToast({ type: 'success', title: 'Excel exported', description: 'Downloaded .xlsx workbook.' });
  };

  const handleExportPdf = () => {
    if (tab === 'inventory') {
      exportTableToPdf({
        title: 'Inventory Position & Valuation Report',
        subtitle: `Stock Accuracy: ${metrics.stockAccuracyPct}% • Occupancy: ${metrics.locationOccupancyPct}%`,
        filename: 'warehousex-inventory-report.pdf',
        columns: ['Client', 'SKU', 'Avail', 'Res', 'Quar', 'Dmg', 'Total', 'Value (INR)'],
        rows: inventoryRows.map((r) => [r.client, r.skuCode, r.available, r.reserved, r.quarantine, r.damaged, r.totalOnHand, formatInr(r.valueInr)]),
        settings: state.settings,
      });
    } else if (tab === 'billing') {
      exportTableToPdf({
        title: 'Client Storage & Handling Summary (Demonstration)',
        subtitle: 'Calculated from live demo rates and order handling snapshots in INR.',
        filename: 'warehousex-demo-billing.pdf',
        columns: ['Client', 'On-Hand Units', 'Storage Fee', 'Orders', 'Handling Fee', 'Total (Demo INR)'],
        rows: billingRows.map((r) => [r.client, r.onHandUnits, formatInr(r.storageFee), r.ordersCount, formatInr(r.handlingFee), formatInr(r.totalDemoInr)]),
        settings: state.settings,
      });
    } else {
      exportTableToPdf({
        title: 'Exceptions & SLA Report',
        filename: 'warehousex-exceptions-report.pdf',
        columns: ['Ref', 'Type', 'Client', 'Qty', 'Est. Value', 'SLA Due', 'Status'],
        rows: exceptionRows.map((r) => [r.refId, r.type, r.client, r.quantity, formatInr(r.valueInr), r.slaDueDate, r.status]),
        settings: state.settings,
      });
    }
  };

  return (
    <div>
      <PageHeader
        title="Reports & Analytics"
        description="Operational metrics, client stock positions, exceptions SLA, and demonstration INR storage/handling summaries."
        actions={
          <>
            {state.roleId !== 'client_account' && (
              <select value={clientFilter} onChange={(e) => setClientFilter(e.target.value)} className="input-field w-auto py-1.5 text-xs">
                <option value="">All Clients</option>
                {state.clients.map((c) => <option key={c.id} value={c.id}>{c.alias}</option>)}
              </select>
            )}
            <button onClick={handleExportCsv} disabled={!perms.canExport} className="btn-secondary text-xs py-1.5">
              <Download className="h-3.5 w-3.5" /> CSV
            </button>
            <button onClick={handleExportExcel} disabled={!perms.canExport} className="btn-secondary text-xs py-1.5">
              <FileSpreadsheet className="h-3.5 w-3.5" /> Excel
            </button>
            <button onClick={handleExportPdf} disabled={!perms.canExport} className="btn-primary text-xs py-1.5">
              <FileText className="h-3.5 w-3.5" /> PDF
            </button>
          </>
        }
      />

      {/* Summary strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 mb-5">
        <div className="card p-3.5">
          <div className="text-[11px] text-slate-500">Order Fill Rate</div>
          <div className="mt-1 text-xl font-bold text-steel-700 dark:text-limeaccent-400">{metrics.orderFillRatePct}%</div>
        </div>
        <div className="card p-3.5">
          <div className="text-[11px] text-slate-500">Stock Accuracy</div>
          <div className="mt-1 text-xl font-bold text-limeaccent-600">{metrics.stockAccuracyPct}%</div>
        </div>
        <div className="card p-3.5">
          <div className="text-[11px] text-slate-500">Inventory Valuation (Demo)</div>
          <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{formatInr(metrics.totalInventoryValueInr)}</div>
        </div>
        <div className="card p-3.5">
          <div className="text-[11px] text-slate-500">Occupied Storage</div>
          <div className="mt-1 text-xl font-bold text-slate-900 dark:text-white">{formatNumber(metrics.totalOccupiedUnits)} units</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-4 flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800">
        {[
          { id: 'inventory', label: 'Inventory Position' },
          { id: 'billing', label: 'Client Billing (Demo INR)' },
          { id: 'exceptions', label: 'Exceptions & SLA' },
          { id: 'orders', label: 'Orders Summary' },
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

      {tab === 'inventory' && (
        <div className="card overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
              <tr>
                <th className="table-th">Client</th>
                <th className="table-th">SKU</th>
                <th className="table-th">Avail</th>
                <th className="table-th">Res</th>
                <th className="table-th">Quar</th>
                <th className="table-th">Dmg</th>
                <th className="table-th">Ret</th>
                <th className="table-th">Total</th>
                <th className="table-th text-right">Est. Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {inventoryRows.map((r) => (
                <tr key={r.skuCode}>
                  <td className="table-td font-medium">{r.client}</td>
                  <td className="table-td font-mono text-xs font-semibold text-steel-700 dark:text-limeaccent-400">{r.skuCode}</td>
                  <td className="table-td text-xs font-semibold text-limeaccent-700 dark:text-limeaccent-400">{r.available}</td>
                  <td className="table-td text-xs">{r.reserved}</td>
                  <td className="table-td text-xs text-amber-600">{r.quarantine}</td>
                  <td className="table-td text-xs text-rose-600">{r.damaged}</td>
                  <td className="table-td text-xs">{r.returned}</td>
                  <td className="table-td text-xs font-bold">{r.totalOnHand} {r.unit}</td>
                  <td className="table-td text-right text-xs font-semibold">{formatInr(r.valueInr)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'billing' && (
        <div className="space-y-4">
          <div className="card h-64 p-4">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Units Stored by Client</h3>
            <ResponsiveContainer width="100%" height="90%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="client" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="Units" fill="#2b5b84" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="card overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
                <tr>
                  <th className="table-th">Client</th>
                  <th className="table-th">On-Hand Units</th>
                  <th className="table-th">Storage Rate</th>
                  <th className="table-th">Storage Fee (Demo)</th>
                  <th className="table-th">Orders</th>
                  <th className="table-th">Handling Fee</th>
                  <th className="table-th text-right">Total (Demo INR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {billingRows.map((r) => (
                  <tr key={r.client}>
                    <td className="table-td font-medium">{r.client}</td>
                    <td className="table-td text-xs">{r.onHandUnits}</td>
                    <td className="table-td text-xs">{formatInr(r.storageRate)}/unit</td>
                    <td className="table-td text-xs">{formatInr(r.storageFee)}</td>
                    <td className="table-td text-xs">{r.ordersCount}</td>
                    <td className="table-td text-xs">{formatInr(r.handlingFee)}</td>
                    <td className="table-td text-right text-xs font-bold text-steel-700 dark:text-limeaccent-400">{formatInr(r.totalDemoInr)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'exceptions' && (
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
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {exceptionRows.map((r) => (
                <tr key={r.refId}>
                  <td className="table-td font-mono text-xs font-semibold">{r.refId}</td>
                  <td className="table-td"><StatusBadge label={r.type} tone={getStatusTone(r.type)} /></td>
                  <td className="table-td text-xs">{r.client}</td>
                  <td className="table-td text-xs font-semibold">{r.quantity}</td>
                  <td className="table-td text-xs">{formatInr(r.valueInr)}</td>
                  <td className="table-td text-xs">{r.slaDueDate}</td>
                  <td className="table-td"><StatusBadge label={r.status} tone={getStatusTone(r.status)} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'orders' && (
        <div className="card overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="border-b border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/50">
              <tr>
                <th className="table-th">Order #</th>
                <th className="table-th">Client</th>
                <th className="table-th">Destination</th>
                <th className="table-th">Priority</th>
                <th className="table-th">Due Date</th>
                <th className="table-th">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {state.orders
                .filter((o) => !effectiveClient || o.clientId === effectiveClient)
                .map((o) => (
                  <tr key={o.id}>
                    <td className="table-td font-mono text-xs font-semibold">{o.orderNumber}</td>
                    <td className="table-td text-xs">{state.clients.find((c) => c.id === o.clientId)?.alias ?? '—'}</td>
                    <td className="table-td text-xs">{o.recipientAlias} ({o.destinationCity})</td>
                    <td className="table-td"><StatusBadge label={o.priority} tone={getStatusTone(o.priority)} /></td>
                    <td className="table-td text-xs">{o.dueDate}</td>
                    <td className="table-td"><StatusBadge label={o.status} tone={getStatusTone(o.status)} /></td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
