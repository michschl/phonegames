/*
 * Server for the browser tests: the real app (built client from dist/client) with an
 * in-memory database, no rate limits and stand-ins for the AI service and Stripe, so the
 * tests never call Infomaniak or Stripe and always get the same cards and payments.
 *
 *   npm run build && node e2e/server.ts      (Playwright starts it itself, see playwright.config.ts)
 */
import http from 'node:http';
import path from 'node:path';
import { buildApp } from '../server/src/app.ts';
import { PRICE_PER_YEAR, TRIAL_DAYS } from '../server/src/billing.ts';
import { openDatabase } from '../server/src/db.ts';
import { FAKE_STRIPE_KEY, startFakeStripe } from '../server/test/fakeStripe.ts';

const PORT = Number(process.env.E2E_PORT ?? 3100);
const AI_PORT = PORT + 1;

const card = (prompt: string, answer: string, distractors: string[], kind = 'translation') => ({
  kind,
  prompt,
  answer,
  accepted: [],
  distractors,
  uncertain: '',
});

/** What the AI «reads» from any photo. */
const EXACT = {
  title: 'Unité 5 – Vocabulaire',
  subject: 'Französisch',
  languages: ['fr', 'de'],
  cards: [
    card('le chien', 'der Hund', ['die Katze', 'das Haus', 'der Vogel']),
    card('la maison', 'das Haus', ['der Garten', 'die Schule', 'das Auto']),
    card('l’école', 'die Schule', ['das Haus', 'der Hund', 'die Stadt']),
    { ...card('toujours', 'immer', ['nie', 'oft', 'heute']), uncertain: 'Schrift unklar' },
  ],
  suggested_modes: ['kasten', 'duell'],
  removed_personal_data: true,
};

/** What the AI «invents» on the same topic. */
const CREATIVE = {
  ...EXACT,
  title: 'Unité 5 – Übung',
  cards: [
    card('le chat', 'die Katze', ['der Hund', 'die Maus', 'das Pferd']),
    card('le jardin', 'der Hund', ['der Garten', 'die Wiese', 'das Feld']),
    card('la ville', 'die Stadt', ['das Dorf', 'die Strasse', 'das Land']),
  ],
  removed_personal_data: false,
};

/** Learning goals of a topic of «Aufgaben». */
const TOPIC = {
  title: 'Die Römer',
  subject: 'Geschichte',
  goals: [
    { text: 'Du kannst die Gründungssage Roms erzählen.', content: 'Romulus und Remus, 753 v. Chr., die Wölfin.', uncertain: '' },
    { text: 'Du kannst erklären, wie die Römische Republik regiert wurde.', content: 'Senat, zwei Konsuln, Volksversammlung.', uncertain: '' },
    { text: 'Du kannst Spuren der Römer in der Schweiz nennen.', content: 'Augusta Raurica, Aventicum, Vindonissa.', uncertain: 'Foto unscharf' },
  ],
  removed_personal_data: false,
};

/** A document of «Aufgaben»: a short test on the Romans. */
const DOC = {
  title: 'Wissenstest: Die Römer',
  intro: 'Du hast 15 Minuten Zeit. Keine Hilfsmittel.',
  tasks: [
    { type: 'choice', goal: 1, prompt: 'Wer gründete der Sage nach Rom?', options: ['Romulus', 'Caesar', 'Nero', 'Augustus'], answer: 'Romulus', accepted: [], solution: 'Romulus, nach der Sage 753 v. Chr.', points: 1, lines: 0 },
    { type: 'truefalse', goal: 2, prompt: 'Die Republik wurde von zwei Konsuln geführt.', options: [], answer: 'richtig', accepted: [], solution: 'Zwei Konsuln, jedes Jahr neu gewählt.', points: 1, lines: 0 },
    { type: 'short', goal: 3, prompt: 'Wie hiess die römische Stadt bei Augst?', options: [], answer: 'Augusta Raurica', accepted: ['Augusta Rauracorum'], solution: 'Augusta Raurica.', points: 1, lines: 1 },
    { type: 'open', goal: 2, prompt: 'Erkläre, wer in der Republik die Gesetze beschloss.', options: [], answer: 'Die Volksversammlung', accepted: [], solution: 'Die Volksversammlung beschliesst, der Senat berät.', points: 2, lines: 4 },
  ],
};

const NO_FIGURE = { kind: 'none', name: '', marks: [], title: '', unit: '', labels: [], values: [], range: [], rows: [] };

/**
 * A document with pictures: the AI is offered diagrams and graphics that fit the topic and only says
 * which one a task shows – the app draws them.
 */
const DOC_PICTURES = {
  title: 'Wissenstest: Der menschliche Körper',
  intro: 'Du hast 15 Minuten Zeit. Schau die Bilder genau an.',
  tasks: [
    { type: 'label', goal: 1, prompt: 'Beschrifte die Teile 1 bis 4.', options: [], answer: '', accepted: [], solution: '', points: 4, lines: 4, figure: { ...NO_FIGURE, kind: 'diagram', name: 'gelenk', marks: ['sehne', 'muskel', 'gelenkknorpel', 'band'] } },
    { type: 'short', goal: 1, prompt: 'Wie heisst das Teil mit der Nummer 1?', options: [], answer: 'Gelenkkapsel', accepted: [], solution: 'Die Gelenkkapsel umschliesst das Gelenk.', points: 1, lines: 1, figure: { ...NO_FIGURE, kind: 'diagram', name: 'gelenk', marks: ['gelenkkapsel'] } },
    { type: 'short', goal: 2, prompt: 'Wie hoch ist der Puls beim Rennen?', options: [], answer: '160', accepted: ['160 Schläge'], solution: 'Die Säule «Rennen» reicht bis 160.', points: 1, lines: 1, figure: { ...NO_FIGURE, kind: 'bar', title: 'Puls in einer Minute', unit: 'Schläge', labels: ['Ruhe', 'Gehen', 'Rennen'], values: [70, 100, 160] } },
    { type: 'truefalse', goal: 1, prompt: 'Sehnen verbinden Muskeln mit Knochen.', options: [], answer: 'richtig', accepted: [], solution: 'Sehnen übertragen die Kraft des Muskels auf den Knochen.', points: 1, lines: 0, figure: NO_FIGURE },
    // A graphic the AI fills itself – possible for every topic.
    { type: 'label', goal: 2, prompt: 'Schreibe die fehlenden Wörter hin.', options: [], answer: '', accepted: [], solution: 'Das Herz pumpt das Blut durch die Arterien in den Körper; durch die Venen fliesst es zurück.', points: 2, lines: 2, figure: { ...NO_FIGURE, kind: 'cycle', title: 'Der Weg des Blutes', labels: ['Herz', 'Arterien', 'Körper', 'Venen'], marks: ['Arterien', 'Venen'] } },
  ],
};

/** A document on arithmetic and geometry: a number wall the app works out, a shape and an angle. */
const DOC_MATH = {
  title: 'Wissenstest: Rechnen und Geometrie',
  intro: 'Du hast 15 Minuten Zeit.',
  tasks: [
    { type: 'label', goal: 1, prompt: 'Löse die Zahlenmauer.', options: [], answer: '', accepted: [], solution: '', points: 3, lines: 3, figure: { ...NO_FIGURE, kind: 'wall', values: [3, 5, 7], labels: ['?', '?', '?', 'x', 'x', 'x'] } },
    { type: 'short', goal: 2, prompt: 'Wie gross ist der Flächeninhalt des Parallelogramms in cm²?', options: [], answer: '28', accepted: ['28 cm²'], solution: 'Grundseite mal Höhe: 7 · 4 = 28.', points: 1, lines: 1, figure: { ...NO_FIGURE, kind: 'shape', name: 'parallelogram', values: [7, 4], labels: ['7 cm', '4 cm'] } },
    { type: 'short', goal: 2, prompt: 'Wie gross ist der Winkel α?', options: [], answer: '55°', accepted: ['55', '55 Grad'], solution: 'Nebenwinkel ergänzen sich zu 180°: 180° − 125° = 55°.', points: 1, lines: 1, figure: { ...NO_FIGURE, kind: 'angle', name: 'adjacent', values: [125], labels: ['125°', 'α'] } },
    { type: 'truefalse', goal: 2, prompt: 'Ein Quadrat hat vier gleich lange Seiten.', options: [], answer: 'richtig', accepted: [], solution: 'Alle vier Seiten sind gleich lang.', points: 1, lines: 0, figure: NO_FIGURE },
  ],
};

/** Lernkarten from the learning goals of a topic. */
const TOPIC_CARDS = {
  title: 'Die Römer',
  subject: 'Geschichte',
  languages: [],
  cards: [
    { kind: 'qa', prompt: 'Wer gründete der Sage nach Rom?', answer: 'Romulus', accepted: [], distractors: ['Remus', 'Caesar', 'Nero'], uncertain: '' },
    { kind: 'number', prompt: 'In welchem Jahr wurde Rom der Sage nach gegründet?', answer: '753 v. Chr.', accepted: [], distractors: [], uncertain: '' },
    { kind: 'cloze', prompt: 'Die Republik wurde von zwei ___ geführt.', answer: 'Konsuln', accepted: [], distractors: ['Kaisern', 'Königen'], uncertain: '' },
  ],
  suggested_modes: ['kasten', 'blitz'],
  removed_personal_data: false,
};

/** The check of a document doubts one task. */
const DOC_CHECK = { checks: [{ index: 2, correct: false, reason: 'Schreibweise prüfen.', answer: '', solution: '' }] };

/** The second look at invented cards finds the wrong one. */
const CHECK = { checks: [{ index: 1, correct: false, reason: '«le jardin» heisst «der Garten».' }] };

const ai = http.createServer((req, res) => {
  let body = '';
  req.on('data', (chunk) => (body += chunk));
  req.on('end', () => {
    const system = String(JSON.parse(body || '{}')?.messages?.[0]?.content ?? '');
    // The check of a document is also written by a «kritische Lehrperson» – so it comes first.
    const answer = system.includes('prüfst Prüfungsaufgaben')
      ? DOC_CHECK
      : system.includes('Unterlagen zur Prüfungsvorbereitung')
        ? // Every topic is offered graphics; the body topic also gets the diagram of the joint.
          system.includes('«Aufbau eines Gelenks»')
          ? DOC_PICTURES
          : system.includes('"wall" Zahlenmauer')
            ? DOC_MATH
            : DOC
        : system.includes('LERNKARTEN ZU LERNZIELEN')
          ? TOPIC_CARDS
          : system.includes('Lernziele der Prüfung')
          ? TOPIC
          : system.includes('kritische Lehrperson')
            ? CHECK
            : system.includes('NEUE AUFGABEN')
              ? CREATIVE
              : EXACT;
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(
      JSON.stringify({
        choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: JSON.stringify(answer) } }],
        usage: { prompt_tokens: 2000, completion_tokens: 500 },
      }),
    );
  });
});
await new Promise<void>((resolve) => ai.listen(AI_PORT, '127.0.0.1', resolve));
const stripe = await startFakeStripe(PORT + 2);

const app = await buildApp({
  db: openDatabase(':memory:'),
  rateLimit: false,
  cookieSecure: false,
  serveClient: true,
  clientDir: path.resolve('dist/client'),
  version: 'e2e',
  inviteCodes: ['PARTY-2026'],
  // Passkeys are bound to a domain, not an IP address: the test of the settings lock opens the app on «localhost».
  webauthn: { rpID: 'localhost', rpName: 'Phonegames', origins: [`http://localhost:${PORT}`] },
  learn: {
    url: `http://127.0.0.1:${AI_PORT}`,
    productId: '1',
    token: 'e2e',
    model: 'fake',
    monthlyLimit: 20,
    globalMonthlyLimit: 1000,
  },
  billing: { secretKey: FAKE_STRIPE_KEY, apiUrl: stripe.url, pricePerYear: PRICE_PER_YEAR, trialDays: TRIAL_DAYS },
});
await app.listen({ port: PORT, host: '127.0.0.1' });

const stop = async () => {
  await app.close();
  ai.close();
  await stripe.close();
  process.exit(0);
};
process.on('SIGTERM', () => void stop());
process.on('SIGINT', () => void stop());
