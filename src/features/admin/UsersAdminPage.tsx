import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Pencil,
  Plus,
  Search,
  ShieldAlert,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import { getRoleDefinition } from '../../lib/rbac/permissions';
import type { RlsSessionContext } from '../../lib/rbac/rls';
import { cn } from '../../lib/utils';
import { auditService, organizationsService, usersService } from '../../services';
import {
  RBAC_ROLES,
  UserRole,
  type Locale,
  type Organization,
  type UserProfile,
} from '../../types/database';
import { formatAstDateTime } from '../maritime/maritimeFormatters';

export function UsersAdminPage() {
  const { localize, locale } = useLocale();
  const { role: activeRole, user: currentUser, switchRole } = useAuth();

  const [users, setUsers] = useState<UserProfile[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [email, setEmail] = useState('');
  const [fullNameEn, setFullNameEn] = useState('');
  const [fullNameAr, setFullNameAr] = useState('');
  const [assignedRole, setAssignedRole] = useState<UserRole>(UserRole.CARGO_OPS);
  const [organizationId, setOrganizationId] = useState('');
  const [departmentEn, setDepartmentEn] = useState('');
  const [departmentAr, setDepartmentAr] = useState('');
  const [preferredLocale, setPreferredLocale] = useState<Locale>('en');
  const [isActive, setIsActive] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const session: RlsSessionContext = useMemo(
    () => ({
      role: activeRole,
      userId: currentUser.uid,
      organizationId: currentUser.organizationId,
    }),
    [activeRole, currentUser.uid, currentUser.organizationId]
  );

  const canModifyUsers = activeRole === UserRole.SUPER_ADMIN;

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [usrRes, orgRes] = await Promise.all([
        usersService.list({ session, pageSize: 100 }),
        organizationsService.list({ session, pageSize: 100 }),
      ]);
      setUsers(usrRes.items);
      setOrganizations(orgRes.items);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : localize('Unable to load user accounts.', 'تعذر تحميل حسابات المستخدمين.')
      );
    } finally {
      setIsLoading(false);
    }
  }, [session, localize]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (q) {
        const hay = [
          u.fullNameEn,
          u.fullNameAr,
          u.email,
          u.departmentEn ?? '',
          u.departmentAr ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, roleFilter, search]);

  const openCreateModal = () => {
    setEditingUser(null);
    setEmail('');
    setFullNameEn('');
    setFullNameAr('');
    setAssignedRole(UserRole.CARGO_OPS);
    setOrganizationId('');
    setDepartmentEn('');
    setDepartmentAr('');
    setPreferredLocale('en');
    setIsActive(true);
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (u: UserProfile) => {
    setEditingUser(u);
    setEmail(u.email);
    setFullNameEn(u.fullNameEn);
    setFullNameAr(u.fullNameAr);
    setAssignedRole(u.role);
    setOrganizationId(u.organizationId ?? '');
    setDepartmentEn(u.departmentEn ?? '');
    setDepartmentAr(u.departmentAr ?? '');
    setPreferredLocale(u.preferredLocale);
    setIsActive(u.isActive);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!fullNameEn.trim() || !fullNameAr.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormError(
        localize(
          'Valid email and bilingual full names are required.',
          'البريد الإلكتروني الصحيح والاسم الكامل بالعربية والإنجليزية مطلوبان.'
        )
      );
      return;
    }
    if (assignedRole === UserRole.TRADER_IMPORTER && !organizationId) {
      setFormError(
        localize(
          'Trader / Importer accounts must be bound to an Organization for RLS isolation.',
          'حساب التاجر/المستورد يجب أن يرتبط بمؤسسة لتطبيق عزل الصلاحيات.'
        )
      );
      return;
    }

    setIsSaving(true);
    try {
      const now = new Date().toISOString();
      const actorName = locale === 'ar' ? currentUser.fullNameAr : currentUser.fullNameEn;
      if (editingUser) {
        const previousRole = editingUser.role;
        await usersService.update(
          editingUser.id,
          {
            email: email.trim(),
            fullNameEn: fullNameEn.trim(),
            fullNameAr: fullNameAr.trim(),
            role: assignedRole,
            organizationId: assignedRole === UserRole.TRADER_IMPORTER ? organizationId : undefined,
            departmentEn: departmentEn.trim() || undefined,
            departmentAr: departmentAr.trim() || undefined,
            preferredLocale,
            isActive,
          },
          session
        );
        await auditService.logActivity(
          {
            actorName,
            action: previousRole !== assignedRole ? 'role_change' : 'update',
            severity: previousRole !== assignedRole ? 'warning' : 'info',
            entityType: 'user',
            entityId: editingUser.id,
            entityReference: email.trim(),
            summaryEn:
              previousRole !== assignedRole
                ? `Changed role for ${fullNameEn.trim()} from ${previousRole} to ${assignedRole}.`
                : `Updated account profile for ${fullNameEn.trim()}.`,
            summaryAr:
              previousRole !== assignedRole
                ? `تغيير صلاحية ${fullNameAr.trim()} من ${previousRole} إلى ${assignedRole}.`
                : `تحديث بيانات حساب ${fullNameAr.trim()}.`,
            changes:
              previousRole !== assignedRole
                ? { role: { before: previousRole, after: assignedRole } }
                : undefined,
          },
          session
        );
      } else {
        const newId = `usr-${Date.now().toString(36)}`;
        await usersService.create(
          {
            id: newId,
            uid: newId,
            email: email.trim(),
            fullNameEn: fullNameEn.trim(),
            fullNameAr: fullNameAr.trim(),
            role: assignedRole,
            organizationId: assignedRole === UserRole.TRADER_IMPORTER ? organizationId : undefined,
            departmentEn: departmentEn.trim() || getRoleDefinition(assignedRole).labelEn,
            departmentAr: departmentAr.trim() || getRoleDefinition(assignedRole).labelAr,
            preferredLocale,
            isActive,
            createdAt: now,
            updatedAt: now,
            createdBy: currentUser.uid,
            updatedBy: currentUser.uid,
            isSimulated: true,
          },
          session
        );
        await auditService.logActivity(
          {
            actorName,
            action: 'create',
            entityType: 'user',
            entityId: newId,
            entityReference: email.trim(),
            summaryEn: `Created user account ${fullNameEn.trim()} (${assignedRole}).`,
            summaryAr: `إنشاء حساب مستخدم جديد ${fullNameAr.trim()} (${assignedRole}).`,
          },
          session
        );
      }
      setIsModalOpen(false);
      await loadData();
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : localize('Failed to save user.', 'تعذر حفظ بيانات المستخدم.')
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
            {localize('Identity & Access Governance', 'إدارة الهويات والصلاحيات')}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            {localize('Users & Role Assignments', 'إدارة المستخدمين وتعيين الأدوار')}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {localize(
              'Manage port authority operators, customs officers, and trader portal bindings across the 9 RBAC roles.',
              'إدارة حسابات موظفي الميناء وضباط التخليص وربط حسابات التجار ضمن الأدوار التسعة.'
            )}
          </p>
        </div>

        {canModifyUsers && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            {localize('Add User Account', 'إضافة مستخدم جديد')}
          </button>
        )}
      </header>

      {error && (
        <div className="rounded-xl border border-status-critical/40 bg-status-critical/10 px-4 py-3 text-xs text-status-critical">
          {error}
        </div>
      )}

      {!canModifyUsers && (
        <div className="rounded-xl border border-border bg-card px-4 py-3 text-xs text-muted-foreground">
          {localize(
            'Read-only oversight view: only Super Admin can create or reassign user roles.',
            'وضع القراءة فقط: مدير النظام الأعلى فقط يملك صلاحية تعديل الأدوار.'
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={localize('Search name, email, department...', 'بحث بالاسم أو البريد أو القسم...')}
            className="w-72 rounded-lg border border-border bg-card py-2 pe-3 ps-8 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <select
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
          className="rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground"
        >
          <option value="all">{localize('All 9 Roles', 'جميع الأدوار التسعة')}</option>
          {RBAC_ROLES.map((r) => (
            <option key={r.role} value={r.role}>
              {locale === 'ar' ? r.labelAr : r.labelEn}
            </option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-border bg-secondary/40 text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3 text-start">{localize('User Profile', 'المستخدم')}</th>
                <th className="px-4 py-3 text-start">{localize('RBAC Role', 'الدور الوظيفي')}</th>
                <th className="px-4 py-3 text-start">{localize('Department / Org', 'القسم / المؤسسة')}</th>
                <th className="px-4 py-3 text-start">{localize('Status', 'الحالة')}</th>
                <th className="px-4 py-3 text-start">{localize('Last Active (AST)', 'آخر نشاط')}</th>
                <th className="px-4 py-3 text-end">{localize('Actions', 'إجراءات')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                    {localize('Loading user directory...', 'جاري تحميل قائمة المستخدمين...')}
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                    {localize('No matching users found.', 'لا توجد حسابات مطابقة.')}
                  </td>
                </tr>
              ) : (
                filtered.map((u) => {
                  const roleDef = getRoleDefinition(u.role);
                  const boundOrg = u.organizationId
                    ? organizations.find((o) => o.id === u.organizationId)
                    : undefined;
                  return (
                    <tr key={u.id} className="hover:bg-secondary/40">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 font-semibold text-foreground">
                          <Users className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          <span>{localize(u.fullNameEn, u.fullNameAr)}</span>
                        </div>
                        <div className="font-mono text-[11px] text-muted-foreground" dir="ltr">
                          {u.email}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">
                          {locale === 'ar' ? roleDef.labelAr : roleDef.labelEn}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {roleDef.isInternalStaff
                            ? localize('Internal Staff', 'طاقم داخلي')
                            : localize('External / Public', 'خارجي / عام')}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-foreground">
                        {boundOrg
                          ? localize(boundOrg.nameEn, boundOrg.nameAr)
                          : localize(u.departmentEn ?? '—', u.departmentAr ?? '—')}
                      </td>
                      <td className="px-4 py-3">
                        {u.isActive ? (
                          <span className="inline-flex items-center gap-1.5 font-medium text-status-nominal">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {localize('Active', 'نشط')}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 font-medium text-status-critical">
                            <ShieldAlert className="h-3.5 w-3.5" />
                            {localize('Suspended', 'موقوف')}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-muted-foreground" dir="ltr">
                        {u.lastLoginAt ? formatAstDateTime(u.lastLoginAt) : '—'}
                      </td>
                      <td className="px-4 py-3 text-end">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => switchRole(u.role)}
                            className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-[11px] font-medium text-foreground hover:bg-secondary"
                          >
                            <UserCheck className="h-3 w-3 text-primary" />
                            {localize('Simulate', 'محاكاة')}
                          </button>
                          {canModifyUsers && (
                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              aria-label={localize('Edit user', 'تعديل المستخدم')}
                              className="rounded border border-border p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg rounded-xl border border-border bg-card p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-sm font-semibold text-foreground">
                {editingUser
                  ? localize('Edit User & Role Assignment', 'تعديل المستخدم وتعيين الدور')
                  : localize('Create Operator / Trader Account', 'إنشاء حساب مستخدم جديد')}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="mt-4 space-y-3 text-xs">
              {formError && (
                <div className="rounded-lg border border-status-critical/40 bg-status-critical/10 px-3 py-2 text-status-critical">
                  {formError}
                </div>
              )}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Full Name (EN)', 'الاسم الكامل (EN)')}
                  </label>
                  <input
                    value={fullNameEn}
                    onChange={(e) => setFullNameEn(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Full Name (AR)', 'الاسم الكامل (AR)')}
                  </label>
                  <input
                    value={fullNameAr}
                    onChange={(e) => setFullNameAr(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block font-medium text-muted-foreground">
                  {localize('Email Address', 'البريد الإلكتروني')}
                </label>
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  dir="ltr"
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 font-mono text-foreground"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Assigned RBAC Role', 'الدور الوظيفي')}
                  </label>
                  <select
                    value={assignedRole}
                    onChange={(e) => setAssignedRole(e.target.value as UserRole)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground"
                  >
                    {RBAC_ROLES.map((r) => (
                      <option key={r.role} value={r.role}>
                        {locale === 'ar' ? r.labelAr : r.labelEn}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Preferred Locale', 'اللغة المفضلة')}
                  </label>
                  <select
                    value={preferredLocale}
                    onChange={(e) => setPreferredLocale(e.target.value as Locale)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground"
                  >
                    <option value="en">English (LTR)</option>
                    <option value="ar">العربية (RTL)</option>
                  </select>
                </div>
              </div>

              {assignedRole === UserRole.TRADER_IMPORTER && (
                <div>
                  <label className="mb-1 block font-medium text-muted-foreground">
                    {localize('Bound Trader Organization (RLS Scope)', 'المؤسسة المرتبطة لعزل البيانات')}
                  </label>
                  <select
                    value={organizationId}
                    onChange={(e) => setOrganizationId(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-3 py-2 text-foreground"
                  >
                    <option value="">{localize('Select Importer Organization...', 'اختر شركة الاستيراد...')}</option>
                    {organizations
                      .filter((o) => o.type === 'importer' || o.type === 'exporter')
                      .map((o) => (
                        <option key={o.id} value={o.id}>
                          {localize(o.nameEn, o.nameAr)}
                        </option>
                      ))}
                  </select>
                </div>
              )}

              <label className="flex items-center gap-2 pt-1 text-foreground">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                />
                {localize('Account Active', 'الحساب مفعل ونشط')}
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-lg border border-border px-3.5 py-2 font-medium text-foreground hover:bg-secondary"
                >
                  {localize('Cancel', 'إلغاء')}
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="rounded-lg bg-primary px-4 py-2 font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
                >
                  {isSaving ? localize('Saving...', 'جاري الحفظ...') : localize('Save Account', 'حفظ الحساب')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
