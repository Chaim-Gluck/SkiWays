type Position = [number, number];

/** Join contiguous route legs without drawing across gaps or indicating a direction on shared return tracks. */
export function routeDirectionLines(legs: readonly Position[][]): Position[][] {
  const key = (point: Position) => point.join(',');
  const seen = new Set<string>();
  const visited = new Map<string, number>();
  let previous: string | undefined;
  for (const leg of legs) {
    for (const point of leg) {
      const current = key(point);
      if (current !== previous) visited.set(current, (visited.get(current) ?? 0) + 1);
      previous = current;
    }
    for (let i = 1; i < leg.length; i++) seen.add(`${key(leg[i - 1])}>${key(leg[i])}`);
  }
  const lines: Position[][] = [];
  let line: Position[] = [];
  const flush = () => { if (line.length > 1) lines.push(line); line = []; };
  for (const leg of legs) {
    for (let i = 1; i < leg.length; i++) {
      const a = leg[i - 1], b = leg[i], from = key(a), to = key(b);
      if (from === to) continue;
      if (seen.has(`${to}>${from}`)) { flush(); continue; }
      if (!line.length || key(line[line.length - 1]) !== from) { flush(); line.push(a); }
      line.push(b);
      if ((visited.get(to) ?? 0) > 1) flush();
    }
  }
  flush();
  return lines;
}
