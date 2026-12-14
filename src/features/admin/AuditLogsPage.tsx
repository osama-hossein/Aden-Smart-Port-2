import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Eye,
  History,
  Info,
  Lock,
  Search,
  ShieldAlert,
  X,
} from 'lucide-react';
import { useAuth } from '../../app/providers/AuthProvider';
import { useLocale } from '../../app/providers/LocaleProvider';
import { getRoleDefinition } from '../../lib/rbac/permissions';
import type { RlsSessionContext } from '../../lib/rbac/rls';
import { cn } from '../../lib/utils';
import { auditService } from '../../services';
import type { AuditAction, AuditLog, AuditSeverity } from '../../types/database';
import { formatAstDateTime } from '../maritime/maritimeFormatters';

function getSeverityMeta(severity: AuditSeverity, localize: (en: string, ar: string) => string) {
  if (severity === 'critical') {
    return { label: localize('Critical', 'حرج'), tone: 'text-status-critical', Icon: ShieldAlert };
  }
  if (severity === 'warning') {
    return { label: localize('Warning', 'تحذير'), tone: 'text-status-warning', Icon: AlertTriangle };
  }
  return { label: localize('Info', 'معلومات'), tone: 'text-status-info', Icon: Info };
}

export function AuditLogsPage() {
  const { localize, locale } = useLocale();
  const { role, user } = useAuth();

  const [searchParams] = useSearchParams();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [search, setSearch] = useState(
    () => searchParams.get('search') ?? searchParams.get('q') ?? ''
  );
  const [severityFilter, setSeverityFilter] = useState<'all' | AuditSeverity>('all');
  const [actionFilter, setActionFilter] = useState<'all' | AuditAction>('all');
  const [selectedLogId, setSelectedLogId] = useState<string | null>(null);

  useEffect(() => {
    const param = searchParams.get('search') ?? searchParams.get('q');
    if (param !== null) {
      setSearch(param);
    }
  }, [searchParams]);

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const session: RlsSessionContext = useMemo(
    () => ({ role, userId: user.uid, organizationId: user.organizationId }),
    [role, user.uid, user.organizationId]
  );

  const loadLogs = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await auditService.list({
        session,
        pageSize: 200,
        sortBy: 'timestamp',
        sortOrder: 'desc',
      });
      setLogs(res.items);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : localize('Unable to load audit trail.', 'تعذر تحميل سجل التدقيق.')
      );
    } finally {
      setIsLoading(false);
    }
  }, [session, localize]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((entry) => {
      if (severityFilter !== 'all' && entry.severity !== severityFilter) return false;
      if (actionFilter !== 'all' && entry.action !== actionFilter) return false;
      if (q) {
        const hay = [
          entry.actorName,
          entry.entityReference,
          entry.summaryEn,
          entry.summaryAr,
          entry.action,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logs, severityFilter, actionFilter, search]);

  const selectedLog = useMemo(
    () => logs.find((l) => l.id === selectedLogId) ?? null,
    [logs, selectedLogId]
  );

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-primary">
            {localize('Immutable Append-Only Governance Ledger', 'سجل حوكمة غير قابل للتعديل')}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            {localize('Audit Logs & Security Trail', 'سجلات التدقيق والمراقبة الأمنية')}
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            {localize(
              'Chronological, tamper-evident history of berth assignments, document reviews, customs holds, fee settlements, and role updates.',
              'سجل زمني موثق لعمليات تخصيص الأرصفة واعتماد الوثائق والقيود الجمركية وسداد الرسوم وتعديل الأدوار.'
            )}
          </p>
        </div>

        <div className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-2 text-xs text-muted-foreground">
          <Lock className="h-3.5 w-3.5 text-primary" />
          {localize('Append-Only Mode Enforced', 'وضع الإضافة فقط مفعل')}
        </div>
      </header>

      {error && (
        <div className="rounded-xl border border-status-critical/40 bg-status-critical/10 px-4 py-3 text-xs text-status-critical">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={localize('Search actor, ref, summary...', 'بحث بالمستخدم أو المرجع أو الملخص...')}
            className="w-72 rounded-lg border border-border bg-card py-2 pe-3 ps-8 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value as 'all' | AuditSeverity)}
            className="rounded-lg border border-border bg-card px-3 py-2 text-foreground"
          >
            <option value="all">{localize('All Severities', 'كل المستويات')}</option>
            <option value="info">{localize('Info', 'معلومات')}</option>
            <option value="warning">{localize('Warning', 'تحذير')}</option>
            <option value="critical">{localize('Critical', 'حرج')}</option>
          </select>

          <select
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value as 'all' | AuditAction)}
            className="rounded-lg border border-border bg-card px-3 py-2 text-foreground"
          >
            <option value="all">{localize('All Actions', 'كل الإجراءات')}</option>
            <option value="create">create</option>
            <option value="update">update</option>
            <option value="delete">delete</option>
            <option value="assign_berth">assign_berth</option>
            <option value="verify_document">verify_document</option>
            <option value="reject_document">reject_document</option>
            <option value="approve_clearance">approve_clearance</option>
            <option value="place_hold">place_hold</option>
            <option value="confirm_payment">confirm_payment</option>
            <option value="role_change">role_change</option>
            <option value="export_data">export_data</option>
          </select>
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-border bg-secondary/40 text-[11px] uppercase tracking-wider text-muted-foreground">
                <th className="px-4 py-3 text-start">{localize('Timestamp (AST)', 'التوقيت')}</th>
                <th className="px-4 py-3 text-start">{localize('Actor & Role', 'المستخدم والدور')}</th>
                <th className="px-4 py-3 text-start">{localize('Action', 'الإجراء')}</th>
                <th className="px-4 py-3 text-start">{localize('Entity Ref', 'المرجع')}</th>
                <th className="px-4 py-3 text-start">{localize('Summary', 'الملخص')}</th>
                <th className="px-4 py-3 text-start">{localize('Severity', 'المستوى')}</th>
                <th className="px-4 py-3 text-end">{localize('Inspect', 'تفاصيل')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                    {localize('Loading audit records...', 'جاري تحميل سجلات التدقيق...')}
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                    {localize('No audit events match your filter.', 'لا توجد أحداث مطابقة.')}
                  </td>
                </tr>
              ) : (
                filtered.map((entry) => {
                  const sevMeta = getSeverityMeta(entry.severity, localize);
                  const SevIcon = sevMeta.Icon;
                  const roleDef = getRoleDefinition(entry.actorRole);
                  return (
                    <tr
                      key={entry.id}
                      onClick={() => setSelectedLogId(entry.id)}
                      className="cursor-pointer transition-colors hover:bg-secondary/40"
                    >
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-muted-foreground" dir="ltr">
                        {formatAstDateTime(entry.timestamp)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-foreground">{entry.actorName}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {locale === 'ar' ? roleDef.labelAr : roleDef.labelEn}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-primary" dir="ltr">
                        {entry.action}
                      </td>
                      <td className="px-4 py-3 font-mono text-foreground" dir="ltr">
                        {entry.entityReference}
                      </td>
                      <td className="max-w-md px-4 py-3 text-foreground">
                        {localize(entry.summaryEn, entry.summaryAr)}
                      </td>
                      <td className="px-4 py-3">
                        <span className={cn('inline-flex items-center gap-1.5 font-medium', sevMeta.tone)}>
                          <SevIcon className="h-3.5 w-3.5" aria-hidden="true" />
                          {sevMeta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-end">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedLogId(entry.id);
                          }}
                          className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-[11px] font-medium text-foreground hover:bg-secondary"
                        >
                          <Eye className="h-3 w-3" />
                          {localize('Diff', 'فحص')}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedLog && (
        <div className="fixed inset-0 z-50">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-[1px]"
            onClick={() => setSelectedLogId(null)}
          />
          <aside className="fixed inset-y-0 end-0 z-50 flex w-full max-w-md flex-col border-s border-border bg-card shadow-2xl">
            <div className="flex items-center justify-between border-b border-border px-6 py-4">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-primary" />
                <h2 className="text-sm font-bold text-foreground">
                  {localize('Audit Event Inspector', 'تفاصيل حدث التدقيق')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLogId(null)}
                className="rounded-md p-1 text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-4 overflow-y-auto p-6 text-xs">
              <div className="space-y-2 rounded-xl border border-border bg-background/60 p-4">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{localize('Event ID', 'معرف الحدث')}</span>
                  <span className="font-mono text-foreground" dir="ltr">{selectedLog.id}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{localize('Actor', 'المنفذ')}</span>
                  <span className="font-semibold text-foreground">{selectedLog.actorName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{localize('Entity', 'الكيان')}</span>
                  <span className="font-mono text-foreground" dir="ltr">
                    {selectedLog.entityType} · {selectedLog.entityReference}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{localize('Timestamp', 'التوقيت')}</span>
                  <span className="font-mono text-foreground" dir="ltr">
                    {formatAstDateTime(selectedLog.timestamp)}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-background/60 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {localize('Event Narrative', 'وصف الحدث')}
                </p>
                <p className="mt-1.5 text-foreground">
                  {localize(selectedLog.summaryEn, selectedLog.summaryAr)}
                </p>
              </div>

              {selectedLog.changes && (
                <div className="rounded-xl border border-border bg-background/60 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {localize('Field Diffs', 'التغييرات المسجلة')}
                  </p>
                  <pre className="mt-2 overflow-x-auto font-mono text-[11px] text-primary" dir="ltr">
                    {JSON.stringify(selectedLog.changes, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
