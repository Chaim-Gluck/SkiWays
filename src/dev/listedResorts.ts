import type { ListedResort } from './listedAssessment.ts';
import { ARLBERG_REVIEWED } from './arlbergReviewed.ts';
import { GUDAURI_REVIEWED } from './gudauriReviewed.ts';
import { MONTEROSA_REVIEWED } from './monterosaReviewed.ts';
import { SOELDEN_REVIEWED } from './soeldenReviewed.ts';
import { TONALE_REVIEWED } from './tonaleReviewed.ts';
import { VERBIER_REVIEWED } from './verbierReviewed.ts';
import { ZERMATT_REPLACEMENTS } from './zermattReplacements.ts';
import { ZERMATT_REVIEWED } from './zermattReviewed.ts';

export const LISTED_RESORTS: readonly ListedResort[] = [
  {
    resortId: 'verbier-4vallees',
    sourceId: 'televerbier-live',
    areas: [
      { id: 'verbier', name: 'Verbier' },
      { id: 'la-tzoumaz', name: 'La Tzoumaz' },
      { id: 'bruson', name: 'Bruson' },
      { id: '4-vallees', name: '4 Vall\u00e9es' },
    ],
    // The imprint permits copying only with this mention.
    credit: 'T\u00e9l\u00e9verbier SA',
    sourcePage: 'https://verbier4vallees.ch/en/useful-information/live-information-winter',
    reviewed: VERBIER_REVIEWED,
  },
  {
    resortId: 'soelden',
    sourceId: 'soelden-live',
    areas: [
      { id: 'glaciers', name: 'Glaciers' },
      { id: 'giggijoch', name: 'Giggijoch' },
      { id: 'gaislachkogl', name: 'Gaislachkogl' },
    ],
    credit: 'soelden.com',
    sourcePage: 'https://www.soelden.com/en/live-information/status?card=lifts',
    reviewed: SOELDEN_REVIEWED,
  },
  {
    resortId: 'st-anton-arlberg',
    sourceId: 'ski-arlberg-live',
    areas: [
      { id: 'st-anton', name: 'St. Anton' },
      { id: 'lech-zuers', name: 'Lech Z\u00fcrs' },
      { id: 'warth-schroecken', name: 'Warth-Schr\u00f6cken' },
    ],
    credit: 'Ski Arlberg',
    sourcePage: 'https://www.skiarlberg.at/en/live-info/cable-cars-lifts',
    reviewed: ARLBERG_REVIEWED,
  },
  {
    resortId: 'passo-tonale',
    sourceId: 'pontedilegno-tonale-live',
    areas: [
      { id: 'passo-tonale', name: 'Passo Tonale' },
      { id: 'presena', name: 'Ghiacciaio Presena' },
      { id: 'ponte-di-legno', name: 'Ponte di Legno' },
      { id: 'temu', name: 'Tem\u00f9' },
    ],
    credit: 'pontedilegnotonale.com',
    sourcePage: 'https://www.pontedilegnotonale.com/en/ski-area/lifts/',
    reviewed: TONALE_REVIEWED,
  },
  {
    resortId: 'monterosa-ski',
    sourceId: 'monterosa-live',
    areas: [
      { id: 'ayas', name: 'Ayas' },
      { id: 'gressoney', name: 'Gressoney' },
      { id: 'alagna', name: 'Alagna' },
    ],
    credit: 'Monterosa Ski',
    sourcePage: 'https://monterosaski.eu/en/in-tempo-reale/skirama/monterosa-ski-3-valli',
    reviewed: MONTEROSA_REVIEWED,
  },
  {
    resortId: 'cervinia-zermatt',
    sourceId: 'zermatt-bergbahnen-live',
    areas: [
      { id: 'rothorn', name: 'Rothorn' },
      { id: 'gornergrat', name: 'Gornergrat' },
      { id: 'glacier', name: 'Matterhorn Glacier Paradise' },
      { id: 'cervinia', name: 'Breuil-Cervinia' },
      { id: 'valtournenche', name: 'Valtournenche' },
    ],
    // The legal notice permits copying only with this mention.
    credit: 'Zermatt Bergbahnen AG',
    sourcePage: 'https://www.matterhornparadise.ch/en/information/lifts-and-pistes',
    reviewed: ZERMATT_REVIEWED,
    replacements: ZERMATT_REPLACEMENTS,
  },
  {
    resortId: 'gudauri',
    sourceId: 'gudauri-live',
    areas: [{ id: 'gudauri', name: 'Gudauri' }],
    timeZone: 'Asia/Tbilisi',
    credit: 'Mountain Trails Agency',
    sourcePage: 'https://mta.ski/en/resorts/gudauri-kobi',
    reviewed: GUDAURI_REVIEWED,
  },
];

export const listedResort = (resortId: string) => LISTED_RESORTS.find(resort => resort.resortId === resortId);
