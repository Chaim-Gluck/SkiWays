import type { ExpressionSpecification, FilterSpecification } from 'maplibre-gl';

export const PISTE_INK = {
  green: '#2e7d32',
  blue: '#1565c0',
  red: '#d32f2f',
  black: '#111111',
  unknown: '#ff9800',
};

export const MAP_INK = {
  lift: { color: '#7b1fa2', dash: [2.8, 1.65] },
  offPiste: { color: PISTE_INK.black, dash: [1.5, 2] },
  connector: { color: '#00bfa5', dash: [2, 1.5] },
  synthetic: { color: '#e040fb', dash: [1, 1] },
  custom: { color: '#00e5ff', dash: [1.2, 1] },
  closed: { color: PISTE_INK.red, dash: [1.5, 1.2] },
  route: '#ff6d00',
  terrainSelection: { color: '#38536f', gap: 6, width: 2.5, opacity: 0.72, blur: 0.55 },
};

export const CLOSURE_BADGE = { size: 28, radius: 11, ringWidth: 2.5, crossWidth: 3, fill: '#ffffff' };

export const ROUTE_CASING_WIDTH = 13;
export const ROUTE_CHEVRON_SPACING: ExpressionSpecification = [
  'interpolate', ['linear'], ['zoom'], 11, 90, 13, 62, 15, 46, 17, 34,
];

export const MARKED_PISTE_FILTER: FilterSpecification = [
  'all', ['==', ['get', 'kind'], 'piste'], ['!=', ['get', 'offPiste'], true],
];

export const PISTE_WIDTH: ExpressionSpecification = [
  'interpolate', ['linear'], ['zoom'], 9, 1.5, 12, 3.4, 15, 4.3, 17, 5,
];
export const SATELLITE_PISTE_CASING_WIDTH: ExpressionSpecification = [
  'interpolate', ['linear'], ['zoom'], 9, 2.5, 12, 4.4, 15, 5.5, 17, 6.4,
];
export const LIFT_WIDTH: ExpressionSpecification = [
  'interpolate', ['linear'], ['zoom'], 9, 1.2, 12, 2.65, 15, 3.15, 17, 3.55,
];
