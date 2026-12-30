// The `literal text` rule of an a-medida section (US-25 FR-009; plan decision 6; principle XI): no copy reaches the
// page without a source in the brief (brief.custom.<Nombre>), so the section holds none of its own. It reads the syntax
// tree of the Astro compiler that builds the site, and when in doubt it fails: a text is refused wherever it is written
// (markup, {}, a constant, an attribute people see or hear, the CSS) unless its place is known to be technical.
// Not covered: what a <script> writes, and what an imported .ts module or component holds.
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

// Astro's own compiler, resolved from Astro: the one that builds the section, and no dependency of its own.
const fromAstro = createRequire(createRequire(import.meta.url).resolve('astro/package.json'));
const { parse } = await import(pathToFileURL(fromAstro.resolve('@astrojs/compiler-rs')).href);

const words = (text) => new Set(text.trim().split(/\s+/));

/** Attributes of an HTML element whose value a person sees or hears; `value` only in an <input>. */
const VISIBLE_ATTRIBUTES = words(`
  style alt title placeholder label summary srcdoc content set:html set:text define:vars aria-label aria-description
  aria-placeholder aria-roledescription aria-valuetext aria-braillelabel aria-brailleroledescription
`);

/** Props of a component that are technical; any other may end up as text, so a literal in it fails. */
const TECHNICAL_PROPS = words(`
  as aria-controls aria-current aria-describedby aria-hidden aria-labelledby class class:list decoding densities
  fetchpriority fit format formats height href icon id is:raw layout level loading media name position priority quality
  rel role size sizes slot src srcset tabindex tag target type variant width widths
`);
const TECHNICAL_PREFIX = /^(?:data-|client:|transition:|server:)/;

/** Methods whose literal arguments are compared, searched or used as options, never returned as text. */
const TECHNICAL_METHODS = words(`
  endsWith get has includes indexOf lastIndexOf localeCompare match matchAll normalize search split startsWith test
  toLocaleDateString toLocaleLowerCase toLocaleString toLocaleTimeString toLocaleUpperCase
`);
/** Methods that put what their callback returns on the page. */
const MAPPING_METHODS = words('map flatMap from');
const COMPARISONS = words('== != === !== < > <= >= in instanceof');
/** What a constant that names a dynamic tag may hold: `const Tag = top ? 'h1' : 'h2'`. */
const TAG_NAME = /^(?:h[1-6]|div|section|article|header|footer|aside|nav|figure|p|span|a|button|ul|ol|li|dl)$/;
/** An imported file that is content, not code. */
const DATA_IMPORT = /\.(?:json|jsonc|md|mdx|txt|csv|ya?ml|toml|html)(?:\?|$)|\?raw\b/;

/** Properties whose quoted strings are names or a layout, not text. */
const NAME_PROPERTY = /^(?:grid(?:-template(?:-areas)?)?|font.*|src|syntax|will-change)$/;

const lineOf = (text, index) => text.slice(0, index).split('\n').length;
const isNode = (value) => typeof value?.type === 'string';

/** The nodes directly under `node`, in source order. */
const childrenOf = (node) =>
  Object.values(node)
    .flat()
    .filter(isNode)
    .sort((a, b) => a.start - b.start);

const nameOf = (node) => node?.name ?? node?.value;

/**
 * The declarations of `css` (comments blanked) as { property, start, end }, `start` and `end` those of its value. A
 * quoted string is skipped whole: it may hold `;`, `:` or a brace.
 */
function declarations(css) {
  const found = [];
  let start = 0;
  let colon = -1;
  const close = (end) => {
    const property = css.slice(start, colon).trim().toLowerCase();
    if (colon !== -1 && /^[\w\\-]+$/.test(property)) found.push({ property, start: colon + 1, end });
    start = end + 1;
    colon = -1;
  };
  for (let i = 0; i <= css.length; i += 1) {
    const char = css[i];
    if (char === '"' || char === "'") {
      for (i += 1; i < css.length && css[i] !== char; i += 1) if (css[i] === '\\') i += 1;
      // An unclosed string runs to the end, which closes its declaration.
      i = Math.min(i, css.length - 1);
    } else if (char === ':' && colon === -1) colon = i;
    else if (char === '{') {
      start = i + 1;
      colon = -1;
    } else if (char === ';' || char === '}' || char === undefined) close(i);
  }
  return found;
}

/** The offsets of the texts of a stylesheet, and the attributes it prints with attr(), added to `printed`. */
function cssTexts(source, printed) {
  const css = source.replace(/\/\*[\s\S]*?\*\//g, (comment) => comment.replace(/[^\n]/g, ' '));
  const texts = [];
  for (const { property, start, end } of declarations(css)) {
    const value = css
      .slice(start, end)
      .replace(/url\(\s*(?:"[^"]*"|'[^']*'|[^)]*)\s*\)/gi, (url) => ' '.repeat(url.length));
    for (const [, name] of value.matchAll(/\battr\(\s*([\w-]+)/gi)) printed.add(name.toLowerCase());
    if (NAME_PROPERTY.test(property)) continue;
    for (const string of value.matchAll(/"((?:\\[\s\S]|[^"\\])*)(?:"|$)|'((?:\\[\s\S]|[^'\\])*)(?:'|$)/g)) {
      if (/\S/.test(string[1] ?? string[2])) texts.push(start + string.index);
    }
  }
  return texts;
}

/** `node` is a number, signed or not, or a function that returns one as is. */
function isNumber(node) {
  if (!node) return false;
  if (node.type === 'UnaryExpression') return isNumber(node.argument);
  if (node.type === 'ReturnStatement') return isNumber(node.argument);
  if (/Function/.test(node.type)) return childrenOf(node.body).concat(node.body).some(isNumberReturn);
  return typeof node.value === 'number' || Boolean(node.bigint);
}
const isNumberReturn = (node) => /^(?:ReturnStatement|Literal|UnaryExpression)$/.test(node.type) && isNumber(node);

/** The offsets of every text written in the tree of a section. */
function treeTexts(ast, source) {
  const texts = [];
  const printed = new Set();
  const numbers = new Set();
  let inTagConstant = false;

  /** Every node of the tree, for what has to be known before the walk. */
  const each = (node, visit) => {
    visit(node);
    for (const child of childrenOf(node)) each(child, visit);
  };
  const tagOf = (element) => source.slice(element.openingElement.name.start, element.openingElement.name.end);
  each(ast, (node) => {
    if (node.type === 'VariableDeclarator' && isNumber(node.init)) numbers.add(node.id.name);
    if (/^Assignment(?:Expression|Pattern)$/.test(node.type) && isNumber(node.right)) numbers.add(node.left.name);
    if (node.type === 'FunctionDeclaration' && isNumber(node)) numbers.add(node.id?.name);
    if (node.type !== 'JSXElement' || tagOf(node) !== 'style') return;
    for (const child of node.children) {
      if (child.type === 'JSXText')
        texts.push(...cssTexts(source.slice(child.start, child.end), printed).map((at) => child.start + at));
    }
  });

  /** A string: on the page any mark is text; in code it needs more than spaces and punctuation (a separator). */
  function string(node, text, visible) {
    if (inTagConstant && TAG_NAME.test(text)) return;
    if ((visible ? /\S/ : /[^\p{P}\p{Z}\s|+]/u).test(text)) texts.push(node.start);
  }

  function attribute(node, element) {
    const name = source.slice(node.name.start, node.name.end).toLowerCase();
    const component = /^[A-Z]|\./.test(element);
    const visible = component
      ? !TECHNICAL_PROPS.has(name) && !TECHNICAL_PREFIX.test(name)
      : VISIBLE_ATTRIBUTES.has(name) || (name === 'value' && element === 'input');
    if (node.value && (visible || printed.has(name))) walk(node.value, true);
  }

  function call(node, visible) {
    const { callee } = node;
    const method = callee.type === 'MemberExpression' ? nameOf(callee.property) : undefined;
    walk(callee.type === 'MemberExpression' ? callee.object : callee, visible);
    if (/^Intl\b/.test(source.slice(callee.start, callee.end)) || TECHNICAL_METHODS.has(method)) return;
    for (const argument of node.arguments) {
      const shown = visible && (method === undefined || MAPPING_METHODS.has(method));
      if (/Function/.test(argument.type)) walk(argument, shown && MAPPING_METHODS.has(method));
      else walk(argument, shown);
    }
  }

  /** Walks `node`; `visible` says that its value goes to the page as is, where a number is a text too. */
  function walk(node, visible) {
    const all = (nodes, shown) => {
      for (const child of nodes) if (child) walk(child, shown);
    };
    switch (node.type) {
      case 'JSXText':
        if (/\S/.test(source.slice(node.start, node.end))) {
          texts.push(node.start + source.slice(node.start, node.end).search(/\S/));
        }
        return;
      case 'JSXElement': {
        const element = tagOf(node);
        for (const item of node.openingElement.attributes) {
          if (item.type === 'JSXAttribute') attribute(item, element);
          else walk(item, false);
        }
        if (element !== 'style' && element !== 'script') all(node.children, true);
        return;
      }
      case 'JSXFragment':
        return all(node.children, true);
      case 'Literal':
        if (typeof node.value === 'string') string(node, node.value, visible);
        else if (visible && (typeof node.value === 'number' || node.bigint)) texts.push(node.start);
        return;
      case 'TemplateLiteral':
        for (const quasi of node.quasis) string(quasi, quasi.value.cooked ?? quasi.value.raw, visible);
        return all(node.expressions, visible);
      case 'Identifier':
        if (visible && numbers.has(node.name)) texts.push(node.start);
        return;
      case 'ConditionalExpression':
        walk(node.test, false);
        return all([node.consequent, node.alternate], visible);
      case 'LogicalExpression':
        walk(node.left, visible && node.operator !== '&&');
        return walk(node.right, visible);
      case 'BinaryExpression':
        // A literal that is compared is not text; one that is added to another is.
        return all(
          [node.left, node.right].filter((side) => !(COMPARISONS.has(node.operator) && side.type === 'Literal')),
          false,
        );
      case 'UnaryExpression':
        return walk(node.argument, visible && /[-+]/.test(node.operator));
      case 'ArrayExpression':
        return all(node.elements, true);
      case 'Property':
        if (node.computed) walk(node.key, false);
        // In a pattern, `{ t = 'x' }`, the value is where it is assigned, not a value.
        return walk(node.value, node.value.type === 'Literal');
      case 'MemberExpression':
        walk(node.object, visible);
        if (node.computed && node.property.type !== 'Literal') walk(node.property, false);
        return;
      case 'CallExpression':
      case 'NewExpression':
        return call(node, visible);
      case 'ArrowFunctionExpression':
      case 'FunctionExpression':
        all(node.params, false);
        return walk(node.body, visible);
      case 'ReturnStatement':
        return node.argument ? walk(node.argument, visible) : undefined;
      case 'VariableDeclarator': {
        walk(node.id, false);
        const outer = inTagConstant;
        inTagConstant = /^[A-Z]/.test(node.id.name ?? '');
        if (node.init) walk(node.init, false);
        inTagConstant = outer;
        return;
      }
      case 'SwitchCase':
        return all(node.consequent, visible);
      case 'ImportDeclaration':
        if (DATA_IMPORT.test(node.source.value)) texts.push(node.start);
        return;
      case 'ThrowStatement':
      case 'AstroScript':
        return;
      case 'TSEnumDeclaration':
        return all(childrenOf(node), false);
      case 'JSXExpressionContainer':
      case 'ChainExpression':
      case 'ParenthesizedExpression':
      case 'BlockStatement':
      case 'IfStatement':
      case 'FunctionBody':
        return all(childrenOf(node), visible);
      default:
        // A type is not text; `x as T`, `x satisfies T` and `x!` are their expression.
        if (node.type.startsWith('TS') && !/^TSEnum/.test(node.type)) {
          if (node.expression) walk(node.expression, visible);
          return;
        }
        all(childrenOf(node), false);
    }
  }
  walk(ast, false);
  return texts;
}

/**
 * The texts written in the source of an a-medida section: { file, line, rule: 'literal text' }, one per line. A source
 * the compiler cannot read has one finding, `not readable`: it never passes unread.
 */
export function literalTextFindings(file, source) {
  const { ast, diagnostics } = parse(source);
  const error = diagnostics.find((diagnostic) => diagnostic.severity === 'error');
  if (error) return [{ file, line: error.labels[0]?.line ?? 1, rule: 'not readable' }];
  const lines = new Set(treeTexts(ast, source).map((index) => lineOf(source, index)));
  return [...lines].sort((a, b) => a - b).map((line) => ({ file, line, rule: 'literal text' }));
}
