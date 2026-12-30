import { createContext } from 'react';

/** Where the report's (i) button goes: the card header on a phone, the tab row on a desktop. */
export const ReportInfoSlot = createContext<HTMLElement | null>(null);
