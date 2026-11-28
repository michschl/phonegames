import { describe, expect, it } from 'vitest';
import { DIAGRAMS } from './diagrams.ts';
import { diagramsFor, figureAlt, figureBlanks, figureFacts, figureSize, figureSvg, GENERAL_GRAPHICS, getDiagram, graphicsFor, labelPrompt, markedParts, niceStep, picturesFor, toFigure, wrapText, type TaskFigure, type TextFigure } from './figures.ts';
import { wallBricks, type WallFigure } from './mathFigures.ts';

const flat = (patch: Record<string, unknown>) => ({ kind: 'none', name: '', marks: [], title: '', unit: '', labels: [], values: [], range: [], rows: [], ...patch });

/** Roughly: every tag that opens also closes, nothing is left unescaped. */
function wellFormed(svg: string): boolean {
  const open = (svg.match(/<[a-zA-Z][^>]*[^/]>/g) ?? []).length;
  const close = (svg.match(/<\/[a-zA-Z]+>/g) ?? []).length;
  return svg.startsWith('<svg') && svg.endsWith('</svg>') && open === close && !/&(?!amp;|lt;|gt;|quot;)/.test(svg);
}

describe('the library of diagrams', () => {
  it('has diagrams of the human body, each with parts that can be told apart', () => {
    expect(DIAGRAMS.map((d) => d.id)).toEqual(expect.arrayContaining(['gelenk', 'arm', 'skelett', 'zahn', 'auge', 'ohr', 'herz', 'atmung', 'verdauung']));
    expect(new Set(DIAGRAMS.map((d) => d.id)).size).toBe(DIAGRAMS.length);
    for (const diagram of DIAGRAMS) {
      expect(diagram.parts.length, diagram.id).toBeGreaterThanOrEqual(4);
      expect(diagram.width, diagram.id).toBeLessThanOrEqual(640);
      expect(new Set(diagram.parts.map((p) => p.id)).size, diagram.id).toBe(diagram.parts.length);
      expect(new Set(diagram.parts.map((p) => p.name.toLowerCase())).size, diagram.id).toBe(diagram.parts.length);
      for (const part of diagram.parts) {
        expect(part.id, `${diagram.id}/${part.id}`).toMatch(/^[a-z_]+$/);
        expect(part.info.length, `${diagram.id}/${part.id}`).toBeGreaterThan(20);
        // Dot and number lie inside the picture, the number clear of the edge.
        for (const [x, y] of [part.at, part.tag]) {
          expect(x >= 0 && x <= diagram.width && y >= 0 && y <= diagram.height, `${diagram.id}/${part.id}`).toBe(true);
        }
        expect(part.tag[0] >= 14 && part.tag[0] <= diagram.width - 14 && part.tag[1] >= 14 && part.tag[1] <= diagram.height - 14, `${diagram.id}/${part.id} tag`).toBe(true);
      }
      // No two numbers on top of each other.
      for (const a of diagram.parts) {
        for (const b of diagram.parts) {
          if (a !== b) expect(Math.hypot(a.tag[0] - b.tag[0], a.tag[1] - b.tag[1]), `${diagram.id}: ${a.id}/${b.id}`).toBeGreaterThanOrEqual(26);
        }
      }
    }
  });

  it('draws every diagram with all its numbers, and never writes a name into the picture', () => {
    for (const diagram of DIAGRAMS) {
      const figure: TaskFigure = { kind: 'diagram', id: diagram.id, marks: diagram.parts.map((p) => p.id) };
      const svg = figureSvg(figure);
      expect(wellFormed(svg), diagram.id).toBe(true);
      expect(figureSize(svg)).toEqual({ width: diagram.width, height: diagram.height });
      // One number per part (the heart also says which side of the body is which).
      expect((svg.match(/font-size="13" font-weight="700"/g) ?? []).length, diagram.id).toBe(diagram.parts.length);
      for (const part of diagram.parts) expect(svg, `${diagram.id}/${part.id}`).not.toContain(`>${part.name}<`);
      expect(figureAlt(figure)).toBe(`Schaubild «${diagram.title}» mit den Nummern 1 bis ${diagram.parts.length}`);
    }
  });

  it('numbers the marked parts in the order asked for', () => {
    const figure: TaskFigure = { kind: 'diagram', id: 'gelenk', marks: ['sehne', 'gibtsnicht', 'muskel'] };
    expect(markedParts(figure).map(({ number, part }) => `${number} ${part.name}`)).toEqual(['1 Sehne', '2 Muskel']);
    expect(figureFacts(figure)).toBe('Schaubild «Aufbau eines Gelenks»: Nummer 1 = Sehne, Nummer 2 = Muskel');
    expect(getDiagram('gelenk')!.parts.find((p) => p.id === 'sehne')!.info).toContain('verbindet den Muskel mit dem Knochen');
  });
});

describe('which pictures fit a topic', () => {
  it('finds diagrams by the words of the topic, the best match first', () => {
    expect(diagramsFor('Der Bewegungsapparat: Gelenke, Knorpel und Sehnen').map((d) => d.id)).toEqual(['gelenk', 'arm', 'skelett']);
    expect(diagramsFor('Das Kniegelenk')[0]!.id).toBe('gelenk');
    expect(diagramsFor('NMG – Das Auge und der Sehsinn')[0]!.id).toBe('auge');
    expect(diagramsFor('Sinnesorgane: Augen und Ohren').map((d) => d.id)).toEqual(['auge', 'ohr']);
    expect(diagramsFor('Blutkreislauf und Herz').map((d) => d.id)).toEqual(['herz']);
    expect(diagramsFor('Gesunde Zähne: Karies vermeiden').map((d) => d.id)).toEqual(['zahn']);
    expect(diagramsFor('Der Weg der Atemluft bis in die Lunge').map((d) => d.id)).toEqual(['atmung']);
    expect(diagramsFor('Verdauung: vom Mund bis zum Darm').map((d) => d.id)).toEqual(['verdauung']);
    // A general topic on the body gets the overview – but only as long as nothing more precise is said.
    expect(diagramsFor('Der menschliche Körper').map((d) => d.id)).toEqual(['skelett', 'herz', 'atmung', 'verdauung', 'gelenk']);
    expect(diagramsFor('Der menschliche Körper: Du kannst die Teile des Ohrs benennen.').map((d) => d.id)).toEqual(['ohr']);
    expect(diagramsFor('Die inneren Organe').map((d) => d.id)).toEqual(['herz', 'atmung', 'verdauung']);
  });

  it('keeps pictures away from topics that only sound alike', () => {
    const BODY = ['gelenk', 'arm', 'skelett', 'zahn', 'auge', 'ohr', 'herz', 'atmung', 'verdauung'];
    // The diagrams of the body never fit these topics.
    for (const topic of [
      'Die Römer in der Schweiz',
      'Französisch: Unité 5',
      'Der Wasserkreislauf: Verdunsten, Wolken, Regen',
      'Deutsch: Zuhören und Hörverstehen, einen Film ansehen',
      'Die Herzöge von Zähringen',
      'Physik: Impuls, Kraft und Gleichgewicht',
      'Der Löwenzahn und das Zahnrad',
      'Photosynthese: Pflanzen brauchen Licht, Wasser, Nährstoffe und geben Sauerstoff ab',
      'Venedig und der Handel, ein herzlicher Empfang',
      'Rohre bohren in Darmstadt, Magenta als Farbe',
    ]) {
      expect(diagramsFor(topic).map((d) => d.id).filter((id) => BODY.includes(id)), topic).toEqual([]);
    }
    // And no diagram at all fits these – whatever the library holds.
    for (const topic of [
      'Die Römer in der Schweiz: Augusta Raurica, Strassen und Thermen',
      'Französisch: Unité 5, les verbes être et avoir',
      'Deutsch: Zuhören und Hörverstehen, einen Film ansehen, Wortarten bestimmen',
      'Die Herzöge von Zähringen gründen Städte wie Bern und Freiburg',
      'Mathematik: schriftliche Multiplikation und Division',
      'Tabellenkalkulation: Zellen formatieren und Summen bilden',
      'Hamburg und Burgdorf, eine Reise durch Europa im Mittelalter',
      'Musik: Notenwerte, Takt und Rhythmus',
      'Die Erdbeere und andere Früchte im Garten; eine Blütezeit der Kunst',
      'Sport: Schwimmen mit Flossen, Fussball an der Seitenlinie',
      'Der elektrische Strom kostet Geld: Strom sparen im Haushalt',
      'Deutsch: Kalendergeschichten von Johann Peter Hebel',
      'Märchen: Hänsel und Gretel verirren sich im Wald',
    ]) {
      expect(diagramsFor(topic).map((d) => d.id), topic).toEqual([]);
    }
    for (const topic of [
      'Die Römer: wichtige Daten, Soldaten und der Verlauf der Kriege',
      'Vulkanausbruch und Umbruch der Gesellschaft',
      'Aufruhr in Zürich: Die Entwicklung der Stadt, ihre Fläche und ihre Bevölkerung',
      'Der Wasserkreislauf und das Klima',
      'Die Schlacht begann um 9 Uhr und dauerte viele Stunden',
      'Im Sportunterricht drei Runden laufen',
    ]) {
      expect(graphicsFor(topic), topic).toEqual([]);
    }
  });

  it('finds the diagrams of other subjects: nature, earth, technology, maps', () => {
    const first = (topic: string) => diagramsFor(topic)[0]?.id;
    expect(first('Die Kantone der Schweiz und ihre Hauptorte')).toBe('schweiz');
    expect(first('Die Schweiz und ihre Nachbarländer')).toBe('nachbarn');
    expect(first('Geografie: Länder Europas und ihre Hauptstädte')).toBe('europa');
    expect(first('Kontinente und Ozeane der Erde')).toBe('welt');
    expect(first('Der Wasserkreislauf: Verdunsten, Wolken, Regen')).toBe('wasserkreislauf');
    expect(first('Vulkane und Erdbeben')).toBe('vulkan');
    expect(first('Unser Sonnensystem: Sonne und Planeten')).toBe('sonnensystem');
    expect(first('Aufbau einer Blütenpflanze')).toBe('pflanze');
    expect(first('Von der Blüte zur Frucht: Bestäubung')).toBe('bluete');
    expect(first('Insekten: Körperbau und Entwicklung')).toBe('insekt');
    expect(first('Die Pflanzenzelle unter dem Mikroskop')).toBe('zelle');
    expect(first('Der einfache Stromkreis')).toBe('stromkreis');
    expect(first('Leben auf der Burg im Mittelalter')).toBe('burg');
    expect(first('Verkehr: Mein Velo ist verkehrssicher')).toBe('velo');
    expect(first('Lebensraum Wald: die Stockwerke des Waldes')).toBe('wald');
    expect(first('Physik: Der Hebel und das Hebelgesetz')).toBe('hebel');
    expect(first('Fische in unseren Seen')).toBe('fisch');
    expect(first('Schalenbau der Erde und Plattentektonik')).toBe('erdaufbau');
  });

  it('finds the graphics of mathematics', () => {
    expect(graphicsFor('Brüche erweitern und kürzen')).toEqual(['fraction']);
    expect(graphicsFor('Bruchrechnen: Zähler und Nenner')).toEqual(['fraction']);
    expect(graphicsFor('Die Uhr: Zeit ablesen')).toEqual(['clock']);
    expect(graphicsFor('Uhrzeiten und Zeitspannen')).toEqual(['clock']);
    expect(graphicsFor('Fläche und Umfang von Rechtecken')).toEqual(['shape']);
    expect(graphicsFor('Der Kreis: Radius und Durchmesser')).toEqual(['shape']);
    expect(graphicsFor('Negative Zahlen am Zahlenstrahl')).toEqual(['numberline', 'thermometer']);
    expect(graphicsFor('Zahlen runden im Zahlenraum bis 1000')).toEqual(['numberline']);
  });

  it('finds the pictures of geometry and arithmetic by the words of the topic', () => {
    expect(graphicsFor('Flächeninhalt von Parallelogramm und Trapez')).toEqual(['shape']);
    expect(graphicsFor('Winkel messen mit dem Geodreieck: spitze und stumpfe Winkel')).toEqual(['angle']);
    expect(graphicsFor('Winkelsumme im Dreieck')).toEqual(['shape', 'angle']);
    expect(graphicsFor('Volumen und Oberfläche von Quader und Zylinder')).toEqual(['solid']);
    expect(graphicsFor('Geometrische Körper: Ecken und Kanten zählen')).toEqual(['shape', 'solid']);
    expect(graphicsFor('Punkte im Koordinatensystem')).toEqual(['grid']);
    expect(graphicsFor('Lineare Funktionen: Steigung und Funktionsgleichung')).toEqual(['grid']);
    expect(graphicsFor('Zahlenmauern im Zahlenraum bis 100')).toEqual(['numberline', 'wall']);
    expect(graphicsFor('Das kleine Einmaleins: Dreierreihe und Viererreihe')).toEqual(['dots']);
    expect(graphicsFor('Prozentrechnen')).toEqual(['fraction']);
    expect(graphicsFor('Wetter: Temperatur messen')).toEqual(['thermometer']);
    expect(graphicsFor('Längen messen in Zentimeter und Millimeter')).toEqual(['ruler']);
    expect(graphicsFor('Rechnen mit Geld: Franken und Rappen, Rückgeld')).toEqual(['money']);
    // Words that only sound like mathematics.
    for (const topic of [
      'Arnold von Winkelried und die Schlacht bei Sempach',
      'Den Blickwinkel wechseln: eine Geschichte aus einer anderen Sicht erzählen',
      'Der menschliche Körper: Organe und ihre Aufgaben',
      'Die Pyramiden von Gizeh und das alte Ägypten',
      'Römische Münzen und der Handel im Römischen Reich',
      'Der Kegelclub und die Kugel beim Sport',
      'Ein Würfelspiel erfinden',
      'Wozu brauchen wir Geld? Tauschen und Handeln früher',
    ]) {
      expect(graphicsFor(topic), topic).toEqual([]);
    }
  });

  it('looks at the title, the subject and the chosen goals only', () => {
    const topic = {
      title: 'Mensch und Natur',
      subject: 'NMG',
      goals: [
        { id: 'a', text: 'Du kannst die Teile des Auges benennen.', content: 'Pupille, Linse, Netzhaut.' },
        { id: 'b', text: 'Du kannst den Wasserkreislauf erklären.', content: 'Verdunsten, Wolken, Regen.' },
      ],
    };
    expect(picturesFor(topic, []).diagrams.map((d) => d.id)).toEqual(['auge', 'wasserkreislauf']);
    expect(picturesFor(topic, ['a']).diagrams.map((d) => d.id)).toEqual(['auge']);
    expect(picturesFor(topic, ['b']).diagrams.map((d) => d.id)).toEqual(['wasserkreislauf']);
    // Timeline, process, cycle, overview, table and charts are there for every topic.
    expect(picturesFor({ ...topic, goals: [{ id: 'c', text: 'Du kannst die Wortarten bestimmen.', content: 'Nomen, Verb, Adjektiv.' }] }, [])).toEqual({ diagrams: [], graphics: GENERAL_GRAPHICS, special: [] });
    expect(GENERAL_GRAPHICS).toEqual(['timeline', 'chain', 'cycle', 'tree', 'table', 'bar', 'line', 'pie']);
    const maths = { title: 'Bruchrechnen', subject: 'Mathematik', goals: [{ id: 'a', text: 'Du kannst Brüche am Zahlenstrahl zeigen.', content: '' }] };
    expect(picturesFor(maths, [])).toMatchObject({ special: ['numberline', 'fraction'], graphics: [...GENERAL_GRAPHICS, 'numberline', 'fraction'] });
  });
});

describe('what the AI describes is checked', () => {
  it('takes diagrams of the library only, with known parts by id or name', () => {
    expect(toFigure(flat({ kind: 'diagram', name: 'Gelenk', marks: ['Sehne', 'gelenkkopf', 'sehne', 'Flügel'] }))).toEqual({ kind: 'diagram', id: 'gelenk', marks: ['sehne', 'gelenkkopf'] });
    expect(toFigure(flat({ kind: 'diagram', name: 'gelenk', marks: [] }))).toBeNull();
    expect(toFigure(flat({ kind: 'diagram', name: 'blume', marks: ['blatt'] }))).toBeNull();
    // Only diagrams that were offered.
    expect(toFigure(flat({ kind: 'diagram', name: 'auge', marks: ['pupille'] }), ['gelenk'])).toBeNull();
    expect(toFigure(flat({ kind: 'none' }))).toBeNull();
    expect(toFigure(null)).toBeNull();
    expect(toFigure('gelenk')).toBeNull();
  });

  it('takes charts with matching labels and values', () => {
    expect(toFigure(flat({ kind: 'bar', title: ' Schulweg ', unit: 'Kinder', labels: ['zu Fuss', 'Velo', 'Bus'], values: [12, 7, 4, 99] }))).toEqual({
      kind: 'bar',
      title: 'Schulweg',
      unit: 'Kinder',
      labels: ['zu Fuss', 'Velo', 'Bus'],
      values: [12, 7, 4],
    });
    expect(toFigure(flat({ kind: 'pie', labels: ['a'], values: [1] }))).toBeNull();
    expect(toFigure(flat({ kind: 'line', labels: ['Jan', 'Feb'], values: [3, -2] }))).toBeNull();
    expect(toFigure(flat({ kind: 'bar', labels: ['a', 'b'], values: [0, 0] }))).toBeNull();
    expect(toFigure(flat({ kind: 'bar', labels: ['a', ''], values: [1, 2] }))).toBeNull();
  });

  it('takes number lines, fractions, clocks and shapes with possible numbers', () => {
    expect(toFigure(flat({ kind: 'numberline', range: [0, 100, 10], values: [30, 75, 140] }))).toEqual({ kind: 'numberline', from: 0, to: 100, step: 10, marks: [30, 75] });
    // A step that would give hundreds of ticks is replaced.
    expect(toFigure(flat({ kind: 'numberline', range: [0, 1000, 1], values: [250] }))).toMatchObject({ step: 100 });
    expect(toFigure(flat({ kind: 'numberline', range: [5, 5, 1] }))).toBeNull();
    expect(toFigure(flat({ kind: 'fraction', name: 'bar', values: [8, 3] }))).toEqual({ kind: 'fraction', shape: 'bar', parts: 8, filled: 3 });
    expect(toFigure(flat({ kind: 'fraction', name: 'circle', values: [4, 5] }))).toBeNull();
    expect(toFigure(flat({ kind: 'clock', values: [15, 45] }))).toEqual({ kind: 'clock', hour: 15, minute: 45 });
    expect(toFigure(flat({ kind: 'clock', values: [25, 0] }))).toBeNull();
    expect(toFigure(flat({ kind: 'shape', name: 'Rechteck', values: [8, 5], labels: ['8 cm', '5 cm'] }))).toEqual({ kind: 'shape', shape: 'rectangle', values: [8, 5], labels: ['8 cm', '5 cm'] });
    expect(toFigure(flat({ kind: 'shape', name: 'triangle', values: [4, 3], labels: ['4 cm', '3 cm', '?'] }))).toMatchObject({ shape: 'triangle', labels: ['4 cm', '3 cm', '?'] });
    expect(toFigure(flat({ kind: 'shape', name: 'circle', values: [0] }))).toBeNull();
    expect(toFigure(flat({ kind: 'shape', name: 'rectangle', values: [100, 1] }))).toBeNull();
    expect(toFigure(flat({ kind: 'shape', name: 'stern', values: [1, 1] }))).toBeNull();
  });

  it('takes graphics made of texts: timeline, process, cycle, overview, table', () => {
    // A timeline is ordered by its years; what is asked for is numbered the way it is read.
    const timeline = toFigure(
      flat({ kind: 'timeline', title: 'Die Römer', labels: ['Caesar wird ermordet', 'Gründung Roms', 'Beginn der Republik', 'Ende Westroms'], values: [-44, -753, -509, 476], marks: ['Ende Westroms', 'beginn der republik', 'Erfunden'] }),
    ) as TextFigure;
    expect(timeline).toEqual({ kind: 'timeline', title: 'Die Römer', items: ['Gründung Roms', 'Beginn der Republik', 'Caesar wird ermordet', 'Ende Westroms'], values: [-753, -509, -44, 476], unit: '', columns: 0, hidden: [1, 3] });
    expect(figureBlanks(timeline)).toEqual([
      { number: 1, name: 'Beginn der Republik', accepted: [], info: '' },
      { number: 2, name: 'Ende Westroms', accepted: [], info: '' },
    ]);
    expect(toFigure(flat({ kind: 'timeline', labels: ['a', 'b', 'c'], values: [1, 2] }))).toBeNull();
    expect(toFigure(flat({ kind: 'chain', title: 'Nahrungskette', labels: ['Gras', 'Hase', 'Fuchs'], marks: ['Hase'] }))).toMatchObject({ kind: 'chain', items: ['Gras', 'Hase', 'Fuchs'], hidden: [1] });
    expect(toFigure(flat({ kind: 'chain', labels: ['Gras', 'Hase'] }))).toBeNull();
    expect(toFigure(flat({ kind: 'chain', labels: ['Gras', 'Hase', 'gras'] }))).toBeNull();
    // Hiding everything leaves nothing to hold on to.
    expect(toFigure(flat({ kind: 'cycle', labels: ['Ei', 'Raupe', 'Puppe'], marks: ['Ei', 'Raupe', 'Puppe'] }))).toBeNull();
    expect(toFigure(flat({ kind: 'cycle', labels: ['Ei', 'Raupe', 'Puppe', 'Falter', 'a', 'b', 'c'] }))).toMatchObject({ items: ['Ei', 'Raupe', 'Puppe', 'Falter', 'a', 'b'] });
    // An overview needs its term; all that belongs to it may be asked for.
    expect(toFigure(flat({ kind: 'tree', title: 'Wirbeltiere', labels: ['Fische', 'Vögel'], marks: ['Fische', 'Vögel'] }))).toMatchObject({ kind: 'tree', title: 'Wirbeltiere', hidden: [0, 1] });
    expect(toFigure(flat({ kind: 'tree', labels: ['Fische', 'Vögel'] }))).toBeNull();
    // A table: rows as texts with « | »; a header is never hidden; short rows are filled up.
    const table = toFigure(flat({ kind: 'table', title: 'être', labels: ['Person', 'Form'], rows: ['je | suis', 'tu | es', 'il'], marks: ['Form', 'es'] })) as TextFigure;
    expect(table).toMatchObject({ kind: 'table', columns: 2, items: ['Person', 'Form', 'je', 'suis', 'tu', 'es', 'il', ''], hidden: [5] });
    // A row in which everything is hidden is a row of loose examples: it is shown instead.
    expect(toFigure(flat({ kind: 'table', labels: ['Leiter', 'Nichtleiter'], rows: ['Kupfer | Gummi', 'Eisen | Glas'], marks: ['Kupfer', 'Gummi', 'Glas'] }))).toMatchObject({ hidden: [5] });
    expect(toFigure(flat({ kind: 'table', labels: ['Nur eine'], rows: ['a'] }))).toBeNull();
    expect(toFigure(flat({ kind: 'table', labels: ['A', 'B'], rows: [] }))).toBeNull();
    // Stored figures come back unchanged; indices that point nowhere are dropped.
    for (const figure of [timeline, table]) expect(toFigure(figure)).toEqual(figure);
    expect(toFigure({ ...table, hidden: [0, 5, 99] })).toMatchObject({ hidden: [5] });
  });

  it('reads back what it stored', () => {
    const figures: TaskFigure[] = [
      { kind: 'diagram', id: 'herz', marks: ['aorta', 'linke_kammer'] },
      { kind: 'line', title: 'Temperatur', unit: '°C', labels: ['Mo', 'Di', 'Mi'], values: [4, 7.5, 6] },
      { kind: 'numberline', from: -5, to: 5, step: 1, marks: [-3, 2] },
      { kind: 'fraction', shape: 'bar', parts: 5, filled: 2 },
      { kind: 'clock', hour: 7, minute: 30 },
      { kind: 'shape', shape: 'circle', values: [3], labels: ['r = 3 cm'] },
    ];
    for (const figure of figures) expect(toFigure(figure), figure.kind).toEqual(figure);
  });
});

describe('geometry and arithmetic', () => {
  it('takes shapes by their English or German name, with their measures', () => {
    expect(toFigure(flat({ kind: 'shape', name: 'Parallelogramm', values: [7, 4], labels: ['7 cm', '4 cm', '5 cm', 'zu viel'] }))).toEqual({ kind: 'shape', shape: 'parallelogram', values: [7, 4], labels: ['7 cm', '4 cm', '5 cm'] });
    expect(toFigure(flat({ kind: 'shape', name: 'trapez', values: [9, 5, 4] }))).toMatchObject({ shape: 'trapezoid', values: [9, 5, 4], labels: [] });
    expect(toFigure(flat({ kind: 'shape', name: 'Raute', values: [8, 6] }))).toMatchObject({ shape: 'rhombus' });
    expect(toFigure(flat({ kind: 'shape', name: 'gleichseitiges Dreieck', values: [5] }))).toMatchObject({ shape: 'triangle_equi', values: [5] });
    // Without labels, a unit writes the numbers at the measures.
    expect(toFigure(flat({ kind: 'shape', name: 'quadrat', values: [6], unit: 'cm' }))).toEqual({ kind: 'shape', shape: 'square', values: [6], labels: ['6 cm'] });
    expect(toFigure(flat({ kind: 'shape', name: 'lshape', values: [8, 6, 3, 2], unit: 'm' }))).toMatchObject({ shape: 'lshape', labels: ['8 m', '6 m', '3 m', '2 m'] });
    // Impossible: a cut larger than the shape, a trapezoid as flat as a line, too few measures.
    expect(toFigure(flat({ kind: 'shape', name: 'lshape', values: [8, 6, 8, 2] }))).toBeNull();
    expect(toFigure(flat({ kind: 'shape', name: 'trapezoid', values: [40, 30, 1] }))).toBeNull();
    expect(toFigure(flat({ kind: 'shape', name: 'trapezoid', values: [9, 5] }))).toBeNull();
    expect(toFigure(flat({ kind: 'shape', name: 'circle_d', values: [10], labels: ['d = 10 cm'] }))).toMatchObject({ shape: 'circle_d' });
  });

  it('takes angles, solids and coordinate grids', () => {
    expect(toFigure(flat({ kind: 'angle', name: 'single', values: [64.6], labels: ['α'] }))).toEqual({ kind: 'angle', shape: 'single', values: [65], labels: ['α'] });
    expect(toFigure(flat({ kind: 'angle', name: 'Geodreieck', values: [140] }))).toEqual({ kind: 'angle', shape: 'protractor', values: [140], labels: [] });
    expect(toFigure(flat({ kind: 'angle', name: 'adjacent', values: [125], labels: ['125°', 'α'] }))).toMatchObject({ shape: 'adjacent', values: [125] });
    expect(toFigure(flat({ kind: 'angle', name: 'triangle', values: [50, 60], labels: ['50°', '60°', 'γ'] }))).toMatchObject({ shape: 'triangle', values: [50, 60] });
    expect(toFigure(flat({ kind: 'angle', name: 'triangle', values: [100, 90] }))).toBeNull();
    expect(toFigure(flat({ kind: 'angle', name: 'protractor', values: [200] }))).toBeNull();
    expect(toFigure(flat({ kind: 'angle', name: 'single', values: [] }))).toBeNull();

    expect(toFigure(flat({ kind: 'solid', name: 'Quader', values: [8, 4, 3], labels: ['8 cm', '4 cm', '3 cm'] }))).toEqual({ kind: 'solid', shape: 'cuboid', values: [8, 4, 3], labels: ['8 cm', '4 cm', '3 cm'] });
    expect(toFigure(flat({ kind: 'solid', name: 'zylinder', values: [3, 8], unit: 'cm' }))).toMatchObject({ shape: 'cylinder', labels: ['3 cm', '8 cm'] });
    expect(toFigure(flat({ kind: 'solid', name: 'würfel', values: [1] }))).toEqual({ kind: 'solid', shape: 'cube', values: [1], labels: [] });
    expect(toFigure(flat({ kind: 'solid', name: 'cuboid', values: [8, 4] }))).toBeNull();
    expect(toFigure(flat({ kind: 'solid', name: 'tetraeder', values: [3] }))).toBeNull();

    expect(toFigure(flat({ kind: 'grid', name: 'polygon', range: [0, 10, 0, 8], values: [1, 1, 7, 1, 9, 5, 3, 5], labels: ['A', 'B', 'C', 'D'] }))).toEqual({
      kind: 'grid',
      shape: 'polygon',
      range: [0, 10, 0, 8],
      points: [[1, 1], [7, 1], [9, 5], [3, 5]],
      labels: ['A', 'B', 'C', 'D'],
    });
    expect(toFigure(flat({ kind: 'grid', name: 'line', range: [-4, 6, -3, 7], values: [0, 1, 2, 5] }))).toMatchObject({ shape: 'line', points: [[0, 1], [2, 5]] });
    // Outside the grid, a line through one point, a grid of a hundred units.
    expect(toFigure(flat({ kind: 'grid', name: 'points', range: [0, 5, 0, 5], values: [7, 1] }))).toBeNull();
    expect(toFigure(flat({ kind: 'grid', name: 'line', values: [1, 1, 1, 1] }))).toBeNull();
    expect(toFigure(flat({ kind: 'grid', name: 'points', range: [0, 100, 0, 100], values: [1, 1] }))).toBeNull();
    expect(toFigure(flat({ kind: 'grid', name: 'cells', values: [1, 1, 4.5, 1, 4, 3] }))).toBeNull();
  });

  it('works out the number wall itself and hides only what can be worked out', () => {
    expect(wallBricks([3, 5, 7])).toEqual([20, 8, 12, 3, 5, 7]);
    expect(wallBricks([1.5, 2.5])).toEqual([4, 1.5, 2.5]);
    // The classic wall: the bottom row is given.
    const classic = toFigure(flat({ kind: 'wall', values: [3, 5, 7] })) as WallFigure;
    expect(classic).toEqual({ kind: 'wall', base: [3, 5, 7], hidden: [0, 1, 2] });
    expect(figureBlanks(classic)).toEqual([
      { number: 1, name: '20', accepted: [], info: '' },
      { number: 2, name: '8', accepted: [], info: '' },
      { number: 3, name: '12', accepted: [], info: '' },
    ]);
    // The AI says which bricks are asked for – its own sums are never used.
    expect(toFigure(flat({ kind: 'wall', values: [3, 5, 7], labels: ['x', '?', 'x', 'x', '?', '?'] }))).toMatchObject({ hidden: [1, 4, 5] });
    // A wall that needs an equation to solve becomes the classic one; so does one with nothing or everything hidden.
    expect(toFigure(flat({ kind: 'wall', values: [12, 8, 15, 6], labels: ['x', '?', 'x', '?', '?', '?', 'x', '?', '?', 'x'] }))).toMatchObject({ hidden: [0, 1, 2, 3, 4, 5] });
    expect(toFigure(flat({ kind: 'wall', values: [3, 5, 7], labels: ['x', 'x', 'x', 'x', 'x', 'x'] }))).toMatchObject({ hidden: [0, 1, 2] });
    expect(toFigure(flat({ kind: 'wall', values: [3] }))).toBeNull();
    expect(figureFacts(classic)).toContain('Nummer 1 = 20, Nummer 2 = 8, Nummer 3 = 12');
    expect(figureAlt(classic)).toBe('Zahlenmauer, von oben nach unten: Nummer 1; Nummer 2, Nummer 3; 3, 5, 7');
    expect(labelPrompt(classic)).toContain('Ergänze die Zahlenmauer');
    expect(toFigure(classic)).toEqual(classic);
  });

  it('takes dots, the field of a hundred, thermometer, ruler and money', () => {
    expect(toFigure(flat({ kind: 'dots', values: [7, 8, 5] }))).toEqual({ kind: 'dots', rows: 7, columns: 8, split: 5 });
    expect(toFigure(flat({ kind: 'dots', values: [4, 6, 9] }))).toEqual({ kind: 'dots', rows: 4, columns: 6, split: 0 });
    expect(toFigure(flat({ kind: 'dots', values: [12, 3] }))).toBeNull();
    expect(toFigure(flat({ kind: 'fraction', name: 'grid', values: [100, 37] }))).toEqual({ kind: 'fraction', shape: 'grid', parts: 100, filled: 37 });
    expect(toFigure(flat({ kind: 'fraction', name: 'grid', values: [50, 10] }))).toBeNull();
    expect(toFigure(flat({ kind: 'thermometer', values: [-6], range: [-20, 30, 2] }))).toEqual({ kind: 'thermometer', value: -6, from: -20, to: 30, step: 2 });
    expect(toFigure(flat({ kind: 'thermometer', values: [23] }))).toEqual({ kind: 'thermometer', value: 23, from: 0, to: 50, step: 1 });
    // The column must end on a line or halfway between two.
    expect(toFigure(flat({ kind: 'thermometer', values: [-6.3], range: [-20, 30, 2] }))).toBeNull();
    expect(toFigure(flat({ kind: 'ruler', values: [2, 11.46] }))).toEqual({ kind: 'ruler', from: 2, to: 11.5 });
    expect(toFigure(flat({ kind: 'ruler', values: [2, 30] }))).toBeNull();
    expect(toFigure(flat({ kind: 'money', values: [0.2, 20, 5, 0.5] }))).toEqual({ kind: 'money', values: [20, 5, 0.5, 0.2] });
    // There is no coin of 3 francs.
    expect(toFigure(flat({ kind: 'money', values: [20, 3] }))).toBeNull();
  });

  it('works out what follows from a picture, for the second check', () => {
    const facts = (patch: Record<string, unknown>) => figureFacts(toFigure(flat(patch))!);
    expect(facts({ kind: 'shape', name: 'rectangle', values: [8, 5] })).toContain('Umfang 26, Fläche 40');
    expect(facts({ kind: 'shape', name: 'triangle', values: [4, 3] })).toContain('Hypotenuse 5, Fläche 6, Umfang 12');
    expect(facts({ kind: 'shape', name: 'trapezoid', values: [9, 5, 4] })).toContain('Fläche 28');
    expect(facts({ kind: 'shape', name: 'lshape', values: [8, 6, 3, 2] })).toContain('Umfang 28, Fläche 42');
    expect(facts({ kind: 'shape', name: 'circle', values: [5] })).toContain('Umfang 31,42, Fläche 78,54');
    expect(facts({ kind: 'solid', name: 'cuboid', values: [8, 4, 3] })).toContain('Volumen 96, Oberfläche 136');
    expect(facts({ kind: 'solid', name: 'cylinder', values: [3, 8] })).toContain('Volumen 226,19');
    expect(facts({ kind: 'angle', name: 'adjacent', values: [125] })).toContain('der andere Winkel 55°');
    expect(facts({ kind: 'angle', name: 'triangle', values: [50, 60] })).toContain('γ = 70°');
    expect(facts({ kind: 'grid', name: 'line', range: [-4, 6, -3, 7], values: [0, 1, 2, 5] })).toContain('Steigung 2, y-Achsenabschnitt 1');
    expect(facts({ kind: 'grid', name: 'cells', values: [1, 1, 7, 1, 7, 3, 4, 3, 4, 5, 1, 5] })).toContain('Fläche 18 Häuschen, Umfang 20 Häuschenlängen');
    expect(facts({ kind: 'dots', values: [7, 8, 5] })).toContain('7 · 8 = 56 (7 · 5 + 7 · 3)');
    expect(facts({ kind: 'ruler', values: [2, 11.5] })).toContain('9,5 cm lang');
    expect(facts({ kind: 'money', values: [20, 5, 2, 0.5, 0.2] })).toContain('zusammen 27,7 Franken');
    expect(facts({ kind: 'thermometer', values: [-6], range: [-20, 30, 2] })).toContain('es zeigt -6 °C');
    // What is read out instead of the picture does not give the answer away.
    const alt = (patch: Record<string, unknown>) => figureAlt(toFigure(flat(patch))!);
    expect(alt({ kind: 'thermometer', values: [-6], range: [-20, 30, 2] })).toBe('Thermometer mit einer Skala von -20 bis 30 Grad Celsius');
    expect(alt({ kind: 'angle', name: 'protractor', values: [65] })).toBe('Ein Winkel auf einem Winkelmesser');
    expect(alt({ kind: 'ruler', values: [2, 11.5] })).not.toContain('9,5');
  });

  it('draws every picture of geometry and arithmetic as well-formed SVG', () => {
    const samples: Record<string, unknown>[] = [
      ...['rectangle', 'triangle', 'triangle_iso', 'triangle_any', 'parallelogram'].map((name) => ({ kind: 'shape', name, values: [7, 4], labels: ['7 cm', '4 cm', '<s>'] })),
      { kind: 'shape', name: 'square', values: [6], unit: 'cm' },
      { kind: 'shape', name: 'triangle_equi', values: [5], labels: ['5 cm', 'h'] },
      { kind: 'shape', name: 'trapezoid', values: [9, 5, 4], unit: 'cm' },
      { kind: 'shape', name: 'trapezoid', values: [4, 9, 4], unit: 'cm' },
      { kind: 'shape', name: 'rhombus', values: [8, 6], labels: ['e', 'f', 'a'] },
      { kind: 'shape', name: 'circle', values: [5], labels: ['r'] },
      { kind: 'shape', name: 'circle_d', values: [10], labels: ['d'] },
      { kind: 'shape', name: 'lshape', values: [8, 6, 3, 2], unit: 'm' },
      ...[20, 90, 135, 180, 250, 340].map((degrees) => ({ kind: 'angle', name: 'single', values: [degrees], labels: ['α'] })),
      ...[0, 65, 180].map((degrees) => ({ kind: 'angle', name: 'protractor', values: [degrees] })),
      { kind: 'angle', name: 'adjacent', values: [125], labels: ['125°', 'α'] },
      { kind: 'angle', name: 'triangle', values: [50, 60], labels: ['50°', '60°', 'γ'] },
      { kind: 'angle', name: 'triangle', values: [15, 150], labels: ['α', 'β', 'γ'] },
      ...['cube', 'sphere'].map((name) => ({ kind: 'solid', name, values: [4], labels: ['4 cm'] })),
      ...['cylinder', 'cone', 'pyramid'].map((name) => ({ kind: 'solid', name, values: [3, 8], labels: ['3 cm', '8 cm'] })),
      ...['cuboid', 'prism'].map((name) => ({ kind: 'solid', name, values: [8, 4, 3], unit: 'cm' })),
      { kind: 'solid', name: 'cuboid', values: [1, 1, 500] },
      ...['points', 'polygon', 'path', 'cells'].map((name) => ({ kind: 'grid', name, range: [0, 10, 0, 8], values: [1, 1, 7, 1, 9, 5, 3, 5], labels: ['A', 'B', 'C', 'D'] })),
      { kind: 'grid', name: 'line', range: [-4, 6, -3, 7], values: [0, 1, 2, 5], labels: ['P', 'Q'] },
      { kind: 'grid', name: 'line', range: [-4, 6, -3, 7], values: [2, 1, 2, 5] },
      { kind: 'grid', name: 'line', range: [-10, 10, -10, 10], values: [-3, 4, 5, 4] },
      { kind: 'wall', values: [3, 5, 7] },
      { kind: 'wall', values: [1.5, 2.5, 4, 0.5, 3] },
      { kind: 'dots', values: [10, 10, 5] },
      { kind: 'dots', values: [1, 1] },
      { kind: 'fraction', name: 'grid', values: [100, 37] },
      { kind: 'thermometer', values: [-6], range: [-20, 30, 2] },
      { kind: 'thermometer', values: [37.5], range: [35, 42, 0.5] },
      { kind: 'ruler', values: [0, 7.4] },
      { kind: 'ruler', values: [2, 15] },
      { kind: 'money', values: [1000, 200, 100, 50, 20, 10, 5, 2, 1, 0.5, 0.2, 0.1] },
      { kind: 'money', values: [0.05] },
    ];
    for (const sample of samples) {
      const label = JSON.stringify(sample);
      const figure = toFigure(flat(sample));
      expect(figure, label).not.toBeNull();
      const svg = figureSvg(figure!);
      expect(wellFormed(svg), label).toBe(true);
      expect(svg, label).not.toMatch(/NaN|Infinity|undefined/);
      expect(figureSize(svg).height, label).toBeGreaterThan(40);
      expect(figureSize(svg).height, label).toBeLessThan(460);
      // Stored and read back, it is the same picture.
      expect(toFigure(figure), label).toEqual(figure);
    }
    // Text of the AI cannot become markup.
    expect(figureSvg(toFigure(flat({ kind: 'shape', name: 'rectangle', values: [7, 4], labels: ['<b>7', '4 & 5'] }))!)).toContain('&lt;b&gt;7');
    // The protractor shows the scale, not the answer; the wall shows numbers of bricks, not their values.
    expect(figureSvg(toFigure(flat({ kind: 'angle', name: 'protractor', values: [65] }))!)).not.toContain('>65<');
    expect(figureSvg(toFigure(flat({ kind: 'wall', values: [3, 5, 7] }))!)).not.toContain('>20<');
  });
});

describe('drawing', () => {
  const figures: TaskFigure[] = [
    { kind: 'bar', title: 'Lieblingstiere <3 & mehr', unit: 'Kinder', labels: ['Hund', 'Katze', 'Pferd'], values: [9, 6, 3] },
    { kind: 'line', title: '', unit: '°C', labels: ['Mo', 'Di', 'Mi', 'Do'], values: [4, 7.5, 6, 9] },
    { kind: 'pie', title: 'Schulweg', unit: 'Kinder', labels: ['zu Fuss', 'Velo', 'Bus'], values: [12, 6, 6] },
    { kind: 'numberline', from: 0, to: 1, step: 0.1, marks: [0.3, 0.8] },
    { kind: 'fraction', shape: 'circle', parts: 8, filled: 3 },
    { kind: 'fraction', shape: 'bar', parts: 5, filled: 2 },
    { kind: 'clock', hour: 15, minute: 45 },
    { kind: 'shape', shape: 'rectangle', values: [8, 5], labels: ['8 cm', '5 cm'] },
    { kind: 'shape', shape: 'triangle', values: [4, 3], labels: ['4 cm', '3 cm', '?'] },
    { kind: 'shape', shape: 'circle', values: [3], labels: ['r = 3 cm'] },
  ];

  it('gives well-formed SVG for every kind of graphic, with text made safe', () => {
    for (const figure of figures) {
      const svg = figureSvg(figure);
      expect(wellFormed(svg), figure.kind).toBe(true);
      expect(figureSize(svg).width, figure.kind).toBeGreaterThan(100);
      expect(svg, figure.kind).not.toContain('NaN');
    }
    expect(figureSvg(figures[0]!)).toContain('Lieblingstiere &lt;3 &amp; mehr');
  });

  it('shows what is asked for only as a picture', () => {
    // The marks of a number line are letters, the clock has no digital time, the fraction no numbers.
    const line = figureSvg(figures[3]!);
    expect(line).toContain('>A<');
    expect(line).toContain('>B<');
    expect(figureAlt(figures[3]!)).toBe('Zahlenstrahl von 0 bis 1 in Schritten von 0,1, mit den Marken A bis B');
    expect(figureFacts(figures[3]!)).toContain('A = 0,3, B = 0,8');
    expect(figureAlt(figures[6]!)).toBe('Uhr mit Zeigern');
    expect(figureFacts(figures[6]!)).toBe('Uhr, sie zeigt 15:45 Uhr');
    expect(figureAlt(figures[4]!)).not.toContain('3');
    expect(figureFacts(figures[4]!)).toBe('Kreis aus 8 gleichen Teilen, 3 davon gefärbt');
    // Bars and lines are read out with their values – that is what they show.
    expect(figureAlt(figures[1]!)).toBe('Liniendiagramm in °C: Mo 4, Di 7,5, Mi 6, Do 9');
    // A pie shows shares: its values are nowhere in the picture, only the size of the slices.
    const pie = figureSvg(figures[2]!);
    expect(pie).toContain('>zu Fuss<');
    expect(pie).not.toMatch(/>[^<]*\d[^<]*<\/text>/);
    expect(figureAlt(figures[2]!)).toBe('Kreisdiagramm «Schulweg»: zu Fuss (etwa 50 % des Kreises), Velo (etwa 25 % des Kreises), Bus (etwa 25 % des Kreises)');
    expect(figureFacts(figures[2]!)).toContain('«Velo» = 6 Kinder');
  });

  it('draws graphics made of texts and keeps what is asked for out of the picture', () => {
    const texts: TextFigure[] = [
      toFigure(flat({ kind: 'timeline', title: 'Die Römer', labels: ['Gründung Roms', 'Beginn der Republik', 'Ende Westroms'], values: [-753, -509, 476], marks: ['Beginn der Republik'] })),
      toFigure(flat({ kind: 'chain', title: 'Nahrungskette', labels: ['Gras', 'Hase', 'Fuchs'], marks: ['Hase'] })),
      toFigure(flat({ kind: 'chain', labels: ['Vorschlag von Bundesrat oder Parlament', 'Beratung in beiden Räten', 'Schlussabstimmung & Referendum'], marks: ['Beratung in beiden Räten'] })),
      toFigure(flat({ kind: 'cycle', labels: ['Ei', 'Raupe', 'Puppe', 'Schmetterling'], marks: ['Puppe'] })),
      toFigure(flat({ kind: 'tree', title: 'Wirbeltiere', labels: ['Fische', 'Amphibien', 'Vögel'], marks: ['Amphibien'] })),
      toFigure(flat({ kind: 'table', labels: ['Person', 'Form'], rows: ['je | suis', 'tu | es'], marks: ['es'] })),
    ] as TextFigure[];
    for (const figure of texts) {
      const svg = figureSvg(figure);
      const hidden = figure.items[figure.hidden[0]!]!;
      expect(wellFormed(svg), figure.kind).toBe(true);
      expect(svg, figure.kind).not.toContain('NaN');
      expect(svg, figure.kind).not.toContain(`>${hidden}<`);
      expect(svg, figure.kind).toContain('font-weight="700" fill="#2b2540">1</text>');
      expect(figureAlt(figure), figure.kind).not.toContain(hidden);
      expect(figureAlt(figure), figure.kind).toContain('Nummer 1');
      expect(figureFacts(figure), figure.kind).toContain(`Nummer 1 = ${hidden}`);
    }
    expect(figureSvg(texts[0]!)).toContain('>753 v. Chr.<');
    expect(figureAlt(texts[0]!)).toBe('Zeitstrahl «Die Römer»: 753 v. Chr. Gründung Roms; 509 v. Chr. Nummer 1; 476 Ende Westroms');
    expect(figureSvg(texts[2]!)).toContain('Schlussabstimmung &amp; Referendum');
    expect(figureAlt(texts[3]!)).toBe('Kreislauf: Ei → Raupe → Nummer 1 → Schmetterling → zurück zum Anfang');
    expect(figureAlt(texts[5]!)).toBe('Tabelle mit den Spalten Person | Form: je | suis; tu | Nummer 1');
    // Long texts are broken into lines; what does not fit ends with «…».
    expect(wrapText('Beratung im Nationalrat und im Ständerat', 20, 2)).toEqual(['Beratung im', 'Nationalrat und im…']);
    expect(wrapText('Donaudampfschifffahrtsgesellschaft', 12, 1)).toEqual(['Donaudampfsc…']);
    expect(wrapText('Kurz', 12, 2)).toEqual(['Kurz']);
  });

  it('chooses round steps for axes', () => {
    expect(niceStep(12, 6)).toBe(2);
    expect(niceStep(100, 10)).toBe(10);
    expect(niceStep(7, 6)).toBe(2);
    expect(niceStep(0.9, 6)).toBeCloseTo(0.2);
    expect(niceStep(2300, 6)).toBe(500);
  });
});
