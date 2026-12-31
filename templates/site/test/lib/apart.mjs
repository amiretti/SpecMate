// The rounds of the library tests show every variant once, whatever its neighbours. Two scenes cannot be next to each
// other (US-27 FR-007, src/lib/rhythm.ts), so a round sends the second one after the next section that stays still.
import { scrolls } from '../../src/lib/rhythm.ts';

/** `keys` in the same order, except for a scene next to another one. */
export function apart(keys) {
  const moves = (key) => scrolls([key])[0] && !key.startsWith('hero/');
  const out = [];
  const waiting = [];
  for (const key of keys) {
    if (moves(key) && out.length > 0 && moves(out.at(-1))) {
      waiting.push(key);
      continue;
    }
    out.push(key);
    if (!moves(key) && waiting.length > 0) out.push(waiting.shift());
  }
  return [...out, ...waiting];
}
