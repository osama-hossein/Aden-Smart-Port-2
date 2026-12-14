import type { UserProfile } from '../types/database';
import { createCollectionRepository } from './base';

export const usersService = createCollectionRepository<UserProfile>('users', [
  'fullNameEn',
  'fullNameAr',
  'email',
  'departmentEn',
  'departmentAr',
]);
