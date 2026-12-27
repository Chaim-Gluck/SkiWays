import type { GraphEdge, MeaningfulPoint, PisteColor, ResortGraph } from '../types/domain';

type RatedColor = Exclude<PisteColor, 'unknown'>;
type PisteIdentity = Pick<GraphEdge, 'pisteRef' | 'pisteName'>;

function matchesEndpoint(point: MeaningfulPoint, role: 'top' | 'bottom', { pisteRef, pisteName }: PisteIdentity) {
  const name = pisteRef ? (pisteName ? `${pisteRef} ${pisteName}` : `Piste ${pisteRef}`) : pisteName;
  if (!name) return false;
  const elevation = point.point.ele == null ? '' : ` \u00b7 ${Math.round(point.point.ele)} m`;
  return point.name === `${name} (${role})${elevation}`;
}

/** Legacy point records lack a source-way ID. Join the exact compiled name at the directed endpoint, not nearby runs. */
export function pointPisteColors(graph: ResortGraph): ReadonlyMap<string, RatedColor | null> {
  const pointsByNode = new Map(graph.points.map(point => [point.nodeId, point]));
  const colors = new Map<string, RatedColor | null>();
  const collect = (nodeId: string, role: 'top' | 'bottom', edge: GraphEdge) => {
    const point = pointsByNode.get(nodeId);
    if (!point || point.type !== `piste_${role}`) return;
    if (!matchesEndpoint(point, role, edge)
      && !(edge.sourcePisteLabel && matchesEndpoint(point, role, edge.sourcePisteLabel))) return;
    const color = !edge.offPiste && edge.color && edge.color !== 'unknown' ? edge.color : null;
    const previous = colors.get(point.id);
    colors.set(point.id, previous === undefined || previous === color ? color : null);
  };
  for (const edge of graph.edges) {
    if (edge.kind !== 'piste' || edge.area || edge.synthetic || edge.custom || edge.skeletonArm || edge.spineDuplicate) continue;
    collect(edge.from, 'top', edge);
    collect(edge.to, 'bottom', edge);
  }
  return colors;
}
