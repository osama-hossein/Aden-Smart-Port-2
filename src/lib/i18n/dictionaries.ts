import type { Locale } from '../../types/database';

export interface AppDictionary {
  brand: {
    name: string;
    shortName: string;
    subtitle: string;
    simulationNotice: string;
  };
  navGroups: {
    overview: string;
    maritimeOps: string;
    cargoLogistics: string;
    directory: string;
    documentation: string;
    analytics: string;
    admin: string;
    public: string;
  };
  routes: {
    dashboard: { label: string; description: string };
    vessels: { label: string; description: string };
    voyages: { label: string; description: string };
    portCalls: { label: string; description: string };
    berths: { label: string; description: string };
    terminals: { label: string; description: string };
    shipments: { label: string; description: string };
    manifests: { label: string; description: string };
    cargoItems: { label: string; description: string };
    containers: { label: string; description: string };
    warehouses: { label: string; description: string };
    tracking: { label: string; description: string };
    traders: { label: string; description: string };
    shippingCompanies: { label: string; description: string };
    agents: { label: string; description: string };
    documents: { label: string; description: string };
    clearance: { label: string; description: string };
    deliveryOrders: { label: string; description: string };
    reports: { label: string; description: string };
    analytics: { label: string; description: string };
    adminUsers: { label: string; description: string };
    adminRoles: { label: string; description: string };
    adminAudit: { label: string; description: string };
    adminSettings: { label: string; description: string };
    portal: { label: string; description: string };
  };
  header: {
    openSidebar: string;
    closeSidebar: string;
    collapseSidebar: string;
    expandSidebar: string;
    searchPlaceholder: string;
    searchTrigger: string;
    notifications: string;
    languageSwitch: string;
    themeToLight: string;
    themeToDark: string;
    profileMenu: string;
  };
  searchModal: {
    title: string;
    inputPlaceholder: string;
    noResults: string;
    noResultsHint: string;
    resetQuery: string;
    sections: {
      navigation: string;
      vessels: string;
      containers: string;
    };
    escHint: string;
    enterHint: string;
  };
  notificationsDrawer: {
    title: string;
    unreadCount: string;
    markAllRead: string;
    clearAll: string;
    emptyTitle: string;
    emptyBody: string;
    filterAll: string;
    filterUnread: string;
    close: string;
  };
  profileMenu: {
    signedInAs: string;
    currentRole: string;
    switchRoleLabel: string;
    roleSimulationNote: string;
    internalStaff: string;
    externalPartner: string;
    goToSettings: string;
    goToPortal: string;
  };
  dashboard: {
    kicker: string;
    heading: string;
    summary: string;
    activeRoleLabel: string;
    accessibleModulesLabel: string;
    navigationGroupsLabel: string;
    themeModeLabel: string;
    darkLabel: string;
    lightLabel: string;
    quickJumpHeading: string;
    quickJumpDesc: string;
    openModule: string;
    restrictedHint: string;
    simulationBanner: string;
  };
  modulePlaceholder: {
    kicker: string;
    statusLabel: string;
    statusValue: string;
    roleScopeLabel: string;
    backToDashboard: string;
    openSearch: string;
  };
  states: {
    loadingTitle: string;
    loadingDesc: string;
    accessDeniedTitle: string;
    accessDeniedDesc: string;
    accessDeniedRoleLabel: string;
    accessDeniedRequiredLabel: string;
    notFoundCode: string;
    notFoundTitle: string;
    notFoundDesc: string;
    returnDashboard: string;
    openPublicPortal: string;
  };
}

export const DICTIONARIES: Record<Locale, AppDictionary> = {
  en: {
    brand: {
      name: 'Aden Port Intelligence',
      shortName: 'API',
      subtitle: 'Maritime Operations Shell',
      simulationNotice: 'Fictional simulation dataset · No live Aden AIS connection',
    },
    navGroups: {
      overview: 'Overview',
      maritimeOps: 'Maritime Ops',
      cargoLogistics: 'Cargo & Logistics',
      directory: 'Directory',
      documentation: 'Documentation',
      analytics: 'Analytics',
      admin: 'Admin',
      public: 'Public',
    },
    routes: {
      dashboard: {
        label: 'Dashboard',
        description: 'Executive command summary across terminals, berths, and cargo flow.',
      },
      vessels: {
        label: 'Vessels',
        description: 'Master vessel registry, IMO/MMSI profiles, dimensions, and status.',
      },
      voyages: {
        label: 'Voyages',
        description: 'Scheduled maritime voyages, service lines, and port rotations.',
      },
      portCalls: {
        label: 'Port Calls',
        description: 'ETA/ETD windows, pilotage, tug allocation, and berth scheduling.',
      },
      berths: {
        label: 'Berths',
        description: 'Quay occupancy, draft limits, LOA constraints, and gantry crane status.',
      },
      terminals: {
        label: 'Terminals',
        description: 'Aden Container Terminal, Ma’alla Wharf, Oil Harbour, and bulk zones.',
      },
      shipments: {
        label: 'Shipments',
        description: 'Bills of Lading, consignee declarations, and cargo release progress.',
      },
      manifests: {
        label: 'Cargo Manifests',
        description: 'Electronic inbound, outbound, and transshipment manifests.',
      },
      cargoItems: {
        label: 'Cargo Items',
        description: 'HS-coded cargo line items, packaging units, and dangerous goods flags.',
      },
      containers: {
        label: 'Containers',
        description: 'ISO container yard inventory, reefer telemetry, and dwell tracking.',
      },
      warehouses: {
        label: 'Warehouses',
        description: 'Covered sheds, bonded storage, cold rooms, and open yard capacity.',
      },
      tracking: {
        label: 'Cargo Tracking',
        description: 'Simulated harbor basin positions and container milestone lookup.',
      },
      traders: {
        label: 'Traders & Importers',
        description: 'Registered importers, exporters, credit limits, and active consignments.',
      },
      shippingCompanies: {
        label: 'Shipping Companies',
        description: 'Global and regional ocean carriers calling at Port of Aden.',
      },
      agents: {
        label: 'Shipping Agents',
        description: 'Licensed port agencies, customs brokers, and freight forwarders.',
      },
      documents: {
        label: 'Documents',
        description: 'Digital Bills of Lading, certificates of origin, and inspection files.',
      },
      clearance: {
        label: 'Clearance',
        description: 'Multi-step customs screening, holds, duty checks, and final release.',
      },
      deliveryOrders: {
        label: 'Delivery Orders',
        description: 'Authorized gate-out orders and carrier release confirmations.',
      },
      reports: {
        label: 'Reports',
        description: 'Operational shift digests, berth turnaround, and dwell reports.',
      },
      analytics: {
        label: 'Analytics',
        description: 'TEU throughput trends, berth utilization, and clearance velocity.',
      },
      adminUsers: {
        label: 'Users',
        description: 'Operator and trader accounts, active sessions, and locale preferences.',
      },
      adminRoles: {
        label: 'Roles & Permissions',
        description: 'Nine-role RBAC policy matrix governing module and action access.',
      },
      adminAudit: {
        label: 'Audit Logs',
        description: 'Immutable chronological ledger of approvals, holds, and changes.',
      },
      adminSettings: {
        label: 'Settings',
        description: 'Port simulation configuration, tariffs, and system preferences.',
      },
      portal: {
        label: 'Public Portal',
        description: 'Public vessel schedule, terminal overview, and B/L status lookup.',
      },
    },
    header: {
      openSidebar: 'Open navigation sidebar',
      closeSidebar: 'Close navigation sidebar',
      collapseSidebar: 'Collapse sidebar',
      expandSidebar: 'Expand sidebar',
      searchPlaceholder: 'Search routes, vessels...',
      searchTrigger: 'Search',
      notifications: 'Notifications',
      languageSwitch: 'العربية',
      themeToLight: 'Light mode',
      themeToDark: 'Dark mode',
      profileMenu: 'Account & role menu',
    },
    searchModal: {
      title: 'Quick Navigation & Search',
      inputPlaceholder: 'Type a module, route, vessel, or container ID...',
      noResults: 'No matching routes or operational records.',
      noResultsHint: 'Try searching "Vessels", "Clearance", "MSCU", or clear your query.',
      resetQuery: 'Clear search',
      sections: {
        navigation: 'Modules & Routes',
        vessels: 'Sample Vessels',
        containers: 'Sample Containers',
      },
      escHint: 'Esc to close',
      enterHint: 'Enter to open',
    },
    notificationsDrawer: {
      title: 'Notification Center',
      unreadCount: 'unread',
      markAllRead: 'Mark all read',
      clearAll: 'Clear all',
      emptyTitle: 'No active notifications',
      emptyBody: 'All berth updates, manifest reviews, and clearance alerts have been reviewed.',
      filterAll: 'All',
      filterUnread: 'Unread',
      close: 'Close notifications',
    },
    profileMenu: {
      signedInAs: 'Active Session',
      currentRole: 'Active Role',
      switchRoleLabel: 'Test RBAC Role',
      roleSimulationNote: 'Role switching immediately updates navigation and route guards.',
      internalStaff: 'Internal Port Staff',
      externalPartner: 'External / Public',
      goToSettings: 'System Settings',
      goToPortal: 'Public Portal',
    },
    dashboard: {
      kicker: 'Application Shell · Overview',
      heading: 'Aden Port Command Workspace',
      summary:
        'Global navigation, bilingual RTL/LTR layout mirroring, persistent dark/light theming, and 9-role RBAC route protection are active. Select any module from the sidebar or use the command palette to inspect routes.',
      activeRoleLabel: 'Active RBAC Role',
      accessibleModulesLabel: 'Accessible Routes',
      navigationGroupsLabel: 'Route Groups',
      themeModeLabel: 'Surface Theme',
      darkLabel: 'Midnight Navy (Dark)',
      lightLabel: 'Alabaster (Light)',
      quickJumpHeading: 'Permitted Modules for Current Role',
      quickJumpDesc: 'Routes shown below reflect live RBAC filtering for your selected role.',
      openModule: 'Open route',
      restrictedHint: 'Restricted routes are automatically guarded by ProtectedRoute.',
      simulationBanner:
        'Simulation environment using fictional Aden maritime seed identifiers.',
    },
    modulePlaceholder: {
      kicker: 'Module Route Ready',
      statusLabel: 'Shell Status',
      statusValue: 'Route wired & RBAC-verified',
      roleScopeLabel: 'Your Access Scope',
      backToDashboard: 'Back to Dashboard',
      openSearch: 'Jump via Search',
    },
    states: {
      loadingTitle: 'Loading maritime workspace',
      loadingDesc: 'Verifying role permissions and synchronizing bilingual layout...',
      accessDeniedTitle: 'Access Restricted',
      accessDeniedDesc:
        'Your current RBAC role does not hold permission to view this operational module.',
      accessDeniedRoleLabel: 'Current role',
      accessDeniedRequiredLabel: 'Required module permission',
      notFoundCode: '404',
      notFoundTitle: 'Maritime route not found',
      notFoundDesc:
        'The requested operational path does not exist or has been relocated within the port platform.',
      returnDashboard: 'Return to Dashboard',
      openPublicPortal: 'Open Public Portal',
    },
  },
  ar: {
    brand: {
      name: 'ذكاء ميناء عدن',
      shortName: 'عدن',
      subtitle: 'منصة عمليات الميناء',
      simulationNotice: 'بيانات محاكاة افتراضية · لا يوجد اتصال مباشر بأنظمة AIS الفعلية',
    },
    navGroups: {
      overview: 'نظرة عامة',
      maritimeOps: 'العمليات البحرية',
      cargoLogistics: 'البضائع واللوجستيات',
      directory: 'الدليل التجاري',
      documentation: 'التوثيق والتخليص',
      analytics: 'التحليلات والتقارير',
      admin: 'إدارة النظام',
      public: 'البوابة العامة',
    },
    routes: {
      dashboard: {
        label: 'لوحة التحكم',
        description: 'ملخص تنفيذي شامل لحالة المحطات والأرصفة وتدفق البضائع.',
      },
      vessels: {
        label: 'السفن',
        description: 'سجل السفن الرئيسي وأرقام IMO وMMSI والأبعاد والحالة التشغيلية.',
      },
      voyages: {
        label: 'الرحلات البحرية',
        description: 'جداول الرحلات المجدولة وخطوط الملاحة ومحطات العبور.',
      },
      portCalls: {
        label: 'طلبات الرسو',
        description: 'مواعيد الوصول والمغادرة المتوقعة والإرشاد البحري وتخصيص الأرصفة.',
      },
      berths: {
        label: 'الأرصفة',
        description: 'إشغال الأرصفة وحدود الغاطس والطول الكلي وحالة الرافعات الجسرية.',
      },
      terminals: {
        label: 'المحطات',
        description: 'محطة عدن للحاويات ورصيف المعلا وميناء الزيت ومناطق الصب.',
      },
      shipments: {
        label: 'الشحنات',
        description: 'بوالص الشحن وبيانات المستوردين ومراحل الإفراج الجمركي.',
      },
      manifests: {
        label: 'قوائم الشحن (المنافيست)',
        description: 'قوائم الشحن الإلكترونية للوارد والصادر والترانزيت.',
      },
      cargoItems: {
        label: 'بنود البضائع',
        description: 'تفاصيل البضائع حسب النظام المنسق HS ووحدات التعبئة والمواد الخطرة.',
      },
      containers: {
        label: 'الحاويات',
        description: 'مخزون ساحات الحاويات القياسية والمبردة ومراقبة فترات البقاء.',
      },
      warehouses: {
        label: 'المستودعات',
        description: 'المخازن المغطاة والمستودعات الجمركية والتبريد والساحات المفتوحة.',
      },
      tracking: {
        label: 'تتبع البضائع',
        description: 'محاكاة مواقع السفن في الحوض البحري والبحث عن حالة الحاويات.',
      },
      traders: {
        label: 'التجار والمستوردون',
        description: 'سجل المستوردين والمصدرين والحدود الائتمانية والشحنات النشطة.',
      },
      shippingCompanies: {
        label: 'شركات الملاحة',
        description: 'الخطوط الملاحية الإقليمية والدولية العاملة مع ميناء عدن.',
      },
      agents: {
        label: 'الوكلاء الملاحيون',
        description: 'الوكالات البحرية المرخصة والمخلصون الجمركيون ووكلاء الشحن.',
      },
      documents: {
        label: 'الوثائق',
        description: 'بوالص الشحن الرقمية وشهادات المنشأ وتقارير الفحص والمعاينة.',
      },
      clearance: {
        label: 'التخليص الجمركي',
        description: 'مراحل الفحص والقيود الجمركية وتقييم الرسوم والإفراج النهائي.',
      },
      deliveryOrders: {
        label: 'أذونات التسليم',
        description: 'أذونات الخروج المعتمدة وتأكيدات التسليم من البوابات.',
      },
      reports: {
        label: 'التقارير',
        description: 'تقارير المناوبات التشغيلية ومعدلات دوران الأرصفة وزمن البقاء.',
      },
      analytics: {
        label: 'التحليلات',
        description: 'مؤشرات مناولة الحاويات TEU وكفاءة الأرصفة وسرعة التخليص.',
      },
      adminUsers: {
        label: 'المستخدمون',
        description: 'حسابات المشغلين والتجار والجلسات النشطة وتفضيلات اللغة.',
      },
      adminRoles: {
        label: 'الأدوار والصلاحيات',
        description: 'مصفوفة الصلاحيات للتسعة أدوار المتحكمة بالوصول للوحدات.',
      },
      adminAudit: {
        label: 'سجلات التدقيق',
        description: 'سجل زمني غير قابل للتعديل للاعتمادات والقيود والتغييرات.',
      },
      adminSettings: {
        label: 'الإعدادات',
        description: 'إعدادات محاكاة الميناء والتعرفات وتفضيلات النظام العامة.',
      },
      portal: {
        label: 'البوابة العامة',
        description: 'جدول السفن المعلن ونظرة المحطات والاستعلام العام عن الشحنات.',
      },
    },
    header: {
      openSidebar: 'فتح القائمة الجانبية',
      closeSidebar: 'إغلاق القائمة الجانبية',
      collapseSidebar: 'طي القائمة الجانبية',
      expandSidebar: 'توسيع القائمة الجانبية',
      searchPlaceholder: 'ابحث عن وحدة أو سفينة...',
      searchTrigger: 'بحث',
      notifications: 'الإشعارات',
      languageSwitch: 'English',
      themeToLight: 'الوضع الفاتح',
      themeToDark: 'الوضع الداكن',
      profileMenu: 'قائمة الحساب والدور',
    },
    searchModal: {
      title: 'البحث والتنقل السريع',
      inputPlaceholder: 'اكتب اسم الصفحة أو المسار أو رقم السفينة أو الحاوية...',
      noResults: 'لا توجد نتائج مطابقة لبحثك.',
      noResultsHint: 'جرّب البحث عن "السفن" أو "التخليص" أو "MSCU" أو امسح البحث.',
      resetQuery: 'مسح البحث',
      sections: {
        navigation: 'الوحدات والمسارات',
        vessels: 'سفن افتراضية',
        containers: 'حاويات افتراضية',
      },
      escHint: 'Esc للإغلاق',
      enterHint: 'Enter للفتح',
    },
    notificationsDrawer: {
      title: 'مركز الإشعارات',
      unreadCount: 'غير مقروء',
      markAllRead: 'تحديد الكل كمقروء',
      clearAll: 'مسح الكل',
      emptyTitle: 'لا توجد إشعارات حالية',
      emptyBody: 'تمت مراجعة جميع تحديثات الأرصفة ومراجعات المنافيست وتنبيهات التخليص.',
      filterAll: 'الكل',
      filterUnread: 'غير المقروءة',
      close: 'إغلاق الإشعارات',
    },
    profileMenu: {
      signedInAs: 'الجلسة النشطة',
      currentRole: 'الدور الحالي',
      switchRoleLabel: 'تبديل الدور لاختبار الصلاحيات',
      roleSimulationNote: 'يتم تحديث القائمة الجانبية وحماية المسارات فورياً عند تغيير الدور.',
      internalStaff: 'طاقم الميناء الداخلي',
      externalPartner: 'طرف خارجي / عام',
      goToSettings: 'إعدادات النظام',
      goToPortal: 'البوابة العامة',
    },
    dashboard: {
      kicker: 'هيكل التطبيق · نظرة عامة',
      heading: 'مساحة عمل قيادة ميناء عدن',
      summary:
        'تم تفعيل نظام التنقل الشامل والتبديل الكامل بين العربية (RTL) والإنجليزية (LTR)، والسمة الليلية الكحلية مع الوضع الفاتح، وحماية المسارات للأدوار التسعة. اختر أي وحدة من القائمة الجانبية أو استخدم البحث السريع.',
      activeRoleLabel: 'دور الصلاحيات النشط',
      accessibleModulesLabel: 'المسارات المتاحة',
      navigationGroupsLabel: 'مجموعات التنقل',
      themeModeLabel: 'سمة الواجهة',
      darkLabel: 'الكحلي الليلي (داكن)',
      lightLabel: 'الألبستر النهاري (فاتح)',
      quickJumpHeading: 'الوحدات المصرح بها للدور الحالي',
      quickJumpDesc: 'تعرض القائمة أدناه المسارات المسموحة فعلياً للدور المحدد حالياً.',
      openModule: 'فتح المسار',
      restrictedHint: 'تتم حماية المسارات المقيدة تلقائياً عبر مكون ProtectedRoute.',
      simulationBanner: 'بيئة محاكاة تستخدم معرفات وبواخر افتراضية لميناء عدن.',
    },
    modulePlaceholder: {
      kicker: 'مسار الوحدة جاهز',
      statusLabel: 'حالة الهيكل',
      statusValue: 'المسار مربوط ومفحوص بالصلاحيات',
      roleScopeLabel: 'نطاق صلاحيتك',
      backToDashboard: 'العودة إلى لوحة التحكم',
      openSearch: 'الانتقال عبر البحث',
    },
    states: {
      loadingTitle: 'جارٍ تحميل مساحة العمل البحرية',
      loadingDesc: 'التحقق من صلاحيات الدور ومزامنة اتجاه الواجهة ثنائي اللغة...',
      accessDeniedTitle: 'الوصول مقيد',
      accessDeniedDesc: 'دور الصلاحيات الحالي لا يمتلك تصريحاً لعرض هذه الوحدة التشغيلية.',
      accessDeniedRoleLabel: 'الدور الحالي',
      accessDeniedRequiredLabel: 'الصلاحية المطلوبة للوحدة',
      notFoundCode: '404',
      notFoundTitle: 'المسار البحري غير موجود',
      notFoundDesc: 'المسار المطلوب غير متاح أو تم نقله ضمن منصة عمليات الميناء.',
      returnDashboard: 'العودة للوحة التحكم',
      openPublicPortal: 'فتح البوابة العامة',
    },
  },
};
