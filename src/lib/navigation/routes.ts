import type { AppDictionary } from '../i18n/dictionaries';
import type { RouteAccessRequirement } from '../rbac/permissions';

export type NavGroupKey = keyof AppDictionary['navGroups'];
export type RouteTranslationKey = keyof AppDictionary['routes'];

export type NavIconKey =
  | 'layout-dashboard'
  | 'ship'
  | 'route'
  | 'anchor'
  | 'waypoints'
  | 'building-2'
  | 'package'
  | 'file-spreadsheet'
  | 'boxes'
  | 'container'
  | 'warehouse'
  | 'radar'
  | 'briefcase'
  | 'globe-2'
  | 'user-check'
  | 'file-text'
  | 'shield-check'
  | 'clipboard-check'
  | 'file-bar-chart'
  | 'bar-chart-3'
  | 'users'
  | 'key-round'
  | 'history'
  | 'settings'
  | 'compass';

export interface AppRouteMeta {
  id: RouteTranslationKey;
  path: string;
  group: NavGroupKey;
  icon: NavIconKey;
  access?: RouteAccessRequirement;
  keywords: string[];
}

export interface NavGroupMeta {
  key: NavGroupKey;
  items: AppRouteMeta[];
}

export const APP_ROUTES: AppRouteMeta[] = [
  // OVERVIEW
  {
    id: 'dashboard',
    path: '/dashboard',
    group: 'overview',
    icon: 'layout-dashboard',
    keywords: ['home', 'overview', 'kpi', 'command', 'لوحة التحكم', 'نظرة عامة'],
  },

  // MARITIME OPS
  {
    id: 'vessels',
    path: '/vessels',
    group: 'maritimeOps',
    icon: 'ship',
    access: {
      module: 'vessels',
      anyAction: ['read', 'read_public'],
      capability: 'canViewVessels',
    },
    keywords: ['imo', 'mmsi', 'fleet', 'ship', 'السفن', 'بواخر'],
  },
  {
    id: 'voyages',
    path: '/voyages',
    group: 'maritimeOps',
    icon: 'route',
    access: {
      module: 'vessels',
      anyAction: ['read'],
      capability: 'canViewVoyagesAndPortCalls',
    },
    keywords: ['itinerary', 'schedule', 'rotation', 'الرحلات'],
  },
  {
    id: 'portCalls',
    path: '/port-calls',
    group: 'maritimeOps',
    icon: 'anchor',
    access: {
      module: 'vessels',
      anyAction: ['read'],
      capability: 'canViewVoyagesAndPortCalls',
    },
    keywords: ['eta', 'etd', 'pilotage', 'tug', 'الرسو', 'وصول'],
  },
  {
    id: 'berths',
    path: '/berths',
    group: 'maritimeOps',
    icon: 'waypoints',
    access: {
      module: 'infrastructure',
      anyAction: ['read'],
      capability: 'canViewBerths',
    },
    keywords: ['quay', 'draft', 'crane', 'الأرصفة'],
  },
  {
    id: 'terminals',
    path: '/terminals',
    group: 'maritimeOps',
    icon: 'building-2',
    access: {
      module: 'infrastructure',
      anyAction: ['read'],
      capability: 'canViewTerminals',
    },
    keywords: ['act', 'maalla', 'oil harbour', 'المحطات'],
  },

  // CARGO & LOGISTICS
  {
    id: 'shipments',
    path: '/shipments',
    group: 'cargoLogistics',
    icon: 'package',
    access: {
      module: 'cargo',
      anyAction: ['read', 'read_own'],
      capability: 'canViewShipments',
    },
    keywords: ['bl', 'bill of lading', 'consignment', 'الشحنات'],
  },
  {
    id: 'manifests',
    path: '/manifests',
    group: 'cargoLogistics',
    icon: 'file-spreadsheet',
    access: {
      module: 'cargo',
      anyAction: ['read'],
      capability: 'canViewManifests',
    },
    keywords: ['manifest', 'import', 'export', 'المنافيست', 'قوائم الشحن'],
  },
  {
    id: 'cargoItems',
    path: '/cargo-items',
    group: 'cargoLogistics',
    icon: 'boxes',
    access: {
      module: 'cargo',
      anyAction: ['read', 'read_own'],
      capability: 'canViewCargoItems',
    },
    keywords: ['hs code', 'goods', 'hazmat', 'البضائع'],
  },
  {
    id: 'containers',
    path: '/containers',
    group: 'cargoLogistics',
    icon: 'container',
    access: {
      module: 'cargo',
      anyAction: ['read', 'read_own'],
      capability: 'canViewContainers',
    },
    keywords: ['teu', 'reefer', 'iso', 'yard', 'الحاويات'],
  },
  {
    id: 'warehouses',
    path: '/warehouses',
    group: 'cargoLogistics',
    icon: 'warehouse',
    access: {
      module: 'infrastructure',
      anyAction: ['read'],
      capability: 'canViewWarehouses',
    },
    keywords: ['storage', 'shed', 'cold', 'bonded', 'المستودعات'],
  },
  {
    id: 'tracking',
    path: '/tracking',
    group: 'cargoLogistics',
    icon: 'radar',
    access: {
      module: 'tracking',
      anyAction: ['read', 'read_own', 'read_public'],
      capability: 'canViewTrackingMap',
    },
    keywords: ['ais', 'basin', 'lookup', 'status', 'التتبع', 'خريطة'],
  },

  // DIRECTORY
  {
    id: 'traders',
    path: '/traders',
    group: 'directory',
    icon: 'briefcase',
    access: {
      module: 'traders',
      anyAction: ['read', 'read_own'],
      capability: 'canViewTradersDirectory',
    },
    keywords: ['importers', 'exporters', 'kyc', 'التجار', 'المستوردين'],
  },
  {
    id: 'shippingCompanies',
    path: '/shipping-companies',
    group: 'directory',
    icon: 'globe-2',
    access: {
      module: 'traders',
      anyAction: ['read'],
      capability: 'canViewCarriersAndAgents',
    },
    keywords: ['carriers', 'lines', 'maersk', 'msc', 'شركات الملاحة'],
  },
  {
    id: 'agents',
    path: '/agents',
    group: 'directory',
    icon: 'user-check',
    access: {
      module: 'traders',
      anyAction: ['read'],
      capability: 'canViewCarriersAndAgents',
    },
    keywords: ['brokers', 'forwarders', 'agency', 'الوكلاء'],
  },

  // DOCUMENTATION
  {
    id: 'documents',
    path: '/documents',
    group: 'documentation',
    icon: 'file-text',
    access: {
      module: 'documents',
      anyAction: ['read', 'read_own'],
      capability: 'canViewDocuments',
    },
    keywords: ['bol', 'certificate', 'invoice', 'الوثائق', 'المستندات'],
  },
  {
    id: 'clearance',
    path: '/clearance',
    group: 'documentation',
    icon: 'shield-check',
    access: {
      module: 'clearance',
      anyAction: ['read', 'read_own'],
      capability: 'canViewClearance',
    },
    keywords: ['customs', 'hold', 'inspection', 'التخليص الجمركي'],
  },
  {
    id: 'deliveryOrders',
    path: '/delivery-orders',
    group: 'documentation',
    icon: 'clipboard-check',
    access: {
      module: 'clearance',
      anyAction: ['read', 'read_own'],
      capability: 'canViewDeliveryOrders',
    },
    keywords: ['gate out', 'release', 'do', 'أذونات التسليم'],
  },

  // ANALYTICS
  {
    id: 'reports',
    path: '/reports',
    group: 'analytics',
    icon: 'file-bar-chart',
    access: {
      internalStaffOnly: true,
      capability: 'canViewOperationalReports',
    },
    keywords: ['export', 'csv', 'shift', 'التقارير'],
  },
  {
    id: 'analytics',
    path: '/analytics',
    group: 'analytics',
    icon: 'bar-chart-3',
    access: {
      internalStaffOnly: true,
      capability: 'canViewExecutiveAnalytics',
    },
    keywords: ['charts', 'teu', 'throughput', 'التحليلات'],
  },

  // ADMIN
  {
    id: 'adminUsers',
    path: '/admin/users',
    group: 'admin',
    icon: 'users',
    access: {
      module: 'admin',
      anyAction: ['read'],
      capability: 'canManageUsers',
    },
    keywords: ['accounts', 'staff', 'operators', 'المستخدمون'],
  },
  {
    id: 'adminRoles',
    path: '/admin/roles',
    group: 'admin',
    icon: 'key-round',
    access: {
      module: 'admin',
      anyAction: ['read'],
      capability: 'canViewRolesMatrix',
    },
    keywords: ['rbac', 'permissions', 'matrix', 'الأدوار', 'الصلاحيات'],
  },
  {
    id: 'adminAudit',
    path: '/admin/audit',
    group: 'admin',
    icon: 'history',
    access: {
      module: 'admin',
      anyAction: ['read'],
      capability: 'canViewAuditLogs',
    },
    keywords: ['logs', 'trail', 'security', 'سجلات التدقيق'],
  },
  {
    id: 'adminSettings',
    path: '/admin/settings',
    group: 'admin',
    icon: 'settings',
    access: {
      module: 'admin',
      anyAction: ['read'],
      capability: 'canModifySystemSettings',
    },
    keywords: ['config', 'tariffs', 'system', 'الإعدادات'],
  },

  // PUBLIC
  {
    id: 'portal',
    path: '/portal',
    group: 'public',
    icon: 'compass',
    access: {
      module: 'public_portal',
      anyAction: ['read_public'],
      capability: 'canViewPublicPortal',
    },
    keywords: ['public', 'schedule', 'visitors', 'البوابة العامة'],
  },
];

const GROUP_ORDER: NavGroupKey[] = [
  'overview',
  'maritimeOps',
  'cargoLogistics',
  'directory',
  'documentation',
  'analytics',
  'admin',
  'public',
];

export function getGroupedRoutes(routes: AppRouteMeta[] = APP_ROUTES): NavGroupMeta[] {
  return GROUP_ORDER.map((group) => ({
    key: group,
    items: routes.filter((r) => r.group === group),
  })).filter((g) => g.items.length > 0);
}

export function findRouteByPath(pathname: string): AppRouteMeta | undefined {
  const normalized = pathname.endsWith('/') && pathname.length > 1
    ? pathname.slice(0, -1)
    : pathname;
  return APP_ROUTES.find((r) => r.path === normalized);
}

export interface BreadcrumbSegment {
  label: string;
  path?: string;
}

export function buildBreadcrumbs(
  pathname: string,
  dict: AppDictionary
): BreadcrumbSegment[] {
  const normalized = pathname.endsWith('/') && pathname.length > 1
    ? pathname.slice(0, -1)
    : pathname;

  if (normalized.startsWith('/vessels/')) {
    const vesselsRoute = APP_ROUTES.find((r) => r.path === '/vessels');
    return [
      { label: dict.brand.name, path: '/dashboard' },
      { label: dict.navGroups.maritimeOps },
      { label: vesselsRoute ? dict.routes[vesselsRoute.id].label : 'Vessels', path: '/vessels' },
      { label: decodeURIComponent(normalized.slice('/vessels/'.length)) },
    ];
  }

  const route = findRouteByPath(normalized);
  if (!route) {
    return [
      { label: dict.brand.name, path: '/dashboard' },
      { label: dict.states.notFoundCode },
    ];
  }

  if (route.path === '/dashboard') {
    return [
      { label: dict.brand.name, path: '/dashboard' },
      { label: dict.navGroups.overview },
      { label: dict.routes.dashboard.label },
    ];
  }

  return [
    { label: dict.brand.name, path: '/dashboard' },
    { label: dict.navGroups[route.group] },
    { label: dict.routes[route.id].label, path: route.path },
  ];
}
