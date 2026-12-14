import type { Berth, Terminal, Warehouse } from '../types/database';
import { createCollectionRepository } from './base';

export const terminalsService = createCollectionRepository<Terminal>('terminals', [
  'code',
  'nameEn',
  'nameAr',
]);

export const berthsService = createCollectionRepository<Berth>('berths', [
  'code',
  'terminalCode',
  'nameEn',
  'nameAr',
  'currentVesselName',
]);

export const warehousesService = createCollectionRepository<Warehouse>('warehouses', [
  'code',
  'terminalCode',
  'nameEn',
  'nameAr',
]);
