import type { ClearanceWorkflow, DocumentRecord } from '../types/database';
import { createCollectionRepository } from './base';

export const documentsService = createCollectionRepository<DocumentRecord>('documents', [
  'documentNumber',
  'titleEn',
  'titleAr',
  'entityReference',
  'fileName',
]);

export const clearanceWorkflowsService = createCollectionRepository<ClearanceWorkflow>(
  'clearanceWorkflows',
  ['referenceCode', 'billOfLadingNumber', 'consigneeNameEn', 'consigneeNameAr']
);
