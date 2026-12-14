import type { RlsSessionContext } from '../lib/rbac/rls';
import type { AuditAction, AuditLog, AuditSeverity, PortEntityType } from '../types/database';
import { createCollectionRepository } from './base';

const baseAuditRepo = createCollectionRepository<AuditLog>('auditLogs', [
  'actorName',
  'entityReference',
  'summaryEn',
  'summaryAr',
]);

export interface LogActivityInput {
  actorName: string;
  action: AuditAction;
  severity?: AuditSeverity;
  entityType: PortEntityType;
  entityId: string;
  entityReference: string;
  summaryEn: string;
  summaryAr: string;
  changes?: Record<string, { before: unknown; after: unknown }>;
}

export const auditService = {
  list: baseAuditRepo.list,
  getById: baseAuditRepo.getById,

  async logActivity(
    input: LogActivityInput,
    session: RlsSessionContext,
    preferLocal?: boolean
  ): Promise<AuditLog> {
    const id = `aud-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const entry: AuditLog = {
      id,
      timestamp: new Date().toISOString(),
      actorUserId: session.userId,
      actorName: input.actorName,
      actorRole: session.role,
      action: input.action,
      severity: input.severity ?? 'info',
      entityType: input.entityType,
      entityId: input.entityId,
      entityReference: input.entityReference,
      summaryEn: input.summaryEn,
      summaryAr: input.summaryAr,
      changes: input.changes,
      isSimulated: true,
    };
    return baseAuditRepo.create(entry, session, preferLocal);
  },
};
