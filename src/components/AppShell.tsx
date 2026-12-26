import React, { useEffect, useMemo, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  Warehouse,
  PackagePlus,
  ClipboardList,
  Truck,
  ShieldAlert,
  BarChart3,
  Settings,
  Search,
  Bell,
  Sun,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
  UserCheck,
  ChevronRight,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react';
import { useWarehouseStore } from '../store/useWarehouseStore';
import { ROLES, ROLE_LIST } from '../domain/permissions';
import { getDashboardMetrics } from '../domain/selectors';
import { BrandLogo, Modal, StatusBadge, ToastContainer, getStatusTone } from './ui';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const state = useWarehouseStore();
  const {
    theme,
    toggleTheme,
    roleId,
    setRole,
    sidebarCollapsed,
    setSidebarCollapsed,
  } = state;

  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const role = ROLES[roleId];

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
  }, [theme]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
      if (e.key === 'Escape') {
        setAlertsOpen(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const metrics = useMemo(
    () => getDashboardMetrics(state),
    [state.cycleCounts, state.receipts, state.orders, state.pickTasks, state.bins, state.inventoryLots, state.exceptions, state.skus]
  );

  const totalAlerts =
    metrics.openExceptionsCount +
    metrics.pendingCycleCountApprovals +
    metrics.lowStockSkuCount +
    metrics.backorderedOrdersCount;

  const navGroups: Array<{ label: string; items: NavItem[] }> = [
    {
      label: 'Operations',
      items: [
        { to: '/', label: 'Dashboard', icon: LayoutDashboard },
        { to: '/clients-skus', label: 'Client & SKU Master', icon: Package },
        { to: '/warehouses', label: 'Warehouse & Bins', icon: Warehouse },
      ],
    },
    {
      label: 'Fulfilment Flow',
      items: [
        { to: '/receiving', label: 'Receiving & Putaway', icon: PackagePlus, badge: metrics.receivingBacklogCount || undefined },
        { to: '/orders', label: 'Fulfilment Orders', icon: ClipboardList, badge: metrics.backorderedOrdersCount || undefined },
        { to: '/pick-pack', label: 'Pick, Pack & Dispatch', icon: Truck },
      ],
    },
    {
      label: 'Control & Insights',
      items: [
        { to: '/cycle-counts', label: 'Cycle Counts & Exceptions', icon: ShieldAlert, badge: (metrics.pendingCycleCountApprovals + metrics.openExceptionsCount) || undefined },
        { to: '/reports', label: 'Reports & Analytics', icon: BarChart3 },
        { to: '/settings', label: 'Settings', icon: Settings },
      ],
    },
  ];

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{ category: string; title: string; subtitle: string; status?: string; to: string }> = [];

    for (const s of state.skus) {
      if (s.skuCode.toLowerCase().includes(q) || s.name.toLowerCase().includes(q) || s.barcode.toLowerCase().includes(q)) {
        const client = state.clients.find((c) => c.id === s.clientId);
        results.push({ category: 'SKU', title: `${s.skuCode} — ${s.name}`, subtitle: `${client?.alias ?? 'Client'} • Barcode: ${s.barcode}`, status: s.active ? 'Active' : 'Inactive', to: `/clients-skus/${s.id}` });
      }
    }
    for (const b of state.bins) {
      if (b.binCode.toLowerCase().includes(q) || b.zone.toLowerCase().includes(q)) {
        results.push({ category: 'Bin', title: b.binCode, subtitle: `${b.zone} • Cap: ${b.capacityUnits}`, status: b.status, to: `/warehouses/${b.id}` });
      }
    }
    for (const r of state.receipts) {
      if (r.refId.toLowerCase().includes(q) || r.inboundReference.toLowerCase().includes(q) || r.supplierAlias.toLowerCase().includes(q)) {
        results.push({ category: 'Receipt', title: `${r.refId} (${r.inboundReference})`, subtitle: r.supplierAlias, status: r.status, to: `/receiving/${r.id}` });
      }
    }
    for (const o of state.orders) {
      if (o.orderNumber.toLowerCase().includes(q) || o.recipientAlias.toLowerCase().includes(q)) {
        results.push({ category: 'Order', title: o.orderNumber, subtitle: `${o.recipientAlias} • ${o.destinationCity}`, status: o.status, to: `/orders/${o.id}` });
      }
    }
    for (const c of state.cycleCounts) {
      if (c.countNumber.toLowerCase().includes(q) || c.reason.toLowerCase().includes(q)) {
        results.push({ category: 'Cycle Count', title: c.countNumber, subtitle: `Var: ${c.variance >= 0 ? '+' : ''}${c.variance} • ${c.reason}`, status: c.status, to: '/cycle-counts' });
      }
    }
    return results.slice(0, 14);
  }, [searchQuery, state.skus, state.bins, state.receipts, state.orders, state.cycleCounts, state.clients]);

  const breadcrumb = useMemo(() => {
    const parts = location.pathname.split('/').filter(Boolean);
    if (parts.length === 0) return ['Dashboard'];
    const labels: Record<string, string> = {
      'clients-skus': 'Client & SKU Master',
      warehouses: 'Warehouse & Bins',
      receiving: 'Receiving & Putaway',
      orders: 'Fulfilment Orders',
      'pick-pack': 'Pick, Pack & Dispatch',
      'cycle-counts': 'Cycle Counts & Exceptions',
      reports: 'Reports & Analytics',
      settings: 'Settings',
    };
    return parts.map((p, idx) => labels[p] ?? (idx === 1 ? 'Detail View' : p));
  }, [location.pathname]);

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-steel-900 text-white">
      <div className="flex h-16 items-center justify-between border-b border-steel-800 px-3.5">
        <Link to="/" onClick={() => setMobileOpen(false)} className="min-w-0">
          <BrandLogo compact={sidebarCollapsed && !isMobile} />
        </Link>
        {isMobile ? (
          <button
            onClick={() => setMobileOpen(false)}
            className="rounded-lg p-1.5 text-steel-200 hover:bg-steel-800"
            aria-label="Close navigation"
          >
            <X className="h-5 w-5" />
          </button>
        ) : (
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="hidden rounded-lg p-1.5 text-steel-300 hover:bg-steel-800 hover:text-white lg:block"
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label="Toggle sidebar"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
        {navGroups.map((group) => (
          <div key={group.label}>
            {(!sidebarCollapsed || isMobile) && (
              <div className="mb-1.5 px-2.5 text-[10px] font-semibold uppercase tracking-widest text-steel-400">
                {group.label}
              </div>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/'}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      `group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition ${
                        isActive
                          ? 'bg-limeaccent-500 text-steel-950 shadow-sm'
                          : 'text-steel-100/90 hover:bg-steel-800 hover:text-white'
                      }`
                    }
                    title={sidebarCollapsed && !isMobile ? item.label : undefined}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {(!sidebarCollapsed || isMobile) && (
                      <>
                        <span className="flex-1 truncate">{item.label}</span>
                        {item.badge !== undefined && (
                          <span className="rounded-full bg-amber-400/90 px-1.5 py-0.5 text-[10px] font-bold text-steel-950">
                            {item.badge}
                          </span>
                        )}
                      </>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-steel-800 p-3">
        {!sidebarCollapsed || isMobile ? (
          <div className="rounded-lg bg-steel-950/60 px-3 py-2 text-[11px] text-steel-300">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-white">Demo Environment</span>
              <span className="h-2 w-2 rounded-full bg-limeaccent-400" title="Local storage active" />
            </div>
            <p className="mt-1 text-[10px] text-steel-400 leading-snug">
              Frontend-only local data • Powered by{' '}
              <a
                href="https://www.legendaryone.in"
                target="_blank"
                rel="noreferrer"
                className="text-limeaccent-400 hover:underline"
              >
                Legendary One
              </a>
            </p>
          </div>
        ) : (
          <div className="flex justify-center" title="Powered by Legendary One">
            <span className="h-2.5 w-2.5 rounded-full bg-limeaccent-400" />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-slate-50 dark:bg-slate-950">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden shrink-0 transition-all duration-200 lg:block no-print ${
          sidebarCollapsed ? 'w-[68px]' : 'w-64'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderSidebarContent(false)}</div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden no-print">
          <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <div className="relative z-10 w-64 max-w-[80vw] h-full shadow-2xl">
            {renderSidebarContent(true)}
          </div>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Topbar */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 sm:px-6 no-print">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 sm:flex truncate">
              <span className="font-semibold text-steel-700 dark:text-steel-300">LEO WarehouseX</span>
              {breadcrumb.map((b, i) => (
                <React.Fragment key={i}>
                  <ChevronRight className="h-3.5 w-3.5 text-slate-400" />
                  <span className={i === breadcrumb.length - 1 ? 'font-medium text-slate-900 dark:text-white' : ''}>
                    {b}
                  </span>
                </React.Fragment>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Global Search Trigger */}
            <button
              onClick={() => setSearchOpen(true)}
              className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500 transition hover:border-steel-300 hover:text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            >
              <Search className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Search SKUs, bins, orders…</span>
              <kbd className="hidden rounded border border-slate-300 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-500 dark:border-slate-600 dark:bg-slate-900 md:inline">
                Ctrl K
              </kbd>
            </button>

            {/* Operational Queue / Alerts */}
            <div className="relative">
              <button
                onClick={() => {
                  setAlertsOpen((v) => !v);
                  setProfileOpen(false);
                }}
                className="relative rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                aria-label="Operational alerts"
              >
                <Bell className="h-4 w-4" />
                {totalAlerts > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
                    {totalAlerts}
                  </span>
                )}
              </button>
              {alertsOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">Operational Queue</span>
                    <button onClick={() => setAlertsOpen(false)} className="text-slate-400 hover:text-slate-600">
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    <Link
                      to="/cycle-counts"
                      onClick={() => setAlertsOpen(false)}
                      className="flex items-center justify-between rounded-lg bg-amber-50 px-3 py-2 text-amber-900 hover:bg-amber-100 dark:bg-amber-900/30 dark:text-amber-200"
                    >
                      <span className="flex items-center gap-2"><AlertTriangle className="h-3.5 w-3.5" /> Pending Count Approvals</span>
                      <span className="font-bold">{metrics.pendingCycleCountApprovals}</span>
                    </Link>
                    <Link
                      to="/cycle-counts"
                      onClick={() => setAlertsOpen(false)}
                      className="flex items-center justify-between rounded-lg bg-rose-50 px-3 py-2 text-rose-900 hover:bg-rose-100 dark:bg-rose-900/30 dark:text-rose-200"
                    >
                      <span className="flex items-center gap-2"><ShieldAlert className="h-3.5 w-3.5" /> Open Exceptions</span>
                      <span className="font-bold">{metrics.openExceptionsCount}</span>
                    </Link>
                    <Link
                      to="/orders"
                      onClick={() => setAlertsOpen(false)}
                      className="flex items-center justify-between rounded-lg bg-steel-50 px-3 py-2 text-steel-900 hover:bg-steel-100 dark:bg-steel-900/40 dark:text-steel-200"
                    >
                      <span className="flex items-center gap-2"><ClipboardList className="h-3.5 w-3.5" /> Backordered Orders</span>
                      <span className="font-bold">{metrics.backorderedOrdersCount}</span>
                    </Link>
                    <Link
                      to="/clients-skus"
                      onClick={() => setAlertsOpen(false)}
                      className="flex items-center justify-between rounded-lg bg-slate-100 px-3 py-2 text-slate-800 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <span className="flex items-center gap-2"><Package className="h-3.5 w-3.5" /> Low Stock SKUs</span>
                      <span className="font-bold">{metrics.lowStockSkuCount}</span>
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Theme toggle */}
            <button
              onClick={toggleTheme}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Toggle color theme"
              title={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>

            {/* Profile & Simulated Role Switcher */}
            <div className="relative">
              <button
                onClick={() => {
                  setProfileOpen((v) => !v);
                  setAlertsOpen(false);
                }}
                className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
              >
                <div className="flex h-7 w-7 items-center justify-center rounded-full bg-steel-600 text-xs font-bold text-white">
                  {role.demoUserName.split(' ').map((w) => w[0]).slice(0, 2).join('')}
                </div>
                <div className="hidden xl:block">
                  <div className="text-xs font-semibold leading-tight text-slate-900 dark:text-white">{role.shortLabel}</div>
                  <div className="text-[10px] leading-tight text-slate-500 dark:text-slate-400">Demo Session</div>
                </div>
              </button>

              {profileOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <div className="border-b border-slate-100 pb-2.5 dark:border-slate-800">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">{role.demoUserName}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">{role.label}</div>
                    <div className="mt-1 inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
                      <UserCheck className="h-3 w-3" /> Simulated frontend role switcher
                    </div>
                  </div>
                  <div className="mt-2 space-y-1">
                    {ROLE_LIST.map((r) => (
                      <button
                        key={r.id}
                        onClick={() => {
                          setRole(r.id);
                          setProfileOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                          r.id === roleId
                            ? 'bg-steel-600 font-semibold text-white'
                            : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span>{r.label}</span>
                        {r.id === roleId && <CheckCircle2 className="h-3.5 w-3.5 text-limeaccent-300" />}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 px-4 py-5 sm:px-6 lg:px-7 max-w-[1600px] w-full mx-auto">
          {roleId === 'client_account' && (
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-steel-200 bg-steel-50 px-3.5 py-2 text-xs text-steel-800 dark:border-steel-800 dark:bg-steel-900/40 dark:text-steel-200 no-print">
              <UserCheck className="h-4 w-4 shrink-0" />
              <span>
                Viewing as <strong>Client Account User (Kaveri Electronics)</strong> — simulated read-only permissions active. Switch role in the top-right menu to perform warehouse mutations.
              </span>
            </div>
          )}
          {children}
        </main>

        <footer className="border-t border-slate-200 bg-white px-6 py-3 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 no-print">
          <div className="flex flex-col items-center justify-between gap-1 sm:flex-row">
            <span>
              <strong>LEO WarehouseX</strong> — Where Innovation Meets Excellence • Commercial Frontend Demonstration
            </span>
            <span>
              Powered by{' '}
              <a
                href="https://www.legendaryone.in"
                target="_blank"
                rel="noreferrer"
                className="font-medium text-steel-600 hover:underline dark:text-steel-400"
              >
                Legendary One
              </a>
            </span>
          </div>
        </footer>
      </div>

      {/* Global Search Modal */}
      <Modal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Global Record Lookup"
        subtitle="Search across SKUs, barcodes, bins, inbound receipts, fulfilment orders, and cycle counts"
        size="lg"
      >
        <div className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Try: KAV-PWR-65W, MAA-B1, GRN-1004, ORD-1001, CNT-1002…"
            className="input-field pl-9"
          />
        </div>
        <div className="mt-4 max-h-96 overflow-y-auto space-y-1.5">
          {!searchQuery.trim() ? (
            <p className="py-8 text-center text-xs text-slate-500">
              Start typing a reference ID, SKU code, barcode, bin code, or client alias.
            </p>
          ) : searchResults.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">No matching records found.</p>
          ) : (
            searchResults.map((res, idx) => (
              <button
                key={idx}
                onClick={() => {
                  navigate(res.to);
                  setSearchOpen(false);
                  setSearchQuery('');
                }}
                className="flex w-full items-center justify-between gap-3 rounded-lg border border-slate-200 px-3.5 py-2.5 text-left transition hover:border-steel-400 hover:bg-steel-50/50 dark:border-slate-800 dark:hover:bg-slate-800"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {res.category}
                    </span>
                    <span className="truncate text-sm font-medium text-slate-900 dark:text-white">{res.title}</span>
                  </div>
                  <div className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">{res.subtitle}</div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {res.status && <StatusBadge label={res.status} tone={getStatusTone(res.status)} />}
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                </div>
              </button>
            ))
          )}
        </div>
      </Modal>

      <ToastContainer />
    </div>
  );
}
