import { BrowserRouter, Route, Routes, Navigate } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { DashboardPage } from './pages/DashboardPage';
import { ClientsSkusPage } from './pages/ClientsSkusPage';
import { WarehousesPage } from './pages/WarehousesPage';
import { ReceivingPage } from './pages/ReceivingPage';
import { OrdersPage } from './pages/OrdersPage';
import { PickPackPage } from './pages/PickPackPage';
import { CycleCountsPage } from './pages/CycleCountsPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';

export function App() {
  return (
    <BrowserRouter>
      <AppShell>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/clients-skus" element={<ClientsSkusPage />} />
          <Route path="/clients-skus/:id" element={<ClientsSkusPage />} />
          <Route path="/warehouses" element={<WarehousesPage />} />
          <Route path="/warehouses/:id" element={<WarehousesPage />} />
          <Route path="/receiving" element={<ReceivingPage />} />
          <Route path="/receiving/:id" element={<ReceivingPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/orders/:id" element={<OrdersPage />} />
          <Route path="/pick-pack" element={<PickPackPage />} />
          <Route path="/cycle-counts" element={<CycleCountsPage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
    </BrowserRouter>
  );
}

export default App;
