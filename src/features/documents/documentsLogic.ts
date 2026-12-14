import type {
  ClearanceStep,
  ClearanceStepStatus,
  ClearanceWorkflow,
  DocumentRecord,
  DocumentType,
  PortEntityType,
  Shipment,
} from '../../types/database';
import { UserRole } from '../../types/database';

export interface ValidationResult {
  valid: boolean;
  errors: Array<{ en: string; ar: string }>;
}

export function validateDocumentUpload(
  input: {
    documentNumber: string;
    titleEn: string;
    titleAr: string;
    type: DocumentType;
    entityType: PortEntityType;
    entityId: string;
    organizationId: string;
    fileName: string;
    fileSizeBytes: number;
  },
  existingDocs: DocumentRecord[],
  editingId?: string
): ValidationResult {
  const errors: Array<{ en: string; ar: string }> = [];
  const docNo = input.documentNumber.trim().toUpperCase();

  if (!docNo || docNo.length < 5) {
    errors.push({
      en: 'Document number must be at least 5 characters.',
      ar: 'يجب أن يتكون رقم المستند من 5 أحرف على الأقل.',
    });
  } else {
    const dup = existingDocs.find(
      (d) => d.id !== editingId && d.documentNumber.trim().toUpperCase() === docNo
    );
    if (dup) {
      errors.push({
        en: `Document number ${docNo} already exists.`,
        ar: `رقم المستند ${docNo} مسجل مسبقاً.`,
      });
    }
  }

  if (!input.titleEn.trim() || !input.titleAr.trim()) {
    errors.push({
      en: 'Both English and Arabic document titles are required.',
      ar: 'عنوان المستند باللغتين العربية والإنجليزية مطلوب.',
    });
  }

  if (!input.entityId.trim()) {
    errors.push({
      en: 'Linked shipment, vessel, or entity record is required.',
      ar: 'يجب ربط المستند بسجل شحنة أو سفينة صالح.',
    });
  }

  if (!input.organizationId.trim()) {
    errors.push({
      en: 'Owner organization is required for RLS visibility.',
      ar: 'يجب تحديد المؤسسة المالكة للمستند لتطبيق الصلاحيات.',
    });
  }

  if (!input.fileName.trim()) {
    errors.push({
      en: 'File attachment name is required.',
      ar: 'اسم الملف المرفق مطلوب.',
    });
  }

  if (!(input.fileSizeBytes > 0)) {
    errors.push({
      en: 'Attached file size must be greater than zero.',
      ar: 'حجم الملف المرفق يجب أن يكون أكبر من صفر.',
    });
  }

  return { valid: errors.length === 0, errors };
}

export function applyDocumentReview(
  doc: DocumentRecord,
  decision: 'verify' | 'reject',
  reviewerUserId: string,
  rejectionReason?: string
): { patch: Partial<DocumentRecord>; error?: { en: string; ar: string } } {
  const now = new Date().toISOString();
  if (decision === 'reject') {
    const reason = rejectionReason?.trim() ?? '';
    if (reason.length < 5) {
      return {
        patch: {},
        error: {
          en: 'Please enter a rejection reason of at least 5 characters.',
          ar: 'يرجى إدخال سبب الرفض (5 أحرف على الأقل).',
        },
      };
    }
    return {
      patch: {
        status: 'rejected',
        reviewedByUserId: reviewerUserId,
        reviewedAt: now,
        rejectionReason: reason,
      },
    };
  }

  return {
    patch: {
      status: 'verified',
      reviewedByUserId: reviewerUserId,
      reviewedAt: now,
      rejectionReason: undefined,
    },
  };
}

export interface FiveStageChecklistItem {
  stageNumber: number;
  key:
    | 'customs_review'
    | 'inspection'
    | 'duty_fee_verification'
    | 'clearance_approved'
    | 'delivery_order_issued';
  labelEn: string;
  labelAr: string;
  assignedRole: UserRole;
  state: 'completed' | 'active' | 'hold' | 'pending';
  completedAt?: string;
}

/**
 * Maps any ClearanceWorkflow + optional shipment status onto the canonical 5-stage operational checklist:
 * 1. Customs Review -> 2. Inspection -> 3. Duty/Fee Verification -> 4. Clearance Approved -> 5. Delivery Order Issued
 */
export function buildFiveStageClearanceChecklist(
  workflow: ClearanceWorkflow,
  shipment?: Shipment
): FiveStageChecklistItem[] {
  const stepMap = new Map<string, ClearanceStep>(workflow.steps.map((s) => [s.key, s]));

  const hasApprovedStep = (key: string) => stepMap.get(key)?.status === 'approved';
  const hasInProgressStep = (key: string) => stepMap.get(key)?.status === 'in_progress';

  const stage1Done =
    hasApprovedStep('manifest_verified') &&
    (hasApprovedStep('documents_complete') ||
      workflow.status === 'approved' ||
      workflow.status === 'released' ||
      workflow.status === 'awaiting_payment');

  const stage2Done =
    hasApprovedStep('physical_inspection') ||
    workflow.status === 'awaiting_payment' ||
    workflow.status === 'approved' ||
    workflow.status === 'released';

  const stage3Done = workflow.isPaid || hasApprovedStep('payment_confirmed');
  const stage4Done =
    workflow.status === 'approved' ||
    workflow.status === 'released' ||
    hasApprovedStep('customs_release');
  const stage5Done =
    workflow.status === 'released' ||
    shipment?.status === 'delivered' ||
    hasApprovedStep('gate_out_pass');

  const isHold = workflow.status === 'on_hold' || workflow.status === 'rejected';

  const resolveState = (
    done: boolean,
    prevDone: boolean,
    stageIndex: number
  ): FiveStageChecklistItem['state'] => {
    if (done) return 'completed';
    if (isHold && ((stageIndex === 2 && hasInProgressStep('physical_inspection')) || !prevDone || stageIndex === 2)) {
      if (stageIndex === 2 || (stageIndex === 1 && !stage1Done)) {
        return 'hold';
      }
    }
    if (prevDone) return 'active';
    return 'pending';
  };

  const s1State: FiveStageChecklistItem['state'] = stage1Done
    ? 'completed'
    : isHold && !stage1Done && workflow.currentStepKey === 'documents_complete'
      ? 'hold'
      : 'active';

  const s2State: FiveStageChecklistItem['state'] = stage2Done
    ? 'completed'
    : isHold && (workflow.currentStepKey === 'physical_inspection' || stage1Done)
      ? 'hold'
      : stage1Done
        ? 'active'
        : 'pending';

  const s3State = resolveState(stage3Done, stage2Done, 3);
  const s4State = resolveState(stage4Done, stage3Done, 4);
  const s5State: FiveStageChecklistItem['state'] = stage5Done
    ? 'completed'
    : stage4Done
      ? 'active'
      : 'pending';

  return [
    {
      stageNumber: 1,
      key: 'customs_review',
      labelEn: 'Customs Review',
      labelAr: 'المراجعة الجمركية',
      assignedRole: UserRole.DOCUMENTATION_OFFICER,
      state: s1State,
      completedAt:
        stepMap.get('documents_complete')?.completedAt ??
        stepMap.get('manifest_verified')?.completedAt,
    },
    {
      stageNumber: 2,
      key: 'inspection',
      labelEn: 'Inspection',
      labelAr: 'المعاينة والتفتيش',
      assignedRole: UserRole.CLEARANCE_OFFICER,
      state: s2State,
      completedAt: stepMap.get('physical_inspection')?.completedAt,
    },
    {
      stageNumber: 3,
      key: 'duty_fee_verification',
      labelEn: 'Duty / Fee Verification',
      labelAr: 'تحقق الرسوم الجمركية',
      assignedRole: UserRole.FINANCE_OFFICER,
      state: s3State,
      completedAt: workflow.paidAt ?? stepMap.get('payment_confirmed')?.completedAt,
    },
    {
      stageNumber: 4,
      key: 'clearance_approved',
      labelEn: 'Clearance Approved',
      labelAr: 'اعتماد الإفراج الجمركي',
      assignedRole: UserRole.CLEARANCE_OFFICER,
      state: s4State,
      completedAt: stepMap.get('customs_release')?.completedAt ?? workflow.releasedAt,
    },
    {
      stageNumber: 5,
      key: 'delivery_order_issued',
      labelEn: 'Delivery Order Issued',
      labelAr: 'إصدار إذن التسليم',
      assignedRole: UserRole.CLEARANCE_OFFICER,
      state: s5State,
      completedAt: workflow.releasedAt ?? stepMap.get('gate_out_pass')?.completedAt,
    },
  ];
}

export function recomputeClearancePayables(
  assessedDutiesUsd: number,
  portChargesUsd: number,
  demurrageUsd: number
): number {
  const safe = (n: number) => (Number.isFinite(n) && n >= 0 ? n : 0);
  return Math.round((safe(assessedDutiesUsd) + safe(portChargesUsd) + safe(demurrageUsd)) * 100) / 100;
}

export function upsertClearanceStep(
  existingSteps: ClearanceStep[],
  newStep: ClearanceStep
): ClearanceStep[] {
  const idx = existingSteps.findIndex((s) => s.key === newStep.key);
  if (idx === -1) return [...existingSteps, newStep];
  const next = [...existingSteps];
  next[idx] = { ...next[idx], ...newStep };
  return next;
}

export function mergeStepApproval(
  workflow: ClearanceWorkflow,
  stepKey: ClearanceStep['key'],
  labelEn: string,
  labelAr: string,
  assignedRole: UserRole,
  actorUserId: string,
  actorName: string,
  status: ClearanceStepStatus = 'approved',
  notes?: string
): ClearanceStep[] {
  return upsertClearanceStep(workflow.steps, {
    key: stepKey,
    labelEn,
    labelAr,
    assignedRole,
    status,
    actorUserId,
    actorName,
    completedAt: status === 'approved' ? new Date().toISOString() : undefined,
    notes,
  });
}

export interface DeliveryOrderEligibility {
  eligible: boolean;
  alreadyIssued: boolean;
  reasons: Array<{ en: string; ar: string }>;
  deliveryOrderCode: string;
}

export function evaluateDeliveryOrderEligibility(
  workflow: ClearanceWorkflow,
  shipment?: Shipment,
  linkedDocs: DocumentRecord[] = []
): DeliveryOrderEligibility {
  const reasons: Array<{ en: string; ar: string }> = [];
  const alreadyIssued = workflow.status === 'released' || shipment?.status === 'delivered';

  if (workflow.status === 'on_hold' || workflow.status === 'rejected') {
    reasons.push({
      en: workflow.holdReasonEn ?? 'Clearance workflow is currently on hold or rejected.',
      ar: workflow.holdReasonAr ?? 'ملف التخليص موقوف حالياً أو مرفوض.',
    });
  }

  if (!workflow.isPaid) {
    reasons.push({
      en: `Port dues & duties ($${workflow.totalPayableUsd.toLocaleString('en-US')}) must be settled first.`,
      ar: `يجب سداد الرسوم المستحقة ($${workflow.totalPayableUsd.toLocaleString('en-US')}) أولاً.`,
    });
  }

  if (workflow.status !== 'approved' && workflow.status !== 'released') {
    reasons.push({
      en: 'Customs Clearance Approval is required before issuing a Delivery Order.',
      ar: 'موافقة الإفراج الجمركي مطلوبة قبل إصدار إذن التسليم.',
    });
  }

  const blDoc = linkedDocs.find((d) => d.type === 'bill_of_lading');
  if (blDoc && blDoc.status !== 'verified') {
    reasons.push({
      en: `Bill of Lading (${blDoc.documentNumber}) is ${blDoc.status} and must be verified.`,
      ar: `بوليصة الشحن (${blDoc.documentNumber}) بحالة ${blDoc.status} ويجب اعتمادها.`,
    });
  }

  const suffix = workflow.referenceCode.replace(/^CLR-/i, '');
  return {
    eligible: reasons.length === 0,
    alreadyIssued,
    reasons,
    deliveryOrderCode: `DO-${suffix}`,
  };
}
