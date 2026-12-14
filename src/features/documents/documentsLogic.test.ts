import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAdenSeedDataset } from '../../lib/seedData';
import { UserRole } from '../../types/database';
import {
  applyDocumentReview,
  buildFiveStageClearanceChecklist,
  evaluateDeliveryOrderEligibility,
  recomputeClearancePayables,
  validateDocumentUpload,
} from './documentsLogic';

test('validateDocumentUpload checks uniqueness and required metadata', () => {
  const seed = buildAdenSeedDataset();

  const dup = validateDocumentUpload(
    {
      documentNumber: 'DOC-BL-260881',
      titleEn: 'Duplicate BL',
      titleAr: 'بوليصة مكررة',
      type: 'bill_of_lading',
      entityType: 'shipment',
      entityId: 'shp-redsea-01',
      organizationId: 'org-redsea-trading',
      fileName: 'bl.pdf',
      fileSizeBytes: 12000,
    },
    seed.documents
  );
  assert.equal(dup.valid, false);
  assert.ok(dup.errors.some((e) => e.en.includes('already exists')));

  const ok = validateDocumentUpload(
    {
      documentNumber: 'DOC-PL-260999',
      titleEn: 'Packing List · Red Sea',
      titleAr: 'قائمة التعبئة · البحر الأحمر',
      type: 'packing_list',
      entityType: 'shipment',
      entityId: 'shp-redsea-01',
      organizationId: 'org-redsea-trading',
      fileName: 'packing-list.pdf',
      fileSizeBytes: 245000,
    },
    seed.documents
  );
  assert.equal(ok.valid, true);
});

test('applyDocumentReview enforces rejection reason and sets verified cleanly', () => {
  const seed = buildAdenSeedDataset();
  const doc = seed.documents[1];

  const badReject = applyDocumentReview(doc, 'reject', 'usr-docs-05', 'no');
  assert.ok(badReject.error);

  const validReject = applyDocumentReview(
    doc,
    'reject',
    'usr-docs-05',
    'Missing consignee stamp on invoice page 2.'
  );
  assert.equal(validReject.error, undefined);
  assert.equal(validReject.patch.status, 'rejected');

  const verified = applyDocumentReview(doc, 'verify', 'usr-docs-05');
  assert.equal(verified.patch.status, 'verified');
  assert.equal(verified.patch.rejectionReason, undefined);
});

test('buildFiveStageClearanceChecklist & evaluateDeliveryOrderEligibility reflect hold vs ready workflows', () => {
  const seed = buildAdenSeedDataset();
  const holdWorkflow = seed.clearanceWorkflows.find((c) => c.id === 'clr-2601')!;
  const approvedWorkflow = seed.clearanceWorkflows.find((c) => c.id === 'clr-2603')!;

  const holdChecklist = buildFiveStageClearanceChecklist(holdWorkflow);
  assert.equal(holdChecklist.length, 5);
  assert.equal(holdChecklist[1].key, 'inspection');
  assert.equal(holdChecklist[1].state, 'hold');

  const holdDo = evaluateDeliveryOrderEligibility(holdWorkflow);
  assert.equal(holdDo.eligible, false);
  assert.ok(holdDo.reasons.length >= 2);

  const approvedChecklist = buildFiveStageClearanceChecklist(approvedWorkflow);
  assert.equal(approvedChecklist[2].state, 'completed');
  assert.equal(approvedChecklist[3].state, 'completed');
  assert.equal(approvedChecklist[4].state, 'active');

  const sabaShipment = seed.shipments.find((s) => s.id === approvedWorkflow.shipmentId);
  const sabaDocs = seed.documents.filter((d) => d.entityId === approvedWorkflow.shipmentId);
  const approvedDo = evaluateDeliveryOrderEligibility(approvedWorkflow, sabaShipment, sabaDocs);
  assert.equal(approvedDo.eligible, true);
  assert.equal(approvedDo.alreadyIssued, false);
  assert.equal(approvedDo.deliveryOrderCode, 'DO-ADN-2603');
  assert.equal(UserRole.CLEARANCE_OFFICER, 'clearance_officer');
  assert.equal(recomputeClearancePayables(9700, 1680, 420), 11800);
});
