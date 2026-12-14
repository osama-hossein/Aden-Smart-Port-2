import {
  AlertTriangle,
  Archive,
  Anchor,
  Box,
  CheckCircle2,
  Clock,
  FileCheck2,
  Navigation,
  ShieldAlert,
  Ship,
  Truck,
  Warehouse,
  type LucideIcon,
} from 'lucide-react';
import type {
  CargoCategory,
  ContainerIsoType,
  ContainerStatus,
  ManifestDirection,
  ManifestStatus,
  ShipmentStatus,
} from '../../types/database';
import type { LocalizeFn, StatusVisualMeta } from '../maritime/maritimeFormatters';

export const MANIFEST_STATUS_OPTIONS: ManifestStatus[] = [
  'draft',
  'submitted',
  'under_review',
  'verified',
  'discrepancy',
  'cleared',
  'archived',
];

export const SHIPMENT_WORKFLOW_STATUSES: ShipmentStatus[] = [
  'expected',
  'in_transit',
  'discharged',
  'in_yard',
  'under_inspection',
  'released',
  'delivered',
  'on_hold',
];

export const CONTAINER_STATUS_OPTIONS: ContainerStatus[] = [
  'in_transit',
  'on_vessel',
  'discharged',
  'in_yard',
  'inspection',
  'customs_hold',
  'cleared',
  'gate_out',
  'loaded_for_export',
  'returned_empty',
];

export const ISO_TYPE_OPTIONS: ContainerIsoType[] = [
  '20GP',
  '40GP',
  '40HC',
  '20RF',
  '40RF',
  '20OT',
  '40FR',
  '20TK',
];

export const CARGO_CATEGORY_OPTIONS: CargoCategory[] = [
  'foodstuffs',
  'construction_materials',
  'machinery',
  'electronics',
  'pharmaceuticals',
  'vehicles',
  'textiles',
  'chemicals',
  'fuel_products',
  'general_merchandise',
  'humanitarian_aid',
];

export function getManifestDirectionLabel(
  direction: ManifestDirection,
  localize: LocalizeFn
): string {
  switch (direction) {
    case 'import':
      return localize('Import', 'استيراد');
    case 'export':
      return localize('Export', 'تصدير');
    case 'transshipment':
      return localize('Transshipment', 'ترانزيت');
  }
}

export function getManifestStatusMeta(
  status: ManifestStatus,
  localize: LocalizeFn
): StatusVisualMeta {
  switch (status) {
    case 'verified':
    case 'cleared':
      return {
        label:
          status === 'cleared'
            ? localize('Cleared', 'مخلص')
            : localize('Verified', 'معتمد'),
        icon: FileCheck2,
        colorClass: 'text-status-nominal',
      };
    case 'under_review':
    case 'submitted':
      return {
        label:
          status === 'under_review'
            ? localize('Under Review', 'قيد المراجعة')
            : localize('Submitted', 'مقدم'),
        icon: Clock,
        colorClass: 'text-status-info',
      };
    case 'discrepancy':
      return {
        label: localize('Discrepancy', 'تباين بيانات'),
        icon: AlertTriangle,
        colorClass: 'text-status-critical',
      };
    case 'draft':
      return {
        label: localize('Draft', 'مسودة'),
        icon: Box,
        colorClass: 'text-muted-foreground',
      };
    case 'archived':
      return {
        label: localize('Archived', 'مؤرشف'),
        icon: Archive,
        colorClass: 'text-muted-foreground',
      };
  }
}

export function getShipmentStatusMeta(
  status: ShipmentStatus,
  localize: LocalizeFn
): StatusVisualMeta {
  switch (status) {
    case 'expected':
    case 'manifested':
      return {
        label:
          status === 'manifested'
            ? localize('Manifested', 'بالمانيفست')
            : localize('Expected', 'متوقعة الوصول'),
        icon: Clock,
        colorClass: 'text-status-info',
      };
    case 'in_transit':
      return {
        label: localize('In Transit', 'في عرض البحر'),
        icon: Navigation,
        colorClass: 'text-status-info',
      };
    case 'arrived':
      return {
        label: localize('Arrived', 'وصلت الميناء'),
        icon: Anchor,
        colorClass: 'text-status-info',
      };
    case 'discharged':
      return {
        label: localize('Discharged', 'مفرغة بالرصيف'),
        icon: Ship,
        colorClass: 'text-status-info',
      };
    case 'in_yard':
    case 'in_storage':
      return {
        label: localize('In Yard', 'في الساحة'),
        icon: Warehouse,
        colorClass: 'text-primary',
      };
    case 'under_inspection':
    case 'pending_clearance':
      return {
        label: localize('Under Inspection', 'قيد المعاينة'),
        icon: AlertTriangle,
        colorClass: 'text-status-warning',
      };
    case 'on_hold':
    case 'customs_hold':
      return {
        label: localize('On Hold', 'موقوفة'),
        icon: ShieldAlert,
        colorClass: 'text-status-critical',
      };
    case 'released':
    case 'cleared':
      return {
        label: localize('Released', 'مفرج عنها'),
        icon: CheckCircle2,
        colorClass: 'text-status-nominal',
      };
    case 'delivered':
      return {
        label: localize('Delivered', 'تم التسليم'),
        icon: Truck,
        colorClass: 'text-status-nominal',
      };
  }
}

export function getContainerStatusMeta(
  status: ContainerStatus,
  localize: LocalizeFn
): { label: string; icon: LucideIcon; colorClass: string } {
  switch (status) {
    case 'in_transit':
    case 'on_vessel':
      return {
        label:
          status === 'on_vessel'
            ? localize('On Vessel', 'على متن السفينة')
            : localize('In Transit', 'في العبور'),
        icon: Ship,
        colorClass: 'text-status-info',
      };
    case 'discharged':
      return {
        label: localize('Discharged', 'مفرغة'),
        icon: Anchor,
        colorClass: 'text-status-info',
      };
    case 'in_yard':
      return {
        label: localize('In Yard', 'في الساحة'),
        icon: Warehouse,
        colorClass: 'text-primary',
      };
    case 'inspection':
      return {
        label: localize('Inspection', 'معاينة'),
        icon: AlertTriangle,
        colorClass: 'text-status-warning',
      };
    case 'customs_hold':
      return {
        label: localize('Customs Hold', 'حجز جمركي'),
        icon: ShieldAlert,
        colorClass: 'text-status-critical',
      };
    case 'cleared':
      return {
        label: localize('Cleared', 'مفرج عنها'),
        icon: CheckCircle2,
        colorClass: 'text-status-nominal',
      };
    case 'gate_out':
      return {
        label: localize('Gate Out', 'خرجت من البوابة'),
        icon: Truck,
        colorClass: 'text-status-nominal',
      };
    case 'loaded_for_export':
      return {
        label: localize('Loaded Export', 'محملة للتصدير'),
        icon: Ship,
        colorClass: 'text-status-info',
      };
    case 'returned_empty':
      return {
        label: localize('Returned Empty', 'أعيدت فارغة'),
        icon: Archive,
        colorClass: 'text-muted-foreground',
      };
  }
}

export function getCargoCategoryLabel(
  category: CargoCategory,
  localize: LocalizeFn
): string {
  switch (category) {
    case 'foodstuffs':
      return localize('Foodstuffs & Grain', 'الأغذية والحبوب');
    case 'construction_materials':
      return localize('Construction Materials', 'مواد البناء');
    case 'machinery':
      return localize('Machinery & Power', 'الآلات ومعدات الطاقة');
    case 'electronics':
      return localize('Electronics', 'الإلكترونيات');
    case 'pharmaceuticals':
      return localize('Medical & Cold Chain', 'الأدوية وسلاسل التبريد');
    case 'vehicles':
      return localize('Vehicles', 'المركبات');
    case 'textiles':
      return localize('Textiles', 'المنسوجات');
    case 'chemicals':
      return localize('Chemicals', 'الكيماويات');
    case 'fuel_products':
      return localize('Refined Petroleum', 'المشتقات النفطية');
    case 'general_merchandise':
      return localize('General Merchandise', 'بضائع متنوعة');
    case 'humanitarian_aid':
      return localize('Humanitarian Aid', 'الإغاثة الإنسانية');
  }
}

export function formatCurrencyUsd(value?: number): string {
  if (value === undefined || value === null || Number.isNaN(value)) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(value);
}
