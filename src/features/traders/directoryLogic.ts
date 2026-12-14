import type {
  CargoItem,
  ClearanceWorkflow,
  Container,
  DocumentRecord,
  Manifest,
  Organization,
  OrganizationType,
  PortCall,
  Shipment,
  Vessel,
  Voyage,
} from '../../types/database';

export type DirectoryCategoryPreset = 'traders' | 'shipping_companies' | 'agents';

export const DIRECTORY_CATEGORY_TYPES: Record<DirectoryCategoryPreset, OrganizationType[]> = {
  traders: ['importer', 'exporter'],
  shipping_companies: ['carrier', 'terminal_operator'],
  agents: ['shipping_agent', 'customs_broker', 'freight_forwarder', 'government_agency'],
};

export interface ValidationResult {
  valid: boolean;
  errors: Array<{ en: string; ar: string }>;
}

export function validateOrganizationInput(
  input: {
    registrationNumber: string;
    nameEn: string;
    nameAr: string;
    countryCode: string;
    primaryContactName: string;
    primaryContactEmail: string;
    creditLimitUsd?: number;
    outstandingBalanceUsd?: number;
  },
  existingOrgs: Organization[],
  editingId?: string
): ValidationResult {
  const errors: Array<{ en: string; ar: string }> = [];
  const regNo = input.registrationNumber.trim().toUpperCase();

  if (!regNo || regNo.length < 4) {
    errors.push({
      en: 'Registration number must be at least 4 characters.',
      ar: 'يجب أن يتكون رقم السجل التجاري من 4 أحرف على الأقل.',
    });
  } else {
    const duplicate = existingOrgs.find(
      (o) => o.id !== editingId && o.registrationNumber.trim().toUpperCase() === regNo
    );
    if (duplicate) {
      errors.push({
        en: `Registration number ${regNo} already exists.`,
        ar: `رقم السجل ${regNo} مسجل لمؤسسة أخرى بالفعل.`,
      });
    }
  }

  if (!input.nameEn.trim() || !input.nameAr.trim()) {
    errors.push({
      en: 'Both English and Arabic organization names are required.',
      ar: 'يجب إدخال اسم المؤسسة باللغتين العربية والإنجليزية.',
    });
  }

  if (!/^[A-Z]{2,3}$/.test(input.countryCode.trim().toUpperCase())) {
    errors.push({
      en: 'Country code must be 2–3 uppercase letters (e.g. YE, AE, DK).',
      ar: 'رمز الدولة يجب أن يتكون من حرفين أو ثلاثة أحرف (مثل YE أو AE).',
    });
  }

  if (!input.primaryContactName.trim()) {
    errors.push({
      en: 'Primary contact name is required.',
      ar: 'اسم جهة الاتصال الرئيسية مطلوب.',
    });
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.primaryContactEmail.trim())) {
    errors.push({
      en: 'Valid primary contact email is required.',
      ar: 'يرجى إدخال بريد إلكتروني صحيح لجهة الاتصال.',
    });
  }

  if ((input.creditLimitUsd ?? 0) < 0 || (input.outstandingBalanceUsd ?? 0) < 0) {
    errors.push({
      en: 'Credit limit and outstanding balance cannot be negative.',
      ar: 'حد الائتمان والرصيد المستحق لا يمكن أن يكونا قيمتين سالبتين.',
    });
  }

  return { valid: errors.length === 0, errors };
}

export interface TradeTreeCargoBranch {
  cargoItems: CargoItem[];
  containers: Container[];
}

export interface TradeTreeShipmentNode {
  shipment: Shipment;
  importerNameEn: string;
  importerNameAr: string;
  consigneeNameEn: string;
  consigneeNameAr: string;
  finalBuyerNameEn?: string;
  finalBuyerNameAr?: string;
  cargoBranch: TradeTreeCargoBranch;
}

export interface TradeTreeManifestNode {
  manifest?: Manifest;
  labelEn: string;
  labelAr: string;
  shipments: TradeTreeShipmentNode[];
}

export interface TradeTreeVoyageNode {
  voyage?: Voyage;
  portCall?: PortCall;
  labelEn: string;
  labelAr: string;
  manifests: TradeTreeManifestNode[];
}

export interface TradeTreeVesselNode {
  vessel?: Vessel;
  vesselName: string;
  imoNumber?: string;
  voyages: TradeTreeVoyageNode[];
}

export interface TradeRelationshipContext {
  vessels: Vessel[];
  voyages: Voyage[];
  portCalls: PortCall[];
  manifests: Manifest[];
  shipments: Shipment[];
  cargoItems: CargoItem[];
  containers: Container[];
}

/**
 * Builds the 6-level hierarchical trade tree:
 * Vessel -> Voyage -> Manifest -> Shipment -> Importer -> Cargo (Items & Containers)
 */
export function buildTradeRelationshipTree(
  ctx: TradeRelationshipContext,
  options: { organizationId?: string } = {}
): TradeTreeVesselNode[] {
  const orgId = options.organizationId;

  // Determine relevant shipments scoped to organizationId (importer, consignee, shipper, agent, or carrier vessel)
  const relevantShipments = orgId
    ? ctx.shipments.filter((s) => {
        if (
          s.importerOrgId === orgId ||
          s.consigneeOrgId === orgId ||
          s.shipperOrgId === orgId ||
          s.shippingAgentOrgId === orgId
        ) {
          return true;
        }
        const mnf = ctx.manifests.find((m) => m.id === s.manifestId);
        if (mnf?.agentOrgId === orgId) return true;
        const pc = ctx.portCalls.find((p) => p.id === s.portCallId);
        if (pc?.agentOrgId === orgId) return true;
        const vsl = ctx.vessels.find((v) => v.id === (mnf?.vesselId ?? pc?.vesselId));
        if (vsl?.operatorOrgId === orgId) return true;
        return false;
      })
    : ctx.shipments;

  const vesselMap = new Map<
    string,
    {
      vessel?: Vessel;
      vesselName: string;
      imoNumber?: string;
      voyageMap: Map<
        string,
        {
          voyage?: Voyage;
          portCall?: PortCall;
          manifestMap: Map<
            string,
            {
              manifest?: Manifest;
              shipments: TradeTreeShipmentNode[];
            }
          >;
        }
      >;
    }
  >();

  for (const shp of relevantShipments) {
    const manifest = ctx.manifests.find((m) => m.id === shp.manifestId);
    const portCall = ctx.portCalls.find(
      (pc) => pc.id === shp.portCallId || pc.id === manifest?.portCallId
    );
    const voyage = ctx.voyages.find(
      (v) => v.id === manifest?.voyageId || v.id === portCall?.voyageId
    );
    const vessel = ctx.vessels.find(
      (v) =>
        v.id === manifest?.vesselId ||
        v.id === portCall?.vesselId ||
        v.id === voyage?.vesselId
    );

    const vesselKey = vessel?.id ?? manifest?.vesselId ?? portCall?.vesselId ?? 'unknown-vessel';
    const vesselName =
      vessel?.name ?? manifest?.vesselName ?? portCall?.vesselName ?? 'Unassigned Vessel';

    if (!vesselMap.has(vesselKey)) {
      vesselMap.set(vesselKey, {
        vessel,
        vesselName,
        imoNumber: vessel?.imoNumber ?? portCall?.imoNumber,
        voyageMap: new Map(),
      });
    }
    const vGroup = vesselMap.get(vesselKey)!;

    const voyageKey = voyage?.id ?? portCall?.voyageId ?? manifest?.voyageId ?? 'unknown-voyage';
    if (!vGroup.voyageMap.has(voyageKey)) {
      vGroup.voyageMap.set(voyageKey, {
        voyage,
        portCall,
        manifestMap: new Map(),
      });
    }
    const voyGroup = vGroup.voyageMap.get(voyageKey)!;

    const mnfKey = manifest?.id ?? shp.manifestId ?? 'unassigned-manifest';
    if (!voyGroup.manifestMap.has(mnfKey)) {
      voyGroup.manifestMap.set(mnfKey, {
        manifest,
        shipments: [],
      });
    }
    const mnfGroup = voyGroup.manifestMap.get(mnfKey)!;

    const cargoItems = ctx.cargoItems.filter((ci) => ci.shipmentId === shp.id);
    const containers = ctx.containers.filter((c) => c.shipmentId === shp.id);

    mnfGroup.shipments.push({
      shipment: shp,
      importerNameEn: shp.importerNameEn ?? shp.consigneeNameEn,
      importerNameAr: shp.importerNameAr ?? shp.consigneeNameAr,
      consigneeNameEn: shp.consigneeNameEn,
      consigneeNameAr: shp.consigneeNameAr,
      finalBuyerNameEn: shp.finalBuyerNameEn,
      finalBuyerNameAr: shp.finalBuyerNameAr,
      cargoBranch: {
        cargoItems,
        containers,
      },
    });
  }

  return Array.from(vesselMap.values()).map((vEntry) => ({
    vessel: vEntry.vessel,
    vesselName: vEntry.vesselName,
    imoNumber: vEntry.imoNumber,
    voyages: Array.from(vEntry.voyageMap.values()).map((voyEntry) => ({
      voyage: voyEntry.voyage,
      portCall: voyEntry.portCall,
      labelEn: voyEntry.voyage
        ? `${voyEntry.voyage.voyageNumber} (${voyEntry.voyage.originPortCode} → ${voyEntry.voyage.destinationPortCode})`
        : voyEntry.portCall?.voyageNumber ?? 'Scheduled Voyage',
      labelAr: voyEntry.voyage
        ? `${voyEntry.voyage.voyageNumber} (${voyEntry.voyage.originPortCode} ← ${voyEntry.voyage.destinationPortCode})`
        : voyEntry.portCall?.voyageNumber ?? 'رحلة مجدولة',
      manifests: Array.from(voyEntry.manifestMap.values()).map((mnfEntry) => ({
        manifest: mnfEntry.manifest,
        labelEn: mnfEntry.manifest?.manifestNumber ?? mnfEntry.shipments[0]?.shipment.manifestNumber ?? 'Manifest',
        labelAr: mnfEntry.manifest?.manifestNumber ?? mnfEntry.shipments[0]?.shipment.manifestNumber ?? 'قائمة الشحن',
        shipments: mnfEntry.shipments,
      })),
    })),
  }));
}

export interface TraderNotificationItem {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  titleEn: string;
  titleAr: string;
  detailEn: string;
  detailAr: string;
  reference: string;
}

export interface TraderPortalSummary {
  organization?: Organization;
  shipments: Shipment[];
  documents: DocumentRecord[];
  clearanceWorkflows: ClearanceWorkflow[];
  containers: Container[];
  activeShipmentsCount: number;
  verifiedDocsCount: number;
  pendingDocsCount: number;
  totalPayableUsd: number;
  totalDeclaredValueUsd: number;
  notifications: TraderNotificationItem[];
}

export function computeTraderPortalSummary(
  organizationId: string,
  data: {
    organizations: Organization[];
    shipments: Shipment[];
    documents: DocumentRecord[];
    clearanceWorkflows: ClearanceWorkflow[];
    containers: Container[];
  }
): TraderPortalSummary {
  const organization = data.organizations.find((o) => o.id === organizationId);
  const shipments = data.shipments.filter(
    (s) =>
      s.consigneeOrgId === organizationId ||
      s.importerOrgId === organizationId ||
      s.shipperOrgId === organizationId
  );
  const documents = data.documents.filter((d) => d.organizationId === organizationId);
  const clearanceWorkflows = data.clearanceWorkflows.filter(
    (c) => c.consigneeOrgId === organizationId
  );
  const containers = data.containers.filter((c) => c.consigneeOrgId === organizationId);

  const notifications: TraderNotificationItem[] = [];

  for (const clr of clearanceWorkflows) {
    if (clr.status === 'on_hold' || clr.status === 'inspection_required') {
      notifications.push({
        id: `ntf-clr-${clr.id}`,
        severity: 'critical',
        titleEn: `Inspection / Hold on ${clr.billOfLadingNumber}`,
        titleAr: `قيد أو معاينة على البوليصة ${clr.billOfLadingNumber}`,
        detailEn: clr.holdReasonEn ?? 'Customs inspection required prior to release.',
        detailAr: clr.holdReasonAr ?? 'مطلوب استكمال المعاينة الجمركية قبل الإفراج.',
        reference: clr.referenceCode,
      });
    } else if (!clr.isPaid && clr.totalPayableUsd > 0) {
      notifications.push({
        id: `ntf-pay-${clr.id}`,
        severity: 'warning',
        titleEn: `Settlement Due: ${clr.referenceCode}`,
        titleAr: `مستحقات سداد: ${clr.referenceCode}`,
        detailEn: `Assessed dues of $${clr.totalPayableUsd.toLocaleString('en-US')} awaiting confirmation.`,
        detailAr: `رسوم مقيدة بقيمة $${clr.totalPayableUsd.toLocaleString('en-US')} بانتظار السداد.`,
        reference: clr.billOfLadingNumber,
      });
    } else if (clr.status === 'approved' || clr.status === 'released') {
      notifications.push({
        id: `ntf-rel-${clr.id}`,
        severity: 'info',
        titleEn: `Delivery Release Ready · ${clr.billOfLadingNumber}`,
        titleAr: `إذن التسليم جاهز · ${clr.billOfLadingNumber}`,
        detailEn: 'Clearance authorized for terminal gate-out collection.',
        detailAr: 'تم اعتماد التخليص وجاهز للاستلام من بوابة المحطة.',
        reference: clr.referenceCode,
      });
    }
  }

  for (const doc of documents) {
    if (doc.status === 'rejected') {
      notifications.push({
        id: `ntf-doc-rej-${doc.id}`,
        severity: 'critical',
        titleEn: `Document Rejected: ${doc.documentNumber}`,
        titleAr: `مستند مرفوض: ${doc.documentNumber}`,
        detailEn: doc.rejectionReason ?? 'Please upload a corrected document version.',
        detailAr: doc.rejectionReason ?? 'يرجى إعادة رفع نسخة مصححة من المستند.',
        reference: doc.entityReference,
      });
    } else if (doc.status === 'under_review' || doc.status === 'uploaded') {
      notifications.push({
        id: `ntf-doc-rev-${doc.id}`,
        severity: 'info',
        titleEn: `Document In Review: ${doc.documentNumber}`,
        titleAr: `مستند قيد المراجعة: ${doc.documentNumber}`,
        detailEn: `${doc.fileName} is queued with Aden Port Documentation Desk.`,
        detailAr: `الملف ${doc.fileName} قيد المراجعة لدى مكتب التوثيق.`,
        reference: doc.entityReference,
      });
    }
  }

  return {
    organization,
    shipments,
    documents,
    clearanceWorkflows,
    containers,
    activeShipmentsCount: shipments.filter((s) => s.status !== 'delivered').length,
    verifiedDocsCount: documents.filter((d) => d.status === 'verified').length,
    pendingDocsCount: documents.filter(
      (d) => d.status === 'uploaded' || d.status === 'under_review' || d.status === 'draft'
    ).length,
    totalPayableUsd: clearanceWorkflows
      .filter((c) => !c.isPaid)
      .reduce((acc, c) => acc + c.totalPayableUsd, 0),
    totalDeclaredValueUsd: shipments.reduce((acc, s) => acc + s.declaredValueUsd, 0),
    notifications,
  };
}
