/*
 * Makes the maps of «Aufgaben» (shared/diagrams/karten.ts) from geodata – the shapes are never drawn by hand.
 *
 *   node scripts/make-maps.mts <folder> [--check]
 *
 * <folder> holds four files:
 *   che.topo.json         the cantons of Switzerland – from the npm package «datamaps» (src/js/data), MIT licence
 *   countries-50m.json    from the npm package «world-atlas», ISC licence, made from Natural Earth (public domain)
 *   countries-110m.json   the same, coarser
 *   land-110m.json        the same: the coastlines
 * (`npm pack datamaps world-atlas` and unpack.) Not used: «swiss-maps» – its data may not be used commercially.
 *
 * Names, other accepted names and the sentences about each part are written here. With --check the script
 * only prints which numbers do not fit into their area, so their place can be set by hand in TAGS below.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

type Point = [number, number];
type Ring = Point[];
interface Topology {
  transform: { scale: [number, number]; translate: [number, number] };
  arcs: [number, number][][];
  objects: Record<string, { geometries: { type: string; id?: string; properties?: { name?: string }; arcs: any }[] }>;
}

const folder = process.argv[2];
if (!folder) throw new Error('usage: node scripts/make-maps.mts <folder with the geodata> [--check]');
const check = process.argv.includes('--check');
const read = (name: string) => JSON.parse(readFileSync(path.join(folder, name), 'utf8')) as Topology;

const INK = '#2b2540';
const SEA = '#d6eefb';
const r1 = (value: number) => Math.round(value * 10) / 10;

/* ------------------------------------------------------------- geometry */

/** The arcs of a topology as longitude and latitude. */
function decode(topology: Topology): Point[][] {
  const [kx, ky] = topology.transform.scale;
  const [dx, dy] = topology.transform.translate;
  return topology.arcs.map((arc) => {
    let [x, y] = [0, 0];
    return arc.map(([ax, ay]) => {
      x += ax;
      y += ay;
      return [x * kx + dx, y * ky + dy] as Point;
    });
  });
}

/** The polygons of a geometry, each a list of rings, each ring a list of arc numbers. */
function polygonsOf(geometry: { type: string; arcs: any }): number[][][] {
  return geometry.type === 'Polygon' ? [geometry.arcs] : geometry.type === 'MultiPolygon' ? geometry.arcs : [];
}

/** Douglas–Peucker: drops points that lie closer than `tolerance` to the line of their neighbours. */
function simplify(points: Point[], tolerance: number): Point[] {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = points[a]!;
    const [bx, by] = points[b]!;
    const length = Math.hypot(bx - ax, by - ay);
    let [worst, index] = [0, -1];
    for (let i = a + 1; i < b; i++) {
      // A closed arc (an island) starts and ends at the same point: then the distance to that point counts.
      const distance = length < 1e-9 ? Math.hypot(points[i]![0] - ax, points[i]![1] - ay) : Math.abs((bx - ax) * (ay - points[i]![1]) - (ax - points[i]![0]) * (by - ay)) / length;
      if (distance > worst) [worst, index] = [distance, i];
    }
    if (index >= 0 && worst > tolerance) {
      keep[index] = 1;
      stack.push([a, index], [index, b]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

const area = (ring: Ring) => Math.abs(ring.reduce((sum, [x, y], i) => sum + x * ring[(i + 1) % ring.length]![1] - ring[(i + 1) % ring.length]![0] * y, 0)) / 2;

/** Keeps the part of a ring on one side of a line (Sutherland–Hodgman for one edge). */
function clip(ring: Ring, inside: (p: Point) => boolean, cut: (a: Point, b: Point) => Point): Ring {
  const result: Ring = [];
  for (let i = 0; i < ring.length; i++) {
    const [a, b] = [ring[i]!, ring[(i + 1) % ring.length]!];
    if (inside(a)) result.push(a);
    if (inside(a) !== inside(b)) result.push(cut(a, b));
  }
  return result;
}
const cutX = (x: number) => (a: Point, b: Point): Point => [x, a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])];
const cutY = (y: number) => (a: Point, b: Point): Point => [a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]), y];

/** Keeps what lies inside a rectangle. */
function clipBox(ring: Ring, [x0, y0, x1, y1]: [number, number, number, number]): Ring {
  let result = clip(ring, (p) => p[0] >= x0, cutX(x0));
  result = clip(result, (p) => p[0] <= x1, cutX(x1));
  result = clip(result, (p) => p[1] >= y0, cutY(y0));
  return clip(result, (p) => p[1] <= y1, cutY(y1));
}

/** A number of a path, as short as it can be written: «.5», «-.5», «12». */
const short = (value: number) => String(r1(value)).replace(/^(-?)0\./, '$1.');

/** Rings as an SVG path – with relative steps, which keeps the maps small. */
function pathOf(rings: Ring[]): string {
  return rings
    .map((ring) => {
      const points: Point[] = [];
      for (const [x, y] of ring) {
        const point: Point = [r1(x), r1(y)];
        const last = points[points.length - 1];
        if (!last || last[0] !== point[0] || last[1] !== point[1]) points.push(point);
      }
      if (points.length < 3) return '';
      let d = `M${short(points[0]![0])},${short(points[0]![1])}`;
      for (let i = 1; i < points.length; i++) {
        const [dx, dy] = [short(points[i]![0] - points[i - 1]![0]), short(points[i]![1] - points[i - 1]![1])];
        d += `l${dx}${dy.startsWith('-') ? '' : ','}${dy}`;
      }
      return `${d}z`;
    })
    .join('');
}

/**
 * A ring that crosses the date line (Russia's far east, Fiji) is cut there: without this its outline would
 * run across the whole map. Returns the ring unchanged, or its two halves.
 */
function splitAtDateLine(ring: Ring): Ring[] {
  // Unroll: where the longitude jumps from +180 to −180 (or back), carry on beyond the edge.
  let offset = 0;
  const unrolled: Ring = [ring[0]!];
  for (let i = 1; i < ring.length; i++) {
    const step = ring[i]![0] - ring[i - 1]![0];
    if (step > 180) offset -= 360;
    else if (step < -180) offset += 360;
    unrolled.push([ring[i]![0] + offset, ring[i]![1]]);
  }
  const lons = unrolled.map((p) => p[0]);
  const [west, east] = [Math.min(...lons), Math.max(...lons)];
  // Antarctica runs once around the pole and does not come back: it stays as it is.
  if (offset !== 0 || (west >= -180 && east <= 180)) return [ring];
  const shift = Math.round((west + east) / 2 / 360) * 360;
  const moved = unrolled.map(([lon, lat]) => [lon - shift, lat] as Point);
  return [
    clip(clip(moved, (p) => p[0] <= 180, cutX(180)), (p) => p[0] >= -180, cutX(-180)),
    clip(moved, (p) => p[0] >= 180, cutX(180)).map(([lon, lat]) => [lon - 360, lat] as Point),
    clip(moved, (p) => p[0] <= -180, cutX(-180)).map(([lon, lat]) => [lon + 360, lat] as Point),
  ].filter((half) => half.length >= 3);
}

function insideRings(rings: Ring[], [x, y]: Point): boolean {
  let inside = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]!;
      const [xj, yj] = ring[j]!;
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
  }
  return inside;
}

function edgeDistance(rings: Ring[], [x, y]: Point): number {
  let best = Infinity;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [ax, ay] = ring[j]!;
      const [bx, by] = ring[i]!;
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2 || 1e-9)));
      best = Math.min(best, Math.hypot(x - (ax + t * (bx - ax)), y - (ay + t * (by - ay))));
    }
  }
  return best;
}

/** The point of a polygon that is farthest from its edge, and how far that is – where a number has most room. */
function innermost(rings: Ring[]): { point: Point; room: number } {
  const xs = rings[0]!.map((p) => p[0]);
  const ys = rings[0]!.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let best = { point: [(x0 + x1) / 2, (y0 + y1) / 2] as Point, room: 0 };
  const step = Math.max(0.5, Math.min(x1 - x0, y1 - y0) / 60);
  for (let x = x0; x <= x1; x += step) {
    for (let y = y0; y <= y1; y += step) {
      if (!insideRings(rings, [x, y])) continue;
      const room = edgeDistance(rings, [x, y]);
      if (room > best.room) best = { point: [x, y], room };
    }
  }
  return { point: [Math.round(best.point[0]), Math.round(best.point[1])], room: best.room };
}

/* ----------------------------------------------------------- projection */

const RAD = Math.PI / 180;

/** A small country: degrees are squeezed along the east–west axis by the cosine of its latitude. */
const flat = (latitude: number) => ([lon, lat]: Point): Point => [lon * Math.cos(latitude * RAD), -lat];

/** Natural Earth I – a world map with gentle curves (the formula of d3-geo). */
function naturalEarth([lon, lat]: Point): Point {
  const [l, p] = [lon * RAD, lat * RAD];
  const [p2, p4] = [p * p, p ** 4];
  return [l * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4))), -p * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)))];
}

/** Lambert's equal-area projection around a point: a continent keeps its familiar shape. */
const azimuthal = (lon0: number, lat0: number) => ([lon, lat]: Point): Point => {
  const [l, p, p0] = [(lon - lon0) * RAD, lat * RAD, lat0 * RAD];
  const k = Math.sqrt(2 / (1 + Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(l)));
  return [k * Math.cos(p) * Math.sin(l), -k * (Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(l))];
};

/** Fits projected coordinates into a box: returns the function from longitude/latitude to pixels. */
function fit(project: (p: Point) => Point, [west, south, east, north]: [number, number, number, number], [left, top, width]: [number, number, number]) {
  const corners = [project([west, south]), project([east, north]), project([west, north]), project([east, south]), project([(west + east) / 2, north]), project([(west + east) / 2, south]), project([west, (south + north) / 2]), project([east, (south + north) / 2])];
  const [x0, x1] = [Math.min(...corners.map((c) => c[0])), Math.max(...corners.map((c) => c[0]))];
  const [y0, y1] = [Math.min(...corners.map((c) => c[1])), Math.max(...corners.map((c) => c[1]))];
  const scale = width / (x1 - x0);
  return { to: (p: Point): Point => [left + (project(p)[0] - x0) * scale, top + (project(p)[1] - y0) * scale], height: (y1 - y0) * scale };
}

/** The rings of a geometry in pixels; arcs are simplified one by one, so neighbours keep a common border. */
function ringsIn(topology: Topology, arcs: Point[][], to: (p: Point) => Point, tolerance: number) {
  const cache = new Map<number, Point[]>();
  const arc = (i: number) => {
    const index = i < 0 ? ~i : i;
    if (!cache.has(index)) cache.set(index, simplify(arcs[index]!.map(to), tolerance));
    return i < 0 ? [...cache.get(index)!].reverse() : cache.get(index)!;
  };
  return (geometry: { type: string; arcs: any }): Ring[][] => polygonsOf(geometry).map((polygon) => polygon.map((ring) => ring.flatMap((i, n) => (n === 0 ? arc(i) : arc(i).slice(1)))));
}

/* ---------------------------------------------------------------- parts */

interface Part {
  id: string;
  name: string;
  accepted: string[];
  info: string;
  at: Point;
  tag: Point;
}

const problems: string[] = [];

/** Where the pointer ends and where the number stands: on the area if it has room, else at the place set by hand. */
function place(map: string, id: string, rings: Ring[] | null, tags: Record<string, Point | [number, number, number, number]>): { at: Point; tag: Point } {
  const set = tags[id];
  // A continent or an ocean: the number simply stands where it was put.
  if (!rings) {
    if (!set) problems.push(`${map}/${id}: needs its place set by hand`);
    return set ? { tag: [set[0], set[1]], at: [set[2] ?? set[0], set[3] ?? set[1]] } : { at: [20, 20], tag: [20, 20] };
  }
  const { point, room } = innermost(rings);
  // A number set by hand stands on its area if it lies inside – then no pointer is needed.
  if (set?.length === 4) return { at: [set[2], set[3]], tag: [set[0], set[1]] };
  if (set) return insideRings(rings, set as Point) && edgeDistance(rings, set as Point) > 5 ? { at: set as Point, tag: set as Point } : { at: point, tag: set as Point };
  if (room < 12.5) problems.push(`${map}/${id}: only ${r1(room)} px of room around (${point}) – set its number by hand`);
  return { at: point, tag: point };
}

/* ----------------------------------------------------------- Switzerland */

const CANTONS: Record<string, [name: string, capital: string, accepted: string[]]> = {
  ZH: ['Zürich', 'Zürich', []],
  BE: ['Bern', 'Bern', ['Berne']],
  LU: ['Luzern', 'Luzern', ['Lucerne']],
  UR: ['Uri', 'Altdorf', []],
  SZ: ['Schwyz', 'Schwyz', []],
  OW: ['Obwalden', 'Sarnen', []],
  NW: ['Nidwalden', 'Stans', []],
  GL: ['Glarus', 'Glarus', []],
  ZG: ['Zug', 'Zug', []],
  FR: ['Freiburg', 'Freiburg', ['Fribourg']],
  SO: ['Solothurn', 'Solothurn', []],
  BS: ['Basel-Stadt', 'Basel', ['Basel Stadt', 'Baselstadt']],
  BL: ['Basel-Landschaft', 'Liestal', ['Basel Landschaft', 'Baselland', 'Basel-Land', 'Baselbiet']],
  SH: ['Schaffhausen', 'Schaffhausen', []],
  AR: ['Appenzell Ausserrhoden', 'Herisau', ['Ausserrhoden', 'Appenzell AR', 'Appenzell A. Rh.']],
  AI: ['Appenzell Innerrhoden', 'Appenzell', ['Innerrhoden', 'Appenzell AI', 'Appenzell I. Rh.']],
  SG: ['St. Gallen', 'St. Gallen', ['Sankt Gallen', 'St Gallen']],
  GR: ['Graubünden', 'Chur', ['Grischun', 'Grigioni', 'Bünden']],
  AG: ['Aargau', 'Aarau', []],
  TG: ['Thurgau', 'Frauenfeld', []],
  TI: ['Tessin', 'Bellinzona', ['Ticino']],
  VD: ['Waadt', 'Lausanne', ['Vaud', 'Waadtland']],
  VS: ['Wallis', 'Sitten', ['Valais']],
  NE: ['Neuenburg', 'Neuenburg', ['Neuchâtel', 'Neuchatel']],
  GE: ['Genf', 'Genf', ['Genève', 'Geneve']],
  JU: ['Jura', 'Delsberg', []],
};
/** The order children learn them in: as in the Federal Constitution. */
const CANTON_ORDER = Object.keys(CANTONS);

const TINTS = ['#ffe3ea', '#dff4ff', '#fff3c4', '#e2f8df', '#eee3ff', '#ffe9d6'];

/** Numbers that do not fit into their canton: [x, y] of the number; the pointer ends inside the canton. */
const TAGS: Record<string, Record<string, Point | [number, number, number, number]>> = {
  schweiz: {
    // Along the northern border, from west to east.
    NE: [38, 118],
    JU: [62, 72],
    SO: [104, 26],
    BS: [138, 22],
    BL: [170, 24],
    ZG: [202, 22],
    SH: [232, 18],
    TG: [286, 26],
    AR: [340, 52],
    AI: [356, 96],
    // In the south, where Italy leaves room.
    GE: [34, 262],
    OW: [182, 282],
    NW: [214, 256],
    // Small, but the number still sits on them.
    SZ: [243, 127],
    GL: [271, 137],
    SG: [291, 117],
  },
  nachbarn: {
    // Liechtenstein is a dot: its number stands beside it.
    liechtenstein: [250, 136],
  },
  europa: {
    // On the country, although it is a little small for its number.
    island: [64, 40],
    norwegen: [176, 108],
    grossbritannien: [106, 184],
    tschechien: [198, 216],
    ungarn: [236, 241],
    italien: [172, 262],
    russland: [330, 140],
    // In the sea, pointing at the country.
    daenemark: [146, 134],
    irland: [40, 170],
    niederlande: [134, 168],
    belgien: [70, 222],
    portugal: [16, 268],
    schweiz: [140, 292],
    oesterreich: [206, 286],
    griechenland: [222, 326],
  },
  welt: {
    nordamerika: [86, 48],
    suedamerika: [146, 120],
    europa: [232, 40],
    afrika: [212, 100],
    asien: [300, 60],
    australien: [342, 138],
    antarktis: [244, 200],
    pazifik: [40, 110],
    atlantik: [165, 75],
    indischer_ozean: [285, 128],
    // The Arctic Ocean is a narrow band at the top: the number stands in the Norwegian Sea and points there.
    arktischer_ozean: [184, 27, 246, 11],
  },
};

function switzerland(): string {
  const topology = read('che.topo.json');
  const arcs = decode(topology);
  const [W, top, bottom] = [400, 34, 34];
  const { to, height } = fit(flat(46.8), [5.95, 45.81, 10.5, 47.82], [14, top, W - 28]);
  const H = Math.round(top + height + bottom);
  const rings = ringsIn(topology, arcs, to, 0.25);
  const cantons = topology.objects.che!.geometries.map((geometry) => ({ code: geometry.id!.replace('CH.', ''), geometry, polygons: rings(geometry).map((polygon) => polygon.filter((ring) => area(ring) > 0.4)).filter((polygon) => polygon.length > 0) }));

  // Neighbours share an arc; neighbours never get the same colour.
  const users = new Map<number, string[]>();
  for (const canton of cantons) for (const ring of polygonsOf(canton.geometry).flat()) for (const i of ring) users.set(i < 0 ? ~i : i, [...(users.get(i < 0 ? ~i : i) ?? []), canton.code]);
  const neighbours = new Map<string, Set<string>>(cantons.map((canton) => [canton.code, new Set()]));
  for (const codes of users.values()) for (const a of codes) for (const b of codes) if (a !== b) neighbours.get(a)!.add(b);
  const colour = new Map<string, number>();
  for (const code of [...neighbours.keys()].sort((a, b) => neighbours.get(b)!.size - neighbours.get(a)!.size)) {
    const taken = new Set([...neighbours.get(code)!].map((other) => colour.get(other)));
    colour.set(code, TINTS.findIndex((_, i) => !taken.has(i)));
  }

  const art = cantons
    .map((canton) => `<path d="${pathOf(canton.polygons.flat())}" fill="${TINTS[colour.get(canton.code)!]}" fill-rule="evenodd" stroke="${INK}" stroke-width="1.1" stroke-linejoin="round"/>`)
    .join('');
  const parts: Part[] = CANTON_ORDER.map((code) => {
    const canton = cantons.find((c) => c.code === code);
    if (!canton) throw new Error(`no shape for ${code}`);
    const [name, capital, accepted] = CANTONS[code]!;
    const largest = [...canton.polygons].sort((a, b) => area(b[0]!) - area(a[0]!))[0]!;
    return {
      id: code.toLowerCase(),
      name,
      accepted: [...accepted, code, `Kanton ${name}`],
      info: `Der Kanton ${name} (${code}) hat den Hauptort ${capital}.`,
      ...place('schweiz', code, largest, TAGS.schweiz!),
    };
  });
  return diagram('schweiz', 'Die Kantone der Schweiz', 'Kantone', ['kanton', 'schweizer karte', 'schweizerkarte', 'karte der schweiz', 'geografie der schweiz', 'geographie der schweiz'], W, H, art, parts, 'Karte: datamaps (MIT)');
}

/* ------------------------------------------- Switzerland and its neighbours */

const NEIGHBOURS: Record<string, [id: string, name: string, accepted: string[], info: string, fill: string]> = {
  Switzerland: ['schweiz', 'Schweiz', ['CH', 'Schweizerische Eidgenossenschaft'], 'Die Schweiz liegt mitten in Europa und grenzt an fünf Länder. Die Bundesstadt ist Bern.', '#ffd23f'],
  Germany: ['deutschland', 'Deutschland', ['D', 'DE', 'Bundesrepublik Deutschland'], 'Deutschland liegt im Norden der Schweiz. Die Hauptstadt ist Berlin.', '#dff4ff'],
  France: ['frankreich', 'Frankreich', ['F', 'FR', 'France'], 'Frankreich liegt im Westen der Schweiz. Die Hauptstadt ist Paris.', '#eee3ff'],
  Italy: ['italien', 'Italien', ['I', 'IT', 'Italia'], 'Italien liegt im Süden der Schweiz. Die Hauptstadt ist Rom.', '#e2f8df'],
  Austria: ['oesterreich', 'Österreich', ['A', 'AT', 'Oesterreich'], 'Österreich liegt im Osten der Schweiz. Die Hauptstadt ist Wien.', '#ffe3ea'],
  Liechtenstein: ['liechtenstein', 'Liechtenstein', ['FL', 'LI', 'Fürstentum Liechtenstein'], 'Das Fürstentum Liechtenstein liegt im Osten zwischen der Schweiz und Österreich. Der Hauptort ist Vaduz.', '#ff9a4d'],
};

function neighbours(): string {
  const topology = read('countries-50m.json');
  const arcs = decode(topology);
  const [W, box] = [400, [1.2, 42.6, 16.2, 51.2] as [number, number, number, number]];
  const { to, height } = fit(flat(47), box, [0, 0, W]);
  const H = Math.round(height);
  const rings = ringsIn(topology, arcs, to, 0.3);
  const frame: [number, number, number, number] = [-3, -3, W + 3, H + 3];
  let art = `<rect width="${W}" height="${H}" fill="${SEA}"/>`;
  const parts: Part[] = [];
  const shown = topology.objects.countries!.geometries
    .map((geometry) => ({ name: geometry.properties!.name!, polygons: rings(geometry).map((polygon) => polygon.map((ring) => clipBox(ring, frame)).filter((ring) => ring.length >= 3 && area(ring) > 0.6)).filter((polygon) => polygon.length > 0) }))
    .filter((country) => country.polygons.length > 0);
  // Countries that are not asked for stay grey; the six of the task are drawn above them.
  for (const country of shown.sort((a, b) => Number(a.name in NEIGHBOURS) - Number(b.name in NEIGHBOURS))) {
    const known = NEIGHBOURS[country.name];
    art += `<path d="${pathOf(country.polygons.flat())}" fill="${known ? known[4] : '#eceaf2'}" fill-rule="evenodd" stroke="${INK}" stroke-width="${known ? 1.3 : 0.7}" stroke-linejoin="round"/>`;
  }
  for (const [country, [id, name, accepted, info]] of Object.entries(NEIGHBOURS)) {
    const polygons = shown.find((c) => c.name === country)?.polygons;
    if (!polygons) throw new Error(`no shape for ${country}`);
    const largest = [...polygons].sort((a, b) => area(b[0]!) - area(a[0]!))[0]!;
    parts.push({ id, name, accepted, info, ...place('nachbarn', id, largest, TAGS.nachbarn!) });
  }
  return diagram('nachbarn', 'Die Schweiz und ihre Nachbarländer', 'Länder', ['nachbarländer', 'nachbarland', 'nachbarstaaten', 'nachbarstaat', 'nachbarn der schweiz'], W, H, art, parts, 'Karte: Natural Earth');
}

/* --------------------------------------------------------------- Europe */

/** The countries children are asked for; the others are drawn, but have no number. */
const EUROPE: Record<string, [id: string, name: string, capital: string, accepted: string[]]> = {
  Iceland: ['island', 'Island', 'Reykjavik', []],
  Norway: ['norwegen', 'Norwegen', 'Oslo', []],
  Sweden: ['schweden', 'Schweden', 'Stockholm', []],
  Finland: ['finnland', 'Finnland', 'Helsinki', []],
  Denmark: ['daenemark', 'Dänemark', 'Kopenhagen', ['Daenemark']],
  Ireland: ['irland', 'Irland', 'Dublin', []],
  'United Kingdom': ['grossbritannien', 'Vereinigtes Königreich', 'London', ['Grossbritannien', 'Grossbritannien und Nordirland', 'England', 'UK', 'Vereinigtes Königreich von Grossbritannien und Nordirland']],
  Netherlands: ['niederlande', 'Niederlande', 'Amsterdam', ['Holland']],
  Belgium: ['belgien', 'Belgien', 'Brüssel', []],
  Germany: ['deutschland', 'Deutschland', 'Berlin', []],
  Poland: ['polen', 'Polen', 'Warschau', []],
  France: ['frankreich', 'Frankreich', 'Paris', []],
  Switzerland: ['schweiz', 'Schweiz', 'Bern', []],
  Austria: ['oesterreich', 'Österreich', 'Wien', ['Oesterreich']],
  Czechia: ['tschechien', 'Tschechien', 'Prag', ['Tschechische Republik', 'Tschechei']],
  Hungary: ['ungarn', 'Ungarn', 'Budapest', []],
  Spain: ['spanien', 'Spanien', 'Madrid', []],
  Portugal: ['portugal', 'Portugal', 'Lissabon', []],
  Italy: ['italien', 'Italien', 'Rom', []],
  Greece: ['griechenland', 'Griechenland', 'Athen', []],
  Romania: ['rumaenien', 'Rumänien', 'Bukarest', ['Rumaenien']],
  Ukraine: ['ukraine', 'Ukraine', 'Kiew', []],
  Turkey: ['tuerkei', 'Türkei', 'Ankara', ['Tuerkei']],
  Russia: ['russland', 'Russland', 'Moskau', ['Russische Föderation']],
};
/** Countries of Europe without a number – coloured like the others. Everything else stays grey. */
const EUROPE_MORE =
  'Albania, Andorra, Belarus, Bosnia and Herz., Bulgaria, Croatia, Cyprus, N. Cyprus, Estonia, Kosovo, Latvia, Liechtenstein, Lithuania, Luxembourg, Macedonia, Malta, Moldova, Monaco, Montenegro, San Marino, Serbia, Slovakia, Slovenia, Vatican, Faeroe Is., Isle of Man, Jersey, Guernsey, Åland';

function europe(): string {
  const topology = read('countries-50m.json');
  const arcs = decode(topology);
  const W = 400;
  const { to, height } = fit(azimuthal(14, 52), [-11, 35.5, 40, 70.5], [0, 0, W]);
  const H = Math.round(height);
  const rings = ringsIn(topology, arcs, to, 0.45);
  const frame: [number, number, number, number] = [-3, -3, W + 3, H + 3];
  const european = new Set([...Object.keys(EUROPE), ...EUROPE_MORE.split(', ')]);
  const shown = topology.objects.countries!.geometries
    .map((geometry) => ({
      name: geometry.properties!.name!,
      geometry,
      // On the far side of the globe the projection folds: only the northern half between the Atlantic and
      // the Pacific is drawn; what lies outside the picture is cut off.
      polygons: polygonsOf(geometry)
        .map((polygon, i) => ({ start: arcs[polygon[0]![0]! < 0 ? ~polygon[0]![0]! : polygon[0]![0]!]![0]!, pixels: rings(geometry)[i]! }))
        .filter(({ start }) => start[0] > -60 && start[1] > 0)
        .map(({ start, pixels }) => ({ start, rings: pixels.map((ring) => clipBox(ring, frame)).filter((ring) => ring.length >= 3 && area(ring) > 0.8) }))
        .filter((polygon) => polygon.rings.length > 0),
    }))
    .filter((country) => country.polygons.length > 0);
  // The Crimea is drawn with Russia in the data; by international law it belongs to Ukraine.
  const russia = shown.find((country) => country.name === 'Russia')!;
  const crimea = russia.polygons.filter(({ start }) => start[0] > 32 && start[0] < 37 && start[1] > 44 && start[1] < 46.5);
  russia.polygons = russia.polygons.filter((polygon) => !crimea.includes(polygon));
  shown.find((country) => country.name === 'Ukraine')!.polygons.push(...crimea);

  // Neighbours share an arc; neighbours never get the same colour.
  const users = new Map<number, string[]>();
  for (const country of shown) for (const ring of polygonsOf(country.geometry).flat()) for (const i of ring) users.set(i < 0 ? ~i : i, [...(users.get(i < 0 ? ~i : i) ?? []), country.name]);
  const beside = new Map<string, Set<string>>(shown.map((country) => [country.name, new Set()]));
  for (const names of users.values()) for (const a of names) for (const b of names) if (a !== b) beside.get(a)?.add(b);
  const colour = new Map<string, number>();
  for (const name of [...beside.keys()].filter((n) => european.has(n)).sort((a, b) => beside.get(b)!.size - beside.get(a)!.size)) {
    const taken = new Set([...beside.get(name)!].map((other) => colour.get(other)));
    colour.set(name, Math.max(0, TINTS.findIndex((_, i) => !taken.has(i))));
  }

  let art = `<rect width="${W}" height="${H}" fill="${SEA}"/>`;
  for (const country of shown.sort((a, b) => Number(european.has(a.name)) - Number(european.has(b.name)))) {
    art += `<path d="${pathOf(country.polygons.flatMap((polygon) => polygon.rings))}" fill="${european.has(country.name) ? TINTS[colour.get(country.name)!] : '#eceaf2'}" fill-rule="evenodd" stroke="${INK}" stroke-width="0.8" stroke-linejoin="round"/>`;
  }
  const parts: Part[] = Object.entries(EUROPE).map(([country, [id, name, capital, accepted]]) => {
    const polygons = shown.find((c) => c.name === country)?.polygons.map((polygon) => polygon.rings);
    if (!polygons) throw new Error(`no shape for ${country}`);
    const largest = [...polygons].sort((a, b) => area(b[0]!) - area(a[0]!))[0]!;
    return { id, name, accepted, info: `Die Hauptstadt von ${name === 'Vereinigtes Königreich' ? 'Grossbritannien (Vereinigtes Königreich)' : name === 'Niederlande' ? 'den Niederlanden' : name === 'Ukraine' || name === 'Schweiz' || name === 'Türkei' ? `der ${name}` : name} ist ${capital}.`, ...place('europa', id, largest, TAGS.europa!) };
  });
  return diagram('europa', 'Länder Europas', 'Länder', ['länder europas', 'staaten europas', 'europäische länder', 'europäische staaten', 'europakarte', 'karte von europa', 'länder in europa', 'länder und hauptstädte', 'hauptstädte europas', 'europäische hauptstädte', 'geografie europas', 'geographie europas'], W, H, art, parts, 'Karte: Natural Earth');
}

/* ---------------------------------------------------------------- world */

const CONTINENTS: Record<string, { name: string; accepted: string[]; info: string; fill: string; countries: string }> = {
  nordamerika: {
    name: 'Nordamerika',
    accepted: ['Nord- und Mittelamerika', 'Amerika'],
    info: 'Nordamerika reicht von der Arktis bis nach Panama. Dazu gehören Kanada, die USA, Mexiko, Mittelamerika und Grönland.',
    fill: '#ffd8a8',
    countries: 'Bahamas, Belize, Canada, Costa Rica, Cuba, Dominican Rep., El Salvador, Greenland, Guatemala, Haiti, Honduras, Jamaica, Mexico, Nicaragua, Panama, Puerto Rico, United States of America',
  },
  suedamerika: {
    name: 'Südamerika',
    accepted: ['Amerika'],
    info: 'Südamerika liegt grösstenteils auf der Südhalbkugel. Hier fliesst der Amazonas, und im Westen erheben sich die Anden.',
    fill: '#c9efb5',
    countries: 'Argentina, Bolivia, Brazil, Chile, Colombia, Ecuador, Falkland Is., Guyana, Paraguay, Peru, Suriname, Trinidad and Tobago, Uruguay, Venezuela',
  },
  europa: {
    name: 'Europa',
    accepted: [],
    info: 'Europa ist der zweitkleinste Kontinent. Im Osten bildet das Uralgebirge die Grenze zu Asien. Die Schweiz liegt in Europa.',
    fill: '#ffc2d1',
    countries:
      'Albania, Austria, Belarus, Belgium, Bosnia and Herz., Bulgaria, Croatia, Czechia, Denmark, Estonia, Finland, France, Germany, Greece, Hungary, Iceland, Ireland, Italy, Kosovo, Latvia, Lithuania, Luxembourg, Macedonia, Moldova, Montenegro, Netherlands, Norway, Poland, Portugal, Romania, Serbia, Slovakia, Slovenia, Spain, Sweden, Switzerland, Ukraine, United Kingdom',
  },
  afrika: {
    name: 'Afrika',
    accepted: [],
    info: 'Afrika ist der zweitgrösste Kontinent. Der Äquator verläuft mitten hindurch; im Norden liegt die Wüste Sahara.',
    fill: '#ffe89a',
    countries:
      "Algeria, Angola, Benin, Botswana, Burkina Faso, Burundi, Cameroon, Central African Rep., Chad, Congo, Côte d'Ivoire, Dem. Rep. Congo, Djibouti, Egypt, Eq. Guinea, Eritrea, Ethiopia, Gabon, Gambia, Ghana, Guinea, Guinea-Bissau, Kenya, Lesotho, Liberia, Libya, Madagascar, Malawi, Mali, Mauritania, Morocco, Mozambique, Namibia, Niger, Nigeria, Rwanda, S. Sudan, Senegal, Sierra Leone, Somalia, Somaliland, South Africa, Sudan, Tanzania, Togo, Tunisia, Uganda, W. Sahara, Zambia, Zimbabwe, eSwatini",
  },
  asien: {
    name: 'Asien',
    accepted: [],
    info: 'Asien ist der grösste Kontinent – hier leben die meisten Menschen der Erde. Mit Europa bildet es eine zusammenhängende Landmasse.',
    fill: '#cfc4f5',
    countries:
      'Afghanistan, Armenia, Azerbaijan, Bangladesh, Bhutan, Brunei, Cambodia, China, Cyprus, N. Cyprus, Georgia, India, Indonesia, Iran, Iraq, Israel, Japan, Jordan, Kazakhstan, Kuwait, Kyrgyzstan, Laos, Lebanon, Malaysia, Mongolia, Myanmar, Nepal, North Korea, Oman, Pakistan, Palestine, Philippines, Qatar, Saudi Arabia, South Korea, Sri Lanka, Syria, Taiwan, Tajikistan, Thailand, Timor-Leste, Turkey, Turkmenistan, United Arab Emirates, Uzbekistan, Vietnam, Yemen',
  },
  australien: {
    name: 'Australien',
    accepted: ['Ozeanien', 'Australien und Ozeanien'],
    info: 'Australien ist der kleinste Kontinent. Zusammen mit Neuseeland und den Inseln des Pazifiks spricht man von Ozeanien.',
    fill: '#ffb38a',
    countries: 'Australia, Fiji, New Caledonia, New Zealand, Papua New Guinea, Solomon Is., Vanuatu',
  },
  antarktis: {
    name: 'Antarktis',
    accepted: ['Antarktika', 'Südpol'],
    info: 'Die Antarktis liegt rund um den Südpol und ist fast ganz von Eis bedeckt. Hier leben nur Forscherinnen und Forscher.',
    fill: '#f4f4fa',
    countries: 'Antarctica, Fr. S. Antarctic Lands',
  },
};

/** The oceans: no shape of their own – the number stands in the water. */
const OCEANS: [id: string, name: string, accepted: string[], info: string][] = [
  ['pazifik', 'Pazifik', ['Pazifischer Ozean', 'Stiller Ozean', 'Grosser Ozean'], 'Der Pazifik ist der grösste und tiefste Ozean. Er liegt zwischen Amerika im Osten und Asien und Australien im Westen.'],
  ['atlantik', 'Atlantik', ['Atlantischer Ozean'], 'Der Atlantik liegt zwischen Amerika im Westen und Europa und Afrika im Osten. Er ist der zweitgrösste Ozean.'],
  ['indischer_ozean', 'Indischer Ozean', ['Indik'], 'Der Indische Ozean liegt zwischen Afrika, Asien und Australien. Er ist der drittgrösste Ozean.'],
  ['arktischer_ozean', 'Arktischer Ozean', ['Nordpolarmeer', 'Arktis', 'Arktik', 'Nördliches Eismeer'], 'Der Arktische Ozean liegt rund um den Nordpol. Grosse Teile sind von Eis bedeckt.'],
];

function world(): string {
  const topology = read('countries-110m.json');
  const arcs = decode(topology);
  const [W, top] = [400, 6];
  const { to, height } = fit(naturalEarth, [-180, -90, 180, 90], [4, top, W - 8]);
  const H = Math.round(top + height + 6);
  const tolerance = 0.45;
  // The outline of the whole map: the sea.
  const edge: Ring = [];
  for (let lat = -90; lat <= 90; lat += 5) edge.push(to([-180, lat]));
  for (let lat = 90; lat >= -90; lat -= 5) edge.push(to([180, lat]));
  let art = `<path d="${pathOf([edge])}" fill="${SEA}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>`;

  const continentOf = new Map<string, string>();
  for (const [id, continent] of Object.entries(CONTINENTS)) for (const country of continent.countries.split(', ')) continentOf.set(country, id);
  const shapes: Record<string, Ring[][]> = Object.fromEntries(Object.keys(CONTINENTS).map((id) => [id, []]));
  for (const geometry of topology.objects.countries!.geometries) {
    const name = geometry.properties!.name!;
    for (const polygon of polygonsOf(geometry)) {
      const lonLat = polygon.flatMap((ring) => splitAtDateLine(ring.flatMap((i, n) => (n === 0 ? (i < 0 ? [...arcs[~i]!].reverse() : arcs[i]!) : (i < 0 ? [...arcs[~i]!].reverse() : arcs[i]!).slice(1)))));
      const centre = lonLat[0]!.reduce((sum, p) => [sum[0] + p[0] / lonLat[0]!.length, sum[1] + p[1] / lonLat[0]!.length], [0, 0]);
      const draw = (id: string, rings: Ring[]) => {
        const pixels = rings.map((ring) => simplify(ring.map(to), tolerance)).filter((ring) => ring.length >= 3 && area(ring) > 0.25);
        if (pixels.length) shapes[id]!.push(pixels);
      };
      if (name === 'Russia') {
        // The Ural (about 60° east) parts Europe from Asia.
        draw('europa', lonLat.map((ring) => clip(ring, (p) => p[0] <= 60 && p[0] > 0, cutX(60))).filter((ring) => ring.length >= 3));
        draw('asien', lonLat.map((ring) => clip(ring, (p) => p[0] >= 60 || p[0] < 0, cutX(60))).filter((ring) => ring.length >= 3));
        continue;
      }
      // French Guiana is drawn with France, but lies in South America.
      const id = name === 'France' && centre[0] < -30 ? 'suedamerika' : continentOf.get(name);
      if (!id) {
        problems.push(`welt: no continent for «${name}»`);
        continue;
      }
      draw(id, lonLat);
    }
  }
  // Every country in the colour of its continent; a line of the same colour closes the gaps between them.
  for (const [id, continent] of Object.entries(CONTINENTS)) art += `<path d="${pathOf(shapes[id]!.flat())}" fill="${continent.fill}" stroke="${continent.fill}" stroke-width="0.6" stroke-linejoin="round"/>`;
  // The coasts, from the land without borders.
  const land = read('land-110m.json');
  const landArcs = decode(land);
  const coast = land.objects.land!.geometries
    .flatMap((geometry) => polygonsOf(geometry).flat())
    .flatMap((ring) => splitAtDateLine(ring.flatMap((i, n) => (n === 0 ? (i < 0 ? [...landArcs[~i]!].reverse() : landArcs[i]!) : (i < 0 ? [...landArcs[~i]!].reverse() : landArcs[i]!).slice(1)))))
    .map((ring) => simplify(ring.map(to), tolerance))
    .filter((ring) => ring.length >= 3 && area(ring) > 0.25);
  art += `<path d="${pathOf(coast)}" fill="none" stroke="${INK}" stroke-width="0.8" stroke-linejoin="round"/>`;

  const parts: Part[] = Object.entries(CONTINENTS).map(([id, continent]) => {
    if (shapes[id]!.length === 0) throw new Error(`no shape for ${id}`);
    return { id, name: continent.name, accepted: continent.accepted, info: continent.info, ...place('welt', id, null, TAGS.welt!) };
  });
  for (const [id, name, accepted, info] of OCEANS) parts.push({ id, name, accepted, info, ...place('welt', id, null, TAGS.welt!) });
  return diagram('welt', 'Kontinente und Ozeane', 'Kontinente und Ozeane', ['kontinent', 'erdteil', 'ozean', 'weltmeer', 'weltkarte'], W, H, art, parts, 'Karte: Natural Earth');
}

/* --------------------------------------------------------------- output */

function diagram(id: string, title: string, things: string, keywords: string[], width: number, height: number, art: string, parts: Part[], source: string): string {
  const part = (p: Part) => `      { id: ${JSON.stringify(p.id)}, name: ${JSON.stringify(p.name)}, accepted: ${JSON.stringify(p.accepted)}, info: ${JSON.stringify(p.info)}, at: [${p.at}], tag: [${p.tag}] },`;
  console.log(`${id}: ${width}×${height}, ${parts.length} parts, ${Math.round(art.length / 1024)} KB`);
  return `  {\n    id: ${JSON.stringify(id)},\n    title: ${JSON.stringify(title)},\n    keywords: ${JSON.stringify(keywords)},\n    things: ${JSON.stringify(things)},\n    width: ${width},\n    height: ${height},\n    source: ${JSON.stringify(source)},\n    art: ${JSON.stringify(art)},\n    parts: [\n${parts.map(part).join('\n')}\n    ],\n  },`;
}

const maps = [switzerland(), neighbours(), europe(), world()];
if (problems.length) console.log(`\n${problems.join('\n')}`);
if (!check) {
  const file = `import type { Diagram } from './base.ts';

/*
 * Maps, made from geodata by scripts/make-maps.mts – do not edit by hand: change the script and run it again.
 * Shapes: the cantons from the npm package «datamaps» (MIT licence, © Mark DiMarco); countries and coasts from
 * Natural Earth (public domain) by way of the npm package «world-atlas» (ISC licence, © Michael Bostock). The
 * licence texts are in KARTEN-LIZENZEN.md.
 */

export const KARTEN: Diagram[] = [
${maps.join('\n')}
];
`;
  writeFileSync(path.join(import.meta.dirname, '../shared/diagrams/karten.ts'), file);
  console.log('written: shared/diagrams/karten.ts');
}
