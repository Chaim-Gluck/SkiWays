import type { Route, RouteLabel } from '../types/domain';
import { pisteMetres, skiingTolerance } from '../routing/ranking';

/**
 * The one place a route badge key becomes words.
 *
 * Routing stores badges as keys (`RouteLabel`) because `reconcileLabels` in plan.ts *compares*
 * them — a display string there would make translation a routing bug rather than a wording change.
 * Keeping the single mapping here means adding a language touches this file and nothing in
 * `src/routing/`.
 */
export function routeLabelKey(label: RouteLabel): string {
  return `route.badge.${label}`;
}

/** Describe the options already on screen, without changing what the planner offers. */
export function routeOptionLabels(routes: readonly Route[]): readonly (readonly RouteLabel[])[] {
  if (routes.length < 2) return routes.map(route => route.labels ?? []);
  const metrics = routes.map(route => ({
    minutes: Math.round(Math.round(route.stats.totalDurationS) / 60),
    lifts: route.stats.liftCount,
    pisteM: pisteMetres(route),
  }));
  return routes.map((route, index) => {
    const others = routes.filter((_, i) => i !== index);
    const current = metrics[index];
    const peers = metrics.filter((_, i) => i !== index);
    const distinct = route.labels?.filter(label => label !== 'alternative'
      && !others.some(other => other.labels?.includes(label))
      && peers.every(peer => label === 'fastest' ? current.minutes <= peer.minutes
        : label === 'fewest_lifts' ? current.lifts <= peer.lifts
        : label === 'longest_ab' ? current.pisteM - peer.pisteM > skiingTolerance(current.pisteM, peer.pisteM) : true));
    if (distinct?.length) return distinct;
    const wins: RouteLabel[] = [];
    if (peers.every(peer => current.minutes < peer.minutes)) wins.push('fastest');
    if (peers.every(peer => current.lifts < peer.lifts)) wins.push('fewest_lifts');
    if (peers.every(peer => current.pisteM - peer.pisteM > skiingTolerance(current.pisteM, peer.pisteM))) wins.push('longest_ab');
    return wins.length ? wins : ['alternative'];
  });
}
