import { listedRegistry, type LiftPin } from './listedRegistry.ts';

// Older cable cars that run only while the Matterhorn Express or Glacier Ride I is in maintenance. Reviewed 2027-01-01 against
// the operator's winter timetable; its report listed "Zermatt - Furi" in October, when it was running. Names are the timetable's.
const lifts: readonly LiftPin[] = [
  ["replacement:zermatt-furi","glacier","Zermatt - Furi",null,[["Zermatt - Furi","cable_car",true,"cgzwGuhgn@bE`Dx_@tYp_@rYlJjH",22338264]]],
  ["replacement:furi-trockener-steg","glacier","Furi - Trockener Steg",null,[["Furi - Trockener Steg","cable_car",true,"urwwGiden@|k@vMbhA`Wx_@vIhIjBtUjG",22337638]]],
  ["replacement:trockener-steg-klein-matterhorn","glacier","Trockener Steg - Matterhorn Glacier Paradise",null,[["Trockener Steg - Matterhorn glacier paradise","cable_car",true,"iuqwGugcn@xP_ChSsCpHcAduC}`@",22341540]]],
];

export const ZERMATT_REPLACEMENTS = listedRegistry(lifts, []);
