// The name of a member as the scenes of Equipo set it (team/Escena and team/Letras; US-27): in one or two lines, at the
// size that lets the longest line fit, with the initials that stand for a missing portrait.

export interface NameLines {
  lines: string[];
  /** The longer the longest line, the smaller it is set, so it always fits. */
  size: 'xl' | 'l' | 'm' | 's';
  initials: string;
}

export function nameLines(name: string): NameLines {
  const [first = '', ...rest] = name.trim().split(/\s+/);
  const lines = rest.length > 0 ? [first, rest.join(' ')] : [first];
  const longest = Math.max(...lines.map((line) => [...line].length));
  return {
    lines,
    size: longest <= 6 ? 'xl' : longest <= 9 ? 'l' : longest <= 14 ? 'm' : 's',
    initials: lines.map((line) => line.match(/\p{L}/u)?.[0] ?? '').join(''),
  };
}

/** A scene gives each person a screen: from 2 people to 6. */
export const fitsScene = (people: number): boolean => people >= 2 && people <= 6;
