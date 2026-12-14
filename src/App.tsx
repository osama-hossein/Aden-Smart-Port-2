import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './app/providers/AuthProvider';
import { LocaleProvider } from './app/providers/LocaleProvider';
import { ThemeProvider } from './app/providers/ThemeProvider';
import { ToastProvider } from './app/providers/ToastProvider';
import { ProtectedRoute } from './app/routing/ProtectedRoute';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { NotFoundPage } from './components/common/NotFoundPage';
import { AppShell } from './components/layout/AppShell';
import { AdminSettingsPage } from './features/admin/AdminSettingsPage';
import { AuditLogsPage } from './features/admin/AuditLogsPage';
import { RolesAdminPage } from './features/admin/RolesAdminPage';
import { UsersAdminPage } from './features/admin/UsersAdminPage';
import { AnalyticsPage } from './features/analytics/AnalyticsPage';
import { ReportsPage } from './features/analytics/ReportsPage';
import { CargoItemsPage } from './features/cargo/CargoItemsPage';
import { ContainersPage } from './features/cargo/ContainersPage';
import { ManifestsPage } from './features/cargo/ManifestsPage';
import { ShipmentsPage } from './features/cargo/ShipmentsPage';
import { TrackingPage } from './features/cargo/TrackingPage';
import { DashboardPage } from './features/dashboard/DashboardPage';
import { ClearancePage } from './features/documents/ClearancePage';
import { DeliveryOrdersPage } from './features/documents/DeliveryOrdersPage';
import { DocumentsPage } from './features/documents/DocumentsPage';
import { BerthsPage } from './features/infrastructure/BerthsPage';
import { TerminalsPage } from './features/infrastructure/TerminalsPage';
import { WarehousesPage } from './features/infrastructure/WarehousesPage';
import { PortCallsPage } from './features/maritime/PortCallsPage';
import { VesselProfilePage } from './features/maritime/VesselProfilePage';
import { VesselsDirectoryPage } from './features/maritime/VesselsDirectoryPage';
import { VoyagesPage } from './features/maritime/VoyagesPage';
import { PublicPortalPage } from './features/public-portal/PublicPortalPage';
import { DirectoryPage } from './features/traders/DirectoryPage';
import { APP_ROUTES } from './lib/navigation/routes';

export default function App() {
  const routeAccess = (path: string) =>
    APP_ROUTES.find((r) => r.path === path)?.access;

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <LocaleProvider>
          <AuthProvider>
            <ToastProvider>
              <BrowserRouter>
              <Routes>
                <Route path="/" element={<Navigate to="/dashboard" replace />} />

                <Route element={<AppShell />}>
                  <Route
                    path="/dashboard"
                    element={
                      <ProtectedRoute>
                        <DashboardPage />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/vessels"
                    element={
                      <ProtectedRoute access={routeAccess('/vessels')}>
                        <VesselsDirectoryPage />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/vessels/:id"
                    element={
                      <ProtectedRoute access={routeAccess('/vessels')}>
                        <VesselProfilePage />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/voyages"
                    element={
                      <ProtectedRoute access={routeAccess('/voyages')}>
                        <VoyagesPage />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/port-calls"
                    element={
                      <ProtectedRoute access={routeAccess('/port-calls')}>
                        <PortCallsPage />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/terminals"
                    element={
                      <ProtectedRoute access={routeAccess('/terminals')}>
                        <TerminalsPage />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/berths"
                    element={
                      <ProtectedRoute access={routeAccess('/berths')}>
                        <BerthsPage />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/warehouses"
                    element={
                      <ProtectedRoute access={routeAccess('/warehouses')}>
                        <WarehousesPage />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/manifests"
                    element={
                      <ProtectedRoute access={routeAccess('/manifests')}>
                        <ManifestsPage />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/shipments"
                    element={
                      <ProtectedRoute access={routeAccess('/shipments')}>
                        <ShipmentsPage />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/cargo-items"
                    element={
                      <ProtectedRoute access={routeAccess('/cargo-items')}>
                        <CargoItemsPage />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/containers"
                    element={
                      <ProtectedRoute access={routeAccess('/containers')}>
                        <ContainersPage />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/tracking"
                    element={
                      <ProtectedRoute access={routeAccess('/tracking')}>
                        <TrackingPage />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/traders"
                    element={
                      <ProtectedRoute access={routeAccess('/traders')}>
                        <DirectoryPage preset="traders" />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/shipping-companies"
                    element={
                      <ProtectedRoute access={routeAccess('/shipping-companies')}>
                        <DirectoryPage preset="shipping_companies" />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/agents"
                    element={
                      <ProtectedRoute access={routeAccess('/agents')}>
                        <DirectoryPage preset="agents" />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/documents"
                    element={
                      <ProtectedRoute access={routeAccess('/documents')}>
                        <DocumentsPage />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/clearance"
                    element={
                      <ProtectedRoute access={routeAccess('/clearance')}>
                        <ClearancePage />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/delivery-orders"
                    element={
                      <ProtectedRoute access={routeAccess('/delivery-orders')}>
                        <DeliveryOrdersPage />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/reports"
                    element={
                      <ProtectedRoute access={routeAccess('/reports')}>
                        <ReportsPage />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/analytics"
                    element={
                      <ProtectedRoute access={routeAccess('/analytics')}>
                        <AnalyticsPage />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/admin/users"
                    element={
                      <ProtectedRoute access={routeAccess('/admin/users')}>
                        <UsersAdminPage />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/admin/roles"
                    element={
                      <ProtectedRoute access={routeAccess('/admin/roles')}>
                        <RolesAdminPage />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/admin/audit"
                    element={
                      <ProtectedRoute access={routeAccess('/admin/audit')}>
                        <AuditLogsPage />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/admin/settings"
                    element={
                      <ProtectedRoute access={routeAccess('/admin/settings')}>
                        <AdminSettingsPage />
                      </ProtectedRoute>
                    }
                  />

                  <Route
                    path="/portal"
                    element={
                      <ProtectedRoute access={routeAccess('/portal')}>
                        <PublicPortalPage />
                      </ProtectedRoute>
                    }
                  />

                  <Route path="*" element={<NotFoundPage />} />
                </Route>
              </Routes>
              </BrowserRouter>
            </ToastProvider>
          </AuthProvider>
        </LocaleProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
