import { describe, expect, it } from 'vitest';
import { DIAGRAMS } from './diagrams.ts';
import { diagramsFor, figureAlt, figureFacts, figureSize, figureSvg, getDiagram, graphicsFor, markedParts, niceStep, picturesFor, toFigure, type TaskFigure } from './figures.ts';

const flat = (patch: Record<string, unknown>) => ({ kind: 'none', name: '', marks: [], title: '', unit: '', labels: [], values: [], range: [], ...patch });

/** Roughly: every tag that opens also closes, nothing is left unescaped. */
function wellFormed(svg: string): boolean {
  const open = (svg.match(/<[a-zA-Z][^>]*[^/]>/g) ?? []).length;
  const close = (svg.match(/<\/[a-zA-Z]+>/g) ?? []).length;
  return svg.startsWith('<svg') && svg.endsWith('</svg>') && open === close && !/&(?!amp;|lt;|gt;|quot;)/.test(svg);
}

describe('the library of diagrams', () => {
  it('has diagrams of the human body, each with parts that can be told apart', () => {
    expect(DIAGRAMS.map((d) => d.id)).toEqual(['gelenk', 'arm', 'skelett', 'zahn', 'auge', 'ohr', 'herz', 'atmung', 'verdauung']);
    for (const diagram of DIAGRAMS) {
      expect(diagram.parts.length, diagram.id).toBeGreaterThanOrEqual(6);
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

  it('finds graphics from numbers for mathematics and data', () => {
    expect(graphicsFor('Brüche erweitern und kürzen')).toEqual(['fraction']);
    expect(graphicsFor('Bruchrechnen: Zähler und Nenner')).toEqual(['fraction']);
    expect(graphicsFor('Daten und Diagramme lesen')).toEqual(['bar', 'line', 'pie']);
    expect(graphicsFor('Prozentrechnen')).toEqual(['pie']);
    expect(graphicsFor('Die Uhr: Zeit ablesen')).toEqual(['clock']);
    expect(graphicsFor('Uhrzeiten und Zeitspannen')).toEqual(['clock']);
    expect(graphicsFor('Fläche und Umfang von Rechtecken')).toEqual(['shape']);
    expect(graphicsFor('Der Kreis: Radius und Durchmesser')).toEqual(['shape']);
    expect(graphicsFor('Negative Zahlen am Zahlenstrahl')).toEqual(['numberline']);
    expect(graphicsFor('Zahlen runden im Zahlenraum bis 1000')).toEqual(['numberline']);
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
    expect(picturesFor(topic, []).diagrams.map((d) => d.id)).toEqual(['auge']);
    expect(picturesFor(topic, ['a']).diagrams.map((d) => d.id)).toEqual(['auge']);
    expect(picturesFor(topic, ['b'])).toEqual({ diagrams: [], graphics: [] });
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

  it('chooses round steps for axes', () => {
    expect(niceStep(12, 6)).toBe(2);
    expect(niceStep(100, 10)).toBe(10);
    expect(niceStep(7, 6)).toBe(2);
    expect(niceStep(0.9, 6)).toBeCloseTo(0.2);
    expect(niceStep(2300, 6)).toBe(500);
  });
});
