// Choosing an item by the number a show command prints (security review of US-18, M1). A value that comes from the
// client (a file name, an address an agent proposed) is data, never a command line: it is not typed back, it is
// selected by its number, and the number is validated here.
import { SpecmateError } from './errors.ts';

export class InvalidChoiceError extends SpecmateError {}

/** The position, from 0, of the item that the number `raw` (from 1) selects among `count`; fails naming `field`. */
export function choose(field: string, raw: string, count: number): number {
  const text = raw.trim();
  if (!/^[0-9]+$/.test(text))
    throw new InvalidChoiceError(
      `${field}: ${JSON.stringify(raw)} must be a positive whole number, the one the show command prints`,
    );
  if (count === 0) throw new InvalidChoiceError(`${field}: there is nothing to choose, no item is listed`);
  const number = Number(text);
  if (number < 1 || number > count)
    throw new InvalidChoiceError(`${field}: ${JSON.stringify(raw)} is not between 1 and ${count}`);
  return number - 1;
}
