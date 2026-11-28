import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { buildApp } from '../src/app.ts';
import { openDatabase } from '../src/db.ts';
import type { LearnConfig } from '../src/routes/learn.ts';
import { applyChecks, documentPrompt, documentSize, figureOffer, levelHint, toAttempt, toTasks, toTopicDraft, withAttempt } from '../src/routes/tasks.ts';
import type { DocAttempt, DocTask, LearnExtractResponse, LearnTopic, SyncResponse, TaskDocRequest, TaskDocument, TaskUsage, TopicDraftResponse } from '../../shared/types.ts';
import { fakeAi } from './fakeAi.ts';

const HEADERS = { 'x-requested-with': 'phonegames' };
const JPEG = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1]).toString('base64')}`;

export const TOPIC_ANSWER = {
  title: 'Die Römer',
  subject: 'Geschichte',
  goals: [
    { text: 'Du kannst die Gründungssage Roms erzählen.', content: 'Romulus und Remus, 753 v. Chr., Wölfin.', uncertain: '' },
    { text: 'Du kannst erklären, wie die Republik regiert wurde.', content: 'Senat, zwei Konsuln, Volksversammlung.', uncertain: '' },
    { text: 'Du kannst erklären, wie die Republik regiert wurde.', content: 'doppelt', uncertain: '' },
    { text: '   ', content: 'leer', uncertain: '' },
    { text: 'Du kannst Spuren der Römer in der Schweiz nennen.', content: 'Augusta Raurica, Aventicum.', uncertain: 'Foto unscharf' },
  ],
  removed_personal_data: true,
};

const DOC_ANSWER = {
  title: 'Wissenstest: Die Römer',
  intro: 'Du hast 15 Minuten Zeit. Keine Hilfsmittel.',
  tasks: [
    { type: 'choice', goal: 1, prompt: 'Wer gründete der Sage nach Rom?', options: ['Romulus', 'Caesar', 'Nero', 'Augustus'], answer: 'Romulus', accepted: [], solution: 'Romulus, nach der Sage 753 v. Chr.', points: 3, lines: 0 },
    { type: 'truefalse', goal: 2, prompt: 'Die Republik wurde von zwei Konsuln geführt.', options: [], answer: 'Richtig', accepted: [], solution: 'Zwei Konsuln, jährlich gewählt.', points: 1, lines: 0 },
    { type: 'short', goal: 3, prompt: 'Wie hiess die römische Stadt bei Augst?', options: [], answer: 'Augusta Raurica', accepted: ['Augusta Rauracorum'], solution: 'Augusta Raurica.', points: 1, lines: 1 },
    { type: 'open', goal: 2, prompt: 'Erkläre, wer in der Republik die Gesetze beschloss.', options: [], answer: 'Die Volksversammlung', accepted: [], solution: 'Volksversammlung (1 P.), Senat berät (1 P.).', points: 2, lines: 4 },
    { type: 'choice', goal: 1, prompt: 'Wann wurde Rom gegründet?', options: ['753 v. Chr.', '44 v. Chr.'], answer: '1291', accepted: [], solution: '753 v. Chr.', points: 1, lines: 0 },
    { type: 'truefalse', goal: 9, prompt: 'Rom liegt am Rhein.', options: [], answer: 'vielleicht', accepted: [], solution: '', points: 1, lines: 0 },
  ],
};

const NO_FIGURE = { kind: 'none', name: '', marks: [], title: '', unit: '', labels: [], values: [], range: [], rows: [] };
const pictureTask = (patch: Record<string, unknown>, figure: Record<string, unknown> = {}) => ({
  type: 'short',
  goal: 1,
  prompt: '',
  options: [],
  answer: '',
  accepted: [],
  solution: '',
  points: 1,
  lines: 1,
  ...patch,
  figure: { ...NO_FIGURE, ...figure },
});

/** What the AI answers when pictures are on offer: it only names the picture and the parts. */
const PICTURE_ANSWER = {
  title: 'Wissenstest: Der menschliche Körper',
  intro: 'Du hast 15 Minuten Zeit.',
  tasks: [
    pictureTask({ type: 'label', prompt: 'Beschrifte die Teile 1 bis 4.', points: 1 }, { kind: 'diagram', name: 'gelenk', marks: ['sehne', 'Muskel', 'gelenkknorpel', 'erfunden', 'band'] }),
    pictureTask({ prompt: 'Wie heisst das Teil mit der Nummer 1?', answer: 'Sehne', solution: 'Die Sehne verbindet Muskel und Knochen.' }, { kind: 'diagram', name: 'gelenk', marks: ['sehne'] }),
    pictureTask({ type: 'label', prompt: 'Beschrifte Sehne und Muskel.' }, { kind: 'diagram', name: 'arm', marks: ['sehne', 'beuger'] }),
    pictureTask({ prompt: 'Wie viele Kinder kommen mit dem Velo?', answer: '7', solution: 'Die Säule «Velo» reicht bis 7.' }, { kind: 'bar', title: 'Schulweg', unit: 'Kinder', labels: ['zu Fuss', 'Velo', 'Bus'], values: [12, 7, 4] }),
    pictureTask({ type: 'truefalse', prompt: 'Die Sehne verbindet Muskel und Knochen.', answer: 'richtig' }),
    // Not drawable: an unknown diagram, a diagram that was not offered, a chart without values, a label task without a diagram.
    pictureTask({ prompt: 'Was zeigt die Nummer 1?', answer: 'Blatt' }, { kind: 'diagram', name: 'blume', marks: ['blatt'] }),
    pictureTask({ prompt: 'Wie heisst Nummer 1?', answer: 'Pupille' }, { kind: 'diagram', name: 'auge', marks: ['pupille'] }),
    pictureTask({ prompt: 'Lies den grössten Wert ab.', answer: '3' }, { kind: 'bar', title: 'Leer', labels: ['a'], values: [3] }),
    pictureTask({ type: 'label', prompt: 'Beschrifte.' }),
    pictureTask({ prompt: 'Wie spät ist es?', answer: '3 Uhr' }, { kind: 'clock', values: [3, 0] }),
    // Not solvable: it talks about pictures it does not have, or names the part with another number.
    pictureTask({ type: 'open', prompt: 'Vergleiche die beiden Bruchbilder. Welcher Bruch ist grösser?', answer: '3/4' }),
    pictureTask({ prompt: 'Wie heisst das Teil mit der Nummer 2?', answer: 'die Sehne' }, { kind: 'diagram', name: 'gelenk', marks: ['sehne', 'muskel'] }),
    // Graphics the AI fills itself: a process with two hidden steps, a table to read from.
    pictureTask(
      { type: 'label', prompt: 'Ergänze: Bronchien und Luftröhre fehlen.', solution: 'Die Luft strömt durch die Luftröhre in die Bronchien.', points: 1 },
      { kind: 'chain', title: 'Der Weg der Atemluft', labels: ['Nase', 'Rachen', 'Luftröhre', 'Bronchien', 'Lungenbläschen'], marks: ['Bronchien', 'Luftröhre'] },
    ),
    pictureTask({ prompt: 'Was verbindet Muskel und Knochen?', answer: 'Sehne' }, { kind: 'table', labels: ['Teil', 'Aufgabe'], rows: ['Band | verbindet Knochen', 'Sehne | verbindet Muskel und Knochen'], marks: [] }),
    pictureTask({ type: 'label', prompt: 'Ergänze.' }, { kind: 'cycle', labels: ['Ei', 'Raupe'], marks: ['Ei'] }),
  ],
};

const CARDS_ANSWER = {
  title: '',
  subject: '',
  languages: [],
  cards: [
    { kind: 'qa', prompt: 'Wer gründete der Sage nach Rom?', answer: 'Romulus', accepted: [], distractors: ['Remus', 'Caesar', 'Nero'], uncertain: '' },
    { kind: 'number', prompt: 'In welchem Jahr wurde Rom der Sage nach gegründet?', answer: '753 v. Chr.', accepted: [], distractors: [], uncertain: '' },
    { kind: 'cloze', prompt: 'Die Republik wurde von zwei ___ geführt.', answer: 'Konsuln', accepted: [], distractors: ['Kaisern'], uncertain: '' },
  ],
  suggested_modes: ['kasten', 'blitz'],
  removed_personal_data: false,
};

const CARD_CHECK = { checks: [{ index: 1, correct: false, reason: 'Jahreszahl prüfen.' }] };

const DOC_CHECK = { checks: [{ index: 3, correct: false, reason: 'Nicht ganz.', answer: 'Die Volksversammlung', solution: 'Die Volksversammlung beschliesst Gesetze; der Senat berät.' }] };

let app: FastifyInstance;
let ai: ReturnType<typeof fakeAi>;
let cookie: string;

function cookieFrom(res: LightMyRequestResponse): string {
  const c = res.cookies.find((x) => x.name === 'phonegames_session')!;
  return `phonegames_session=${c.value}`;
}

const post = (url: string, payload: object) => app.inject({ method: 'POST', url, headers: { ...HEADERS, cookie }, payload });

beforeEach(async () => {
  ai = fakeAi((call) =>
    call.system.includes('prüfst Prüfungsaufgaben')
      ? DOC_CHECK
      : call.system.includes('Unterlagen zur Prüfungsvorbereitung')
        ? call.system.includes('Bilder und Grafiken')
          ? PICTURE_ANSWER
          : DOC_ANSWER
        : call.system.includes('LERNKARTEN ZU LERNZIELEN')
          ? CARDS_ANSWER
          : call.system.includes('prüfst Lernkarten')
            ? CARD_CHECK
            : TOPIC_ANSWER,
  );
  const url = await ai.start();
  const learn: LearnConfig = { url, productId: '112859', token: 'test-token', model: 'Qwen', monthlyLimit: 3, globalMonthlyLimit: 100 };
  app = await buildApp({ db: openDatabase(':memory:'), rateLimit: false, learn });
  const res = await app.inject({
    method: 'POST',
    url: '/api/auth/register',
    headers: HEADERS,
    payload: { name: 'Lea', email: 'lea@example.ch', password: 'geheim123' },
  });
  cookie = cookieFrom(res);
});

afterEach(async () => {
  await app.close();
  await ai.stop();
});

describe('topics of «Aufgaben»', () => {
  it('writes learning goals from keywords, for the school level (Lehrplan 21)', async () => {
    const res = await post('/api/tasks/topic', { text: 'Römer: Gründung, Republik, Römer in der Schweiz', level: '5. Klasse', subject: '' });
    expect(res.statusCode).toBe(200);
    const { draft, usage } = res.json() as TopicDraftResponse;
    expect(draft).toMatchObject({ title: 'Die Römer', subject: 'Geschichte', level: '5. Klasse', removedPersonalData: true });
    // Doubles and empty goals are dropped, doubts kept for the review.
    expect(draft.goals.map((g) => g.text)).toEqual([
      'Du kannst die Gründungssage Roms erzählen.',
      'Du kannst erklären, wie die Republik regiert wurde.',
      'Du kannst Spuren der Römer in der Schweiz nennen.',
    ]);
    expect(draft.goals[2]!.uncertain).toBe('Foto unscharf');
    expect(usage).toMatchObject({ used: 1, remaining: 2 });

    const call = ai.calls[0]!;
    expect(call.system).toContain('Lehrplan 21 Zyklus 2');
    expect(call.system).toContain('gesichertes Schulwissen');
    expect(call.body.messages[1].content[0].text).toContain('Römer: Gründung');
  });

  it('reads photos too, and needs photos or keywords', async () => {
    const res = await post('/api/tasks/topic', { images: [JPEG], text: '', level: '2. Sek', subject: 'Geschichte' });
    expect(res.statusCode).toBe(200);
    expect(ai.calls[0]!.system).toContain('Zyklus 3');
    expect(ai.calls[0]!.system).toContain('Auf den Fotos stehen Lernziele');
    expect(ai.calls[0]!.body.messages[1].content[1]).toEqual({ type: 'image_url', image_url: { url: JPEG } });

    expect((await post('/api/tasks/topic', { text: 'x', level: '5. Klasse' })).statusCode).toBe(400);
    expect((await post('/api/tasks/topic', { images: ['data:image/jpeg;base64,AAAA'], text: '', level: '5. Klasse' })).statusCode).toBe(400);
  });

  it('does not count an answer without goals', async () => {
    ai.replies.push({ content: JSON.stringify({ ...TOPIC_ANSWER, goals: [] }) });
    const res = await post('/api/tasks/topic', { text: 'Nichts Bestimmtes', level: '5. Klasse' });
    expect(res.statusCode).toBe(422);
    const usage = await app.inject({ method: 'GET', url: '/api/learn/usage', headers: { cookie } });
    expect(usage.json().used).toBe(0);
  });

  it('synchronises topics like the stacks; a deleted one keeps no goals', async () => {
    const topic: LearnTopic = {
      id: 'topic-0001',
      title: 'Die Römer',
      subject: 'Geschichte',
      level: '5. Klasse',
      goals: [{ id: 'goal-0001', text: 'Du kannst …', content: 'Stoff' }],
      notes: 'Römer',
      examDate: '2026-12-03',
      source: 'text',
      createdAt: Date.now() - 1000,
      updatedAt: Date.now() - 1000,
      deleted: false,
    };
    const sync = async (topics: LearnTopic[]) => (await post('/api/sync', { library: [], groups: [], topics })).json() as SyncResponse;
    expect((await sync([topic])).topics).toEqual([topic]);
    // Older apps send no topics: nothing is lost.
    expect((await post('/api/sync', { library: [], groups: [] })).json().topics).toHaveLength(1);
    const gone = (await sync([{ ...topic, deleted: true, updatedAt: Date.now() }])).topics![0]!;
    expect(gone).toMatchObject({ deleted: true, goals: [], notes: '' });
  });
});

describe('topic helpers', () => {
  it('knows the cycle of each level', () => {
    expect(levelHint('1. Klasse')).toContain('Zyklus 1');
    expect(levelHint('6. Klasse')).toContain('Zyklus 2');
    expect(levelHint('3. Sek')).toContain('Zyklus 3');
    expect(levelHint('Gymnasium')).toContain('Maturitätsschule');
  });

  it('cleans what the model answered', () => {
    expect(toTopicDraft(null, '5. Klasse', 'NMG')).toEqual({ title: 'Neues Thema', subject: 'NMG', level: '5. Klasse', goals: [], removedPersonalData: false });
  });
});

const TOPIC_FOR_DOC: TaskDocRequest['topic'] = {
  title: 'Die Römer',
  subject: 'Geschichte',
  level: '5. Klasse',
  goals: [
    { id: 'goal-0001', text: 'Du kannst die Gründungssage erzählen.', content: 'Romulus und Remus.' },
    { id: 'goal-0002', text: 'Du kannst die Republik erklären.', content: 'Senat, Konsuln.' },
    { id: 'goal-0003', text: 'Du kannst Spuren in der Schweiz nennen.', content: 'Augusta Raurica.' },
  ],
};

const BODY_TOPIC: TaskDocRequest['topic'] = {
  title: 'Der menschliche Körper',
  subject: 'NMG',
  level: '5. Klasse',
  goals: [
    { id: 'goal-0001', text: 'Du kannst die Teile eines Gelenks benennen.', content: 'Gelenkkopf, Gelenkpfanne, Knorpel, Kapsel, Bänder, Sehnen.' },
    { id: 'goal-0002', text: 'Du kannst ein Säulendiagramm lesen.', content: 'Werte ablesen und vergleichen.' },
  ],
};

const docRequest = (patch: Partial<TaskDocRequest> = {}): TaskDocRequest => ({
  topicId: 'topic-0001',
  topic: TOPIC_FOR_DOC,
  kind: 'quiz',
  durationMin: 15,
  difficulty: 'mixed',
  goalIds: [],
  ...patch,
});

async function waitForDocument(id: string): Promise<TaskDocument> {
  for (let i = 0; i < 100; i++) {
    const doc = (await app.inject({ method: 'GET', url: `/api/tasks/documents/${id}`, headers: { cookie } })).json().document as TaskDocument;
    if (doc.status !== 'pending') return doc;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error('still pending');
}

describe('documents of «Aufgaben»', () => {
  it('writes a test in the background, checks it, and counts it once it is ready', async () => {
    const res = await post('/api/tasks/documents', docRequest());
    expect(res.statusCode).toBe(200);
    const pending = res.json().document as TaskDocument;
    expect(pending).toMatchObject({ status: 'pending', kind: 'quiz', title: 'Wissenstest: Die Römer', goalIds: ['goal-0001', 'goal-0002', 'goal-0003'] });

    const doc = await waitForDocument(pending.id);
    expect(doc.status).toBe('ready');
    expect(doc.intro).toBe('Du hast 15 Minuten Zeit. Keine Hilfsmittel.');
    expect(doc.tasks.map((t) => t.type)).toEqual(['choice', 'truefalse', 'short', 'open', 'short']);
    // The check corrected the open task.
    expect(doc.tasks[3]!.solution).toBe('Die Volksversammlung beschliesst Gesetze; der Senat berät.');
    const prompt = ai.calls.find((c) => c.system.includes('Unterlagen zur Prüfungsvorbereitung'))!.system;
    expect(prompt).toContain('WISSENSTEST mit genau 10 kurzen Fragen');
    expect(prompt).toContain('3: Du kannst Spuren in der Schweiz nennen. – Kernstoff: Augusta Raurica.');
    expect(prompt).toContain('Lehrplan 21 Zyklus 2');

    const usage = (await app.inject({ method: 'GET', url: '/api/tasks/usage', headers: { cookie } })).json() as TaskUsage;
    expect(usage).toMatchObject({ used: 1, limit: 20, remaining: 19 });
    const list = await app.inject({ method: 'GET', url: '/api/tasks/documents?topicId=topic-0001', headers: { cookie } });
    expect(list.json().documents.map((d: TaskDocument) => d.id)).toEqual([doc.id]);

    expect((await app.inject({ method: 'DELETE', url: `/api/tasks/documents/${doc.id}`, headers: { ...HEADERS, cookie } })).statusCode).toBe(204);
    expect((await app.inject({ method: 'GET', url: `/api/tasks/documents/${doc.id}`, headers: { cookie } })).statusCode).toBe(404);
  });

  it('uses only the chosen goals, and writes one document at a time', async () => {
    const first = await post('/api/tasks/documents', docRequest({ kind: 'exam', durationMin: 45, goalIds: ['goal-0002', 'unknown'] }));
    expect(first.json().document.goalIds).toEqual(['goal-0002']);
    const second = await post('/api/tasks/documents', docRequest());
    expect(second.statusCode).toBe(429);
    expect(second.json().error).toBe('task_running');
    const doc = await waitForDocument(first.json().document.id);
    expect(doc.status).toBe('ready');
    const prompt = ai.calls.find((c) => c.system.includes('Unterlagen zur Prüfungsvorbereitung'))!.system;
    expect(prompt).toContain('PROBEPRÜFUNG');
    expect(prompt).toContain('2: Du kannst die Republik erklären.');
    expect(prompt).not.toContain('1: Du kannst die Gründungssage');
  });

  it('says when it did not work, without counting', async () => {
    ai.replies.push({ status: 500 }, { status: 500 });
    const res = await post('/api/tasks/documents', docRequest());
    const doc = await waitForDocument(res.json().document.id);
    expect(doc).toMatchObject({ status: 'failed', error: 'Das hat leider nicht geklappt. Versuch es nochmals.' });
    expect((await app.inject({ method: 'GET', url: '/api/tasks/usage', headers: { cookie } })).json().used).toBe(0);
  });

  it('stops at the monthly limit', async () => {
    app.db.prepare("INSERT INTO task_usage (user_id, month, count) SELECT id, ?, 20 FROM users").run(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich', year: 'numeric', month: '2-digit' }).format(new Date()).slice(0, 7));
    const res = await post('/api/tasks/documents', docRequest());
    expect(res.statusCode).toBe(429);
    expect(res.json().error).toBe('task_limit');
  });

  it('offers fitting pictures to the AI, draws only what it can, and labels from the library', async () => {
    const res = await post('/api/tasks/documents', docRequest({ topic: BODY_TOPIC, figures: true }));
    const doc = await waitForDocument(res.json().document.id);
    expect(doc.status).toBe('ready');
    const call = ai.calls.find((c) => c.system.includes('Unterlagen zur Prüfungsvorbereitung'))!;
    expect(call.system).toContain('gelenk – «Aufbau eines Gelenks»');
    expect(call.system).toContain('sehne = Sehne');
    expect(call.system).toContain('"bar" Säulendiagramm');
    expect(call.system).not.toContain('"clock"');
    const schema = call.body.response_format.json_schema.schema.properties.tasks.items;
    expect(schema.required).toContain('figure');
    expect(schema.properties.type.enum).toContain('label');
    expect(schema.properties.figure.properties.kind.enum).toEqual(['none', 'diagram', 'timeline', 'chain', 'cycle', 'tree', 'table', 'bar', 'line', 'pie']);
    expect(schema.properties.figure.required).toContain('rows');
    // Timeline, process, cycle, overview and table are explained for every topic.
    expect(call.system).toContain('"timeline" Zeitstrahl');
    expect(call.system).toContain('type "label" (Ergänzen)');

    expect(doc.tasks.map((t) => [t.type, t.figure?.kind ?? null])).toEqual([
      ['label', 'diagram'],
      ['short', 'diagram'],
      ['label', 'diagram'],
      ['short', 'bar'],
      ['truefalse', null],
      ['label', 'chain'],
      ['short', 'table'],
    ]);
    // The second look gets what the picture shows.
    const check = ai.calls.find((c) => c.system.includes('prüfst Prüfungsaufgaben'))!;
    expect(JSON.stringify(check.body.messages)).toContain('Nummer 1 = Sehne');
  });

  it('keeps pictures away from app versions that cannot show them', async () => {
    const res = await post('/api/tasks/documents', docRequest({ topic: BODY_TOPIC }));
    const doc = await waitForDocument(res.json().document.id);
    const call = ai.calls.find((c) => c.system.includes('Unterlagen zur Prüfungsvorbereitung'))!;
    expect(call.system).not.toContain('Bilder und Grafiken');
    expect(call.system).toContain('Keine Bilder oder Skizzen voraussetzen.');
    expect(call.body.response_format.json_schema.schema.properties.tasks.items.properties.figure).toBeUndefined();
    expect(doc.tasks.every((t) => !t.figure)).toBe(true);
  });

  it('needs a topic with goals', async () => {
    expect((await post('/api/tasks/documents', docRequest({ topic: { ...TOPIC_FOR_DOC, goals: [] } }))).statusCode).toBe(400);
  });
});

describe('results and Lernkarten of «Aufgaben»', () => {
  it('keeps the results of a document: in the app or entered after paper, points within the task', async () => {
    const doc = await waitForDocument((await post('/api/tasks/documents', docRequest())).json().document.id);
    const [t1, , , t4] = doc.tasks;
    const res = await post(`/api/tasks/documents/${doc.id}/attempts`, {
      id: 'attempt-01',
      at: Date.now(),
      mode: 'paper',
      learner: 'Lea',
      scores: { [t1!.id]: 1, [t4!.id]: 7.3, unknown: 3 },
    });
    expect(res.statusCode).toBe(200);
    const saved = res.json().document as TaskDocument;
    expect(saved.attempts).toHaveLength(1);
    // More than the task gives is cut to its points; unknown tasks are dropped.
    expect(saved.attempts[0]).toMatchObject({ mode: 'paper', learner: 'Lea', scores: { [t1!.id]: 1, [t4!.id]: 2 } });

    const again = await post(`/api/tasks/documents/${doc.id}/attempts`, { id: 'attempt-02', at: Date.now(), mode: 'app', scores: { [t1!.id]: 0 } });
    expect(again.json().document.attempts.map((a: DocAttempt) => a.id)).toEqual(['attempt-01', 'attempt-02']);
    const removed = await app.inject({ method: 'DELETE', url: `/api/tasks/documents/${doc.id}/attempts/attempt-01`, headers: { ...HEADERS, cookie } });
    expect(removed.json().document.attempts.map((a: DocAttempt) => a.id)).toEqual(['attempt-02']);
    expect((await post('/api/tasks/documents/unknown-document/attempts', { id: 'attempt-03', at: 1, mode: 'app', scores: {} })).statusCode).toBe(404);
  });

  it('writes Lernkarten from the learning goals, marks doubtful ones and counts like a photo analysis', async () => {
    const res = await post('/api/tasks/cards', { topic: TOPIC_FOR_DOC, goalIds: ['goal-0001', 'goal-0002'], count: 12 });
    expect(res.statusCode).toBe(200);
    const { draft, usage } = res.json() as LearnExtractResponse;
    expect(draft).toMatchObject({ title: 'Die Römer', subject: 'Geschichte', generated: true });
    expect(draft.cards.map((c) => c.kind)).toEqual(['qa', 'number', 'cloze']);
    expect(draft.cards[1]!.uncertain).toBe('Möglicherweise falsch – Jahreszahl prüfen.');
    expect(usage.used).toBe(1);
    const call = ai.calls.find((c) => c.system.includes('LERNKARTEN ZU LERNZIELEN'))!;
    expect(call.system).toContain('genau 12 Lernkarten');
    const question = String(call.body.messages[1].content);
    expect(question).toContain('Kernstoff: Senat, Konsuln.');
    expect(question).not.toContain('Spuren in der Schweiz');
  });
});

describe('document helpers', () => {
  const goals = TOPIC_FOR_DOC.goals;
  it('fits the number of tasks to the time', () => {
    expect(documentSize('quiz', 15)).toEqual({ tasks: 10, points: 10 });
    expect(documentSize('exam', 45)).toEqual({ tasks: 15, points: 42 });
    expect(documentPrompt(docRequest({ kind: 'tasks', durationMin: 30 }))).toContain('genau 8 Aufgaben');
  });

  it('cleans the tasks: right answer among the options, «richtig»/«falsch», goals, points and space', () => {
    const tasks = toTasks(DOC_ANSWER, goals, 'quiz');
    expect(tasks).toHaveLength(5);
    expect(tasks[0]).toMatchObject({ id: 't1', type: 'choice', goalId: 'goal-0001', points: 1, lines: 0 });
    expect(tasks[1]).toMatchObject({ type: 'truefalse', answer: 'richtig' });
    expect(tasks[2]).toMatchObject({ type: 'short', accepted: ['Augusta Rauracorum'], lines: 1 });
    expect(tasks[3]).toMatchObject({ type: 'open', points: 2, lines: 4 });
    // The right answer was not among the options: asked as a short question.
    expect(tasks[4]).toMatchObject({ type: 'short', options: [], answer: '1291' });
    // In a task sheet, choice questions keep their points.
    expect(toTasks(DOC_ANSWER, goals, 'exam')[0]!.points).toBe(3);
  });

  it('offers only pictures that fit the chosen goals', () => {
    expect(figureOffer(docRequest({ topic: BODY_TOPIC }))).toEqual({ diagrams: [], graphics: [], special: [] });
    const offer = figureOffer(docRequest({ topic: BODY_TOPIC, figures: true }));
    expect(offer.diagrams[0]!.id).toBe('gelenk');
    expect(offer.diagrams.map((d) => d.id)).toEqual(['gelenk', 'arm']);
    // Only the chosen goals count: the second one is about charts, not about the body.
    expect(figureOffer(docRequest({ topic: BODY_TOPIC, figures: true, goalIds: ['goal-0002'] })).diagrams.map((d) => d.id)).toEqual(['skelett', 'herz', 'atmung', 'verdauung', 'gelenk']);
    expect(figureOffer(docRequest({ topic: { ...BODY_TOPIC, title: 'Mensch und Tier' }, figures: true, goalIds: ['goal-0002'] })).diagrams).toEqual([]);
    const general = ['timeline', 'chain', 'cycle', 'tree', 'table', 'bar', 'line', 'pie'];
    expect(offer.graphics).toEqual(general);
    // The Romans get no diagram of the library, but the graphics for every topic; fractions get the fraction too.
    expect(figureOffer(docRequest({ figures: true }))).toEqual({ diagrams: [], graphics: general, special: [] });
    expect(documentPrompt(docRequest({ figures: true }))).toContain('"timeline" Zeitstrahl');
    expect(documentPrompt(docRequest({ figures: true }))).not.toContain('Schaubilder aus der Sammlung');
    expect(documentPrompt(docRequest({ figures: true }))).not.toContain('"fraction"');
    const fractions = { ...TOPIC_FOR_DOC, title: 'Bruchrechnen', subject: 'Mathematik', goals: [{ id: 'g1', text: 'Du kannst Brüche erkennen.', content: 'Zähler, Nenner.' }] };
    expect(figureOffer(docRequest({ topic: fractions, figures: true }))).toMatchObject({ diagrams: [], special: ['fraction'], graphics: [...general, 'fraction'] });
    expect(documentPrompt(docRequest({ topic: fractions, figures: true }))).toContain('"fraction" Bruchbild');
  });

  it('cleans picture tasks: parts and names from the library, nothing that cannot be drawn', () => {
    const offer = figureOffer(docRequest({ topic: BODY_TOPIC, figures: true }));
    const tasks = toTasks(PICTURE_ANSWER, BODY_TOPIC.goals, 'tasks', offer);
    expect(tasks).toHaveLength(7);
    // Ergänzen: a graphic the AI filled itself. The numbers follow the graphic, the prompt must not give the
    // words away, the solution stays the one of the AI; one point per hidden text.
    expect(tasks[5]).toMatchObject({
      type: 'label',
      prompt: 'Ergänze den Ablauf: Was gehört zu den Nummern 1 und 2?',
      answer: '1 Luftröhre · 2 Bronchien',
      solution: 'Die Luft strömt durch die Luftröhre in die Bronchien.',
      points: 2,
      lines: 2,
      figure: { kind: 'chain', items: ['Nase', 'Rachen', 'Luftröhre', 'Bronchien', 'Lungenbläschen'], hidden: [2, 3] },
    });
    expect(tasks[6]).toMatchObject({ type: 'short', answer: 'Sehne', figure: { kind: 'table', columns: 2, hidden: [] } });
    // Beschriften: unknown parts are left out, one point and one line per part, the solution explains each part.
    expect(tasks[0]).toMatchObject({
      type: 'label',
      prompt: 'Beschrifte die Teile 1 bis 4.',
      figure: { kind: 'diagram', id: 'gelenk', marks: ['sehne', 'muskel', 'gelenkknorpel', 'band'] },
      answer: '1 Sehne · 2 Muskel · 3 Gelenkknorpel · 4 Band',
      points: 4,
      lines: 4,
      accepted: [],
    });
    expect(tasks[0]!.solution.split('\n')).toHaveLength(4);
    expect(tasks[0]!.solution).toContain('1 Sehne: Die Sehne verbindet den Muskel mit dem Knochen');
    // A short question on a numbered part accepts the other names of the library.
    expect(tasks[1]).toMatchObject({ type: 'short', answer: 'Sehne', accepted: ['Sehnen'], figure: { kind: 'diagram', id: 'gelenk', marks: ['sehne'] } });
    // The task of a label is always written by the app – the model's «Beschrifte Sehne und Muskel.» gave it away.
    expect(tasks[2]).toMatchObject({ type: 'label', prompt: 'Beschrifte die Teile 1 und 2.', answer: '1 Sehne · 2 Beuger (Bizeps)' });
    expect(tasks[3]!.figure).toEqual({ kind: 'bar', title: 'Schulweg', unit: 'Kinder', labels: ['zu Fuss', 'Velo', 'Bus'], values: [12, 7, 4] });
    expect(tasks[4]).toMatchObject({ type: 'truefalse', figure: null });
    // Without an offer no task has a picture – those that need one are dropped.
    expect(toTasks(PICTURE_ANSWER, BODY_TOPIC.goals, 'tasks').map((t) => t.prompt)).toEqual(['Die Sehne verbindet Muskel und Knochen.', 'Vergleiche die beiden Bruchbilder. Welcher Bruch ist grösser?']);
    // A solution of the model that counts numbers is dropped: the app numbers in the order of the graphic.
    const numbered = { tasks: [pictureTask({ type: 'label', solution: 'Nummer 1 ist die Puppe, Nummer 2 das Ei.' }, { kind: 'cycle', labels: ['Ei', 'Raupe', 'Puppe', 'Falter'], marks: ['Puppe', 'Ei'] })] };
    expect(toTasks(numbered, BODY_TOPIC.goals, 'tasks', offer)[0]).toMatchObject({ prompt: 'Ergänze den Kreislauf: Was gehört zu den Nummern 1 und 2?', answer: '1 Ei · 2 Puppe', solution: '' });
    // A choice without its right answer is asked openly – unless it only makes sense with the options.
    const lost = (prompt: string) => ({ tasks: [pictureTask({ type: 'choice', prompt, options: ['a', 'b'], answer: 'c' })] });
    expect(toTasks(lost('Wann wurde Rom gegründet?'), BODY_TOPIC.goals, 'tasks', offer)).toHaveLength(1);
    expect(toTasks(lost('Welcher Satz ist korrekt?'), BODY_TOPIC.goals, 'tasks', offer)).toHaveLength(0);
    // A question on a hidden place must name what is hidden there.
    const place = (answer: string) => ({ tasks: [pictureTask({ prompt: 'Was gehört an die Stelle von Nummer 2?', answer }, { kind: 'chain', labels: ['Gras', 'Hase', 'Fuchs'], marks: ['Gras', 'Fuchs'] })] });
    expect(toTasks(place('Fuchs'), BODY_TOPIC.goals, 'tasks', offer)).toHaveLength(1);
    expect(toTasks(place('Gras'), BODY_TOPIC.goals, 'tasks', offer)).toHaveLength(0);
    // «Bild» as a thing (a painting to measure) needs no picture.
    const frame = { tasks: [pictureTask({ prompt: 'Ein rechteckiges Bild ist 4 cm breit und 6 cm lang. Wie gross ist die Fläche?', answer: '24 cm²' }), pictureTask({ prompt: 'Was zeigt das Säulendiagramm im Bild?', answer: 'x' })] };
    expect(toTasks(frame, BODY_TOPIC.goals, 'tasks', offer).map((t) => t.answer)).toEqual(['24 cm²']);
    // The right number is kept.
    const right = { tasks: [pictureTask({ prompt: 'Wie heisst das Teil mit der Nummer 2?', answer: 'der Muskel' }, { kind: 'diagram', name: 'gelenk', marks: ['sehne', 'muskel'] })] };
    expect(toTasks(right, BODY_TOPIC.goals, 'tasks', offer)).toHaveLength(1);
    // The check cannot change what a diagram is labelled with. A graphic the AI filled itself cannot be
    // repaired: with a doubt, the task is left out.
    const checked = applyChecks(tasks, [
      { index: 0, correct: false, reason: 'Falsch.', answer: 'Knochen', solution: 'x' },
      { index: 5, correct: false, reason: 'Der Rachen kommt vor der Nase.', answer: 'x', solution: 'y' },
    ]);
    expect(checked[0]).toEqual(tasks[0]);
    expect(checked).toHaveLength(6);
    expect(checked.map((t) => t.id)).toEqual(['t1', 't2', 't3', 't4', 't5', 't7']);
  });

  it('offers the pictures of geometry and arithmetic where the topic asks for them', () => {
    const maths = (title: string, goal: string): TaskDocRequest['topic'] => ({ title, subject: 'Mathematik', level: '5. Klasse', goals: [{ id: 'goal-0001', text: goal, content: '' }] });
    const geometry = docRequest({ topic: maths('Flächen und Winkel', 'Du kannst den Flächeninhalt von Parallelogramm und Trapez berechnen und Winkel messen.'), figures: true });
    expect(figureOffer(geometry).special).toEqual(['shape', 'angle']);
    const prompt = documentPrompt(geometry);
    expect(prompt).toContain('"shape" ebene Figur mit Massen');
    expect(prompt).toContain('"parallelogram" [Grundseite, Höhe]');
    expect(prompt).toContain('"angle" Winkel');
    expect(prompt).not.toContain('"solid"');
    expect(prompt).not.toContain('"wall"');
    expect(figureOffer(docRequest({ topic: maths('Körper', 'Du kannst das Volumen von Quader und Würfel berechnen.'), figures: true })).special).toEqual(['solid']);
    expect(figureOffer(docRequest({ topic: maths('Rechnen bis 100', 'Du kannst Zahlenmauern lösen und das Einmaleins anwenden.'), figures: true })).special).toEqual(['wall', 'dots']);

    // A number wall is always a task to fill in: the app works it out, whatever the model wrote.
    const offer = figureOffer(docRequest({ topic: maths('Rechnen', 'Zahlenmauern, Flächeninhalt von Rechtecken.'), figures: true }));
    const answer = {
      tasks: [
        pictureTask({ type: 'short', prompt: 'Welche Zahl steht oben?', answer: '99', solution: 'Falsch gerechnet.' }, { kind: 'wall', values: [3, 5, 7], labels: ['?', '?', '?', 'x', 'x', 'x'] }),
        pictureTask({ type: 'open', prompt: 'Berechne die Fläche.', answer: '28 cm²', solution: '7 · 4 = 28' }, { kind: 'shape', name: 'parallelogramm', values: [7, 4], labels: ['7 cm', '4 cm'] }),
        pictureTask({ prompt: 'Wie warm ist es?', answer: '5 °C' }, { kind: 'thermometer', values: [5] }),
        pictureTask({ prompt: 'Lies die Temperatur am Thermometer ab.', answer: '5 °C' }),
      ],
    };
    const tasks = toTasks(answer, [{ id: 'goal-0001' }], 'tasks', offer);
    expect(tasks).toHaveLength(2);
    expect(tasks[0]).toMatchObject({
      type: 'label',
      prompt: 'Ergänze die Zahlenmauer: Welche Zahlen gehören zu den Nummern 1 bis 3? Jeder Stein ist die Summe der beiden Steine darunter.',
      answer: '1 20 · 2 8 · 3 12',
      solution: 'Jeder Stein ist die Summe der beiden Steine darunter.',
      points: 3,
      figure: { kind: 'wall', base: [3, 5, 7], hidden: [0, 1, 2] },
    });
    expect(tasks[1]).toMatchObject({ type: 'open', figure: { kind: 'shape', shape: 'parallelogram', values: [7, 4], labels: ['7 cm', '4 cm'] } });
    // The check cannot change a wall the app worked out.
    expect(applyChecks(tasks, [{ index: 0, correct: false, reason: 'x', answer: 'y', solution: 'z' }])[0]).toEqual(tasks[0]);
  });

  it('keeps at most 20 results, the latest, ordered by time', () => {
    const tasks = toTasks(DOC_ANSWER, goals, 'exam');
    let attempts: DocAttempt[] = [];
    for (let i = 0; i < 25; i++) attempts = withAttempt(attempts, toAttempt({ tasks }, { id: `a${i}`, at: 1000 + i, mode: 'app', learner: '', scores: {} }));
    expect(attempts).toHaveLength(20);
    expect(attempts[0]!.id).toBe('a5');
    expect(toAttempt({ tasks }, { id: 'x', at: 1, mode: 'app', learner: ' Lea ', scores: { t1: 1.26, t2: -1 } }).scores).toEqual({ t1: 1.5, t2: 0 });
  });

  it('takes over the corrections of the check, and marks what it cannot fix', () => {
    const tasks = toTasks(DOC_ANSWER, goals, 'exam') as DocTask[];
    const checked = applyChecks(tasks, [
      { index: 0, correct: false, reason: 'Falsche Antwort.', answer: 'Caesar', solution: 'Caesar …' },
      { index: 1, correct: false, reason: 'Mehrdeutig.', answer: '', solution: '' },
      { index: 2, correct: true, reason: '', answer: '', solution: '' },
      { index: 99, correct: false, reason: 'x', answer: 'y', solution: '' },
    ]);
    expect(checked[0]).toMatchObject({ answer: 'Caesar', solution: 'Caesar …', doubt: '' });
    expect(checked[1]).toMatchObject({ answer: 'richtig', doubt: 'Mehrdeutig.' });
    expect(checked[2]).toEqual(tasks[2]);
  });
});
