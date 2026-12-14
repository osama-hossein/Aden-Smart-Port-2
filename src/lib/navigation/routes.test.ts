import test from 'node:test';
import assert from 'node:assert/strict';
import { DICTIONARIES } from '../i18n/dictionaries';
import {
  APP_ROUTES,
  buildBreadcrumbs,
  findRouteByPath,
  getGroupedRoutes,
} from './routes';

test('APP_ROUTES contains all 25 required unique paths across 8 groups', () => {
  assert.equal(APP_ROUTES.length, 25);
  const paths = new Set(APP_ROUTES.map((r) => r.path));
  assert.equal(paths.size, 25);

  const groups = getGroupedRoutes();
  assert.equal(groups.length, 8);
});

test('findRouteByPath resolves normal and trailing-slash paths', () => {
  assert.equal(findRouteByPath('/vessels')?.id, 'vessels');
  assert.equal(findRouteByPath('/vessels/')?.id, 'vessels');
  assert.equal(findRouteByPath('/admin/audit')?.id, 'adminAudit');
  assert.equal(findRouteByPath('/non-existent'), undefined);
});

test('buildBreadcrumbs returns localized English and Arabic trails', () => {
  const enTrail = buildBreadcrumbs('/clearance', DICTIONARIES.en);
  assert.deepEqual(
    enTrail.map((s) => s.label),
    ['Aden Port Intelligence', 'Documentation', 'Clearance']
  );

  const arTrail = buildBreadcrumbs('/clearance', DICTIONARIES.ar);
  assert.deepEqual(
    arTrail.map((s) => s.label),
    ['ذكاء ميناء عدن', 'التوثيق والتخليص', 'التخليص الجمركي']
  );
});
