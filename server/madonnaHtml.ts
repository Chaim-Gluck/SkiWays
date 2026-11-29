import { parse, type DefaultTreeAdapterTypes } from 'parse5';
import {
  MADONNA_MAX_RECORDS, MadonnaDataError, readMadonnaPreview, type MadonnaArea, type MadonnaPreview, type MadonnaRow,
} from '../src/dev/madonnaStatus.ts';

type Node = DefaultTreeAdapterTypes.Node;
type Element = DefaultTreeAdapterTypes.Element;
export const MADONNA_MAX_HTML_BYTES = 1024 * 1024;
const AREAS: readonly { area: MadonnaArea; locality: string }[] = [
  { area: 'madonna', locality: 'R_MC' },
  { area: 'pinzolo', locality: 'R_PI' },
  { area: 'folgarida-marilleva', locality: 'R_FM' },
];
const LIFT_HEADERS = [
  'N.', 'Tipo', 'Nome impianto', 'Stato', 'Orari di servizio', "Periodo d'apertura",
  'Accedi alle piste', 'Code', 'Tempo risalita', 'Quote partenza - arrivo',
];
const PISTE_HEADERS = ['N.', 'Tipo', 'Nome pista', 'Stato', 'Lunghezza', 'Dislivello', "Periodo d'apertura"];

function isElement(node: Node): node is Element { return 'tagName' in node; }
function attr(node: Element, name: string): string | undefined { return node.attrs.find(a => a.name === name)?.value; }
function children(node: Node): Node[] { return 'childNodes' in node ? node.childNodes : []; }

function elements(node: Node, tag: string): Element[] {
  const result: Element[] = [];
  const stack = [...children(node)].reverse();
  while (stack.length) {
    const current = stack.pop()!;
    if (isElement(current) && current.tagName === tag) result.push(current);
    stack.push(...children(current).slice().reverse());
  }
  return result;
}

function direct(node: Node, tag: string): Element[] {
  return children(node).filter(isElement).filter(child => child.tagName === tag);
}

function cellText(node: Node): string {
  const parts: string[] = [];
  const stack = [node];
  while (stack.length) {
    const current = stack.pop()!;
    if ('value' in current) { parts.push(current.value); continue; }
    if (isElement(current)) {
      if (['script', 'style', 'template', 'noscript'].includes(current.tagName)
          || attr(current, 'hidden') !== undefined || attr(current, 'aria-hidden') === 'true') continue;
      if (['br', 'div', 'p'].includes(current.tagName)) parts.push(' ');
    }
    stack.push(...children(current).slice().reverse());
  }
  return parts.join('').replace(/\s+/g, ' ').trim();
}

function cells(row: Element, count: number): Element[] {
  const result = children(row).filter(isElement).filter(cell => cell.tagName === 'td' || cell.tagName === 'th');
  if (result.length !== count || result.some(cell =>
    (attr(cell, 'colspan') ?? '1') !== '1' || (attr(cell, 'rowspan') ?? '1') !== '1' || elements(cell, 'table').length,
  )) throw new MadonnaDataError('table columns');
  return result;
}

function nullable(value: string): string | null {
  return !value || /^[-\u2013\u2014]$/.test(value) ? null : value;
}

function hours(value: string): string | null {
  return /^00:00(?::00)?\s*[-\u2013\u2014]\s*00:00(?::00)?$/.test(value) ? null : nullable(value);
}

function metres(value: string): number | null {
  if (nullable(value) === null) return null;
  const match = value.match(/^(\d+(?:,\d+)?|\d{1,3}(?:\.\d{3})+(?:,\d+)?)\s*m$/i);
  if (!match) throw new MadonnaDataError('metres');
  return Number(match[1].replace(/\./g, '').replace(',', '.'));
}

function parsePage(html: string, kind: MadonnaRow['kind']): MadonnaRow[] {
  if (!html || Buffer.byteLength(html, 'utf8') > MADONNA_MAX_HTML_BYTES) throw new MadonnaDataError('HTML size');
  const document = parse(html, { sourceCodeLocationInfo: true });
  const prefix = kind === 'lift' ? 'lifts' : 'slopes';
  const headers = kind === 'lift' ? LIFT_HEADERS : PISTE_HEADERS;
  const tables = elements(document, 'table').filter(table => attr(table, 'id')?.startsWith(`tb-${prefix}-`));
  if (tables.length !== 3) throw new MadonnaDataError(`${prefix} table groups`);
  const found = new Set<number>();
  const result: MadonnaRow[] = [];
  let token: string | undefined;
  for (const table of tables) {
    const match = attr(table, 'id')?.match(new RegExp(`^tb-${prefix}-([A-Za-z0-9_-]+)-([123])$`));
    if (!match || !table.sourceCodeLocation?.endTag) throw new MadonnaDataError(`${prefix} table identity/completeness`);
    const index = Number(match[2]) - 1;
    if (found.has(index) || (token !== undefined && token !== match[1])) throw new MadonnaDataError('duplicate/mixed table groups');
    found.add(index);
    token = match[1];
    let locality: string | undefined;
    let section: string | undefined;
    for (let parent = table.parentNode; parent && isElement(parent); parent = parent.parentNode) {
      locality ??= attr(parent, 'data-locality');
      if (parent.tagName === 'section') { section = attr(parent, 'id'); break; }
    }
    if (locality !== AREAS[index].locality || section !== `${prefix}-${token}`) {
      throw new MadonnaDataError('table locality/section');
    }
    const heads = direct(table, 'thead');
    const bodies = direct(table, 'tbody');
    if (heads.length !== 1 || bodies.length !== 1 || !bodies[0].sourceCodeLocation?.endTag) {
      throw new MadonnaDataError('table head/body');
    }
    const headerRows = direct(heads[0], 'tr');
    if (headerRows.length !== 1 || cells(headerRows[0], headers.length).some((cell, i) => cellText(cell) !== headers[i])) {
      throw new MadonnaDataError('table headers');
    }
    const rows = direct(bodies[0], 'tr');
    const noteById = new Map<string, string>();
    const areaStart = result.length;
    for (const row of rows) {
      const classes = attr(row, 'class')?.split(/\s+/) ?? [];
      const dataRow = classes.includes('tr-data');
      const noteRow = classes.includes('tr-note');
      if (!row.sourceCodeLocation?.endTag || dataRow === noteRow) {
        throw new MadonnaDataError('incomplete/unidentified row');
      }
      const sourceId = attr(row, 'data-index');
      if (!sourceId) throw new MadonnaDataError('row sourceId');
      if (noteRow) {
        const cols = direct(row, 'td');
        const span = cols[1] && attr(cols[1], 'colspan');
        const note = cols[1] && cellText(cols[1]);
        if (cols.length !== 2 || (span !== String(headers.length) && span !== String(headers.length - 1))
            || cellText(cols[0]) || !note || noteById.has(sourceId)
            || elements(cols[1], 'table').length) throw new MadonnaDataError('malformed operator note');
        noteById.set(sourceId, note);
        continue;
      }
      const cols = cells(row, headers.length);
      const values = cols.map(cellText);
      result.push({
        id: JSON.stringify([kind, sourceId]), sourceId, kind, area: AREAS[index].area,
        ref: values[0], sourceType: values[1], name: values[2], rawStatus: values[3],
        rawCode: nullable(attr(cols[3], 'data-state')?.trim() ?? ''),
        hours: kind === 'lift' ? hours(values[4]) : null,
        period: nullable(values[kind === 'lift' ? 5 : 6]),
        lengthM: kind === 'piste' ? metres(values[4]) : null,
        dropM: kind === 'piste' ? metres(values[5]) : null,
      });
      if (result.length > MADONNA_MAX_RECORDS) throw new MadonnaDataError('record limit');
    }
    if (result.length === areaStart) throw new MadonnaDataError('unexpected empty inventory');
    for (let i = areaStart; i < result.length; i++) {
      const note = noteById.get(result[i].sourceId);
      if (note !== undefined) result[i].note = note;
      noteById.delete(result[i].sourceId);
    }
    if (noteById.size) throw new MadonnaDataError('note without matching item in the same table');
  }
  return result;
}

export function parseMadonnaPages(
  liftHtml: string, pisteHtml: string, pageFetchedAt: { lifts: string; pistes: string },
): MadonnaPreview {
  return readMadonnaPreview({
    version: 1, sourceUpdatedAt: null,
    fetchedAt: [pageFetchedAt.lifts, pageFetchedAt.pistes].sort()[1], pageFetchedAt,
    items: [...parsePage(liftHtml, 'lift'), ...parsePage(pisteHtml, 'piste')],
  });
}
