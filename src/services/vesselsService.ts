import type { PortCall, Vessel, Voyage } from '../types/database';
import { createCollectionRepository } from './base';

export const vesselsService = createCollectionRepository<Vessel>('vessels', [
  'name',
  'nameAr',
  'imoNumber',
  'mmsi',
  'carrierName',
  'callSign',
]);

export const voyagesService = createCollectionRepository<Voyage>('voyages', [
  'voyageNumber',
  'vesselName',
  'imoNumber',
  'serviceLine',
  'originPortCode',
  'destinationPortCode',
]);

export const portCallsService = createCollectionRepository<PortCall>('portCalls', [
  'callReference',
  'vesselName',
  'voyageNumber',
  'terminalCode',
  'berthCode',
  'agentNameEn',
  'agentNameAr',
]);
