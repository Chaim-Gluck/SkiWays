import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parseIconicRoutes } from '../src/data/iconicRoutes';
import { pisteClosureKey } from '../src/routing/closures';
import { closedOnIconicRoute, measureIconicProfile } from '../src/routing/iconicProfile';
import type { ResortGraph } from '../src/types/domain';

const read = (path: string) => JSON.parse(readFileSync(new URL(`../public/resorts/${path}`, import.meta.url), 'utf8'));
const load = (id: string) => ({ graph: read(`${id}/graph.json`) as ResortGraph, routes: parseIconicRoutes(read(`${id}/iconic-routes.json`), id).routes });
const shut = ({ graph, routes }: ReturnType<typeof load>, keys: string[]) =>
  Object.fromEntries(routes.map(route => [route.id, closedOnIconicRoute(graph, route, keys)]).filter(([, names]) => names.length));
const key = (graph: ResortGraph, ref: string, name: string) => pisteClosureKey(graph.edges.find(edge => edge.kind === 'piste' && edge.pisteRef === ref && edge.pisteName === name)!)!;

test('an Iconic route says which of its pistes is closed, and the others say nothing', () => {
  const madonna = load('madonna-di-campiglio');
  assert.deepEqual(shut(madonna, []), {});
  assert.deepEqual(shut(madonna, [key(madonna.graph, '1', 'Nera Folgarida')]), { 'piste-cult-d-spolverino-folgarida': ['1 \u00b7 Nera Folgarida'] });
  assert.deepEqual(Object.keys(shut(madonna, [key(madonna.graph, '23', 'Panciana')])), ['piste-cult-a-doss-orti', 'piste-cult-b-vigo-marilleva']);
  assert.deepEqual(shut(madonna, [key(madonna.graph, '100a', 'Tulot'), key(madonna.graph, '100b', 'Tulot')])['tulot-a-b'],
    ['100a \u00b7 Tulot', '100b \u00b7 Tulot'], 'two numbers, two pistes');
  const both = shut(madonna, [key(madonna.graph, '11', 'Orso Bruno'), key(madonna.graph, '32', 'Mastellissima')]);
  assert.deepEqual(both['piste-cult-c-vigo-mastellissima'], ['11 \u00b7 Orso Bruno', '32 \u00b7 Mastellissima'], 'in the order the route takes them');
});

test('closing everything shuts every route, and a marked alternative keeps a circuit open', () => {
  for (const id of ['madonna-di-campiglio', 'sella-ronda', 'cervinia-zermatt']) {
    const resort = load(id);
    const all = shut(resort, resort.graph.edges.map(edge => `edge:${edge.id}`));
    for (const route of resort.routes) assert.equal(!!all[route.id], !!measureIconicProfile(resort.graph, route), route.id);
  }
  const sella = load('sella-ronda');
  const loops = sella.routes.filter(route => route.loop);
  const ways = [...new Set(loops.flatMap(route => route.routing!.pisteWays))].filter((_, i) => i % 9 === 0);
  // Closing one piece never stops a circuit that a marked variant leads round.
  const passable = ways.filter(way => !loops.some(route => closedOnIconicRoute(sella.graph, route,
    sella.graph.edges.filter(edge => edge.srcWayId === way).map(edge => `edge:${edge.id}`)).length));
  assert(passable.length > 0 && passable.length < ways.length);
});
