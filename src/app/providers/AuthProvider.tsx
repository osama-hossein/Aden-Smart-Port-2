import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  canAccessRoute,
  canPerformAction,
  getRoleDefinition,
  type RouteAccessRequirement,
} from '../../lib/rbac/permissions';
import {
  hasCapability,
  type RoleCapability,
} from '../../security/permissions';
import {
  UserRole,
  type ModuleKey,
  type PermissionAction,
  type RoleDefinition,
} from '../../types/database';

const ROLE_STORAGE_KEY = 'aden-port-simulated-role';

export interface SimulatedUserIdentity {
  uid: string;
  fullNameEn: string;
  fullNameAr: string;
  email: string;
  initials: string;
  departmentEn: string;
  departmentAr: string;
  organizationId?: string;
}

const ROLE_IDENTITIES: Record<UserRole, SimulatedUserIdentity> = {
  [UserRole.SUPER_ADMIN]: {
    uid: 'usr-super-01',
    fullNameEn: 'Tariq Al-Muqbel',
    fullNameAr: 'طارق المقبل',
    email: 't.almuqbel@adenport.sim',
    initials: 'TM',
    departmentEn: 'Platform Governance',
    departmentAr: 'حوكمة المنصة',
  },
  [UserRole.PORT_ADMIN]: {
    uid: 'usr-port-02',
    fullNameEn: 'Nadia Ba-Wazir',
    fullNameAr: 'نادية باوزير',
    email: 'n.bawazir@adenport.sim',
    initials: 'NB',
    departmentEn: 'Executive Port Authority',
    departmentAr: 'إدارة الميناء التنفيذية',
  },
  [UserRole.VESSEL_OPS]: {
    uid: 'usr-vessel-03',
    fullNameEn: 'Capt. Faisal Al-Khatib',
    fullNameAr: 'القبطان فيصل الخطيب',
    email: 'f.alkhatib@adenport.sim',
    initials: 'FK',
    departmentEn: 'Marine Control & Pilotage',
    departmentAr: 'الرقابة البحرية والإرشاد',
  },
  [UserRole.CARGO_OPS]: {
    uid: 'usr-cargo-04',
    fullNameEn: 'Samir Al-Haddad',
    fullNameAr: 'سمير الحداد',
    email: 's.alhaddad@adenport.sim',
    initials: 'SH',
    departmentEn: 'Container & Yard Ops',
    departmentAr: 'عمليات الحاويات والساحات',
  },
  [UserRole.DOCUMENTATION_OFFICER]: {
    uid: 'usr-docs-05',
    fullNameEn: 'Amira Al-Yafei',
    fullNameAr: 'أميرة اليافعي',
    email: 'a.alyafei@adenport.sim',
    initials: 'AY',
    departmentEn: 'Manifests & Documentation',
    departmentAr: 'المنافيست والتوثيق',
  },
  [UserRole.CLEARANCE_OFFICER]: {
    uid: 'usr-clear-06',
    fullNameEn: 'Khaled Al-Asbahi',
    fullNameAr: 'خالد الأصبحي',
    email: 'k.alasbahi@adenport.sim',
    initials: 'KA',
    departmentEn: 'Customs Inspection Unit',
    departmentAr: 'وحدة التخليص والمعاينة',
  },
  [UserRole.FINANCE_OFFICER]: {
    uid: 'usr-fin-07',
    fullNameEn: 'Reem Bin-Break',
    fullNameAr: 'ريم بن بريك',
    email: 'r.binbreak@adenport.sim',
    initials: 'RB',
    departmentEn: 'Port Dues & Billing',
    departmentAr: 'الرسوم والفوترة البحرية',
  },
  [UserRole.TRADER_IMPORTER]: {
    uid: 'usr-trader-08',
    fullNameEn: 'Omar Al-Sharabi',
    fullNameAr: 'عمر الشرعبي',
    email: 'imports@redseatrading.sim',
    initials: 'OS',
    departmentEn: 'Red Sea Trading Co.',
    departmentAr: 'شركة البحر الأحمر للتجارة',
    organizationId: 'org-redsea-trading',
  },
  [UserRole.PUBLIC_VISITOR]: {
    uid: 'usr-public-09',
    fullNameEn: 'Public Guest',
    fullNameAr: 'زائر عام',
    email: 'guest@portal.sim',
    initials: 'PG',
    departmentEn: 'Public Maritime Portal',
    departmentAr: 'البوابة البحرية العامة',
  },
};

interface AuthContextValue {
  role: UserRole;
  roleDefinition: RoleDefinition;
  user: SimulatedUserIdentity;
  isLoading: boolean;
  switchRole: (role: UserRole) => void;
  canAccess: (requirement?: RouteAccessRequirement) => boolean;
  can: (module: ModuleKey, action: PermissionAction) => boolean;
  hasCap: (capability: RoleCapability) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function readInitialRole(): UserRole {
  if (typeof window === 'undefined') return UserRole.SUPER_ADMIN;
  const stored = window.localStorage.getItem(ROLE_STORAGE_KEY);
  if (stored && Object.values(UserRole).includes(stored as UserRole)) {
    return stored as UserRole;
  }
  return UserRole.SUPER_ADMIN;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<UserRole>(readInitialRole);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  useEffect(() => {
    window.localStorage.setItem(ROLE_STORAGE_KEY, role);
  }, [role]);

  const switchRole = useCallback((nextRole: UserRole) => {
    setIsLoading(true);
    setRole(nextRole);
    // Brief synchronous-friendly state transition so loading feedback can render smoothly if needed
    window.setTimeout(() => {
      setIsLoading(false);
    }, 80);
  }, []);

  const canAccess = useCallback(
    (requirement?: RouteAccessRequirement) => canAccessRoute(role, requirement),
    [role]
  );

  const can = useCallback(
    (module: ModuleKey, action: PermissionAction) =>
      canPerformAction(role, module, action),
    [role]
  );

  const hasCap = useCallback(
    (capability: RoleCapability) => hasCapability(role, capability),
    [role]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      role,
      roleDefinition: getRoleDefinition(role),
      user: ROLE_IDENTITIES[role],
      isLoading,
      switchRole,
      canAccess,
      can,
      hasCap,
    }),
    [role, isLoading, switchRole, canAccess, can, hasCap]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}
