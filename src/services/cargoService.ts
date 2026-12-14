import type {
  CargoItem,
  Container,
  Manifest,
  PublicTrackingRecord,
  Shipment,
} from '../types/database';
import { createCollectionRepository } from './base';

export const manifestsService = createCollectionRepository<Manifest>('manifests', [
  'manifestNumber',
  'vesselName',
  'portOfLoadingCode',
  'portOfDischargeCode',
]);

export const shipmentsService = createCollectionRepository<Shipment>('shipments', [
  'shipmentRef',
  'billOfLadingNumber',
  'manifestNumber',
  'importerNameEn',
  'consigneeNameEn',
  'consigneeNameAr',
  'finalBuyerNameEn',
  'shipperName',
]);

export const cargoItemsService = createCollectionRepository<CargoItem>('cargoItems', [
  'hsCode',
  'descriptionEn',
  'descriptionAr',
  'billOfLadingNumber',
  'containerNumber',
]);

export const containersService = createCollectionRepository<Container>('containers', [
  'containerNumber',
  'billOfLadingNumber',
  'vesselName',
  'sealNumber',
]);

export const publicTrackingService = createCollectionRepository<PublicTrackingRecord>(
  'publicTracking',
  ['trackingCode', 'vesselName', 'terminalCode', 'milestoneStatusEn', 'milestoneStatusAr']
);
