/**
 * Route preference, shared by the routing table displays and the reachability
 * checker. A router first takes the longest prefix. Among routes to the same
 * prefix it takes the lowest preference (administrative distance), then the
 * lowest metric. Routes that are still equal keep the order they were learned
 * or written in: the first one wins.
 *
 * Preference values:
 * - connected (Direct): 0 on every vendor.
 * - static: the value typed with the route. Huawei VRP defaults to 60
 *   (`preference <1-255>` changes it); the IOS form `ip route ... <distance>`
 *   defaults to 1.
 * - OSPF: 10 on Huawei VRP, 110 on IOS, Aruba and MikroTik.
 *
 * The value is stored on each route when it is written, so a route keeps the
 * vendor default it was given; values from different vendors are never mixed
 * by a default.
 */

import type { RouteEntry } from '../../types/NetworkTypes';

export const CONNECTED_PREFERENCE = 0;
export const VRP_STATIC_PREFERENCE = 60;
export const OSPF_PREFERENCE_VRP = 10;
export const OSPF_PREFERENCE_DEFAULT = 110;
export const IOS_STATIC_PREFERENCE = 1;

/** A route's place in the ranking. */
export interface RankedRoute {
  /** Prefix length, for example 24 */
  prefix: number;
  /** Preference (administrative distance); lower wins */
  pre: number;
  /** Metric or cost; lower wins */
  metric: number;
}

/** OSPF preference for a device of this vendor. */
export function ospfPreference(vendor: string | undefined): number {
  return vendor === 'Huawei' ? OSPF_PREFERENCE_VRP : OSPF_PREFERENCE_DEFAULT;
}

/** Preference of a stored route; a route without a usable value gets the VRP default. */
export function routePreference(route: Pick<RouteEntry, 'pre' | 'proto'>): number {
  if (typeof route.pre === 'number' && Number.isInteger(route.pre) && route.pre >= 0 && route.pre <= 255) {
    return route.pre;
  }
  return route.proto === 'Direct' ? CONNECTED_PREFERENCE : VRP_STATIC_PREFERENCE;
}

/** Negative when `a` is the better route. Use it with a stable sort: equal routes keep their order. */
export function compareRoutes(a: RankedRoute, b: RankedRoute): number {
  return b.prefix - a.prefix || a.pre - b.pre || a.metric - b.metric;
}
