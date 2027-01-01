import { elements, pageElements, text, type Element } from './htmlTools.ts';

/** The timetable numbers its lifts; the live map only names them. Each number is checked against a word of its name. */
const LIFTS: Record<number, readonly [word: string, ids: readonly string[]]> = {
  1: ['Crest', ['champoluc-crest']], 2: ['Fontaney', ['fontaney-1', 'fontaney-2']], 4: ['Ostafa III', ['crest-alpe-ostafa-iii']],
  5: ['Sarezza', ['alpe-ostafa-colle-sarezza-ii']], 6: ['Belvedere', ['lago-ciarcerio-alpe-belvedere']], 7: ['Frachey', ['frachey-alpe-ciarcerio']],
  8: ['Ciarcerio', ['alpe-ciarcerio']], 9: ['Mandria', ['alpe-mandria']], 10: ['Bettaforca', ['bettaforca']], 21: ['Colle Betta', ['santanna-bettaforca']],
  24: ['Staffal', ['stafal-santanna']], 25: ['Moos', ['moos']], 26: ['Staffal', ['stafal-gabiet']], 27: ['Lago', ['gabiet-lago']],
  28: ['Seehorn', ['bedemie-seehorn']], 29: ['Jolanda', ['punta-jolanda']], 30: ['Salati', ['gabiet-passo-dei-salati']],
  31: ['Indren', ['passo-dei-salati-indren']], 41: ['Cimalegna', ['pianalunga-cimalegna-salat']], 42: ['Alagna', ['alagna-pianalunga']],
  43: ['Bocchetta', ['pianalunga-bocchetta']], 44: ['Wold', ['wold-2']], 46: ['Cimalegna', ['cimalegna-salati']], 47: ['Pianalunga', ['tapis-roulant-pianalunga']],
};
const LIST_TAGS = new Set(['p', 'li']);
const clock = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/**
 * Hours per live-map lift. Opening differs between weekdays and holidays, so the later one counts; closing
 * must be the same in every period, or none is given. A last ride up before closing replaces it, unless it is
 * only for going on to another valley.
 */
export function monterosaHours(html: string): ReadonlyMap<string, string> {
  const hours = new Map<string, string>();
  let lift: { ids: readonly string[]; lines: string[] } | null = null;
  const finish = () => {
    if (!lift) return;
    const all = lift.lines.join(' \n ');
    const periods = [...all.matchAll(/\b(\d{1,2})\.(\d{2})\s*[\u2013-]\s*(\d{1,2})\.(\d{2})\b/g)].map(match => match.slice(1).map(Number));
    const closes = new Set(periods.map(([, , hour, minute]) => hour * 60 + minute));
    if (closes.size !== 1) return;
    const last = [...all.matchAll(/last (?:uplift|ride up)(?: from [A-Z]\w+)?(?: at)? (\d{1,2})\.(\d{2}) ?pm/gi)]
      .map(match => (Number(match[1]) % 12 + 12) * 60 + Number(match[2]));
    const opens = Math.max(...periods.map(([hour, minute]) => hour * 60 + minute));
    const ends = Math.min(...closes, ...last);
    if (ends > opens) for (const id of lift.ids) hours.set(`lift:${id}`, `${clock(opens)} - ${clock(ends)}`);
  };
  for (const node of pageElements(html).filter((node: Element) => LIST_TAGS.has(node.tagName))) {
    const line = text(node);
    const number = node.tagName === 'p' && elements(node).some(child => child.tagName === 'strong') ? /\((\d{1,2})(?:-\d{1,2})?\)$/.exec(line)?.[1] : undefined;
    if (number) {
      finish();
      const known = LIFTS[Number(number)];
      lift = known && line.includes(known[0]) ? { ids: known[1], lines: [] } : null;
    } else if (lift) lift.lines.push(line);
  }
  finish();
  return hours;
}
