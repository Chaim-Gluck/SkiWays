type Line = [number, number][];

const at = ([lon, lat]: [number, number]) => `${lon.toFixed(6)},${lat.toFixed(6)}`;

/**
 * Join pieces that share a key into the longest unforked lines, for drawing only. The graph cuts a piste
 * at every junction, and the map places numbers and signs per line, so short pieces used to get none.
 */
export function joinLines<T extends { key: string; coords: Line }>(pieces: readonly T[]): T[] {
  const groups = new Map<string, T[]>();
  for (const piece of pieces) if (piece.coords.length >= 2) groups.set(piece.key, [...groups.get(piece.key) ?? [], piece]);
  return [...groups.values()].flatMap(group => {
    // A two-way piece is there twice. One line is enough to draw.
    const seen = new Set<string>();
    const once = group.filter(({ coords }) => {
      const ends = [at(coords[0]), at(coords[coords.length - 1])].sort().join('|') + `|${coords.length}`;
      return !seen.has(ends) && !!seen.add(ends);
    });
    const starts = new Map<string, T[]>();
    const ends = new Map<string, number>();
    for (const piece of once) {
      const from = at(piece.coords[0]), to = at(piece.coords[piece.coords.length - 1]);
      starts.set(from, [...starts.get(from) ?? [], piece]);
      ends.set(to, (ends.get(to) ?? 0) + 1);
    }
    const next = (piece: T) => {
      const node = at(piece.coords[piece.coords.length - 1]);
      const onward = starts.get(node) ?? [];
      return onward.length === 1 && ends.get(node) === 1 ? onward[0] : undefined;
    };
    const follows = new Set(once.map(next));
    const used = new Set<T>();
    const joined: T[] = [];
    // Whatever is left after the open lines is a closed ring, which can start anywhere.
    for (const first of [...once.filter(piece => !follows.has(piece)), ...once]) {
      if (used.has(first)) continue;
      const coords = [...first.coords];
      used.add(first);
      for (let piece = next(first); piece && !used.has(piece); piece = next(piece)) {
        used.add(piece);
        coords.push(...piece.coords.slice(1));
      }
      joined.push({ ...first, coords });
    }
    return joined;
  });
}
