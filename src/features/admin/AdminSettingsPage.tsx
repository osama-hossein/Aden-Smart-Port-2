import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  CheckCircle2,
  Database,
  LogIn,
  LogOut,
  RefreshCw,
  Server,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import {
  auth,
  firebaseProjectId,
  firestoreDatabaseId,
  signInWithGooglePopup,
  signOutFirebase,
  testConnection,
  type ConnectionCheckResult,
} from '../../lib/firebase/client';
import {
  auditService,
  getLocalSeedStatus,
  seedLiveFirestoreDatabase,
  seedLocalSimulationStore,
  type SeedResult,
} from '../../services';
import type { FirestoreCollectionName } from '../../types/database';

const COLLECTION_ROWS: Array<{
  key: FirestoreCollectionName;
  labelEn: string;
  labelAr: string;
  rlsPolicyEn: string;
  rlsPolicyAr: string;
}> = [
  {
    key: 'vessels',
    labelEn: 'Vessels',
    labelAr: 'السفن',
    rlsPolicyEn: 'Staff R/W (Vessel Ops) · Public approved schedules',
    rlsPolicyAr: 'للمشغلين · الجداول المعتمدة للعامة',
  },
  {
    key: 'voyages',
    labelEn: 'Voyages',
    labelAr: 'الرحلات البحرية',
    rlsPolicyEn: 'Staff R/W (Vessel Ops) · Public approved schedules',
    rlsPolicyAr: 'للمشغلين · الجداول المعتمدة للعامة',
  },
  {
    key: 'portCalls',
    labelEn: 'Port Calls',
    labelAr: 'طلبات الرسو',
    rlsPolicyEn: 'Staff R/W (Vessel Ops) · Locked after departed',
    rlsPolicyAr: 'للمشغلين · يُقفل بعد المغادرة',
  },
  {
    key: 'terminals',
    labelEn: 'Terminals',
    labelAr: 'المحطات',
    rlsPolicyEn: 'Admin write · Public capacity summary',
    rlsPolicyAr: 'تعديل للمدراء · عرض عام للسعة',
  },
  {
    key: 'berths',
    labelEn: 'Berths',
    labelAr: 'الأرصفة',
    rlsPolicyEn: 'Vessel Ops berth assignment · Public summary',
    rlsPolicyAr: 'تخصيص الأرصفة لعمليات السفن',
  },
  {
    key: 'warehouses',
    labelEn: 'Warehouses',
    labelAr: 'المستودعات',
    rlsPolicyEn: 'Internal staff only · Cargo Ops capacity updates',
    rlsPolicyAr: 'للطاقم الداخلي فقط',
  },
  {
    key: 'manifests',
    labelEn: 'Manifests',
    labelAr: 'قوائم الشحن',
    rlsPolicyEn: 'Internal staff only · Documentation verify lock',
    rlsPolicyAr: 'للطاقم الداخلي · اعتماد التوثيق',
  },
  {
    key: 'shipments',
    labelEn: 'Shipments',
    labelAr: 'الشحنات',
    rlsPolicyEn: 'Internal staff · Traders scoped to own consigneeOrgId',
    rlsPolicyAr: 'للطاقم · التاجر يرى شحنات مؤسسته فقط',
  },
  {
    key: 'cargoItems',
    labelEn: 'Cargo Items',
    labelAr: 'بنود البضائع',
    rlsPolicyEn: 'Internal staff · Traders scoped to own consigneeOrgId',
    rlsPolicyAr: 'للطاقم · التاجر يرى بنود شحناته فقط',
  },
  {
    key: 'containers',
    labelEn: 'Containers',
    labelAr: 'الحاويات',
    rlsPolicyEn: 'Internal staff · Traders scoped to own consigneeOrgId',
    rlsPolicyAr: 'للطاقم · التاجر يرى حاوياته فقط',
  },
  {
    key: 'organizations',
    labelEn: 'Organizations',
    labelAr: 'المؤسسات والتجار',
    rlsPolicyEn: 'Internal staff · Traders read own organization only',
    rlsPolicyAr: 'للطاقم · التاجر يرى ملف مؤسسته فقط',
  },
  {
    key: 'documents',
    labelEn: 'Documents',
    labelAr: 'الوثائق',
    rlsPolicyEn: 'Internal staff · Traders read/upload own org docs only',
    rlsPolicyAr: 'للطاقم · التاجر يرفع ويقرأ وثائق مؤسسته فقط',
  },
  {
    key: 'clearanceWorkflows',
    labelEn: 'Clearance Workflows',
    labelAr: 'مسارات التخليص',
    rlsPolicyEn: 'Clearance & Finance steps · Traders read own only',
    rlsPolicyAr: 'التخليص والمالية · التاجر يتابع معاملاته فقط',
  },
  {
    key: 'publicTracking',
    labelEn: 'Public Tracking',
    labelAr: 'التتبع العام',
    rlsPolicyEn: 'Public Visitors read approved PII-free milestones only',
    rlsPolicyAr: 'الزائر العام يرى التتبع المعتمد الخالي من البيانات الشخصية',
  },
  {
    key: 'auditLogs',
    labelEn: 'Audit Logs',
    labelAr: 'سجلات التدقيق',
    rlsPolicyEn: 'Append-only · Readable only by Super/Port Admin',
    rlsPolicyAr: 'إضافة فقط بدون تعديل · للمدير العام ومدير الميناء',
  },
];

export function AdminSettingsPage() {
  const { localize } = useLocale();
  const { role, user, hasCap } = useAuth();
  const canModifySettings = hasCap('canModifySystemSettings');

  const [firebaseUser, setFirebaseUser] = useState<User | null>(auth.currentUser);
  const [connStatus, setConnStatus] = useState<ConnectionCheckResult | null>(null);
  const [seedState, setSeedState] = useState(() => getLocalSeedStatus());
  const [busyAction, setBusyAction] = useState<'sim' | 'live' | 'auth' | 'check' | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: 'nominal' | 'warning' | 'critical';
    messageEn: string;
    messageAr: string;
  } | null>(null);
  const [lastResult, setLastResult] = useState<SeedResult | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
    });
    return unsub;
  }, []);

  const checkFirestore = useCallback(async () => {
    setBusyAction('check');
    try {
      const res = await testConnection();
      setConnStatus(res);
    } finally {
      setBusyAction(null);
    }
  }, []);

  useEffect(() => {
    void checkFirestore();
  }, [checkFirestore]);

  const handleSeedLocal = async () => {
    if (!canModifySettings) {
      setFeedback({
        tone: 'critical',
        messageEn: 'Access Restricted: Only Super Admin can reseed the database.',
        messageAr: 'الوصول مقيد: مدير النظام الأعلى فقط يملك صلاحية إعادة بذر البيانات.',
      });
      return;
    }
    setBusyAction('sim');
    setFeedback(null);
    try {
      const session = {
        role,
        userId: user.uid,
        organizationId: user.organizationId,
      };
      const result = seedLocalSimulationStore(session);
      await auditService.logActivity(
        {
          actorName: user.fullNameEn,
          action: 'create',
          severity: 'info',
          entityType: 'user',
          entityId: 'seedStatus',
          entityReference: result.seedVersion,
          summaryEn: `Reseeded Port of Aden simulation dataset (${result.totalRecords} records).`,
          summaryAr: `إعادة بذر بيانات محاكاة ميناء عدن (${result.totalRecords} سجل).`,
        },
        session,
        true
      );
      setSeedState(getLocalSeedStatus());
      setLastResult(result);
      setFeedback({
        tone: 'nominal',
        messageEn: `Simulation store reseeded with ${result.totalRecords} Port of Aden records.`,
        messageAr: `تمت إعادة تعبئة مخزن المحاكاة بعدد ${result.totalRecords} سجلاً لميناء عدن.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to seed simulation store.';
      setFeedback({
        tone: 'critical',
        messageEn: msg,
        messageAr: msg,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleSeedLiveFirestore = async () => {
    if (!canModifySettings) {
      setFeedback({
        tone: 'critical',
        messageEn: 'Access Restricted: Only Super Admin can push seed data to Cloud Firestore.',
        messageAr: 'الوصول مقيد: مدير النظام الأعلى فقط يملك صلاحية رفع البيانات إلى Cloud Firestore.',
      });
      return;
    }
    setBusyAction('live');
    setFeedback(null);
    try {
      const session = {
        role,
        userId: firebaseUser?.uid ?? user.uid,
        organizationId: user.organizationId,
      };
      const result = await seedLiveFirestoreDatabase(session, true);
      setLastResult(result);
      setFeedback({
        tone: 'nominal',
        messageEn: `Seeded ${result.totalRecords} records directly into Cloud Firestore (${firebaseProjectId}).`,
        messageAr: `تم رفع ${result.totalRecords} سجلاً بنجاح إلى قاعدة بيانات Cloud Firestore.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to seed live Firestore.';
      setFeedback({
        tone: 'warning',
        messageEn: msg,
        messageAr: msg,
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleGoogleSignIn = async () => {
    setBusyAction('auth');
    setFeedback(null);
    try {
      const signedIn = await signInWithGooglePopup();
      const identity = signedIn.email ?? signedIn.uid;
      setFeedback({
        tone: 'nominal',
        messageEn: `Connected Google account: ${identity}`,
        messageAr: `تم تسجيل الدخول بحساب جوجل: ${identity}`,
      });
    } catch (err) {
      setFeedback({
        tone: 'warning',
        messageEn: err instanceof Error ? err.message : 'Google sign-in was cancelled.',
        messageAr: err instanceof Error ? err.message : 'تم إلغاء تسجيل الدخول.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleGoogleSignOut = async () => {
    setBusyAction('auth');
    try {
      await signOutFirebase();
      setFeedback({
        tone: 'nominal',
        messageEn: 'Signed out of Firebase Auth.',
        messageAr: 'تم تسجيل الخروج من Firebase Auth.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <section className="space-y-2 border-b border-border pb-6">
        <p className="text-xs font-medium text-primary">
          {localize('Admin · Database & Governance', 'إدارة النظام · قاعدة البيانات والحوكمة')}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {localize('System Settings & Database Seed', 'إعدادات النظام وبذر البيانات')}
        </h1>
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
          {localize(
            'Manage Cloud Firestore connectivity, review 9-role security rules enforcement across collections, and populate realistic fictional Port of Aden maritime seed data.',
            'إدارة الاتصال بقاعدة بيانات Cloud Firestore، ومراجعة قواعد الحماية للتسعة أدوار، وإعادة بذر البيانات الافتراضية لميناء عدن.'
          )}
        </p>
      </section>

      {/* Status Feedback Banner */}
      {feedback && (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3 text-sm"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2
              className={
                feedback.tone === 'critical'
                  ? 'mt-0.5 h-4 w-4 shrink-0 text-status-critical'
                  : feedback.tone === 'warning'
                    ? 'mt-0.5 h-4 w-4 shrink-0 text-status-warning'
                    : 'mt-0.5 h-4 w-4 shrink-0 text-status-nominal'
              }
              aria-hidden="true"
            />
            <span className="text-foreground">
              {localize(feedback.messageEn, feedback.messageAr)}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs text-muted-foreground hover:text-foreground shrink-0"
          >
            {localize('Dismiss', 'إغلاق')}
          </button>
        </div>
      )}

      {/* Connection & Seed Actions */}
      <section className="grid gap-6 lg:grid-cols-2">
        {/* Firebase Connection Card */}
        <div className="rounded-lg border border-border bg-card p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Server className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
              <h2 className="text-base font-semibold text-foreground">
                {localize('Cloud Firestore & Auth', 'اتصال Cloud Firestore والمصادقة')}
              </h2>
            </div>
            <span
              className={
                connStatus?.connected
                  ? 'text-xs font-medium text-status-nominal'
                  : 'text-xs font-medium text-status-warning'
              }
            >
              {connStatus?.connected
                ? localize('Endpoint Reachable', 'الخادم متصل')
                : localize('Offline / Checking', 'جارٍ الفحص')}
            </span>
          </div>

          <dl className="divide-y divide-border text-xs">
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">{localize('Project ID', 'معرف المشروع')}</dt>
              <dd className="font-mono text-foreground" dir="ltr">
                {firebaseProjectId}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">{localize('Database ID', 'معرف القاعدة')}</dt>
              <dd className="font-mono text-foreground truncate max-w-[260px]" dir="ltr">
                {firestoreDatabaseId}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">{localize('Firebase Auth', 'حالة المصادقة')}</dt>
              {firebaseUser ? (
                <dd className="font-mono text-foreground" dir="ltr">
                  {firebaseUser.email ?? firebaseUser.uid}
                </dd>
              ) : (
                <dd className="text-foreground">
                  {localize('Simulation Mode (Unauthenticated)', 'وضع المحاكاة (دون تسجيل)')}
                </dd>
              )}
            </div>
          </dl>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {firebaseUser ? (
              <button
                type="button"
                onClick={handleGoogleSignOut}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-2 rounded-md border border-border bg-secondary px-3.5 py-2 text-xs font-medium text-foreground transition-colors hover:bg-secondary/80 disabled:opacity-50"
              >
                <LogOut className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>{localize('Sign out Google', 'تسجيل الخروج')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={busyAction !== null}
                className="inline-flex items-center gap-2 rounded-md border border-border bg-secondary px-3.5 py-2 text-xs font-medium text-foreground transition-colors hover:bg-secondary/80 disabled:opacity-50"
              >
                <LogIn className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                <span>{localize('Sign in with Google', 'تسجيل الدخول عبر Google')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={checkFirestore}
              disabled={busyAction !== null}
              className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-3.5 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{localize('Verify Connection', 'فحص الاتصال')}</span>
            </button>
          </div>
        </div>

        {/* Seed Control Card */}
        <div className="rounded-lg border border-border bg-card p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Database className="h-4 w-4 text-primary shrink-0" aria-hidden="true" />
              <h2 className="text-base font-semibold text-foreground">
                {localize('Port of Aden Seed Engine', 'محرك بذر بيانات ميناء عدن')}
              </h2>
            </div>
            <span className="font-mono text-xs tabular-nums text-primary" dir="ltr">
              v{seedState.meta?.seedVersion ?? '2026.12.1'}
            </span>
          </div>

          <p className="text-xs leading-relaxed text-muted-foreground">
            {localize(
              'Populates fictional Maersk, MSC, and CMA CGM style vessel calls, ACT/Ma’alla/Oil Harbour terminals and berths, Yemeni trading companies, multi-container shipments, customs holds, and audit logs.',
              'يملأ قاعدة البيانات برحلات سفن افتراضية ومحطات عدن وأرصفة بحدود غاطس واقعية وشركات تجارية يمنية وإقليمية وشحنات متعددة الحاويات وسجلات تدقيق.'
            )}
          </p>

          <dl className="divide-y divide-border text-xs">
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">
                {localize('Seeded Records', 'إجمالي السجلات')}
              </dt>
              <dd className="font-mono text-sm font-semibold tabular-nums text-foreground" dir="ltr">
                {lastResult?.totalRecords ?? seedState.meta?.totalRecords ?? 0}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-4 py-2.5">
              <dt className="text-muted-foreground">
                {localize('Last Seeded Timestamp', 'آخر وقت للبذر')}
              </dt>
              <dd className="font-mono tabular-nums text-foreground" dir="ltr">
                {seedState.meta?.seededAt
                  ? new Date(seedState.meta.seededAt).toISOString().replace('T', ' ').slice(0, 19) +
                    ' UTC'
                  : '—'}
              </dd>
            </div>
          </dl>

          <div className="flex flex-wrap items-center gap-2 pt-1">
            {canModifySettings ? (
              <>
                <button
                  type="button"
                  onClick={handleSeedLocal}
                  disabled={busyAction !== null}
                  className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-xs font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-50"
                >
                  <Database className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {busyAction === 'sim'
                      ? localize('Seeding Simulation...', 'جارٍ البذر...')
                      : localize('Reseed Simulation Store', 'إعادة بذر بيانات المحاكاة')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleSeedLiveFirestore}
                  disabled={busyAction !== null || !firebaseUser}
                  title={
                    !firebaseUser
                      ? localize(
                          'Sign in with Google first to push seed records to Cloud Firestore',
                          'سجّل الدخول بحساب جوجل أولاً للرفع إلى Cloud Firestore'
                        )
                      : undefined
                  }
                  className="inline-flex items-center gap-2 rounded-md border border-border bg-secondary px-3.5 py-2 text-xs font-medium text-foreground transition-colors hover:bg-secondary/80 disabled:opacity-45"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  <span>
                    {busyAction === 'live'
                      ? localize('Writing Firestore...', 'جارٍ الرفع...')
                      : localize('Push Seed to Cloud Firestore', 'رفع البذر إلى Cloud Firestore')}
                  </span>
                </button>
              </>
            ) : (
              <p className="text-xs text-muted-foreground">
                {localize(
                  'Database seed and system configuration controls are restricted to Super Admin.',
                  'أدوات بذر قاعدة البيانات وإعدادات النظام محصورة بمدير النظام الأعلى فقط.'
                )}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Collection Counts & RLS Rules Matrix */}
      <section className="space-y-3">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-foreground">
            {localize('Collections & Row-Level Security Summary', 'المجموعات وقواعد أمان الصفوف')}
          </h2>
          <p className="text-sm text-muted-foreground">
            {localize(
              'Row-level isolation and permission boundaries enforced across all 9 operational and partner roles.',
              'سياسات أمان وعزل بيانات مطبّقة على مستوى الصفوف عبر جميع الأدوار التسعة.'
            )}
          </p>
        </div>

        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full min-w-[680px] text-start text-sm">
            <thead className="border-b border-border bg-secondary/60 text-xs font-medium text-muted-foreground">
              <tr>
                <th className="px-4 py-3 text-start">
                  {localize('Entity', 'الكيان')}
                </th>
                <th className="px-4 py-3 text-start">
                  {localize('Collection', 'المجموعة')}
                </th>
                <th className="px-4 py-3 text-start">
                  {localize('Enforced RLS / RBAC Policy', 'سياسة الأمان المطبّقة')}
                </th>
                <th className="px-4 py-3 text-end">
                  {localize('Records', 'السجلات')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {COLLECTION_ROWS.map((row) => (
                <tr key={row.key} className="transition-colors hover:bg-secondary/35">
                  <td className="px-4 py-2.5 font-medium text-foreground">
                    {localize(row.labelEn, row.labelAr)}
                  </td>
                  <td className="px-4 py-2.5">
                    <code className="font-mono text-xs text-primary" dir="ltr">
                      {row.key}
                    </code>
                  </td>
                  <td className="px-4 py-2.5 text-xs text-muted-foreground">
                    {localize(row.rlsPolicyEn, row.rlsPolicyAr)}
                  </td>
                  <td
                    className="px-4 py-2.5 text-end font-mono text-xs font-semibold tabular-nums text-foreground"
                    dir="ltr"
                  >
                    {seedState.counts[row.key] ?? 0}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
