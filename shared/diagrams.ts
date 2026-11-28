/*
 * The library of labelled diagrams for the tasks of «Aufgaben». Every diagram is drawn by hand as SVG and
 * checked for its subject (maps come from geodata) – the AI only chooses a diagram and the parts to ask for;
 * names, other accepted spellings and the short explanations of the parts come from here.
 */
import type { Diagram } from './diagrams/base.ts';
import { ERDE } from './diagrams/erde.ts';
import { KARTEN } from './diagrams/karten.ts';
import { KOERPER } from './diagrams/koerper.ts';
import { NATUR } from './diagrams/natur.ts';
import { TECHNIK } from './diagrams/technik.ts';

export type { Diagram, DiagramPart } from './diagrams/base.ts';

export const DIAGRAMS: readonly Diagram[] = [...KOERPER, ...NATUR, ...ERDE, ...TECHNIK, ...KARTEN];
