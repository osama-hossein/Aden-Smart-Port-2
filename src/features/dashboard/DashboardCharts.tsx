import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useLocale } from '../../app/providers/LocaleProvider';
import { useTheme } from '../../app/providers/ThemeProvider';
import { cn } from '../../lib/utils';
import type {
  DashboardAnalyticsSnapshot,
  DashboardDateRange,
} from './dashboardAnalytics';

interface DashboardChartsProps {
  analytics: DashboardAnalyticsSnapshot;
  dateRange: DashboardDateRange;
  isLoading: boolean;
}

interface ChartPalette {
  gold: string;
  blue: string;
  teal: string;
  slate: string;
  amber: string;
  grid: string;
  tick: string;
  tooltipBg: string;
  tooltipBorder: string;
  text: string;
  muted: string;
}

function getChartPalette(theme: 'dark' | 'light'): ChartPalette {
  if (theme === 'dark') {
    return {
      gold: '#c8ab6f',
      blue: '#60a5fa',
      teal: '#2dd4bf',
      slate: '#94a3b8',
      amber: '#fbbf24',
      grid: '#1d2b44',
      tick: '#8f9fb6',
      tooltipBg: '#101b30',
      tooltipBorder: '#23334f',
      text: '#eef1f6',
      muted: '#8f9fb6',
    };
  }
  return {
    gold: '#9a7b3c',
    blue: '#1d4ed8',
    teal: '#0f766e',
    slate: '#64748b',
    amber: '#b45309',
    grid: '#dce2ec',
    tick: '#526075',
    tooltipBg: '#ffffff',
    tooltipBorder: '#d0d8e4',
    text: '#0b1322',
    muted: '#526075',
  };
}

function ChartCard({
  title,
  subtitle,
  action,
  children,
  className,
}: {
  title: string;
  subtitle: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <article
      className={cn(
        'flex flex-col rounded-lg border border-border bg-card p-5 min-w-0',
        className
      )}
    >
      <header className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-0.5 min-w-0">
          <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>
        {action}
      </header>
      <div className="flex-1 min-w-0">{children}</div>
    </article>
  );
}

function RestrictedAnalyticsNotice({
  title,
  description,
  ctaLabel,
}: {
  title: string;
  description: string;
  ctaLabel: string;
}) {
  return (
    <div className="flex h-[240px] flex-col items-center justify-center rounded-md border border-dashed border-border bg-secondary/25 px-6 text-center">
      <Lock className="mb-2.5 h-5 w-5 text-muted-foreground" aria-hidden="true" />
      <p className="text-sm font-medium text-foreground">{title}</p>
      <p className="mt-1 max-w-sm text-xs text-muted-foreground">{description}</p>
      <Link
        to="/portal"
        className="mt-3 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium text-primary hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {ctaLabel}
      </Link>
    </div>
  );
}

export function DashboardCharts({
  analytics,
  dateRange,
  isLoading,
}: DashboardChartsProps) {
  const { locale, isRtl, localize } = useLocale();
  const { theme } = useTheme();
  const [vesselChartMode, setVesselChartMode] = useState<'area' | 'bar'>('area');
  const palette = getChartPalette(theme);

  if (isLoading) {
    return (
      <section
        aria-label={localize('Port analytics charts', 'الرسوم البيانية لمؤشرات الميناء')}
        className="grid gap-4 lg:grid-cols-2"
      >
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="h-[320px] animate-pulse rounded-lg border border-border bg-card p-5"
          />
        ))}
      </section>
    );
  }

  const labelField = locale === 'ar' ? 'labelAr' : 'labelEn';
  const nameField = locale === 'ar' ? 'nameAr' : 'nameEn';
  const categoryColors = [
    palette.gold,
    palette.blue,
    palette.teal,
    palette.amber,
    palette.slate,
  ];

  const tooltipContentStyle: React.CSSProperties = {
    backgroundColor: palette.tooltipBg,
    borderColor: palette.tooltipBorder,
    borderRadius: '0.5rem',
    color: palette.text,
    fontSize: '12px',
    direction: isRtl ? 'rtl' : 'ltr',
    textAlign: isRtl ? 'right' : 'left',
  };

  const rangeLabel =
    dateRange === '7d'
      ? localize('Last 7 days', 'آخر 7 أيام')
      : dateRange === '30d'
        ? localize('Last 30 days', 'آخر 30 يوماً')
        : dateRange === '90d'
          ? localize('Last 90 days', 'آخر 90 يوماً')
          : localize('6-Month Horizon', 'النطاق الشامل');

  const isPublic = analytics.scopeMode === 'public';

  return (
    <section
      aria-label={localize('Port analytics charts', 'الرسوم البيانية لمؤشرات الميناء')}
      className="space-y-4"
    >
      {/* Row 1: Vessel Arrivals vs Departures + Monthly Cargo Volume & Handling Trends */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Chart 1: Vessel Arrivals vs Departures */}
        <ChartCard
          title={localize(
            'Vessel Arrivals vs. Departures',
            'حركة السفن: الوصول مقابل المغادرة'
          )}
          subtitle={localize(
            `Scheduled and completed movements · ${rangeLabel}`,
            `حركات الوصول والمغادرة · ${rangeLabel}`
          )}
          action={
            <div className="inline-flex items-center gap-1 rounded-md border border-border bg-secondary/70 p-0.5">
              <button
                type="button"
                aria-pressed={vesselChartMode === 'area'}
                onClick={() => setVesselChartMode('area')}
                className={cn(
                  'rounded px-2 py-1 text-[11px] font-medium transition-colors',
                  vesselChartMode === 'area'
                    ? 'bg-card text-primary shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {localize('Area', 'مساحة')}
              </button>
              <button
                type="button"
                aria-pressed={vesselChartMode === 'bar'}
                onClick={() => setVesselChartMode('bar')}
                className={cn(
                  'rounded px-2 py-1 text-[11px] font-medium transition-colors',
                  vesselChartMode === 'bar'
                    ? 'bg-card text-primary shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {localize('Bar', 'أعمدة')}
              </button>
            </div>
          }
        >
          <div className="mb-3 flex items-center gap-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-xs"
                style={{ backgroundColor: palette.gold }}
              />
              {localize('Arrivals', 'الوصول')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-xs"
                style={{ backgroundColor: palette.blue }}
              />
              {localize('Departures', 'المغادرة')}
            </span>
          </div>

          <div dir="ltr" className="h-[240px] w-full min-w-0">
            <ResponsiveContainer width="100%" height={240}>
              {vesselChartMode === 'area' ? (
                <AreaChart
                  data={analytics.arrivalsVsDepartures}
                  margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="adenArrivalsGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={palette.gold} stopOpacity={0.35} />
                      <stop offset="95%" stopColor={palette.gold} stopOpacity={0.02} />
                    </linearGradient>
                    <linearGradient id="adenDeparturesGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={palette.blue} stopOpacity={0.3} />
                      <stop offset="95%" stopColor={palette.blue} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} vertical={false} />
                  <XAxis
                    dataKey={labelField}
                    reversed={isRtl}
                    tick={{ fill: palette.tick, fontSize: 11 }}
                    axisLine={{ stroke: palette.grid }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: palette.tick, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={tooltipContentStyle} />
                  <Area
                    type="monotone"
                    dataKey="arrivals"
                    name={localize('Arrivals', 'الوصول')}
                    stroke={palette.gold}
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#adenArrivalsGrad)"
                    isAnimationActive={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="departures"
                    name={localize('Departures', 'المغادرة')}
                    stroke={palette.blue}
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#adenDeparturesGrad)"
                    isAnimationActive={false}
                  />
                </AreaChart>
              ) : (
                <BarChart
                  data={analytics.arrivalsVsDepartures}
                  margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} vertical={false} />
                  <XAxis
                    dataKey={labelField}
                    reversed={isRtl}
                    tick={{ fill: palette.tick, fontSize: 11 }}
                    axisLine={{ stroke: palette.grid }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: palette.tick, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={tooltipContentStyle} />
                  <Bar
                    dataKey="arrivals"
                    name={localize('Arrivals', 'الوصول')}
                    fill={palette.gold}
                    radius={[3, 3, 0, 0]}
                    maxBarSize={24}
                    isAnimationActive={false}
                  />
                  <Bar
                    dataKey="departures"
                    name={localize('Departures', 'المغادرة')}
                    fill={palette.blue}
                    radius={[3, 3, 0, 0]}
                    maxBarSize={24}
                    isAnimationActive={false}
                  />
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </ChartCard>

        {/* Chart 2: Cargo Volume & Handling Trends */}
        <ChartCard
          title={localize(
            'Cargo Volume & Handling Trends',
            'اتجاهات حجم البضائع والمناولة'
          )}
          subtitle={localize(
            `Gross tonnage (MT) & container throughput (TEU) · ${rangeLabel}`,
            `الوزن الإجمالي (طن) ومناولة الحاويات (TEU) · ${rangeLabel}`
          )}
        >
          {isPublic ? (
            <RestrictedAnalyticsNotice
              title={localize(
                'Commercial Cargo Tonnage Restricted',
                'بيانات الأوزان التجارية مقيدة'
              )}
              description={localize(
                'Detailed tonnage and TEU throughput trends are accessible to authorized port personnel and registered importers.',
                'اتجاهات الأوزان والحاويات التفصيلية متاحة لطاقم الميناء والمستوردين المعتمدين فقط.'
              )}
              ctaLabel={localize('Open Public Portal', 'انتقل إلى البوابة العامة')}
            />
          ) : (
            <>
              <div className="mb-3 flex items-center gap-4 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-xs"
                    style={{ backgroundColor: palette.teal }}
                  />
                  {localize('Tonnage (MT)', 'الوزن (طن)')}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className="h-2 w-2 rounded-xs"
                    style={{ backgroundColor: palette.gold }}
                  />
                  {localize('Container TEUs', 'الحاويات (TEU)')}
                </span>
              </div>
              <div dir="ltr" className="h-[240px] w-full min-w-0">
                <ResponsiveContainer width="100%" height={240}>
                  <ComposedChart
                    data={analytics.cargoVolumeTrends}
                    margin={{ top: 8, right: 8, left: -6, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} vertical={false} />
                    <XAxis
                      dataKey={labelField}
                      reversed={isRtl}
                      tick={{ fill: palette.tick, fontSize: 11 }}
                      axisLine={{ stroke: palette.grid }}
                      tickLine={false}
                    />
                    <YAxis
                      yAxisId="left"
                      tick={{ fill: palette.tick, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tick={{ fill: palette.tick, fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip contentStyle={tooltipContentStyle} />
                    <Bar
                      yAxisId="left"
                      dataKey="volumeMt"
                      name={localize('Volume (MT)', 'الوزن (طن)')}
                      fill={palette.teal}
                      radius={[3, 3, 0, 0]}
                      maxBarSize={28}
                      isAnimationActive={false}
                    />
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="teus"
                      name={localize('TEUs', 'حاوية قياسية')}
                      stroke={palette.gold}
                      strokeWidth={2}
                      dot={{ r: 3, fill: palette.gold }}
                      isAnimationActive={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </>
          )}
        </ChartCard>
      </div>

      {/* Row 2: Berth Utilization % + Cargo Categories & Shipment Status */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Chart 3: Berth Utilization % */}
        <ChartCard
          className="lg:col-span-5"
          title={localize('Berth Utilization %', 'نسبة إشغال الأرصفة (%)')}
          subtitle={localize(
            'Quay occupancy rate across Port of Aden terminals',
            'معدلات الإشغال عبر محطات أرصفة ميناء عدن'
          )}
        >
          <div className="mb-3 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-xs"
                style={{ backgroundColor: palette.gold }}
              />
              {localize('Occupied ≥75%', 'مشغول ≥75%')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-xs"
                style={{ backgroundColor: palette.blue }}
              />
              {localize('Reserved', 'محجوز')}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="h-2 w-2 rounded-xs"
                style={{ backgroundColor: palette.teal }}
              />
              {localize('Available', 'متاح')}
            </span>
          </div>

          <div dir="ltr" className="h-[240px] w-full min-w-0">
            <ResponsiveContainer width="100%" height={240}>
              <BarChart
                data={analytics.berthUtilization}
                margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} vertical={false} />
                <XAxis
                  dataKey="berthCode"
                  reversed={isRtl}
                  tick={{ fill: palette.tick, fontSize: 11 }}
                  axisLine={{ stroke: palette.grid }}
                  tickLine={false}
                />
                <YAxis
                  domain={[0, 100]}
                  tickFormatter={(v) => `${v}%`}
                  tick={{ fill: palette.tick, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={tooltipContentStyle}
                  formatter={(value) => [
                    `${value ?? 0}%`,
                    localize('Utilization', 'نسبة الإشغال'),
                  ]}
                />
                <Bar
                  dataKey="utilizationPct"
                  name={localize('Utilization %', 'الإشغال %')}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={32}
                  isAnimationActive={false}
                >
                  {analytics.berthUtilization.map((entry) => {
                    const color =
                      entry.status === 'occupied'
                        ? palette.gold
                        : entry.status === 'reserved'
                          ? palette.blue
                          : entry.status === 'maintenance'
                            ? palette.amber
                            : palette.teal;
                    return <Cell key={entry.berthId} fill={color} />;
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        {/* Chart 4: Cargo Categories & Shipment Status Distribution */}
        <ChartCard
          className="lg:col-span-7"
          title={localize(
            'Cargo Categories & Shipment Status',
            'تصنيف البضائع وحالات الشحنات'
          )}
          subtitle={localize(
            'Commodity tonnage share paired with active B/L clearance stages',
            'توزيع الأوزان حسب نوع البضاعة ومراحل الشحنات النشطة'
          )}
        >
          {isPublic ? (
            <RestrictedAnalyticsNotice
              title={localize(
                'Cargo Manifest Breakdown Restricted',
                'تفاصيل البضائع والشحنات مقيدة'
              )}
              description={localize(
                'Sign in with a Trader or Port Operations role to inspect commodity shares and shipment clearance stages.',
                'يرجى تسجيل الدخول بصلاحية تاجر أو طاقم الميناء لعرض توزيع البضائع ومراحل التخليص.'
              )}
              ctaLabel={localize('Track Public Container', 'تتبع حاوية عامة')}
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {/* Left: Cargo Categories Donut + Clean Share Table */}
              <div className="flex flex-col justify-between min-w-0">
                <p className="mb-2 text-xs font-medium text-muted-foreground">
                  {localize('Commodity Mix (MT)', 'توزيع السلع (طن)')}
                </p>
                <div dir="ltr" className="h-[155px] w-full min-w-0">
                  <ResponsiveContainer width="100%" height={155}>
                    <PieChart>
                      <Pie
                        data={analytics.cargoCategories}
                        dataKey="weightMt"
                        nameKey={labelField}
                        innerRadius={40}
                        outerRadius={64}
                        paddingAngle={2}
                        isAnimationActive={false}
                      >
                        {analytics.cargoCategories.map((entry, idx) => (
                          <Cell
                            key={entry.key}
                            fill={categoryColors[idx % categoryColors.length]}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={tooltipContentStyle}
                        formatter={(val) => [`${val ?? 0} MT`, localize('Weight', 'الوزن')]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-2 space-y-1.5 border-t border-border pt-2.5">
                  {analytics.cargoCategories.map((cat, idx) => (
                    <div
                      key={cat.key}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="flex items-center gap-2 truncate text-foreground">
                        <span
                          className="h-2 w-2 shrink-0 rounded-xs"
                          style={{
                            backgroundColor:
                              categoryColors[idx % categoryColors.length],
                          }}
                        />
                        <span className="truncate">
                          {localize(cat.labelEn, cat.labelAr)}
                        </span>
                      </span>
                      <span
                        className="font-mono text-xs tabular-nums text-muted-foreground shrink-0"
                        dir="ltr"
                      >
                        {cat.weightMt.toLocaleString()} MT · {cat.sharePct}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Right: Shipment Status Distribution BarChart */}
              <div className="flex flex-col min-w-0">
                <p className="mb-2 text-xs font-medium text-muted-foreground">
                  {localize('Shipment Status Distribution', 'توزيع حالات الشحنات')}
                </p>
                <div dir="ltr" className="h-[225px] w-full min-w-0">
                  <ResponsiveContainer width="100%" height={225}>
                    <BarChart
                      data={analytics.shipmentStatuses}
                      layout="vertical"
                      margin={{
                        top: 4,
                        right: isRtl ? 8 : 12,
                        left: isRtl ? 12 : 4,
                        bottom: 4,
                      }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} horizontal={false} />
                      <XAxis
                        type="number"
                        allowDecimals={false}
                        reversed={isRtl}
                        tick={{ fill: palette.tick, fontSize: 11 }}
                        axisLine={{ stroke: palette.grid }}
                        tickLine={false}
                      />
                      <YAxis
                        type="category"
                        dataKey={labelField}
                        orientation={isRtl ? 'right' : 'left'}
                        width={126}
                        tick={{
                          fill: palette.tick,
                          fontSize: 11,
                          textAnchor: isRtl ? 'start' : 'end',
                          dx: isRtl ? 6 : -4,
                        }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <Tooltip contentStyle={tooltipContentStyle} />
                      <Bar
                        dataKey="count"
                        name={localize('Shipments', 'الشحنات')}
                        fill={palette.blue}
                        radius={isRtl ? [3, 0, 0, 3] : [0, 3, 3, 0]}
                        maxBarSize={20}
                        isAnimationActive={false}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          )}
        </ChartCard>
      </div>

      {/* Row 3: Imports by Country of Origin + Top Shipping Lines */}
      <div className="grid gap-4 lg:grid-cols-2">
        {/* Chart 5a: Imports by Country of Origin */}
        <ChartCard
          title={localize('Imports by Country of Origin', 'الواردات حسب بلد المنشأ')}
          subtitle={localize(
            `Manifested cargo tonnage scaled to ${rangeLabel}`,
            `أوزان البضائع الواردة حسب المنشأ · ${rangeLabel}`
          )}
        >
          {isPublic ? (
            <RestrictedAnalyticsNotice
              title={localize(
                'Import Origin Ledger Restricted',
                'سجل بلدان المنشأ مقيد'
              )}
              description={localize(
                'Country-of-origin trade volume metrics are available to authorized commercial importers and port analysts.',
                'إحصاءات الواردات حسب بلد المنشأ متاحة للمستوردين المعتمدين ومحللي الميناء.'
              )}
              ctaLabel={localize('Open Public Portal', 'انتقل إلى البوابة العامة')}
            />
          ) : (
            <div dir="ltr" className="h-[240px] w-full min-w-0">
              <ResponsiveContainer width="100%" height={240}>
                <BarChart
                  data={analytics.importsByOrigin}
                  margin={{ top: 8, right: 8, left: -6, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} vertical={false} />
                  <XAxis
                    dataKey={labelField}
                    reversed={isRtl}
                    tick={{ fill: palette.tick, fontSize: 11 }}
                    axisLine={{ stroke: palette.grid }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: palette.tick, fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={tooltipContentStyle}
                    formatter={(val) => [
                      `${Number(val ?? 0).toLocaleString()} MT`,
                      localize('Weight', 'الوزن'),
                    ]}
                  />
                  <Bar
                    dataKey="weightMt"
                    name={localize('Import Weight (MT)', 'الوزن (طن)')}
                    fill={palette.gold}
                    radius={[3, 3, 0, 0]}
                    maxBarSize={36}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </ChartCard>

        {/* Chart 5b: Top Shipping Lines */}
        <ChartCard
          title={localize('Top Shipping Lines', 'أبرز خطوط الملاحة')}
          subtitle={localize(
            `Carrier cargo volume (MT) & scheduled port calls · ${rangeLabel}`,
            `حجم مناولة الخطوط الملاحية (طن) والرحلات · ${rangeLabel}`
          )}
        >
          <div dir="ltr" className="h-[240px] w-full min-w-0">
            <ResponsiveContainer width="100%" height={240}>
              <BarChart
                data={analytics.topShippingLines}
                layout="vertical"
                margin={{
                  top: 8,
                  right: isRtl ? 8 : 16,
                  left: isRtl ? 16 : 4,
                  bottom: 0,
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} horizontal={false} />
                <XAxis
                  type="number"
                  reversed={isRtl}
                  tick={{ fill: palette.tick, fontSize: 11 }}
                  axisLine={{ stroke: palette.grid }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey={nameField}
                  orientation={isRtl ? 'right' : 'left'}
                  width={150}
                  tick={{
                    fill: palette.tick,
                    fontSize: 11,
                    textAnchor: isRtl ? 'start' : 'end',
                    dx: isRtl ? 6 : -4,
                  }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={tooltipContentStyle}
                  formatter={(val) => [
                    `${Number(val ?? 0).toLocaleString()} MT`,
                    localize('Handled Volume', 'الحجم المناول'),
                  ]}
                />
                <Bar
                  dataKey="cargoMt"
                  name={localize('Cargo (MT)', 'البضائع (طن)')}
                  fill={palette.teal}
                  radius={isRtl ? [3, 0, 0, 3] : [0, 3, 3, 0]}
                  maxBarSize={22}
                  isAnimationActive={false}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>
      </div>
    </section>
  );
}
