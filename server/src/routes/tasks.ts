import type { FastifyBaseLogger, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import type { Database } from '../db.ts';
import { HttpError } from '../http.ts';
import { countLearnUsage, countTaskUsage, deleteDocument, getDocument, getTaskUsage, listDocuments, saveDocument } from '../repo.ts';
import { randomToken } from '../security.ts';
import { figureBlanks, figureFacts, getDiagram, labelPrompt, NO_PICTURES, picturesFor, toFigure, type GraphicKind, type PictureOffer, type TaskFigure } from '../../../shared/figures.ts';
import { topicGoalSchema } from '../schemas.ts';
import {
  LIMITS,
  TOPIC_LEVELS,
  type DocAttempt,
  type DocTask,
  type DocTaskType,
  type LearnDraft,
  type LearnExtractResponse,
  type TaskDocKind,
  type TaskDocRequest,
  type TaskDocument,
  type TaskUsage,
  type TopicDraft,
  type TopicDraftResponse,
  type TopicGoal,
} from '../../../shared/types.ts';
import {
  assertAnalysisLeft,
  BASE_RULES,
  CARD_SCHEMA,
  chat,
  checkCards,
  toDraft,
  IMAGE,
  learnUsage,
  looksLikeImage,
  MAX_IMAGE_CHARS,
  text,
  UpstreamError,
  currentMonth,
  formatDay,
  nextMonthStart,
  shorten,
  type LearnConfig,
} from './learn.ts';

/*
 * «Aufgaben»: larger topics for a test. From photos of learning goals, book pages or worksheets –
 * or from keywords – the AI writes the learning goals with their core content (Lehrplan 21, for the
 * school level). Tests, tasks and practice exams are made from these goals later.
 * Photos are passed on to the AI (Infomaniak, Switzerland) and never stored or logged.
 */

/** Lehrplan 21 cycle (or school type) of a level – helps the AI write for the right age. */
export function levelHint(level: string): string {
  const index = (TOPIC_LEVELS as readonly string[]).indexOf(level);
  if (index >= 0 && index <= 1) return `${level}, Primarschule, Lehrplan 21 Zyklus 1`;
  if (index >= 2 && index <= 5) return `${level}, Primarschule, Lehrplan 21 Zyklus 2`;
  if (index >= 6 && index <= 8) return `${level}, Sekundarstufe I, Lehrplan 21 Zyklus 3`;
  if (level === 'Gymnasium') return 'Gymnasium (Maturitätsschule, Rahmenlehrplan)';
  if (level === 'Berufsschule') return 'Berufsfachschule';
  if (level === 'Erwachsene') return 'Erwachsenenbildung';
  return level || 'Volksschule (Lehrplan 21)';
}

const topicSchema = z
  .object({
    images: z
      .array(z.string().max(MAX_IMAGE_CHARS, 'Ein Foto ist zu gross.').regex(IMAGE, 'Ungültiges Bild.'))
      .max(LIMITS.learnPhotos, `Höchstens ${LIMITS.learnPhotos} Fotos auf einmal.`)
      .default([]),
    text: z.string().max(LIMITS.topicNotes, 'Die Stichworte sind zu lang.').default(''),
    subject: z.string().trim().max(40).default(''),
    level: z.string().trim().max(40),
  })
  .refine((body) => body.images.length > 0 || body.text.trim().length >= 3, {
    message: 'Mach ein Foto oder schreib ein paar Stichworte zum Thema.',
  });

const TOPIC_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'subject', 'goals', 'removed_personal_data'],
  properties: {
    title: { type: 'string', description: 'Kurzer Titel des Themas, z. B. «Die Römer» oder «Brüche addieren»' },
    subject: { type: 'string', description: 'Schulfach, z. B. Geschichte, Mathematik, NMG, Französisch' },
    goals: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['text', 'content', 'uncertain'],
        properties: {
          text: { type: 'string', description: 'Lernziel als «Du kannst …»-Satz' },
          content: { type: 'string', description: 'Kernstoff zum Lernziel' },
          uncertain: { type: 'string', description: 'Leer, oder Grund, warum das Lernziel geprüft werden muss' },
        },
      },
    },
    removed_personal_data: { type: 'boolean' },
  },
} as const;

export function topicPrompt(level: string, subject: string, fromPhotos: boolean): string {
  return `Du bereitest für Kinder und Jugendliche in der Schweiz den Stoff für eine Prüfung vor.
Stufe: ${levelHint(level)}.${subject ? `\nFach: ${subject}.` : ''}

Auftrag: Formuliere die Lernziele der Prüfung und zu jedem Lernziel den Kernstoff.
- Orientiere dich am Lehrplan 21 (bzw. am Lehrplan der Schulart) und an der Stufe: Inhalt, Fachbegriffe und Sprache
  passend für dieses Alter.
- goals: 3 bis 12 Lernziele in der Reihenfolge des Stoffs, jedes als konkreter, prüfbarer Satz, der mit «Du kannst»
  beginnt (z. B. «Du kannst erklären, wie die Römische Republik regiert wurde.»).
${
  fromPhotos
    ? `- Auf den Fotos stehen Lernziele, Buchseiten, Arbeitsblätter oder Notizen. Stehen Lernziele drauf, übernimm sie
  sinngemäss. Der Kernstoff stammt aus den Fotos; ergänze nur, was direkt zum Verständnis dazugehört.`
    : '- Grundlage sind die Stichworte. Nimm gesichertes Schulwissen für diese Stufe – nichts Strittiges, nichts Erfundenes.'
}
- content: der Kernstoff zum Lernziel in 2 bis 6 kurzen Sätzen oder Stichworten – Fakten, Begriffe mit Erklärung,
  Regeln, Formeln, Jahreszahlen, typische Beispiele –, so dass sich daraus Prüfungsfragen stellen lassen.
- uncertain: leer, ausser du konntest etwas nicht sicher lesen oder bist fachlich unsicher – dann kurz den Grund.
- title: kurz und konkret (höchstens 60 Zeichen). subject: das Schulfach.
- Schreibe in Schweizer Rechtschreibung (ss statt ß). Fremdsprachige Wörter exakt mit allen Akzenten.
- Lass Namen von Personen, Noten, Unterschriften und Klassen weg und setze dann removed_personal_data auf true.
- Ist kein Lernstoff zu erkennen, gib eine leere Liste goals zurück.
Antworte ausschliesslich mit JSON nach dem Schema.`;
}

/** The model's answer as a clean draft – anything broken is dropped. */
export function toTopicDraft(raw: unknown, level: string, subject: string): TopicDraft {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const goals: TopicDraft['goals'] = [];
  const seen = new Set<string>();
  for (const item of Array.isArray(data.goals) ? data.goals : []) {
    if (!item || typeof item !== 'object') continue;
    const goal = item as Record<string, unknown>;
    const goalText = text(goal.text, LIMITS.goalText);
    if (!goalText || seen.has(goalText.toLowerCase())) continue;
    seen.add(goalText.toLowerCase());
    goals.push({
      text: goalText,
      content: typeof goal.content === 'string' ? goal.content.trim().slice(0, LIMITS.goalContent) : '',
      uncertain: text(goal.uncertain, 200),
    });
    if (goals.length >= LIMITS.goalsPerTopic) break;
  }
  return {
    title: text(data.title, LIMITS.stackTitleMax) || 'Neues Thema',
    subject: text(data.subject, 40) || subject,
    level,
    goals,
    removedPersonalData: data.removed_personal_data === true,
  };
}

async function draftTopic(
  config: LearnConfig,
  input: { images: string[]; text: string; subject: string; level: string },
  log: FastifyBaseLogger,
): Promise<unknown> {
  const fromPhotos = input.images.length > 0;
  const notes = input.text.trim();
  return chat(
    config,
    {
      messages: [
        { role: 'system', content: topicPrompt(input.level, input.subject, fromPhotos) },
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: [
                fromPhotos ? `Hier sind ${input.images.length} Foto(s) der Unterlagen.` : '',
                notes ? `Stichworte zum Thema:\n${notes}` : '',
                'Erstelle die Lernziele mit dem Kernstoff.',
              ]
                .filter(Boolean)
                .join('\n\n'),
            },
            ...input.images.map((image) => ({ type: 'image_url', image_url: { url: image } })),
          ],
        },
      ],
      response_format: { type: 'json_schema', json_schema: { name: 'lernthema', strict: true, schema: TOPIC_SCHEMA } },
      reasoning_effort: 'none',
      temperature: 0.2,
      max_tokens: 6000,
    },
    'topic',
    log,
  );
}

/* --------------------------------------------------------------- documents */

const KIND_LABEL: Record<TaskDocKind, string> = { quiz: 'Wissenstest', tasks: 'Übungsaufgaben', exam: 'Probeprüfung' };

/** How many tasks (and points, for the practice exam) fit into the time. */
export function documentSize(kind: TaskDocKind, durationMin: 15 | 30 | 45): { tasks: number; points: number } {
  const step = durationMin === 15 ? 0 : durationMin === 30 ? 1 : 2;
  if (kind === 'quiz') return { tasks: [10, 18, 25][step]!, points: [10, 18, 25][step]! };
  if (kind === 'tasks') return { tasks: [5, 8, 12][step]!, points: 0 };
  return { tasks: [7, 11, 15][step]!, points: [15, 30, 42][step]! };
}

const DIFFICULTY: Record<TaskDocRequest['difficulty'], string> = {
  easy: 'Grundlagen: Wissen und einfaches Verständnis, klare kurze Aufgaben',
  mixed: 'gemischt: von leicht (Wissen) bis anspruchsvoll (Anwenden, Begründen)',
  hard: 'anspruchsvoll: mehr Anwenden, Begründen, Vergleichen und Transfer auf neue Beispiele',
};

/**
 * The pictures the AI may use in a document: the diagrams of the library that fit the topic, the graphics it
 * fills with the content of any topic, and the graphics of mathematics. Empty for app versions that cannot
 * show pictures yet.
 */
export type FigureOffer = PictureOffer;

export function figureOffer(request: TaskDocRequest): FigureOffer {
  if (!request.figures) return NO_PICTURES;
  return picturesFor(request.topic, request.goalIds);
}

const offers = (offer: FigureOffer) => offer.diagrams.length > 0 || offer.graphics.length > 0;

/** The schema of a document; with pictures on offer, every task also describes its figure. */
function docSchema(offer: FigureOffer): object {
  if (!offers(offer)) return DOC_SCHEMA;
  const task = DOC_SCHEMA.properties.tasks.items;
  const kinds = ['none', ...(offer.diagrams.length > 0 ? ['diagram'] : []), ...offer.graphics];
  const texts = { type: 'array', items: { type: 'string' } };
  const numbers = { type: 'array', items: { type: 'number' } };
  return {
    ...DOC_SCHEMA,
    properties: {
      ...DOC_SCHEMA.properties,
      tasks: {
        type: 'array',
        items: {
          ...task,
          required: [...task.required, 'figure'],
          properties: {
            ...task.properties,
            type: { type: 'string', enum: [...task.properties.type.enum, 'label'] },
            figure: {
              type: 'object',
              additionalProperties: false,
              required: ['kind', 'name', 'marks', 'title', 'unit', 'labels', 'values', 'range', 'rows'],
              properties: { kind: { type: 'string', enum: kinds }, name: { type: 'string' }, marks: texts, title: { type: 'string' }, unit: { type: 'string' }, labels: texts, values: numbers, range: numbers, rows: texts },
            },
          },
        },
      },
    },
  };
}

const GRAPHIC_HELP: Record<GraphicKind, string> = {
  timeline: '"timeline" Zeitstrahl: labels = 3 bis 7 Ereignisse, values = die Jahreszahlen dazu (gleich lang; vor Christus als negative Zahl, z. B. -753).',
  chain: '"chain" Ablauf oder Kette (Arbeitsschritte, Nahrungskette, Weg einer Sache): labels = 3 bis 7 Schritte in der richtigen Reihenfolge. Zwischen den Schritten zeichnet die App Pfeile.',
  cycle: '"cycle" Kreislauf (z. B. Entwicklung eines Tiers, Jahreslauf, Stoffkreislauf): labels = 3 bis 6 Stationen in der richtigen Reihenfolge; nach der letzten folgt wieder die erste.',
  tree: '"tree" Übersicht einer abgeschlossenen Einteilung (z. B. die fünf Klassen der Wirbeltiere, die drei Gewalten): title = der Oberbegriff, labels = alle 2 bis 7 Unterbegriffe oder Teile – alle gehören zur selben Gruppe. Nicht für lose Beispiele.',
  table: '"table" Tabelle (z. B. Konjugation eines Verbs, Wertetabelle, Vergleich von Merkmalen, zwei Gruppen nebeneinander wie Leiter und Nichtleiter): labels = 2 bis 4 Spaltentitel, rows = 1 bis 7 Zeilen; jede Zeile ist ein Text mit " | " zwischen den Zellen, z. B. "tu | es".',
  bar: '"bar" Säulendiagramm: title, unit (was gezählt wird), labels und values gleich lang (2 bis 8 Werte). Die Werte sind einfache Zahlen, die sich an den Hilfslinien ablesen lassen.',
  line: '"line" Liniendiagramm für einen Verlauf: title, unit, labels (z. B. Monate) und values gleich lang (3 bis 12 Werte).',
  pie: '"pie" Kreisdiagramm für Anteile eines Ganzen: title, labels und values gleich lang (2 bis 6 Werte). values bestimmen nur die Grösse der Kreisteile; im Bild stehen der Titel und die labels. Schreibe in die labels, was die Kinder sehen sollen (z. B. "Velo 25 %" oder "Velo ¼"), aber nie die gesuchte Antwort.',
  numberline: '"numberline" Zahlenstrahl: range = [von, bis, Schritt der Striche], values = die Zahlen an den Marken A, B, C … (im Bild steht nur der Buchstabe). Frage z. B. «Welche Zahl gehört zu A?».',
  fraction: '"fraction" Bruchbild: name "circle" oder "bar", values = [Anzahl gleicher Teile, gefärbte Teile] – oder name "grid" für das Hunderterfeld (Prozent, Dezimalzahlen): values = [100, gefärbte Felder]. Frage z. B. «Welcher Bruch ist gefärbt?».',
  clock: '"clock" Uhr mit Zeigern: values = [Stunde 0–23, Minute]. Im Bild steht keine Zeit. Frage z. B. «Wie spät ist es?».',
  shape:
    '"shape" ebene Figur mit Massen. name und values (die Masse als Zahlen): "rectangle" [Breite, Höhe] · "square" [Seite] · "triangle" (rechtwinklig) [Grundseite, Höhe] · "triangle_iso" (gleichschenklig) [Grundseite, Höhe] · "triangle_equi" (gleichseitig) [Seite] · "triangle_any" (allgemein, die Höhe ist eingezeichnet) [Grundseite, Höhe] · "parallelogram" [Grundseite, Höhe] · "trapezoid" [untere Seite, obere Seite, Höhe] · "rhombus" (Raute) [Diagonale e, Diagonale f] · "circle" [Radius] · "circle_d" [Durchmesser] · "lshape" (zusammengesetzte Fläche: Rechteck mit ausgeschnittener Ecke) [ganze Breite, ganze Höhe, Breite des Ausschnitts, Höhe des Ausschnitts]. labels = was an diesen Massen steht, in derselben Reihenfolge, z. B. ["8 cm", "5 cm"]; "?" oder ein Buchstabe für die gesuchte Grösse. Ein weiteres Label beschriftet die schräge Seite (triangle, parallelogram), den Schenkel (triangle_iso, trapezoid), die Höhe (triangle_equi) oder die Seite (rhombus). labels leer und unit gesetzt: Die App schreibt die Zahlen mit der Einheit an.',
  angle:
    '"angle" Winkel. name "single": ein Winkel, values = [Grad], labels = [was im Winkel steht, z. B. "α", "?" oder "65°"] · "protractor": ein Winkel auf dem Winkelmesser zum Ablesen, values = [Grad von 0 bis 180, durch 5 teilbar] · "adjacent": Nebenwinkel an einer Geraden, values = [der gegebene Winkel], labels = [Beschriftung des gegebenen, des gesuchten Winkels], z. B. ["125°", "α"] · "triangle": Dreieck mit Innenwinkeln, values = [α, β] (γ ergibt sich), labels = [bei α, bei β, bei γ], z. B. ["50°", "60°", "γ"].',
  solid:
    '"solid" Körper im Schrägbild. name und values: "cube" [Kante] · "cuboid" [Länge, Breite, Höhe] · "cylinder" [Radius, Höhe] · "pyramid" (quadratische Grundfläche) [Grundkante, Höhe] · "cone" [Radius, Höhe] · "sphere" [Radius] · "prism" (Dreiecksprisma) [Grundseite und Höhe des Dreiecks, Länge]. labels wie bei shape in der Reihenfolge der values; ohne labels und ohne unit zeigt das Bild nur den Körper (zum Benennen, für Ecken, Kanten und Flächen).',
  grid:
    '"grid" Koordinatensystem. range = [x von, x bis, y von, y bis] (ganze Zahlen, je höchstens 20 Einheiten), values = die Punkte als Zahlenpaare hintereinander [x1, y1, x2, y2, …], labels = ihre Namen, z. B. ["A", "B"]. name "points": nur Punkte (Koordinaten ablesen) · "polygon": die Punkte der Reihe nach zur Figur verbunden · "path": Streckenzug oder Graph durch die Punkte · "line": Gerade durch genau zwei Punkte (z. B. Graph einer linearen Funktion) · "cells": Figur auf Häuschenpapier ohne Zahlen, zum Auszählen von Fläche und Umfang (nur ganze Zahlen).',
  wall: '"wall" Zahlenmauer: values = die unterste Reihe von links nach rechts (3 bis 5 Zahlen, passend zum Zahlenraum der Stufe). Die App rechnet alle Steine aus (jeder Stein ist die Summe der zwei darunter) – du rechnest nichts. labels = welche Steine sichtbar sind, Reihe für Reihe von oben nach unten: "x" sichtbar, "?" gesucht; bei drei Steinen unten z. B. ["?", "?", "?", "x", "x", "x"]. Aufgabenart "label"; answer und solution bleiben leer.',
  dots: '"dots" Punktefeld für Malrechnungen: values = [Reihen, Punkte pro Reihe] (je 1 bis 10); ein dritter Wert färbt die ersten so vielen Spalten anders, z. B. [7, 8, 5] für 7·5 + 7·3. Frage z. B. «Welche Malrechnung passt zum Punktefeld?».',
  thermometer: '"thermometer": values = [Temperatur], range = [tiefster Wert, höchster Wert, Schritt der Striche], z. B. [-20, 30, 2]; die Temperatur liegt auf einem Strich. Im Bild steht keine Zahl bei der Säule.',
  ruler: '"ruler" Lineal mit einem Stift zum Ablesen der Länge: values = [Anfang, Ende] in cm (0 bis 15, höchstens eine Dezimalstelle), z. B. [0, 7.4] oder [2, 11.5].',
  money: '"money" Geld in Franken: values = jede Münze und Note einzeln mit ihrem Wert, z. B. [20, 5, 2, 0.5, 0.2] (es gibt 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 1000). Frage z. B. «Wie viel Geld ist das?» oder nach dem Rückgeld.',
};

const TEXT_GRAPHICS: readonly GraphicKind[] = ['timeline', 'chain', 'cycle', 'tree', 'table'];

/** What the AI is told about pictures: which ones there are and how a task asks for one. */
export function figurePrompt(offer: FigureOffer, durationMin: number): string {
  if (!offers(offer)) return '';
  const texts = offer.graphics.filter((kind) => TEXT_GRAPHICS.includes(kind));
  const charts = offer.graphics.filter((kind) => !TEXT_GRAPHICS.includes(kind));
  const lines = [
    '',
    'Bilder und Grafiken:',
    '- Die App zeichnet die Bilder selbst, du wählst nur aus und lieferst den Inhalt. Jede Aufgabe hat das Feld figure. Bei den',
    '  meisten Aufgaben ist figure.kind "none" – dann bleiben alle anderen Felder von figure leer ("" bzw. []).',
    `- Wo ein Bild beim Verstehen oder Abfragen hilft, haben etwa ${durationMin === 15 ? '2' : durationMin === 30 ? '2 bis 3' : '3 bis 4'} Aufgaben eines (Schaubild oder Grafik); der Rest bleibt`,
    '  ohne Bild. Prüfe bei jedem Lernziel, ob es Teile zum Benennen, eine Reihenfolge, einen Ablauf, einen Kreislauf, eine',
    '  Einteilung oder etwas zum Vergleichen enthält – das sind die Aufgaben für ein Bild. Handelt das Thema selbst von',
    '  Grafiken (Diagramme, Brüche, Geometrie), dürfen es mehr sein.',
    '- Eine Aufgabe zeigt höchstens ein Bild – also keine Aufgabe, die zwei Bilder vergleicht. Eine Aufgabe mit figure.kind',
    '  "none" darf kein Bild voraussetzen. Das Bild muss zum Lösen gebraucht werden und darf die Antwort nicht verraten.',
  ];
  if (offer.diagrams.length > 0) {
    lines.push(
      '- Schaubilder aus der Sammlung der App – nimm sie zuerst, wenn eines zu einem Lernziel passt: figure.kind "diagram",',
      '  name = Kennung des Schaubilds, marks = Kennungen der Teile, die im Bild eine Nummer bekommen (Nummer 1 ist das erste',
      '  Teil in marks). Schaubilder und ihre Teile (Kennung = Name):',
      ...offer.diagrams.map((diagram) => `  • ${diagram.id} – «${diagram.title}»: ${diagram.parts.map((part) => `${part.id} = ${part.name}`).join(', ')}`),
      '  Zwei Arten von Aufgaben dazu:',
      '  a) type "label" (Beschriften): 3 bis 6 Teile in marks; die Aufgabenstellung schreibt die App selbst. answer, options,',
      '     accepted und solution bleiben leer (die App kennt die Namen).',
      '  b) eine andere Aufgabenart zu einem oder zwei nummerierten Teilen, z. B. short «Wie heisst das Teil mit der Nummer 1?»',
      '     oder open «Welche Aufgabe hat das Teil mit der Nummer 1?». Nenne im prompt nur die Nummer, nie den Namen.',
      '  Nimm nur Teile, die zum Kernstoff und zur Stufe passen.',
    );
  }
  if (texts.length > 0) {
    lines.push(
      '- Grafiken, die du mit dem Stoff füllst – für jedes Thema, wo es eine Reihenfolge, einen Ablauf, einen Kreislauf, eine',
      '  Einteilung oder einen Vergleich zu zeigen gibt:',
      ...texts.map((kind) => `  • ${GRAPHIC_HELP[kind]}`),
      '  Jeder Eintrag ist kurz (höchstens 40 Zeichen), fachlich richtig und stammt aus dem Kernstoff. marks = die Einträge, die im',
      '  Bild hinter einer Nummer versteckt sind – genau so geschrieben wie in labels bzw. in der Zelle (bei der Tabelle nie ein',
      '  Spaltentitel). Die App nummeriert sie in der Reihenfolge der Grafik: Der erste versteckte Eintrag (beim Zeitstrahl der',
      '  früheste) ist Nummer 1. Versteckt wird immer der Text, nie die Jahreszahl. Zwei Arten von Aufgaben dazu:',
      '  a) type "label" (Ergänzen): 2 bis 5 Einträge in marks; die Aufgabenstellung schreibt die App selbst. answer, options und',
      '     accepted bleiben leer; solution: ein bis zwei Sätze, die den Zusammenhang erklären – ohne Nummern zu nennen.',
      '     Verstecke nur, was sich aus dem Rest der Grafik und dem Kernstoff eindeutig ergibt; mindestens die Hälfte bleibt sichtbar.',
      '     Verstecke nie ein Beispiel, für das es viele gleich gute Antworten gäbe (Kupfer als Beispiel für einen Leiter) – nur',
      '     Einträge mit genau einer richtigen Antwort (die Form «es» zu «tu», der Schritt zwischen zwei anderen).',
      '  b) eine andere Aufgabenart: zu einer einzigen versteckten Stelle («Was gehört an die Stelle von Nummer 1?») oder – mit',
      '     leerem marks – zum Ablesen und Weiterdenken («Was geschah zuerst?», «Was passiert, wenn dieser Schritt fehlt?»). Die',
      '     Antwort darf dann nicht wörtlich in der Grafik stehen.',
    );
  }
  if (charts.length > 0) {
    lines.push(
      '- Diagramme und Grafiken aus Zahlen (Mathematik, Geometrie) – wo die Aufgabe das Ablesen, Messen oder Rechnen am Bild übt:',
      ...charts.map((kind) => `  • ${GRAPHIC_HELP[kind]}`),
      '  Antwort und Musterlösung müssen genau zu den Zahlen der Grafik passen; rechne jede Lösung nach. Wiederhole im prompt',
      '  nicht alle Zahlen – die Grafik zeigt sie – und verrate im Bild nie die gesuchte Grösse. Bei Bildern zum Ablesen',
      '  (Thermometer, Lineal, Winkelmesser, Punktefeld, Uhr, Zahlenstrahl, Geld, Koordinaten) nennt der prompt den abzulesenden',
      '  Wert nie: «Wie warm ist es?», nicht «Das Thermometer zeigt −5 °C». Das Bild zeigt, was du angibst – verlange also',
      '  nicht, etwas einzuzeichnen, das schon im Bild ist. Erfinde keine Zahlen zu echten Orten, Ländern oder Ereignissen:',
      '  Nimm Zahlen aus dem Kernstoff oder erkennbar erfundene Beispiele («Klasse 5b»).',
    );
  }
  return lines.join('\n');
}

const DOC_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['title', 'intro', 'tasks'],
  properties: {
    title: { type: 'string' },
    intro: { type: 'string' },
    tasks: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['type', 'goal', 'prompt', 'options', 'answer', 'accepted', 'solution', 'points', 'lines'],
        properties: {
          type: { type: 'string', enum: ['choice', 'truefalse', 'short', 'open'] },
          goal: { type: 'integer', description: 'Nummer des Lernziels' },
          prompt: { type: 'string' },
          options: { type: 'array', items: { type: 'string' } },
          answer: { type: 'string' },
          accepted: { type: 'array', items: { type: 'string' } },
          solution: { type: 'string' },
          points: { type: 'integer' },
          lines: { type: 'integer' },
        },
      },
    },
  },
} as const;

export function documentPrompt(request: TaskDocRequest, offer: FigureOffer = figureOffer(request)): string {
  const { topic, kind, durationMin, difficulty } = request;
  const size = documentSize(kind, durationMin);
  const goals = topic.goals
    .map((goal, i) => (request.goalIds.includes(goal.id) ? `${i + 1}: ${goal.text}${goal.content ? ` – Kernstoff: ${goal.content}` : ''}` : null))
    .filter(Boolean)
    .join('\n');
  const task =
    kind === 'quiz'
      ? `WISSENSTEST mit genau ${size.tasks} kurzen Fragen, gemischt: choice (4 Antworten, genau eine richtig),
  truefalse (eine Aussage; answer «richtig» oder «falsch») und short (Antwort ein Wort, eine Zahl, ein Begriff oder
  ein kurzer Ausdruck). Jede Frage 1 Punkt. Er zeigt schnell, was schon sitzt.`
      : kind === 'tasks'
        ? `ÜBUNGSAUFGABEN: genau ${size.tasks} Aufgaben, von leicht nach schwierig geordnet – vor allem open (erklären,
  begründen, vergleichen, anwenden, rechnen), dazu einige short. Punkte 1 bis 6 je nach Aufwand. Die Musterlösung
  zeigt den Lösungsweg so, dass man daraus lernt.`
        : `PROBEPRÜFUNG wie eine echte Prüfung der Lehrperson: genau ${size.tasks} Aufgaben, zusammen etwa ${size.points} Punkte.
  Zuerst einige choice, truefalse und short zum Einstieg, dann open-Aufgaben zu Verständnis, Anwendung und Transfer.
  Punkte pro Aufgabe nach Aufwand.`;
  return `Du erstellst Unterlagen zur Prüfungsvorbereitung für Kinder und Jugendliche in der Schweiz.
Art: ${KIND_LABEL[kind]}, Bearbeitungszeit ${durationMin} Minuten.
Stufe: ${levelHint(topic.level)}.${topic.subject ? `\nFach: ${topic.subject}.` : ''}
Thema: ${topic.title}.
Schwierigkeit: ${DIFFICULTY[difficulty]}.

Lernziele (Nummer: Lernziel – Kernstoff):
${goals}

Auftrag: ${task}

Regeln:
- Verteile die Aufgaben auf alle genannten Lernziele. goal ist die Nummer des Lernziels, um das es geht.
- Orientiere dich am Lehrplan 21 bzw. an der Stufe: Inhalt, Fachbegriffe und Sprache passend für dieses Alter.
- Nur fachlich korrekte, eindeutige Aufgaben, die sich mit dem Kernstoff lösen lassen. Die Antwort darf nicht in
  der Aufgabe stehen. Keine Aufgabe doppelt.
- prompt: klare Aufgabenstellung in der Du-Form. Bei Rechnungen Formeln mit Unicode-Zeichen (x², ½, √, ·, ÷, ≤),
  kein LaTeX. ${offers(offer) ? 'Bilder gibt es nur über das Feld figure (siehe unten) – sonst keine Bilder oder Skizzen voraussetzen.' : 'Keine Bilder oder Skizzen voraussetzen.'}
- options: nur bei choice, sonst leer. answer: bei choice der genaue Text der richtigen Antwort; bei truefalse
  «richtig» oder «falsch»; bei short die erwartete Antwort; bei open die Kernaussage der Lösung in einem Satz.
- accepted: bei short weitere richtige Schreibweisen, sonst leer.
- solution: die Musterlösung. Bei open vollständig – Lösungsweg, Begründung, Rechenschritte – und wofür es wie
  viele Punkte gibt. Bei den anderen kurz, warum die Antwort stimmt.
- lines: Platz für die Antwort auf Papier in Zeilen – short 1, open 3 bis 10 je nach erwarteter Länge (Rechnungen
  mit Lösungsweg eher mehr), choice und truefalse 0.
- title: z. B. «${KIND_LABEL[kind]}: ${topic.title}». intro: ein bis zwei Sätze Anleitung (Zeit, was erlaubt ist).
- Schweizer Rechtschreibung (ss statt ß). Fremdsprachige Wörter exakt.${figurePrompt(offer, durationMin)}
Antworte ausschliesslich mit JSON nach dem Schema.`;
}

const TYPES: readonly DocTaskType[] = ['choice', 'truefalse', 'short', 'open', 'label'];

/** A task that talks about a picture it does not have («Vergleiche die beiden Bruchbilder») cannot be solved. */
const NEEDS_PICTURE =
  /\b(?:(?:schau|bruch|kreis|balken)bild\w*|abbildung\w*|abgebildet\w*)\b|\b(?:im|beiden|folgenden?|obigen?|nebenstehenden?)\s+bild(?:er|ern|es)?\b|\b(?:im|aus dem)\s+\w*diagramm\b|\bin der grafik\b|\b(?:im|auf dem|am)\s+zeitstrahl\b|\b(?:in|aus) der tabelle\b|\b(?:am|auf dem|im)\s+(?:thermometer|lineal|winkelmesser|geodreieck|punktefeld|hunderterfeld)\b|\bzahlenmauer\b|\bschrägbild\b/i;

/**
 * A short answer that names a part of the diagram must be the part with the number the prompt asks for:
 * «Wie heisst das Teil mit der Nummer 2?» with the name of part 3 would teach something wrong.
 */
function wrongNumber(prompt: string, answer: string, figure: TaskFigure | null): boolean {
  const blanks = figureBlanks(figure);
  if (blanks.length === 0) return false;
  const asked = [...prompt.matchAll(/\b(?:nummer|nr\.?|teil|stelle|ziffer|zahl)\s*(\d)\b/gi)].map((match) => Number(match[1]));
  if (new Set(asked).size !== 1) return false;
  const names = (blank: (typeof blanks)[number]) => [blank.name, ...blank.accepted].map(plain);
  const meant = blanks.find(({ number }) => number === asked[0]);
  if (!meant) return true;
  const given = plain(answer).replace(/^(?:der|die|das)\s+/, '');
  return !names(meant).includes(given) && blanks.some((blank) => names(blank).includes(given));
}
const plain = (value: string) => value.toLowerCase().replace(/\s+/g, ' ').trim();
const longText = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const clamp = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, Math.round(value))) : fallback;

/**
 * The model's tasks, cleaned: broken ones are dropped, the rest made consistent. A task whose picture
 * cannot be drawn (unknown diagram, impossible numbers, not on offer) is dropped – it could not be solved.
 */
export function toTasks(raw: unknown, goals: Pick<TopicGoal, 'id'>[], kind: TaskDocKind, offer: FigureOffer = NO_PICTURES): DocTask[] {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const tasks: DocTask[] = [];
  const seen = new Set<string>();
  const offered = offer.diagrams.map((diagram) => diagram.id);
  for (const item of Array.isArray(data.tasks) ? data.tasks : []) {
    if (!item || typeof item !== 'object') continue;
    const task = item as Record<string, unknown>;
    let type: DocTaskType = TYPES.includes(task.type as DocTaskType) ? (task.type as DocTaskType) : 'open';
    let prompt = longText(task.prompt, 1200);
    let answer = longText(task.answer, 600);

    // The picture, if the task asks for one.
    const wanted = task.figure && typeof task.figure === 'object' ? (task.figure as Record<string, unknown>).kind : 'none';
    let figure = wanted && wanted !== 'none' ? toFigure(task.figure, offered) : null;
    if (figure && figure.kind !== 'diagram' && !offer.graphics.includes(figure.kind)) figure = null;
    if (wanted && wanted !== 'none' && !figure) continue;
    if (!figure && offers(offer) && NEEDS_PICTURE.test(prompt)) continue;
    let solution = longText(task.solution, 3000);
    let labelled = 0;
    // A number wall is always there to be filled in.
    if (figure?.kind === 'wall') type = 'label';
    if (type === 'label') {
      // Beschriften und Ergänzen: what stands behind the numbers of the picture.
      const blanks = figureBlanks(figure);
      if (!figure || blanks.length < (figure.kind === 'wall' ? 1 : 2)) continue;
      labelled = blanks.length;
      // Always asked in the same words: what the model writes here often does not fit its own picture
      // («Ergänze die Jahreszahlen» where the events are hidden) or gives the answer away.
      prompt = labelPrompt(figure);
      answer = blanks.map(({ number, name }) => `${number} ${name}`).join(' · ');
      // The parts of a diagram are explained by the library, not by the model, and a number wall is worked out
      // by the app. For its own graphics the model explains – but not with numbers: the app gives them out in
      // the order of the graphic.
      if (figure.kind === 'diagram') solution = blanks.map(({ number, name, info }) => `${number} ${name}: ${info}`).join('\n');
      else if (figure.kind === 'wall') solution = 'Jeder Stein ist die Summe der beiden Steine darunter.';
      else if (/\b(?:nummer|nr\.?|stelle|lücke)\s*\d|(?:^|\s)\d\s*[:=)]/i.test(solution)) solution = '';
    }
    const key = plain(prompt) + (figure ? `|${JSON.stringify(figure)}` : '');
    if (!prompt || seen.has(key)) continue;
    let options = type === 'choice' ? [...new Set((Array.isArray(task.options) ? task.options : []).map((o) => text(o, 200)).filter(Boolean))].slice(0, 5) : [];
    if (type === 'choice') {
      const right = options.find((o) => plain(o) === plain(answer));
      if (right && options.length >= 2) answer = right;
      else {
        // The right answer is not among the options: still a good question, asked openly – unless it only
        // makes sense with the options («Welcher dieser Sätze ist korrekt?»).
        if (/\b(?:folgende[nrms]?|diese[rnms]?|korrekt|richtig|stimmt|passt|trifft zu)\b/i.test(prompt)) continue;
        type = 'short';
        options = [];
      }
    }
    if (type === 'truefalse') {
      const value = plain(answer);
      if (value.startsWith('richtig') || value === 'wahr' || value === 'true') answer = 'richtig';
      else if (value.startsWith('falsch') || value === 'false') answer = 'falsch';
      else continue;
    }
    if (!answer || (type === 'short' && wrongNumber(prompt, answer, figure))) continue;
    seen.add(key);
    // A short answer that names a numbered part: the other names of the library count too.
    const named =
      type === 'short' && figure?.kind === 'diagram'
        ? getDiagram(figure.id)?.parts.find((part) => figure.marks.includes(part.id) && [part.name, ...part.accepted].some((name) => plain(name) === plain(answer)))
        : undefined;
    const goalNumber = typeof task.goal === 'number' ? task.goal : NaN;
    const goal = goals[goalNumber - 1];
    const defaultLines = type === 'open' ? 5 : type === 'short' ? 1 : 0;
    tasks.push({
      id: `t${tasks.length + 1}`,
      type,
      goalId: goal?.id ?? null,
      prompt,
      options,
      answer,
      accepted: type === 'short' ? [...new Set([...texts(task.accepted, 6), ...(named ? [named.name, ...named.accepted] : [])])].filter((a) => plain(a) !== plain(answer)).slice(0, 10) : [],
      solution,
      // One point for every part to label.
      points: labelled > 0 ? labelled : kind === 'quiz' && type !== 'open' ? 1 : clamp(task.points, 1, 20, type === 'open' ? 3 : 1),
      lines: labelled > 0 ? labelled : type === 'choice' || type === 'truefalse' ? 0 : clamp(task.lines, 1, 16, defaultLines),
      doubt: '',
      figure,
    });
    if (tasks.length >= LIMITS.tasksPerDocument) break;
  }
  return tasks;
}

const texts = (value: unknown, max: number): string[] =>
  Array.isArray(value) ? [...new Set(value.map((v) => text(v, 300)).filter(Boolean))].slice(0, max) : [];

const DOC_CHECK_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['checks'],
  properties: {
    checks: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['index', 'correct', 'reason', 'answer', 'solution'],
        properties: {
          index: { type: 'integer' },
          correct: { type: 'boolean' },
          reason: { type: 'string' },
          answer: { type: 'string', description: 'Die richtige Antwort, wenn die bisherige falsch ist – sonst leer' },
          solution: { type: 'string', description: 'Die korrigierte Musterlösung – sonst leer' },
        },
      },
    },
  },
} as const;

export const DOC_CHECK_PROMPT = `Du bist eine kritische Lehrperson in der Schweiz und prüfst Prüfungsaufgaben mit Lösungen, bevor sie gedruckt werden.
Prüfe jede Aufgabe einzeln: Ist die Aufgabenstellung eindeutig und fachlich korrekt? Stimmt die Antwort (bei choice:
genau eine Antwort richtig, die angegebene)? Stimmt die Musterlösung, auch jede Rechnung? correct = false, sobald
etwas falsch, irreführend oder mehrdeutig ist. Dann: reason in einem kurzen Satz, und wenn du die richtige Lösung
sicher kennst, answer und solution korrigiert (bei choice muss answer genau einer der Antworten entsprechen; bei
truefalse «richtig» oder «falsch»). Bist du unsicher, lass answer und solution leer.
Bei «Bild dazu» siehst du, was das Bild zeigt; «Nummer 1 = …» steht im Bild nur als Nummer und ist gesucht. Bei
Aufgaben der Art label prüfe: Stimmt die Grafik fachlich (Reihenfolge, Jahreszahlen, Zuordnung)? Lässt sich jede
gesuchte Nummer aus dem Rest der Grafik und dem Schulstoff eindeutig bestimmen? Passen mehrere Antworten gleich gut
(z. B. lose Beispiele, zwei vermischte Gruppen), ist correct = false. Antworte nur mit JSON.`;

/** A second look at every task: fixes wrong answers and solutions, marks what it cannot fix. */
async function checkTasks(config: LearnConfig, tasks: DocTask[], log: FastifyBaseLogger): Promise<DocTask[]> {
  const raw = (await chat(
    config,
    {
      messages: [
        { role: 'system', content: DOC_CHECK_PROMPT },
        {
          role: 'user',
          content: tasks
            .map(
              (task, i) =>
                `${i}. [${task.type}] ${task.prompt}${task.figure ? ` | Bild dazu: ${figureFacts(task.figure)}` : ''}${task.options.length ? ` | Antworten: ${task.options.join(' / ')}` : ''} | Antwort: ${task.answer} | Musterlösung: ${task.solution.replace(/\n/g, ' ')}`,
            )
            .join('\n'),
        },
      ],
      response_format: { type: 'json_schema', json_schema: { name: 'kontrolle', strict: true, schema: DOC_CHECK_SCHEMA } },
      reasoning_effort: 'none',
      temperature: 0,
      max_tokens: 8000,
    },
    'document check',
    log,
  )) as { checks?: unknown };
  return applyChecks(tasks, raw?.checks);
}

/** Puts the corrections of the check into the tasks. */
export function applyChecks(tasks: DocTask[], checks: unknown): DocTask[] {
  const result = tasks.map((task) => ({ ...task }));
  const dropped = new Set<DocTask>();
  for (const item of Array.isArray(checks) ? checks : []) {
    const check = item as { index?: unknown; correct?: unknown; reason?: unknown; answer?: unknown; solution?: unknown };
    const task = typeof check.index === 'number' ? result[check.index] : undefined;
    if (!task || check.correct !== false) continue;
    if (task.type === 'label') {
      // What a diagram is labelled with comes from the library – the check has no say in it. A graphic the AI
      // filled itself cannot be repaired here (the answers are what the picture hides): with a doubt – a wrong
      // order, hidden texts that cannot be told for sure – the task is left out rather than handed to a child.
      if (task.figure?.kind !== 'diagram' && task.figure?.kind !== 'wall') dropped.add(task);
      continue;
    }
    const reason = shorten(text(check.reason, 400), 160) || 'Bitte prüfen.';
    let answer = text(check.answer, 600);
    if (task.type === 'choice') answer = task.options.find((o) => plain(o) === plain(answer)) ?? '';
    if (task.type === 'truefalse') answer = ['richtig', 'falsch'].includes(plain(answer)) ? plain(answer) : '';
    const solution = longText(check.solution, 3000);
    if (answer) {
      task.answer = answer;
      if (solution) task.solution = solution;
      task.accepted = [];
    } else if (solution && task.type === 'open') {
      task.solution = solution;
    } else {
      task.doubt = reason;
    }
  }
  return result.filter((task) => !dropped.has(task));
}

/* ------------------------------------------------------------- results */

const half = (value: number) => Math.round(value * 2) / 2;

/** A result as the app sends it, made safe: only tasks of the document, points between 0 and the maximum. */
export function toAttempt(doc: Pick<TaskDocument, 'tasks'>, input: Omit<DocAttempt, 'scores'> & { scores: Record<string, number> }): DocAttempt {
  const scores: Record<string, number> = {};
  for (const task of doc.tasks) {
    const value = input.scores[task.id];
    if (typeof value === 'number' && Number.isFinite(value)) scores[task.id] = Math.min(task.points, Math.max(0, half(value)));
  }
  return { id: input.id, at: Math.min(input.at, Date.now() + 60_000), mode: input.mode, learner: input.learner.trim().slice(0, LIMITS.nameMax), scores };
}

/** Keeps a result (a newer one with the same id replaces it) and only the latest ones. */
export function withAttempt(attempts: DocAttempt[], attempt: DocAttempt): DocAttempt[] {
  return [...attempts.filter((a) => a.id !== attempt.id), attempt].sort((a, b) => a.at - b.at).slice(-LIMITS.attemptsPerDocument);
}

const attemptSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{6,64}$/, 'Ungültiges Ergebnis.'),
  at: z.number().int().positive(),
  mode: z.enum(['app', 'paper']),
  learner: z.string().max(LIMITS.nameMax).default(''),
  scores: z.record(z.string().max(16), z.number().min(0).max(1000)).refine((value) => Object.keys(value).length <= LIMITS.tasksPerDocument),
});

/* ---------------------------------------------------------- Lernkarten */

/** Lernkarten on the core content of the learning goals – for the Kartenkasten and the games of «Lernen». */
export function cardsPrompt(level: string, count: number): string {
  return `Du erstellst Lernkarten für ein Lernspiel für Kinder und Jugendliche in der Schweiz.
Stufe: ${levelHint(level)}.

Auftrag: LERNKARTEN ZU LERNZIELEN.
- Du bekommst das Thema einer Prüfung mit seinen Lernzielen und dem Kernstoff.
- Erstelle genau ${count} Lernkarten, die den Kernstoff abfragen – verteilt auf alle Lernziele.
- Kurze, eindeutige Fragen mit kurzen Antworten: Fachbegriffe, Fakten, Jahreszahlen, Wörter. Zusammenhänge aus
  Merktexten als Lückentext (cloze). Bei Wörtli (Fremdsprachen) Karten der Art translation.
- Alles muss fachlich korrekt, sprachlich richtig (Artikel!) und für die Stufe passend sein. Bist du bei einer Karte
  nicht sicher, lass sie weg. Die Antwort darf nicht schon in der Frage stehen.
- title: das Thema, z. B. «Die Römer».

Regeln:
${BASE_RULES}`;
}

function goalsText(request: { topic: TaskDocRequest['topic']; goalIds: string[] }): string {
  const chosen = request.topic.goals.filter((goal) => request.goalIds.length === 0 || request.goalIds.includes(goal.id));
  return [
    `Thema: ${request.topic.title}${request.topic.subject ? ` (${request.topic.subject})` : ''}`,
    'Lernziele:',
    ...chosen.map((goal, i) => `${i + 1}. ${goal.text}${goal.content ? `\n   Kernstoff: ${goal.content}` : ''}`),
  ].join('\n');
}

const topicShape = z.object({
  title: z.string().trim().min(1).max(LIMITS.stackTitleMax),
  subject: z.string().trim().max(40),
  level: z.string().trim().max(40),
  goals: z.array(topicGoalSchema).min(1, 'Das Thema hat keine Lernziele.').max(LIMITS.goalsPerTopic),
});

const cardsSchema = z.object({
  topic: topicShape,
  goalIds: z.array(z.string().max(64)).max(LIMITS.goalsPerTopic).default([]),
  count: z.number().int().min(5).max(30).default(15),
});

const docRequestSchema = z.object({
  topicId: z.string().regex(/^[A-Za-z0-9_-]{6,64}$/, 'Ungültiges Thema.'),
  topic: topicShape,
  kind: z.enum(['quiz', 'tasks', 'exam']),
  durationMin: z.union([z.literal(15), z.literal(30), z.literal(45)]),
  difficulty: z.enum(['easy', 'mixed', 'hard']),
  goalIds: z.array(z.string().max(64)).max(LIMITS.goalsPerTopic),
  figures: z.boolean().optional(),
});

const docIdSchema = z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{10,64}$/, 'Ungültige Unterlage.') });

/** A document still «pending» after this long was lost (e.g. a restart) – it shows as failed. */
const STALE_MS = 5 * 60 * 1000;

function freshDocument(db: Database, userId: string, doc: TaskDocument): TaskDocument {
  if (doc.status !== 'pending' || Date.now() - doc.updatedAt < STALE_MS) return doc;
  return saveDocument(db, userId, { ...doc, status: 'failed', error: 'Das hat zu lange gedauert. Versuch es nochmals.', updatedAt: Date.now() });
}

export const taskRoutes: FastifyPluginAsync<{ rateLimit: boolean; learn: LearnConfig | null }> = async (app, opts) => {
  const limit = (max: number) => ({
    rateLimit: opts.rateLimit ? { max, timeWindow: '15 minutes' } : (false as const),
  });
  const running = new Set<string>();

  /** A topic from photos and/or keywords: the AI suggests the learning goals, the person checks them. */
  app.post(
    '/topic',
    { preHandler: app.requireAccess, config: limit(20), bodyLimit: 16 * 1024 * 1024 },
    async (request): Promise<TopicDraftResponse> => {
      const learn = opts.learn;
      if (!learn) throw new HttpError(503, 'learn_unavailable', 'Die KI-Auswertung ist auf diesem Server nicht eingerichtet.');
      const userId = request.user!.id;
      const body = topicSchema.parse(request.body);
      if (!body.images.every(looksLikeImage)) throw new HttpError(400, 'invalid_image', 'Mindestens ein Foto ist kein gültiges Bild.');
      assertAnalysisLeft(app.db, learn, userId);
      if (running.has(userId)) throw new HttpError(429, 'learn_running', 'Eine Auswertung läuft bereits.');

      running.add(userId);
      try {
        let draft: TopicDraft | null = null;
        for (let attempt = 0; attempt < 2 && !draft; attempt++) {
          try {
            draft = toTopicDraft(await draftTopic(learn, body, request.log), body.level, body.subject);
          } catch (error) {
            if (!(error instanceof UpstreamError)) throw error;
            if (attempt === 1) throw new HttpError(502, 'learn_failed', 'Die Auswertung hat leider nicht geklappt. Versuch es nochmals.');
          }
        }
        if (!draft || draft.goals.length === 0) {
          throw new HttpError(
            422,
            'learn_empty',
            body.images.length > 0
              ? 'Auf den Fotos habe ich keinen Lernstoff gefunden. Versuch es mit schärferen Fotos oder mit Stichworten.'
              : 'Zu diesen Stichworten habe ich keine Lernziele gefunden. Beschreib das Thema etwas genauer.',
          );
        }
        countLearnUsage(app.db, userId, currentMonth());
        return { draft, usage: learnUsage(app.db, learn, userId) };
      } finally {
        running.delete(userId);
      }
    },
  );

  const taskUsage = (userId: string): TaskUsage => {
    const month = currentMonth();
    const limitPerMonth = opts.learn ? (opts.learn.taskMonthlyLimit ?? 20) : 0;
    const used = getTaskUsage(app.db, userId, month);
    return { available: !!opts.learn, used, limit: limitPerMonth, remaining: Math.max(0, limitPerMonth - used), resetsOn: nextMonthStart(month) };
  };
  const writing = new Set<string>();

  app.get('/usage', { preHandler: app.requireAccess, config: limit(120) }, async (request): Promise<TaskUsage> => taskUsage(request.user!.id));

  /** The documents of a topic, newest first. */
  app.get('/documents', { preHandler: app.requireAccess, config: limit(300) }, async (request): Promise<{ documents: TaskDocument[] }> => {
    const { topicId } = z.object({ topicId: z.string().max(64) }).parse(request.query);
    const userId = request.user!.id;
    return { documents: listDocuments(app.db, userId, topicId).map((doc) => freshDocument(app.db, userId, doc)) };
  });

  app.get('/documents/:id', { preHandler: app.requireAccess, config: limit(600) }, async (request): Promise<{ document: TaskDocument }> => {
    const { id } = docIdSchema.parse(request.params);
    const doc = getDocument(app.db, request.user!.id, id);
    if (!doc) throw new HttpError(404, 'document_not_found', 'Diese Unterlage gibt es nicht mehr.');
    return { document: freshDocument(app.db, request.user!.id, doc) };
  });

  app.delete('/documents/:id', { preHandler: app.requireAccess }, async (request, reply) => {
    const { id } = docIdSchema.parse(request.params);
    if (!deleteDocument(app.db, request.user!.id, id)) throw new HttpError(404, 'document_not_found', 'Diese Unterlage gibt es nicht mehr.');
    return reply.status(204).send();
  });

  /** A result: solved in the app, or the points of a sheet solved on paper. */
  app.post('/documents/:id/attempts', { preHandler: app.requireAccess, config: limit(120) }, async (request): Promise<{ document: TaskDocument }> => {
    const { id } = docIdSchema.parse(request.params);
    const userId = request.user!.id;
    const doc = getDocument(app.db, userId, id);
    if (!doc) throw new HttpError(404, 'document_not_found', 'Diese Unterlage gibt es nicht mehr.');
    if (doc.status !== 'ready') throw new HttpError(409, 'document_not_ready', 'Die Unterlage ist noch nicht fertig.');
    const attempt = toAttempt(doc, attemptSchema.parse(request.body));
    return { document: saveDocument(app.db, userId, { ...doc, attempts: withAttempt(doc.attempts, attempt), updatedAt: Date.now() }) };
  });

  app.delete('/documents/:id/attempts/:attemptId', { preHandler: app.requireAccess }, async (request): Promise<{ document: TaskDocument }> => {
    const { id, attemptId } = docIdSchema.extend({ attemptId: z.string().max(64) }).parse(request.params);
    const userId = request.user!.id;
    const doc = getDocument(app.db, userId, id);
    if (!doc) throw new HttpError(404, 'document_not_found', 'Diese Unterlage gibt es nicht mehr.');
    const attempts = doc.attempts.filter((a) => a.id !== attemptId);
    return { document: attempts.length === doc.attempts.length ? doc : saveDocument(app.db, userId, { ...doc, attempts, updatedAt: Date.now() }) };
  });

  /** Lernkarten from the learning goals – a draft to review, counted like a photo analysis. */
  app.post('/cards', { preHandler: app.requireAccess, config: limit(20), bodyLimit: 256 * 1024 }, async (request): Promise<LearnExtractResponse> => {
    const learn = opts.learn;
    if (!learn) throw new HttpError(503, 'learn_unavailable', 'Die KI ist auf diesem Server nicht eingerichtet.');
    const userId = request.user!.id;
    const body = cardsSchema.parse(request.body);
    assertAnalysisLeft(app.db, learn, userId);
    if (running.has(userId)) throw new HttpError(429, 'learn_running', 'Eine Auswertung läuft bereits.');

    running.add(userId);
    try {
      let draft: LearnDraft | null = null;
      for (let attempt = 0; attempt < 2 && !draft; attempt++) {
        try {
          const raw = await chat(
            learn,
            {
              messages: [
                { role: 'system', content: cardsPrompt(body.topic.level, body.count) },
                { role: 'user', content: goalsText(body) },
              ],
              response_format: { type: 'json_schema', json_schema: { name: 'lernstapel', strict: true, schema: CARD_SCHEMA } },
              reasoning_effort: 'none',
              temperature: 0.5,
              max_tokens: 8000,
            },
            'cards',
            request.log,
          );
          draft = toDraft(raw, true);
          // The topic names the stack when the model leaves title or subject out.
          const named = raw as { title?: unknown; subject?: unknown } | null;
          if (!text(named?.title)) draft.title = body.topic.title.slice(0, LIMITS.stackTitleMax);
          if (!text(named?.subject)) draft.subject = body.topic.subject;
        } catch (error) {
          if (!(error instanceof UpstreamError)) throw error;
          if (attempt === 1) throw new HttpError(502, 'learn_failed', 'Das hat leider nicht geklappt. Versuch es nochmals.');
        }
      }
      if (!draft || draft.cards.length === 0) throw new HttpError(422, 'learn_empty', 'Zu diesen Lernzielen habe ich keine Lernkarten gefunden.');
      try {
        const issues = await checkCards(learn, draft.cards, request.log);
        for (const [index, reason] of issues) draft.cards[index]!.uncertain = `Möglicherweise falsch – ${reason}`.slice(0, 200);
      } catch (error) {
        if (!(error instanceof UpstreamError)) throw error;
      }
      countLearnUsage(app.db, userId, currentMonth());
      return { draft, usage: learnUsage(app.db, learn, userId) };
    } finally {
      running.delete(userId);
    }
  });

  /**
   * Writes a test, task sheet or practice exam. Answers at once with the document «pending»; the AI
   * writes and checks it in the background (about a minute) – the app asks again until it is ready.
   */
  app.post('/documents', { preHandler: app.requireAccess, config: limit(30), bodyLimit: 256 * 1024 }, async (request): Promise<{ document: TaskDocument; usage: TaskUsage }> => {
    const learn = opts.learn;
    if (!learn) throw new HttpError(503, 'learn_unavailable', 'Die KI ist auf diesem Server nicht eingerichtet.');
    const userId = request.user!.id;
    const body = docRequestSchema.parse(request.body) as TaskDocRequest;
    const known = new Set(body.topic.goals.map((g) => g.id));
    const goalIds = body.goalIds.filter((id) => known.has(id));
    const chosen: TaskDocRequest = { ...body, goalIds: goalIds.length > 0 ? goalIds : body.topic.goals.map((g) => g.id) };
    const usage = taskUsage(userId);
    if (usage.remaining <= 0) {
      throw new HttpError(429, 'task_limit', `Du hast diesen Monat alle ${usage.limit} Unterlagen erstellt. Ab dem ${formatDay(usage.resetsOn)} geht es wieder.`);
    }
    if (writing.has(userId)) throw new HttpError(429, 'task_running', 'Phoni schreibt schon an einer Unterlage. Warte kurz, bis sie fertig ist.');

    const now = Date.now();
    const doc: TaskDocument = saveDocument(app.db, userId, {
      id: randomToken(16),
      topicId: chosen.topicId,
      kind: chosen.kind,
      status: 'pending',
      error: '',
      title: `${KIND_LABEL[chosen.kind]}: ${chosen.topic.title}`,
      intro: '',
      durationMin: chosen.durationMin,
      difficulty: chosen.difficulty,
      goalIds: chosen.goalIds,
      tasks: [],
      attempts: [],
      createdAt: now,
      updatedAt: now,
    });
    writing.add(userId);
    const log = request.log;
    void (async () => {
      try {
        const done = await writeDocument(learn, chosen, log);
        if (!getDocument(app.db, userId, doc.id)) return; // deleted meanwhile
        saveDocument(app.db, userId, { ...doc, ...done, status: 'ready', updatedAt: Date.now() });
        // Only finished documents count towards the limit.
        countTaskUsage(app.db, userId, currentMonth());
      } catch (error) {
        const message = error instanceof HttpError ? error.message : 'Das hat leider nicht geklappt. Versuch es nochmals.';
        if (!(error instanceof HttpError) && !(error instanceof UpstreamError)) log.error({ err: error }, 'tasks: document failed');
        if (getDocument(app.db, userId, doc.id)) saveDocument(app.db, userId, { ...doc, status: 'failed', error: message, updatedAt: Date.now() });
      } finally {
        writing.delete(userId);
      }
    })();
    return { document: doc, usage };
  });
};

/** The AI writes the tasks, then checks them once more; one retry when the answer is broken. */
async function writeDocument(
  config: LearnConfig,
  request: TaskDocRequest,
  log: FastifyBaseLogger,
): Promise<Pick<TaskDocument, 'title' | 'intro' | 'tasks'>> {
  const goals = request.topic.goals;
  const offer = figureOffer(request);
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const raw = (await chat(
        config,
        {
          messages: [
            { role: 'system', content: documentPrompt(request, offer) },
            { role: 'user', content: 'Erstelle die Unterlage mit Musterlösungen.' },
          ],
          response_format: { type: 'json_schema', json_schema: { name: 'unterlage', strict: true, schema: docSchema(offer) } },
          reasoning_effort: 'none',
          temperature: 0.4,
          max_tokens: 14000,
        },
        'document',
        log,
      )) as Record<string, unknown>;
      let tasks = toTasks(raw, goals, request.kind, offer);
      if (tasks.length < 3) throw new UpstreamError('too few tasks');
      try {
        tasks = await checkTasks(config, tasks, log);
      } catch (error) {
        if (!(error instanceof UpstreamError)) throw error;
        // Without the check the tasks stay as they are – the document says the solutions are from an AI.
      }
      return {
        title: text(raw.title, 120) || `${KIND_LABEL[request.kind]}: ${request.topic.title}`,
        // «Bearbeite die 8 Aufgaben» – if some were dropped, the number would be wrong.
        intro: text(raw.intro, 400).replace(/\b\d+(?=\s+(?:Aufgaben|Fragen)\b)/g, String(tasks.length)),
        tasks,
      };
    } catch (error) {
      if (!(error instanceof UpstreamError) || attempt === 1) throw error;
    }
  }
  throw new UpstreamError('unreachable');
}
