import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { ToastProvider } from '@/components/ui/ToastProvider';
import { DashboardPage } from '@/pages/DashboardPage';
import { ProcurementPage } from '@/pages/ProcurementPage';
import { PaddyStockPage } from '@/pages/PaddyStockPage';
import { MillingBatchesPage } from '@/pages/MillingBatchesPage';
import { GradingBaggingPage } from '@/pages/GradingBaggingPage';
import { DealerOrdersPage } from '@/pages/DealerOrdersPage';
import { ByproductsPage } from '@/pages/ByproductsPage';
import { ReportsPage } from '@/pages/ReportsPage';
import { SettingsPage } from '@/pages/SettingsPage';

export function App() {
  return (
    <ToastProvider>
      <BrowserRouter>
        <AppShell>
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/procurement" element={<ProcurementPage />} />
            <Route path="/paddy-stock" element={<PaddyStockPage />} />
            <Route path="/milling-batches" element={<MillingBatchesPage />} />
            <Route path="/grading-bagging" element={<GradingBaggingPage />} />
            <Route path="/dealer-orders" element={<DealerOrdersPage />} />
            <Route path="/byproducts" element={<ByproductsPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
      </BrowserRouter>
    </ToastProvider>
  );
}

export default App;
