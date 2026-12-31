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

/** The lines the role and the bio take on the narrowest phone, at the most. */
const linesOf = ({ role, bio = '' }: { role: string; bio?: string | undefined }): number =>
  Math.ceil([...role].length / 22) + Math.ceil([...bio].length / 26);
const FEW = 4;
const MOST = 8;

/**
 * A scene gives each person a screen, where the page holds still: from 2 people to 6, and only if what is said of each
 * one fits whole, because nobody could scroll to the rest. `talks` asks for the taller room. packages/cli/src/domain/
 * scenes.ts has the same limits (a test compares them).
 */
export function sceneOf(
  members: ReadonlyArray<{ role: string; bio?: string | undefined }>,
): 'brief' | 'talks' | undefined {
  if (members.length < 2 || members.length > 6) return undefined;
  const lines = Math.max(...members.map(linesOf));
  return lines <= FEW ? 'brief' : lines <= MOST ? 'talks' : undefined;
}
