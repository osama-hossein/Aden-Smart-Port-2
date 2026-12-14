import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, RotateCw } from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import type { RlsSessionContext } from '../../lib/rbac/rls';
import {
  auditService,
  berthsService,
  cargoItemsService,
  clearanceWorkflowsService,
  containersService,
  documentsService,
  organizationsService,
  portCallsService,
  publicTrackingService,
  shipmentsService,
  terminalsService,
  vesselsService,
  voyagesService,
} from '../../services';
import { UserRole } from '../../types/database';
import {
  computeDashboardMetrics,
  type DashboardDateRange,
  type DashboardRawData,
} from './dashboardAnalytics';
import { DashboardCharts } from './DashboardCharts';
import { DashboardHeader } from './DashboardHeader';
import { KpiGrid } from './KpiGrid';
import { OperationalFeedAndSchedule } from './OperationalFeedAndSchedule';

const EMPTY_RAW_DATA: DashboardRawData = {
  vessels: [],
  voyages: [],
  portCalls: [],
  terminals: [],
  berths: [],
  shipments: [],
  cargoItems: [],
  containers: [],
  organizations: [],
  documents: [],
  clearanceWorkflows: [],
  publicTracking: [],
  auditLogs: [],
};

export function DashboardPage() {
  const { localize } = useLocale();
  const { role, user, isLoading: authLoading } = useAuth();
  const [dateRange, setDateRange] = useState<DashboardDateRange>('7d');
  const [rawData, setRawData] = useState<DashboardRawData>(EMPTY_RAW_DATA);
  const [isLoadingData, setIsLoadingData] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const session: RlsSessionContext = useMemo(
    () => ({
      role,
      userId: user.uid,
      organizationId: user.organizationId,
    }),
    [role, user.uid, user.organizationId]
  );

  const loadDashboardData = useCallback(async () => {
    setIsLoadingData(true);
    setLoadError(null);

    try {
      const isPublic = role === UserRole.PUBLIC_VISITOR;
      const canReadAudit =
        role === UserRole.SUPER_ADMIN || role === UserRole.PORT_ADMIN;

      const [
        vesselsRes,
        voyagesRes,
        portCallsRes,
        terminalsRes,
        berthsRes,
        publicTrackingRes,
        shipmentsRes,
        cargoItemsRes,
        containersRes,
        organizationsRes,
        documentsRes,
        clearancesRes,
        auditLogsRes,
      ] = await Promise.all([
        vesselsService.list({ session, pageSize: 100 }),
        voyagesService.list({ session, pageSize: 100 }),
        portCallsService.list({ session, pageSize: 100 }),
        terminalsService.list({ session, pageSize: 100 }),
        berthsService.list({ session, pageSize: 100 }),
        publicTrackingService.list({ session, pageSize: 100 }),
        isPublic
          ? Promise.resolve({ items: [] })
          : shipmentsService.list({ session, pageSize: 100 }),
        isPublic
          ? Promise.resolve({ items: [] })
          : cargoItemsService.list({ session, pageSize: 100 }),
        isPublic
          ? Promise.resolve({ items: [] })
          : containersService.list({ session, pageSize: 100 }),
        isPublic
          ? Promise.resolve({ items: [] })
          : organizationsService.list({ session, pageSize: 100 }),
        isPublic
          ? Promise.resolve({ items: [] })
          : documentsService.list({ session, pageSize: 100 }),
        isPublic
          ? Promise.resolve({ items: [] })
          : clearanceWorkflowsService.list({ session, pageSize: 100 }),
        canReadAudit
          ? auditService.list({
              session,
              pageSize: 20,
              sortBy: 'timestamp',
              sortOrder: 'desc',
            })
          : Promise.resolve({ items: [] }),
      ]);

      setRawData({
        vessels: vesselsRes.items,
        voyages: voyagesRes.items,
        portCalls: portCallsRes.items,
        terminals: terminalsRes.items,
        berths: berthsRes.items,
        publicTracking: publicTrackingRes.items,
        shipments: shipmentsRes.items,
        cargoItems: cargoItemsRes.items,
        containers: containersRes.items,
        organizations: organizationsRes.items,
        documents: documentsRes.items,
        clearanceWorkflows: clearancesRes.items,
        auditLogs: auditLogsRes.items,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : localize(
              'Unable to load port operational records.',
              'تعذر تحميل بيانات عمليات الميناء.'
            );
      setLoadError(msg);
    } finally {
      setIsLoadingData(false);
    }
  }, [role, session, localize]);

  useEffect(() => {
    void loadDashboardData();
  }, [loadDashboardData]);

  const analytics = useMemo(
    () => computeDashboardMetrics(rawData, session, dateRange),
    [rawData, session, dateRange]
  );

  const showLoading = authLoading || isLoadingData;

  return (
    <div className="space-y-6">
      <DashboardHeader
        dateRange={dateRange}
        onDateRangeChange={setDateRange}
        scopeMode={analytics.scopeMode}
      />

      {loadError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-xs text-foreground"
        >
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="h-4 w-4 text-status-critical shrink-0" aria-hidden="true" />
            <span>{loadError}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadDashboardData()}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 font-medium hover:bg-secondary"
          >
            <RotateCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{localize('Retry', 'إعادة المحاولة')}</span>
          </button>
        </div>
      )}

      <KpiGrid kpis={analytics.kpis} isLoading={showLoading} />

      <DashboardCharts
        analytics={analytics}
        dateRange={dateRange}
        isLoading={showLoading}
      />

      <OperationalFeedAndSchedule analytics={analytics} isLoading={showLoading} />
    </div>
  );
}
