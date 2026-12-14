import type { RlsSessionContext } from '../lib/rbac/rls';
import type { Organization, OrganizationType } from '../types/database';
import { createCollectionRepository, type ListQueryOptions } from './base';

const baseOrgRepo = createCollectionRepository<Organization>('organizations', [
  'nameEn',
  'nameAr',
  'registrationNumber',
  'cityEn',
  'cityAr',
  'primaryContactName',
]);

export const organizationsService = {
  ...baseOrgRepo,

  listByTypes(
    types: OrganizationType[],
    options: Omit<ListQueryOptions<Organization>, 'filters'> & {
      session: RlsSessionContext;
    }
  ) {
    return baseOrgRepo.list({
      ...options,
      filters: { type: types as unknown as OrganizationType },
    });
  },
};
