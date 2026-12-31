// The closed list of the map file (specs/020-calidad-visual/data-model.md, "Mapa de Ubicación"), written here on its own
// so the CLI is checked against the contract and not against the code of the template.
const PATHS = ['park', 'water', 'rail', 'minor', 'mid', 'major'];
const OPEN = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 800" aria-hidden="true">';
const PATH = /^<path class="([a-z]+)" d="(M[Mmlz0-9,\- ]*)"\/>/;
const NAMES = /^<g class="names">((?:<text [^<>]*>[^<>]*<\/text>)+)<\/g>/;
const TEXT = /<text x="(-?\d+)" y="(-?\d+)" transform="rotate\((-?\d+(?:\.\d+)?) (-?\d+) (-?\d+)\)">([^<>]*)<\/text>/g;

/** What in `svg` is not in the contract; [] when it holds. */
export function contractProblems(svg: string): string[] {
  const problems: string[] = [];
  if (new TextEncoder().encode(svg).length > 40 * 1024) problems.push('is larger than 40 KB');
  if (!svg.startsWith(OPEN)) return [...problems, 'has another root'];
  let rest = svg.slice(OPEN.length);
  let last = -1;
  for (let match = PATH.exec(rest); match; match = PATH.exec(rest)) {
    const order = PATHS.indexOf(match[1] as string);
    if (order <= last) problems.push(`has ${match[1]} unknown, repeated or out of order`);
    last = order;
    rest = rest.slice(match[0].length);
  }
  const names = NAMES.exec(rest);
  if (names) {
    rest = rest.slice(names[0].length);
    const texts = [...(names[1] as string).matchAll(TEXT)];
    if (texts.map(([whole]) => whole).join('') !== names[1]) problems.push('has a name with another shape');
    if (texts.length > 7) problems.push('has more than 7 names');
    for (const [, x, y, , cx, cy, raw = ''] of texts) {
      if (x !== cx || y !== cy) problems.push('has a name turned around another point');
      if (/&(?!amp;|lt;|gt;)/.test(raw)) problems.push('has a name with an entity of another kind');
      const text = raw.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&');
      const length = [...text].length;
      if (length < 1 || length > 40 || text.trim() !== text || /[\p{C}\p{Default_Ignorable_Code_Point}]/u.test(text))
        problems.push(`has a name that is not 1 to 40 visible characters: ${JSON.stringify(text)}`);
    }
  }
  if (rest !== '</svg>') problems.push(`has something else: ${rest.slice(0, 60)}`);
  return problems;
}

/** The names of a map file, as they are read. */
export const namesOf = (svg: string): string[] =>
  [...svg.matchAll(TEXT)].map((match) =>
    (match[6] as string).replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&amp;', '&'),
  );

/** Where each name is: its text, centre and angle. */
export const labelsOf = (svg: string) =>
  [...svg.matchAll(TEXT)].map((match) => ({
    text: match[6] as string,
    x: Number(match[1]),
    y: Number(match[2]),
    angle: Number(match[3]),
  }));

/** The `d` of a class, or undefined when the drawing does not have it. */
export const pathOf = (svg: string, name: string): string | undefined =>
  new RegExp(`<path class="${name}" d="([^"]*)"/>`).exec(svg)?.[1];
