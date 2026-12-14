import { CheckCircle2, KeyRound, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import { cn } from '../../lib/utils';
import { KEY_GOVERNANCE_CAPABILITIES, hasCapability } from '../../security/permissions';
import { RBAC_ROLES, UserRole, type ModuleKey } from '../../types/database';

const MODULE_COLUMNS: Array<{ key: ModuleKey; labelEn: string; labelAr: string }> = [
  { key: 'vessels', labelEn: 'Vessels', labelAr: 'السفن' },
  { key: 'infrastructure', labelEn: 'Infra', labelAr: 'البنية' },
  { key: 'cargo', labelEn: 'Cargo', labelAr: 'البضائع' },
  { key: 'traders', labelEn: 'Traders', labelAr: 'التجار' },
  { key: 'tracking', labelEn: 'Tracking', labelAr: 'التتبع' },
  { key: 'documents', labelEn: 'Docs', labelAr: 'الوثائق' },
  { key: 'clearance', labelEn: 'Clearance', labelAr: 'التخليص' },
  { key: 'finance', labelEn: 'Finance', labelAr: 'المالية' },
  { key: 'admin', labelEn: 'Admin', labelAr: 'الإدارة' },
  { key: 'public_portal', labelEn: 'Portal', labelAr: 'البوابة' },
];

export function RolesAdminPage() {
  const { localize, locale } = useLocale();
  const { role: activeRole, switchRole } = useAuth();

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
            {localize('Nine-Role RBAC Policy Matrix', 'مصفوفة صلاحيات الأدوار التسعة')}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            {localize('Roles & Permissions Governance', 'الأدوار والصلاحيات')}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {localize(
              'Canonical role-based and row-level security matrix enforced across navigation, services, and Firestore security rules.',
              'مصفوفة الصلاحيات المطبقة عبر القوائم والخدمات وقواعد أمان قاعدة البيانات.'
            )}
          </p>
        </div>
      </header>

      {/* Role Cards Overview */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {RBAC_ROLES.map((def) => {
          const isCurrent = def.role === activeRole;
          return (
            <div
              key={def.role}
              className={cn(
                'flex flex-col justify-between rounded-xl border p-4 transition-colors',
                isCurrent ? 'border-primary bg-primary/10' : 'border-border bg-card'
              )}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-foreground">
                    <KeyRound className="h-4 w-4 text-primary" aria-hidden="true" />
                    {locale === 'ar' ? def.labelAr : def.labelEn}
                  </span>
                  <span className="font-mono text-[11px] text-muted-foreground" dir="ltr">
                    {def.role}
                  </span>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">
                  {locale === 'ar' ? def.descriptionAr : def.descriptionEn}
                </p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-border/70 pt-3 text-xs">
                <span className="font-medium text-foreground">
                  {locale === 'ar' ? def.scopeSummaryAr : def.scopeSummaryEn}
                </span>
                {isCurrent ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-status-nominal">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {localize('Active Session', 'الجلسة النشطة')}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => switchRole(def.role)}
                    className="inline-flex items-center gap-1 rounded border border-border px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-secondary"
                  >
                    <UserCheck className="h-3 w-3 text-primary" />
                    {localize('Test Role', 'اختبار الدور')}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </section>

      {/* Matrix Table */}
      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex items-center gap-2 border-b border-border px-5 py-3.5 text-sm font-semibold text-foreground">
          <ShieldCheck className="h-4 w-4 text-primary" />
          {localize('Module × Action Permissions Matrix', 'جدول صلاحيات الوحدات والإجراءات')}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-border bg-secondary/40 text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3 text-start">{localize('Role', 'الدور')}</th>
                {MODULE_COLUMNS.map((m) => (
                  <th key={m.key} className="px-3 py-3 text-start">
                    {localize(m.labelEn, m.labelAr)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {RBAC_ROLES.map((def) => (
                <tr key={def.role} className={def.role === activeRole ? 'bg-primary/5' : undefined}>
                  <td className="whitespace-nowrap px-4 py-3 font-semibold text-foreground">
                    {locale === 'ar' ? def.labelAr : def.labelEn}
                  </td>
                  {MODULE_COLUMNS.map((m) => {
                    const actions = def.permissions[m.key];
                    return (
                      <td key={m.key} className="px-3 py-3 font-mono text-[11px]" dir="ltr">
                        {actions && actions.length > 0 ? (
                          <span className="text-foreground">{actions.join(', ')}</span>
                        ) : (
                          <span className="text-muted-foreground/40">—</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Granular Zero-Trust Capabilities Matrix */}
      <section className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Lock className="h-4 w-4 text-primary" aria-hidden="true" />
            {localize(
              'Zero-Trust Granular Capabilities Matrix (3D Twin, Financial & Governance)',
              'مصفوفة الصلاحيات التفصيلية للثقة الصفرية (التوأم الرقمي والمالية والحوكمة)'
            )}
          </div>
          <span className="text-[11px] text-muted-foreground">
            {localize(
              'Own-org scope enforced for Merchant / Importer',
              'نطاق المؤسسة الخاصة مطبق للتاجر / المستورد'
            )}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-border bg-secondary/40 text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3 text-start">{localize('Role', 'الدور')}</th>
                {KEY_GOVERNANCE_CAPABILITIES.map((cap) => (
                  <th key={cap.key} className="whitespace-nowrap px-3 py-3 text-center">
                    {localize(cap.labelEn, cap.labelAr)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {RBAC_ROLES.map((def) => (
                <tr key={def.role} className={def.role === activeRole ? 'bg-primary/5' : undefined}>
                  <td className="whitespace-nowrap px-4 py-3 font-semibold text-foreground">
                    {locale === 'ar' ? def.labelAr : def.labelEn}
                  </td>
                  {KEY_GOVERNANCE_CAPABILITIES.map((cap) => {
                    const allowed = hasCapability(def.role, cap.key);
                    const isOwnScoped =
                      allowed &&
                      def.role === UserRole.TRADER_IMPORTER &&
                      (cap.key === 'canInspectCargoInterior' ||
                        cap.key === 'canViewSensitiveManifest' ||
                        cap.key === 'canViewFinancialData' ||
                        cap.key === 'canViewCustomsNotes');
                    return (
                      <td key={cap.key} className="px-3 py-3 text-center">
                        {isOwnScoped ? (
                          <span className="font-mono text-[10px] font-semibold text-status-warning">
                            {localize('OWN', 'شحناته')}
                          </span>
                        ) : allowed ? (
                          <CheckCircle2
                            className="mx-auto h-4 w-4 text-status-nominal"
                            aria-label={localize('Allowed', 'مسموح')}
                          />
                        ) : (
                          <span
                            className="font-mono text-xs text-muted-foreground/35"
                            aria-label={localize('Restricted', 'مقيد')}
                          >
                            —
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
