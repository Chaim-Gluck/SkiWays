import type { ReviewedLine } from './reviewedFeatures.ts';

/** Decode a standard five-decimal (about 1 m) encoded polyline into lon/lat pairs. */
export function decodeLine(encoded: string): ReviewedLine {
  const line: [number, number][] = [];
  let at = 0;
  let lat = 0;
  let lon = 0;
  const next = () => {
    let value = 0;
    let shift = 0;
    let chunk: number;
    do {
      chunk = encoded.charCodeAt(at++) - 63;
      value |= (chunk & 0x1f) << shift;
      shift += 5;
    } while (chunk >= 0x20);
    return value & 1 ? ~(value >> 1) : value >> 1;
  };
  while (at < encoded.length) {
    lat += next();
    lon += next();
    line.push([lon / 1e5, lat / 1e5]);
  }
  return line;
}