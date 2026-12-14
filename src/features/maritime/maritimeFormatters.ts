import {
  Anchor,
  Ban,
  CheckCircle2,
  Clock,
  Navigation,
  ShieldAlert,
  Ship,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type {
  BerthStatus,
  OperationalStatus,
  PilotageLogEntry,
  PortCallStatus,
  TerminalType,
  VesselOperationalStatus,
  VesselType,
  VoyageStatus,
  WarehouseType,
} from '../../types/database';

export type LocalizeFn = (en: string, ar: string) => string;

export interface StatusVisualMeta {
  label: string;
  icon: LucideIcon;
  colorClass: string;
}

export function formatAstDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Aden',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

export function formatAstShortTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Aden',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(d);
}

export function toDatetimeLocalValue(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  // Format in Asia/Aden (UTC+3) so operators edit Aden port time consistently
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Aden',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
}

export function fromDatetimeLocalToAdenIso(localValue: string): string {
  if (!localValue) return '';
  // Treat operator-entered wall clock as AST (UTC+03:00)
  const parsed = new Date(`${localValue}:00+03:00`);
  if (Number.isNaN(parsed.getTime())) return localValue;
  return parsed.toISOString();
}

export const VESSEL_TYPE_OPTIONS: VesselType[] = [
  'container',
  'bulk_carrier',
  'general_cargo',
  'oil_tanker',
  'roro',
  'lpg_carrier',
  'passenger_ferry',
  'tug_pilot',
];

export function getVesselTypeLabel(type: VesselType, localize: LocalizeFn): string {
  switch (type) {
    case 'container':
      return localize('Container Ship', 'سفينة حاويات');
    case 'bulk_carrier':
      return localize('Bulk Carrier', 'ناقلة صب جاف');
    case 'general_cargo':
      return localize('General Cargo', 'بضائع عامة');
    case 'oil_tanker':
      return localize('Oil Tanker', 'ناقلة نفط');
    case 'roro':
      return localize('Ro-Ro', 'سفينة دحرجة');
    case 'lpg_carrier':
      return localize('LPG Carrier', 'ناقلة غاز مسال');
    case 'passenger_ferry':
      return localize('Passenger Ferry', 'عبارة ركاب');
    case 'tug_pilot':
      return localize('Tug / Pilot Craft', 'قاطرة / قارب إرشاد');
  }
}

export const VESSEL_STATUS_OPTIONS: VesselOperationalStatus[] = [
  'en_route',
  'approaching',
  'anchorage',
  'berthed',
  'cargo_ops',
  'departing',
  'departed',
  'detained',
];

export function getVesselStatusMeta(
  status: VesselOperationalStatus,
  localize: LocalizeFn
): StatusVisualMeta {
  switch (status) {
    case 'cargo_ops':
      return {
        label: localize('Cargo Ops', 'قيد المناولة'),
        icon: CheckCircle2,
        colorClass: 'text-status-nominal',
      };
    case 'berthed':
      return {
        label: localize('Berthed', 'راسية على الرصيف'),
        icon: CheckCircle2,
        colorClass: 'text-status-nominal',
      };
    case 'anchorage':
      return {
        label: localize('At Anchorage', 'بمنطقة المخطاف'),
        icon: Anchor,
        colorClass: 'text-status-warning',
      };
    case 'approaching':
      return {
        label: localize('Approaching', 'في مرحلة الاقتراب'),
        icon: Navigation,
        colorClass: 'text-status-info',
      };
    case 'en_route':
      return {
        label: localize('En Route', 'في عرض البحر'),
        icon: Ship,
        colorClass: 'text-status-info',
      };
    case 'departing':
      return {
        label: localize('Departing', 'تستعد للمغادرة'),
        icon: Clock,
        colorClass: 'text-muted-foreground',
      };
    case 'departed':
      return {
        label: localize('Departed', 'مغادرة'),
        icon: Clock,
        colorClass: 'text-muted-foreground',
      };
    case 'detained':
      return {
        label: localize('Detained', 'محتجزة'),
        icon: ShieldAlert,
        colorClass: 'text-status-critical',
      };
  }
}

export const PORT_CALL_STATUS_FILTER_OPTIONS: Array<{
  value: PortCallStatus;
  labelEn: string;
  labelAr: string;
}> = [
  { value: 'scheduled', labelEn: 'Scheduled', labelAr: 'مجدولة' },
  { value: 'approaching', labelEn: 'Approaching', labelAr: 'مقتربة' },
  { value: 'arrived', labelEn: 'Arrived', labelAr: 'وصلت الميناء' },
  { value: 'anchored', labelEn: 'Anchored', labelAr: 'بالمخطاف' },
  { value: 'berthed', labelEn: 'Berthed', labelAr: 'راسية' },
  { value: 'working_cargo', labelEn: 'Operations in Progress', labelAr: 'العمليات جارية' },
  { value: 'completed', labelEn: 'Completed', labelAr: 'مكتملة' },
  { value: 'departed', labelEn: 'Departed', labelAr: 'مغادرة' },
  { value: 'cancelled', labelEn: 'Cancelled', labelAr: 'ملغاة' },
];

export function getPortCallStatusMeta(
  status: PortCallStatus,
  localize: LocalizeFn
): StatusVisualMeta {
  switch (status) {
    case 'working_cargo':
      return {
        label: localize('Operations in Progress', 'العمليات جارية'),
        icon: CheckCircle2,
        colorClass: 'text-status-nominal',
      };
    case 'berthed':
    case 'ready_to_sail':
      return {
        label:
          status === 'ready_to_sail'
            ? localize('Ready to Sail', 'جاهزة للإبحار')
            : localize('Berthed', 'راسية على الرصيف'),
        icon: CheckCircle2,
        colorClass: 'text-status-nominal',
      };
    case 'completed':
      return {
        label: localize('Completed', 'مكتملة'),
        icon: CheckCircle2,
        colorClass: 'text-status-nominal',
      };
    case 'anchored':
      return {
        label: localize('Anchored', 'في المخطاف'),
        icon: Anchor,
        colorClass: 'text-status-warning',
      };
    case 'approaching':
    case 'piloting_in':
      return {
        label:
          status === 'piloting_in'
            ? localize('Piloting In', 'تحت الإرشاد')
            : localize('Approaching', 'في الاقتراب'),
        icon: Navigation,
        colorClass: 'text-status-info',
      };
    case 'arrived':
      return {
        label: localize('Arrived', 'وصلت'),
        icon: Ship,
        colorClass: 'text-status-info',
      };
    case 'scheduled':
    case 'confirmed':
      return {
        label:
          status === 'confirmed'
            ? localize('Confirmed ETA', 'موعد مؤكد')
            : localize('Scheduled', 'مجدولة'),
        icon: Clock,
        colorClass: 'text-status-info',
      };
    case 'departed':
      return {
        label: localize('Departed', 'مغادرة'),
        icon: Clock,
        colorClass: 'text-muted-foreground',
      };
    case 'cancelled':
      return {
        label: localize('Cancelled', 'ملغاة'),
        icon: Ban,
        colorClass: 'text-status-critical',
      };
  }
}

export function getVoyageStatusMeta(
  status: VoyageStatus,
  localize: LocalizeFn
): StatusVisualMeta {
  switch (status) {
    case 'active':
      return {
        label: localize('Active Voyage', 'رحلة نشطة'),
        icon: Navigation,
        colorClass: 'text-status-nominal',
      };
    case 'planned':
      return {
        label: localize('Planned', 'مخططة'),
        icon: Clock,
        colorClass: 'text-status-info',
      };
    case 'completed':
      return {
        label: localize('Completed', 'مكتملة'),
        icon: CheckCircle2,
        colorClass: 'text-muted-foreground',
      };
    case 'cancelled':
      return {
        label: localize('Cancelled', 'ملغاة'),
        icon: Ban,
        colorClass: 'text-status-critical',
      };
  }
}

export function getBerthStatusMeta(
  status: BerthStatus,
  localize: LocalizeFn
): StatusVisualMeta {
  switch (status) {
    case 'available':
      return {
        label: localize('Available', 'متاح'),
        icon: CheckCircle2,
        colorClass: 'text-status-nominal',
      };
    case 'occupied':
      return {
        label: localize('Occupied', 'مشغول'),
        icon: Ship,
        colorClass: 'text-status-info',
      };
    case 'reserved':
      return {
        label: localize('Reserved', 'محجوز'),
        icon: Clock,
        colorClass: 'text-status-warning',
      };
    case 'maintenance':
      return {
        label: localize('Maintenance', 'صيانة'),
        icon: Wrench,
        colorClass: 'text-status-critical',
      };
  }
}

export function getOperationalStatusMeta(
  status: OperationalStatus,
  localize: LocalizeFn
): StatusVisualMeta {
  switch (status) {
    case 'operational':
      return {
        label: localize('Operational', 'تشغيلي'),
        icon: CheckCircle2,
        colorClass: 'text-status-nominal',
      };
    case 'congested':
      return {
        label: localize('High Occupancy', 'إشغال مرتفع'),
        icon: ShieldAlert,
        colorClass: 'text-status-warning',
      };
    case 'maintenance':
      return {
        label: localize('Maintenance', 'صيانة'),
        icon: Wrench,
        colorClass: 'text-status-warning',
      };
    case 'offline':
      return {
        label: localize('Offline', 'خارج الخدمة'),
        icon: Ban,
        colorClass: 'text-status-critical',
      };
  }
}

export function getTerminalTypeLabel(type: TerminalType, localize: LocalizeFn): string {
  switch (type) {
    case 'container':
      return localize('Container Terminal', 'محطة حاويات');
    case 'general_cargo':
      return localize('General Cargo', 'بضائع عامة');
    case 'bulk':
      return localize('Dry Bulk Terminal', 'صب جاف');
    case 'oil_tanker':
      return localize('Hydrocarbon / Tanker', 'محطة نفطية');
    case 'roro':
      return localize('Ro-Ro Terminal', 'محطة دحرجة');
    case 'multipurpose':
      return localize('Multipurpose Quay', 'رصيف متعدد الأغراض');
  }
}

export function getWarehouseTypeLabel(type: WarehouseType, localize: LocalizeFn): string {
  switch (type) {
    case 'container_yard':
      return localize('Container Yard', 'ساحة حاويات');
    case 'cold_storage':
      return localize('Reefer / Cold Storage', 'تخزين مبرد');
    case 'covered_shed':
      return localize('Transit Shed', 'سقيفة تخزين');
    case 'grain_silo':
      return localize('Grain Silo', 'صومعة حبوب');
    case 'bonded_warehouse':
      return localize('Bonded Warehouse', 'مستودع جمركي');
    case 'open_yard':
      return localize('Open Yard', 'ساحة مفتوحة');
    case 'hazmat_zone':
      return localize('Hazmat Zone', 'منطقة مواد خطرة');
  }
}

export function getPilotageEventLabel(
  eventType: PilotageLogEntry['eventType'],
  localize: LocalizeFn
): string {
  switch (eventType) {
    case 'pilot_ordered':
      return localize('Pilot Ordered', 'طلب المرشد البحري');
    case 'pilot_boarded':
      return localize('Pilot Boarded', 'صعود المرشد');
    case 'tugs_fast':
      return localize('Tugs Made Fast', 'تثبيت القاطرات');
    case 'first_line':
      return localize('First Line Ashore', 'أول حبل رباط');
    case 'all_fast':
      return localize('All Fast Alongside', 'تمام الربط بالرصيف');
    case 'ops_started':
      return localize('Cargo Ops Started', 'بدء المناولة');
    case 'ops_completed':
      return localize('Cargo Ops Completed', 'انتهاء المناولة');
    case 'pilot_off':
      return localize('Pilot Disembarked', 'نزول المرشد');
    case 'sailed':
      return localize('Cleared Fairway / Sailed', 'مغادرة القناة');
  }
}
