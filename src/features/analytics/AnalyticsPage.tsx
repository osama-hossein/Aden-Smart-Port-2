import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Clock, Container as ContainerIcon, ShieldCheck, Warehouse as WarehouseIcon } from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import type { RlsSessionContext } from '../../lib/rbac/rls';
import { cn } from '../../lib/utils';
import {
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
  warehousesService,
} from '../../services';
import type {
  Berth,
  CargoItem,
  ClearanceWorkflow,
  Container,
  DocumentRecord,
  Organization,
  PortCall,
  PublicTrackingRecord,
  Shipment,
  Terminal,
  Vessel,
  Voyage,
  Warehouse,
} from '../../types/database';
import {
  computeDashboardMetrics,
  type DashboardDateRange,
} from '../dashboard/dashboardAnalytics';
import { formatCurrencyUsd } from '../cargo/cargoFormatters';

const GOLD_CHART_COLORS = ['#D4AF37', '#38BDF8', '#22C55E', '#F59E0B', '#A855F7', '#EF4444'];

export function AnalyticsPage() {
  const { localize, locale } = useLocale();
  const { role, user } = useAuth();

  const [dateRange, setDateRange] = useState<DashboardDateRange>('30d');
  const [vessels, setVessels] = useState<Vessel[]>([]);
  const [voyages, setVoyages] = useState<Voyage[]>([]);
  const [portCalls, setPortCalls] = useState<PortCall[]>([]);
  const [terminals, setTerminals] = useState<Terminal[]>([]);
  const [berths, setBerths] = useState<Berth[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [cargoItems, setCargoItems] = useState<CargoItem[]>([]);
  const [containers, setContainers] = useState<Container[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [clearances, setClearances] = useState<ClearanceWorkflow[]>([]);
  const [publicTracking, setPublicTracking] = useState<PublicTrackingRecord[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const session: RlsSessionContext = useMemo(
    () => ({ role, userId: user.uid, organizationId: user.organizationId }),
    [role, user.uid, user.organizationId]
  );

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [
        vslRes,
        voyRes,
        pcRes,
        termRes,
        brtRes,
        whRes,
        shpRes,
        crgRes,
        cntRes,
        orgRes,
        docRes,
        clrRes,
        pubRes,
      ] = await Promise.all([
        vesselsService.list({ session, pageSize: 100 }),
        voyagesService.list({ session, pageSize: 100 }),
        portCallsService.list({ session, pageSize: 100 }),
        terminalsService.list({ session, pageSize: 50 }),
        berthsService.list({ session, pageSize: 50 }),
        warehousesService.list({ session, pageSize: 50 }),
        shipmentsService.list({ session, pageSize: 200 }),
        cargoItemsService.list({ session, pageSize: 200 }),
        containersService.list({ session, pageSize: 200 }),
        organizationsService.list({ session, pageSize: 100 }),
        documentsService.list({ session, pageSize: 200 }),
        clearanceWorkflowsService.list({ session, pageSize: 100 }),
        publicTrackingService.list({ session, pageSize: 100 }),
      ]);
      setVessels(vslRes.items);
      setVoyages(voyRes.items);
      setPortCalls(pcRes.items);
      setTerminals(termRes.items);
      setBerths(brtRes.items);
      setWarehouses(whRes.items);
      setShipments(shpRes.items);
      setCargoItems(crgRes.items);
      setContainers(cntRes.items);
      setOrganizations(orgRes.items);
      setDocuments(docRes.items);
      setClearances(clrRes.items);
      setPublicTracking(pubRes.items);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : localize('Unable to load analytics metrics.', 'تعذر تحميل تحليلات الأداء.')
      );
    } finally {
      setIsLoading(false);
    }
  }, [session, localize]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const dashboardMetrics = useMemo(
    () =>
      computeDashboardMetrics(
        {
          vessels,
          voyages,
          portCalls,
          terminals,
          berths,
          shipments,
          cargoItems,
          containers,
          organizations,
          documents,
          clearanceWorkflows: clearances,
          publicTracking,
          auditLogs: [],
        },
        session,
        dateRange
      ),
    [
      vessels,
      voyages,
      portCalls,
      terminals,
      berths,
      shipments,
      cargoItems,
      containers,
      organizations,
      documents,
      clearances,
      publicTracking,
      session,
      dateRange,
    ]
  );

  const warehouseCapacityData = useMemo(
    () =>
      warehouses.map((w) => ({
        code: w.code,
        name: localize(w.nameEn, w.nameAr),
        usedPct: Math.round((w.usedCapacity / Math.max(1, w.totalCapacity)) * 100),
        remaining: Math.max(0, w.totalCapacity - w.usedCapacity),
      })),
    [warehouses, localize]
  );

  const containerStatusMix = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of containers) {
      counts.set(c.status, (counts.get(c.status) ?? 0) + 1);
    }
    return Array.from(counts.entries()).map(([status, count]) => ({
      name: status.replace(/_/g, ' '),
      value: count,
    }));
  }, [containers]);

  const clearanceRevenueSummary = useMemo(() => {
    const totalAssessed = clearances.reduce((s, c) => s + c.totalPayableUsd, 0);
    const settled = clearances.filter((c) => c.isPaid).reduce((s, c) => s + c.totalPayableUsd, 0);
    const avgDwell =
      containers.length > 0
        ? (containers.reduce((s, c) => s + c.dwellDays, 0) / containers.length).toFixed(1)
        : '0.0';
    return {
      totalAssessed,
      settled,
      avgDwell,
      berthUtilizationAvg:
        berths.length > 0
          ? Math.round(
              (berths.filter((b) => b.status === 'occupied' || b.status === 'reserved').length /
                berths.length) *
                100
            )
          : 0,
    };
  }, [clearances, containers, berths]);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
            {localize('Terminal Performance & Throughput Intelligence', 'ذكاء الأعمال وكفاءة المحطات')}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            {localize('Port Analytics Suite', 'منظومة التحليلات البحرية')}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {localize(
              'Interactive throughput, berth occupancy, warehouse capacity, container dwell, and revenue settlement metrics.',
              'مؤشرات تفاعلية لحجم المناولة وإشغال الأرصفة والمستودعات ومكوث الحاويات وسداد الرسوم.'
            )}
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-border bg-card p-1 text-xs">
          {(['7d', '30d', '90d', 'all'] as DashboardDateRange[]).map((rng) => (
            <button
              key={rng}
              type="button"
              onClick={() => setDateRange(rng)}
              className={cn(
                'rounded-md px-3 py-1.5 font-mono font-medium transition-colors',
                dateRange === rng
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {rng.toUpperCase()}
            </button>
          ))}
        </div>
      </header>

      {error && (
        <div className="rounded-xl border border-status-critical/40 bg-status-critical/10 px-4 py-3 text-xs text-status-critical">
          {error}
        </div>
      )}

      {/* Executive Performance KPI Row */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{localize('Mean Container Dwell', 'متوسط مكوث الحاوية')}</span>
            <Clock className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-foreground" dir="ltr">
            {clearanceRevenueSummary.avgDwell} {localize('days', 'يوم')}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{localize('Active Quay Occupancy', 'نسبة إشغال الأرصفة')}</span>
            <BarChart3 className="h-4 w-4 text-status-info" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-foreground" dir="ltr">
            {clearanceRevenueSummary.berthUtilizationAvg}%
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{localize('Assessed Port & Duty Dues', 'إجمالي الرسوم المقدرة')}</span>
            <ShieldCheck className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-primary" dir="ltr">
            {formatCurrencyUsd(clearanceRevenueSummary.totalAssessed)}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>{localize('Settled Dues Collected', 'الرسوم المسددة فعلياً')}</span>
            <ContainerIcon className="h-4 w-4 text-status-nominal" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-status-nominal" dir="ltr">
            {formatCurrencyUsd(clearanceRevenueSummary.settled)}
          </p>
        </div>
      </section>

      {isLoading ? (
        <div className="rounded-xl border border-border bg-card p-12 text-center text-xs text-muted-foreground">
          {localize('Rendering analytical charts...', 'جاري تجهيز الرسوم التحليلية...')}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Chart 1: Cargo Volume & TEU Throughput */}
          <section className="rounded-xl border border-border bg-card p-5">
            <h2 className="text-sm font-semibold text-foreground">
              {localize('Cargo Volume (MT) & TEU Throughput Trend', 'اتجاه مناولة البضائع (طن) والحاويات (TEU)')}
            </h2>
            <div className="mt-4 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={dashboardMetrics.cargoVolumeTrends}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                  <XAxis
                    dataKey={locale === 'ar' ? 'labelAr' : 'labelEn'}
                    tick={{ fontSize: 11, fill: '#94A3B8' }}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      borderColor: '#1E293B',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="volumeMt"
                    name={localize('Volume (MT)', 'الحجم (طن)')}
                    stroke="#D4AF37"
                    fill="#D4AF37"
                    fillOpacity={0.22}
                  />
                  <Area
                    type="monotone"
                    dataKey="teus"
                    name={localize('TEUs', 'حاويات مكافئة')}
                    stroke="#38BDF8"
                    fill="#38BDF8"
                    fillOpacity={0.18}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Chart 2: Warehouse & Yard Storage Utilization */}
          <section className="rounded-xl border border-border bg-card p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <WarehouseIcon className="h-4 w-4 text-primary" />
              {localize('Warehouse & Yard Occupancy (%)', 'نسب إشغال المستودعات والساحات (%)')}
            </h2>
            <div className="mt-4 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={warehouseCapacityData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: '#94A3B8' }} />
                  <YAxis
                    type="category"
                    dataKey="code"
                    width={90}
                    tick={{ fontSize: 11, fill: '#94A3B8' }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      borderColor: '#1E293B',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="usedPct"
                    name={localize('Occupancy %', 'نسبة الإشغال %')}
                    fill="#D4AF37"
                    radius={[0, 4, 4, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Chart 3: Berth Utilization & Max Draft Profile */}
          <section className="rounded-xl border border-border bg-card p-5">
            <h2 className="text-sm font-semibold text-foreground">
              {localize('Berth Occupancy by Quay (%)', 'معدل إشغال الأرصفة حسب المحطة (%)')}
            </h2>
            <div className="mt-4 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dashboardMetrics.berthUtilization}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.18)" />
                  <XAxis dataKey="berthCode" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#94A3B8' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      borderColor: '#1E293B',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="utilizationPct"
                    name={localize('Utilization %', 'نسبة الاستخدام %')}
                    fill="#38BDF8"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Chart 4: Container Yard Status Mix */}
          <section className="rounded-xl border border-border bg-card p-5">
            <h2 className="text-sm font-semibold text-foreground">
              {localize('Container Inventory Distribution', 'توزيع حالة مخزون الحاويات')}
            </h2>
            <div className="mt-4 h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={containerStatusMix}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={58}
                    outerRadius={92}
                    paddingAngle={3}
                  >
                    {containerStatusMix.map((_, idx) => (
                      <Cell
                        key={idx}
                        fill={GOLD_CHART_COLORS[idx % GOLD_CHART_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      borderColor: '#1E293B',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
