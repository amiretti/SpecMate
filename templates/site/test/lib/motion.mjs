// Parser of the motion of a stylesheet (US-21 S3, US-24): each animation-* or transition-* declaration with the
// at-rules and selectors it sits in, so a test can tell whether it is guarded by prefers-reduced-motion: no-preference.

/** The guard every motion declaration needs. */
export const NO_PREFERENCE = /prefers-reduced-motion:\s*no-preference/;

/**
 * Each `animation`/`transition` declaration of `css` (comments already removed) with the stack of at-rules and
 * selectors it sits in and the index where it starts. The last declaration of a block may omit its `;`.
 */
export function motionDeclarations(css) {
  const found = [];
  const stack = [];
  let prelude = '';
  let start = 0;
  for (let i = 0; i < css.length; i += 1) {
    const char = css[i];
    if (char === '{') {
      stack.push(prelude.trim());
      prelude = '';
      start = i + 1;
    } else if (char === ';' || char === '}') {
      const declaration = prelude.trim();
      const match = declaration.match(/^(animation|transition)(-[a-z-]+)?\s*:\s*(.+)$/is);
      if (match) {
        const index = start + (prelude.length - prelude.trimStart().length);
        found.push({ declaration, value: match[3].trim(), stack: [...stack], index });
      }
      if (char === '}') stack.pop();
      prelude = '';
      start = i + 1;
    } else {
      prelude += char;
    }
  }
  return found;
}
