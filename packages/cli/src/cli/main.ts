// Console adapter (US-13 FR-010, US-15): parses the arguments, runs the use case and maps the outcome to an exit code.
// 0 = done · 1 = the command failed (message names the cause) · 2 = wrong usage.
import path from 'node:path';
import { parseArgs } from 'node:util';
import { applyClientTokens, type TokensDeps, type TokensResult } from '../application/apply-client-tokens.ts';
import { type BriefDeps, type BriefResult, siteBrief } from '../application/brief-step.ts';
import {
  changeData,
  type DataChange,
  type DataDeps,
  type DataResult,
  showData,
} from '../application/business-data-step.ts';
import {
  type ChangeRequest,
  changeProfile,
  type ProfileDeps,
  type ProfileResult,
  proposeProfile,
  showProfile,
} from '../application/business-profile-step.ts';
import { type ComposeDeps, type ComposeRequest, type ComposeResult, compose } from '../application/compose-step.ts';
import { type ContentDeps, type ContentRequest, type ContentResult, content } from '../application/content-step.ts';
import { type CreateClientRepoDeps, createClientRepo } from '../application/create-client-repo.ts';
import { type DomainDeps, type DomainResult, domainStep } from '../application/domain-step.ts';
import {
  type InventoryDeps,
  type InventoryResult,
  inventoryClientFolder,
} from '../application/inventory-client-folder.ts';
import {
  type LogoDeps,
  type LogoResult,
  setLogoFile,
  setQuote,
  setWordmark,
  showLogo,
} from '../application/logo-step.ts';
import { type MapDeps, type MapResult, siteMap } from '../application/map-step.ts';
import {
  changeReferences,
  type ReferencesChangeRequest,
  type ReferencesDeps,
  type ReferencesResult,
  showReferences,
} from '../application/references-step.ts';
import {
  changeSections,
  type SectionsChangeRequest,
  type SectionsDeps,
  type SectionsResult,
  showSections,
} from '../application/sections-step.ts';
import { clientTexts, type TextsDeps, type TextsResult } from '../application/texts-step.ts';
import {
  DATA_FIELDS,
  type DataField,
  type DataValue,
  type Geo,
  type HoursEntry,
  isDataField,
} from '../domain/business-data.ts';
import { FIELD_NAMES, type FieldName, isFieldName, STEPS, TONES } from '../domain/business-profile.ts';
import { CUSTOM_TYPE } from '../domain/composition.ts';
import {
  type Author,
  type ContentItem,
  DESTINATIONS,
  lowResolutionFor,
  type PhotoEntry,
  publishedAuthor,
} from '../domain/content.ts';
import { DOCUMENT_LIMITS, type Problem } from '../domain/documents.ts';
import { SpecmateError } from '../domain/errors.ts';
import { EXPECTED_KINDS, type InventoryEntry, type Kind } from '../domain/inventory.ts';
import { SECTION_TYPES } from '../domain/sections.ts';
import { DNS_MANAGERS, WORKERS_SUBDOMAIN_ENV } from '../domain/site-domain.ts';
import { parseSlug } from '../domain/slug.ts';
import { isUnsafe } from '../domain/text-safety.ts';

export const CLIENTS_ENV = 'SPECMATE_CLIENTS_DIR';

export const USAGE = `Usage: specmate new <slug>
       specmate inventory <slug> [--clients <dir>]
       specmate texts <slug> [--clients <dir>]
       specmate tokens <slug> [--clients <dir>] [--file <path>] [--confirm]
       specmate profile <slug> [propose] [--clients <dir>]
       specmate profile <slug> set <field> <value> | confirm <field> | pick <field>
       specmate logo <slug> [file <number> --alt <text> [--dark <number>] | wordmark <text> | quote] [--clients <dir>]
       specmate references <slug> [add <url> like|dislike [--note <text>] | remove <number> | confirm <number>]
       specmate sections <slug> [confirm <type>... | remove <type> | order <type>,<type>,... | pick] [--clients <dir>]
       specmate data <slug> [set <field> <value> | set geo <latitude> <longitude> | phone|whatsapp <display> <e164> | address <street> <locality> <country>
                     [--region <r>] [--postal <code>] | hours add <label> <days> [<opens>-<closes>] | hours clear |
                     profile add|remove <url> | na credential:<id> | confirm <field>|all | pick tagline]
       specmate domain <slug> [own <origin> --dns client|harvi|third-party | workers]
       specmate map <slug> [confirm | remove]
       specmate content <slug> [propose | confirm <destination>[<n>]|all | remove <destination><n>] [--clients <dir>]
       specmate brief <slug> [--check]
       specmate compose <slug> [propose | set <type> <Variant> | order <type>,<type>,... | remove <type> | confirm [<type>|all]]

new        Creates ./<slug>: a git repo with the SpecMate site template and its invented example client.
inventory  Lists what the client folder <clients>/<slug> holds and what is missing, read only, and saves it in
           steps.inventory of ./<slug>/relevamiento.json. To correct a kind, edit "kind" there and run it again.
           --clients <dir>  root of the client folders, outside the SpecMate repo (default: $${CLIENTS_ENV})
texts      Converts the PDF and DOCX files of the inventory (texts, brand manual and prices) to Markdown, in this machine
           and without a model, so that the agent reads them: one file each in ./<slug>/.specmate/texts/, which git
           ignores. The client folder is only read. What cannot be converted (scanned, with a password, damaged or too
           large) is named with its reason and does not stop the rest. Run it again when a document changes.
tokens     Translates the client's tokens file found by inventory to the site's token contract: DTCG 2025.10 with the
           contract names directly, any other format through the mapping saved in steps.tokens of relevamiento.json.
           Checks the color contrast (WCAG 2.2 AA) and writes ./<slug>/src/data/tokens.json only when the mapping is
           confirmed, complete and every pair passes. Same --clients as inventory.
           --file <path>  the tokens file, as the inventory lists it, when there is more than one
           --confirm      confirm the mapping as it is now in steps.tokens
profile    Steps 2 to 4 of the intake: the business, the main action and the tone, saved in steps.profile of
           ./<slug>/relevamiento.json. Without a subcommand it shows what was found, inferred and what is missing.
           propose   reads a proposal as JSON from stdin (at most 64 KB), validates it whole and saves it as found or
                     inferred; it needs --clients (default: $${CLIENTS_ENV}) to check the quotes against the files.
                     The proposal may hold fields, samples and references: the links the client wrote, saved as found
                     in steps.references together with the profile when the quote holds the address and is in the file
                     The proposal may also hold business: step 5 (see data), saved in steps.business as found when the
                     quote is in the file and as inferred otherwise, never over a confirmed value
           set       Harvi's own value for a field, confirmed
           confirm   confirms what was found or inferred, as it is
           pick      "no sé, elegí vos": takes the suggestion, confirmed and marked as delegated
           fields: ${FIELD_NAMES.join(', ')}
sections   Step 6 of the intake: the sections of the site, saved in steps.sections of ./<slug>/relevamiento.json.
           Without a subcommand it shows what the category suggests and, for each section, what the inventory holds
           and what is missing. Nothing is invented: a section without material is confirmed with its lack recorded.
           confirm   confirms one or more sections, in that order (suggested or any of the catalog)
           remove    removes a confirmed section
           order     reorders the confirmed sections: the list must be exactly them
           pick      "no sé, elegí vos": confirms the whole suggestion, marked as delegated
           types: ${SECTION_TYPES.join(', ')}
logo       Step 7 of the intake: the logo, saved in steps.logo of ./<slug>/relevamiento.json. It is required as a decision:
           a file, a wordmark or "se cotiza aparte". Without a subcommand it shows the logo files of the inventory and
           what is pending. Choosing again replaces the earlier choice; a file already copied is not deleted.
           file <number>  copies the logo file the list numbers (svg, png, jpg, jpeg or webp, up to 5 MB) to the site's
                     src/assets/brand/ and confirms it; needs --clients (default: $${CLIENTS_ENV}) and --alt.
                     Files are chosen by that number, never typed by path; the copy is staged, the choice recorded,
                     and only then put in place
           --alt <text>   the alternative text of the logo
           --dark <number>  the number of another logo file, for dark backgrounds
           wordmark  a typographic logo: the text (at most 60 characters), confirmed; nothing is drawn
           quote     "se cotiza aparte": records the decision, no amount
references Step 10 of the intake: the sites the client likes and dislikes, saved in steps.references of
           ./<slug>/relevamiento.json. They are optional (none is not a lack), are never published and no address is
           ever visited: an address must be http or https, without credentials, at most 500 characters.
           add <url> like|dislike   loads one, confirmed; the same address twice is one, the last opinion wins
           --note <text>            a short note for add (at most 200 characters)
           remove <number>          removes the one the list numbers
           confirm <number>         confirms one that the reading agent proposed, as it is
           Addresses come from client texts: remove and confirm take the number the list prints, never the address.
data       Step 5 of the intake: the business data the site publishes, saved in steps.business of
           ./<slug>/relevamiento.json. Without a subcommand it shows what was found, inferred and what is missing, and
           what keeps the step pending. A value given here is found until confirmed; changing a confirmed value asks
           for confirmation again. At least one contact channel (phone, whatsapp or email) must be confirmed, and the
           credentials the category requires must be given or marked as not applicable.
           set       name (at most 60), tagline (120), about (1000), email, areaServed, mapsUrl (https), or
                     credential:<id> of the category
           set geo <latitude> <longitude>   where the business is, for the map: decimals with a point, like -20.5 10.25;
                     optional, and only of Harvi: it is not looked up from the address
           phone, whatsapp <display> <e164>   e164 is +<country><number>; display has the same digits
           address   street, locality and country; --region and --postal are optional
           hours add <label> <days> [<opens>-<closes>]   days as lun,mar,mié,jue,vie,sáb,dom; without times, closed
           hours clear   removes every hours entry
           profile add|remove <url>   a profile on a social network (https)
           na        "no aplica" for a credential, confirmed
           confirm   confirms one field as it is, or all of them
           pick tagline   "no sé, elegí vos": the sample of the tone confirmed in step 4, delegated
           fields: ${DATA_FIELDS.join(', ')}, credential:<id>
domain     Step 12 of the intake: the domain, saved in steps.domain of ./<slug>/relevamiento.json, and the site URL
           it gives. Nothing is done on the DNS and nothing is deployed.
           own <origin> --dns client|harvi|third-party   an own domain: https, the origin only; who runs its DNS
           workers   no own domain: the URL is https://<slug>.<subdomain>.workers.dev, known before any deploy, with
                     <subdomain> the account's Workers subdomain, set once in $${WORKERS_SUBDOMAIN_ENV}
map        The map of the location section, saved in ./<slug>/src/assets/map/ubicacion.svg and in steps.map. It needs
           the address and geo confirmed (see data). It is the only command that uses the network: it asks
           OpenStreetMap once for the streets of a box of coordinates; the slug, the name and the address never travel.
           If the service does not answer, nothing changes: run it again later. Without a subcommand it draws the map,
           also over an earlier one, and it is to confirm: look at it, a misplaced point is a false datum.
           confirm   Harvi looked at it and it is right; then run brief
           remove    deletes the map and its step; then run brief
content    The texts and photos of the sections, saved in steps.content: cover (the one photo of the hero, also
           shown when the link is shared; without it the site has none), sections, team, prices, testimonials, gallery
           and custom (a-medida sections, once compose has them proposed or confirmed). Without a subcommand it shows each item with its state, its source and its
           quote, and the photos of the inventory, numbered, with a low-resolution notice.
           propose   reads the agent's proposal as JSON from stdin (at most 64 KB) and validates it whole: every
                     text needs its source file and a quote that is literally in it, and a photo is chosen by its
                     number. One bad item rejects the proposal and nothing is written; the rest stays found
           confirm   confirms one item (team2), a destination (team) or all; a confirmed photo is copied to
                     src/assets/photos/ under a name of its own, only if it is still the file of the inventory
           remove    takes one item out (team2) and deletes its photo copy when nothing else uses it
           --clients <dir>  needed by propose and to confirm a photo (default: $${CLIENTS_ENV})
brief      Builds the brief of ./<slug>/relevamiento.json from the steps, only when everything is confirmed: steps 2
           to 4, the logo, the business data, the domain and the map, if there is one. The confirmed items of content are published with their
           source; the ones only found are left out. The category, the action, the tone, the section types of step 6
           and the references stay in the steps and are not published. The logo and photo copies must still be the files the
           steps recorded, and the whole file must pass the site's own schema (src/lib/site.ts); otherwise nothing is
           written and every gap is named (exit 1). A Notice stops nothing: an address without its map, or the author
           of a testimonial whose family name may be published whole.
           --check   writes nothing: exit 0 when the relevamiento is ready for the options (nothing pending and the
                     saved brief is the one the steps give), exit 1 otherwise
compose    The composition of the site: the ordered sections and the variant of each one, saved in steps.composition
           and written to ./<slug>/composition.json, which the build reads. The base comes from a table: the
           confirmed sections of step 6 that have confirmed data in the brief (the others are missing), and the
           variant the main action asks for (book: hero/Centrada, quote: contact/Banda; Clasica otherwise), each
           with its reason. The brief must be ready (run the steps first); nothing is invented.
           propose   reads the agent's variant changes as JSON from stdin (at most 64 KB):
                     { "changes": [{ "type", "variant", "reason" }] }, validated whole; they stay proposed
           set       Harvi picks a variant of src/sections/<type>/, confirmed at once
           order     reorders the sections: the list must be exactly them
           remove    takes a section out of the composition
           An a-medida section, what the library does not have, is src/sections/a-medida/<Name>.astro of the site:
           propose it with "type": "a-medida" or set a-medida <Name>, then name it a-medida/<Name> to order, confirm
           or remove it. It is quoted apart, and confirm needs its content confirmed (custom.<Name> of content).
           confirm   confirms what was proposed (one type, or all) and writes composition.json
<slug>: lowercase letters, digits and hyphens, not starting or ending with a hyphen, at most 63 characters.`;

export interface Io {
  cwd: string;
  env: Readonly<Record<string, string | undefined>>;
  out: (line: string) => void;
  err: (line: string) => void;
  /** All of stdin, as text; fails if it is larger than the limit of a proposal. */
  stdin: () => Promise<string>;
}

export type CliDeps = CreateClientRepoDeps &
  InventoryDeps &
  TokensDeps &
  ProfileDeps &
  SectionsDeps &
  LogoDeps &
  ReferencesDeps &
  DataDeps &
  TextsDeps &
  DomainDeps &
  BriefDeps &
  MapDeps &
  ComposeDeps &
  ContentDeps;

const usageError = (io: Io, problem: string) => {
  io.err(`specmate: ${problem}\n${USAGE}`);
  return 2;
};

// A file name comes from the client: control, bidi and invisible characters are shown escaped, never sent to the
// terminal, both in the inventory and in error messages (which can name a file).
const printable = (text: string) =>
  [...text]
    .map((ch) => {
      const code = ch.codePointAt(0) ?? 0;
      return isUnsafe(code) ? `\\u${code.toString(16).padStart(4, '0')}` : ch;
    })
    .join('');

const KIND_ORDER: readonly Kind[] = [...EXPECTED_KINDS, 'secret', 'unclassified'];

function describeEntry(entry: InventoryEntry): string {
  const details = [
    ...(entry.width !== undefined && entry.height !== undefined ? [`${entry.width}×${entry.height}`] : []),
    ...entry.notices,
    ...(entry.correctedBy === 'manual' ? ['corrected by hand'] : []),
  ];
  return `  ${entry.kind}: ${printable(entry.path)}${details.length ? ` (${details.join(', ')})` : ''}`;
}

export function formatInventory({ inventory, clientDir, file }: InventoryResult): string {
  const present = inventory.entries.filter((entry) => entry.status !== 'gone');
  const gone = inventory.entries.filter((entry) => entry.status === 'gone');
  const found = KIND_ORDER.flatMap((kind) => present.filter((entry) => entry.kind === kind).map(describeEntry));
  return [
    `Inventory of ${clientDir}`,
    `Found (${present.length} files):`,
    ...found,
    `Missing: ${inventory.missing.length ? inventory.missing.join(', ') : 'nothing'}`,
    ...(gone.length ? [`Gone: ${gone.map((entry) => printable(entry.path)).join(', ')}`] : []),
    ...(inventory.omitted.length
      ? [`Omitted: ${inventory.omitted.map((o) => `${printable(o.path)} (${o.reason})`).join(', ')}`]
      : []),
    `Ignored: ${inventory.summary.ignored}`,
    `Saved in ${file}`,
  ].join('\n');
}

/** What Harvi can do about each reason (US-26 FR-008); any other problem is already a sentence. */
const PROBLEMS: Readonly<Record<Problem, string>> = {
  scanned: 'it has no text, only images: ask for the original or copy it into a .txt',
  empty: 'it has no text',
  encrypted: 'it has a password: ask for a copy without it',
  damaged: 'it cannot be opened: ask for it again',
  'too-large': 'it holds too much to be read',
  'too-many-pages': `it has more than ${DOCUMENT_LIMITS.pages} pages`,
  timeout: `it takes more than ${DOCUMENT_LIMITS.milliseconds / 1000} seconds to read`,
  'unsupported-format': 'ask for it as DOCX or PDF',
};

export function formatTexts({ clientDir, documents }: TextsResult): string {
  const done = documents.filter((document) => document.file !== undefined);
  return [
    `Texts of ${clientDir}`,
    ...(documents.length === 0 ? ['No PDF or DOCX to convert'] : []),
    ...documents.map(({ path: name, file, bytes, problem = '' }, i) => {
      if (file !== undefined) return `  [${i + 1}] ${name} -> ${file} (${bytes} bytes)`;
      const known = Object.hasOwn(PROBLEMS, problem) ? `${problem}: ${PROBLEMS[problem as Problem]}` : problem;
      return `  [${i + 1}] ${name}: not converted, ${known}`;
    }),
    ...documents.flatMap(({ path: name, notices }) => notices.map((notice) => `Notice: ${name}, ${notice}`)),
    ...(documents.length === 0 ? [] : [`Converted ${done.length} of ${documents.length}`]),
  ]
    .map(printable)
    .join('\n');
}

const clip = (value: unknown) => {
  const text = JSON.stringify(value) ?? String(value);
  return text.length > 80 ? `${text.slice(0, 77)}...` : text;
};

export function formatTokens({ step, total, notices, clientDir, file, tokensFile, blocked }: TokensResult): string {
  const mapped = Object.values(step.mapping).filter((source) => source !== null).length;
  const failed = step.contrast.filter((result) => !result.ok);
  const problem = (p: TokensResult['step']['problems'][number]) =>
    `  ${[p.token, p.source && `from ${p.source}`].filter(Boolean).join(' ') || 'file'}: ${p.reason}${p.value === undefined ? '' : ` (${clip(p.value)})`}`;
  const notWritten = blocked
    ? 'Not written: fix what is listed above and run again'
    : `Not written: run again with --confirm once the mapping in ${file} is right`;
  return [
    `Tokens from ${clientDir} > ${step.source.path} (${step.format === 'dtcg' ? 'DTCG 2025.10' : 'custom format'})`,
    `Mapping ${step.confirmed ? 'confirmed' : 'proposed'}: ${mapped} of ${total} tokens`,
    ...(step.missing.length ? [`Missing (${step.missing.length}): ${step.missing.join(', ')}`] : []),
    ...(step.problems.length ? ['Problems:', ...step.problems.map(problem)] : []),
    ...(step.contrast.length === 0
      ? []
      : failed.length
        ? failed.map(
            (r) =>
              `Contrast: ${r.mode} ${r.pair[0]} on ${r.pair[1]} ${r.colors[0]} / ${r.colors[1]} = ${r.ratio}:1, needs ${r.min}:1`,
          )
        : [`Contrast: ${step.contrast.length} pairs pass WCAG 2.2 AA`]),
    ...notices.map((notice) => `Notice: ${notice}`),
    step.written ? `Written ${tokensFile}` : notWritten,
    `Saved in ${file}`,
  ]
    .map(printable)
    .join('\n');
}

export function formatProfile({ profile, notices, file, saved }: ProfileResult): string {
  const lines: string[] = [];
  const missing: FieldName[] = [];
  const toConfirm: FieldName[] = [];
  for (const step of STEPS) {
    lines.push(`Step ${step.number} · ${step.title}`);
    for (const name of step.fields) {
      const field = profile.fields[name];
      if (!field) {
        missing.push(name);
        lines.push(`  missing: ${name}`);
        continue;
      }
      if (field.state !== 'confirmed') toConfirm.push(name);
      const where = [
        field.source,
        field.state === 'confirmed' && field.delegated ? 'delegated' : undefined,
        field.quote === undefined ? undefined : `"${field.quote}"`,
      ].filter(Boolean);
      lines.push(`  ${field.state}: ${name} = ${field.value}${where.length ? ` (${where.join(', ')})` : ''}`);
    }
    if (step.title === 'tone') {
      if (!profile.samples) lines.push('  samples: none yet');
      else {
        lines.push('  samples (the same sentence, written by the agent):');
        const chosen = profile.fields['tone.choice']?.value;
        for (const tone of TONES)
          lines.push(`    ${tone}: ${profile.samples[tone]}${tone === chosen ? ' (suggested)' : ''}`);
      }
    }
  }
  return [
    `Profile in ${file}`,
    ...lines,
    ...notices.map((notice) => `Notice: ${notice}`),
    `To confirm: ${toConfirm.length ? toConfirm.join(', ') : 'nothing'}`,
    `Ask about: ${missing.length ? missing.join(', ') : 'nothing'}`,
    ...(saved ? [`Saved in ${file}`] : []),
  ]
    .map(printable)
    .join('\n');
}

export function formatSections({ category, suggested, confirmed, notices, file, saved }: SectionsResult): string {
  const material = (m: { files: string[]; missing: string[]; fromBusiness: boolean }) => [
    ...m.files.map((name) => `    found: ${name}`),
    ...m.missing.map((what) => `    missing: ${what}`),
    ...(m.fromBusiness ? ['    from the business step'] : []),
  ];
  return [
    `Sections in ${file}`,
    `Category: ${category ?? 'not confirmed'}`,
    ...(suggested.length
      ? [
          'Suggested by the category (not confirmed yet):',
          ...suggested.flatMap(({ type, material: m }) => [`  inferí: ${type}`, ...material(m)]),
        ]
      : ['Suggested: nothing']),
    ...(confirmed.length
      ? [
          'Confirmed:',
          ...confirmed.flatMap((section) => [
            `  confirmed: ${section.type} (${section.confirmedBy}${section.delegated ? ', delegated' : ''})`,
            ...material({ files: section.files, missing: section.missing, fromBusiness: false }),
            ...(section.files.length === 0 && section.missing.length === 0 ? ['    from the business step'] : []),
          ]),
        ]
      : ['Confirmed: nothing yet']),
    ...notices.map((notice) => `Notice: ${notice}`),
    `Catalog: ${SECTION_TYPES.join(', ')}`,
    ...(saved ? [`Saved in ${file}`] : []),
  ]
    .map(printable)
    .join('\n');
}

// Only inventory errors can carry a client file name; `new` keeps its messages as they were (git stderr included).
async function run(
  io: Io,
  command: string,
  task: () => Promise<string | { out: string; code: number }>,
  shown = (text: string) => text,
): Promise<number> {
  try {
    const result = await task();
    io.out(typeof result === 'string' ? result : result.out);
    return typeof result === 'string' ? 0 : result.code;
  } catch (error) {
    io.err(
      `specmate ${command}: ${shown(error instanceof SpecmateError ? error.message : `unexpected error: ${(error as Error).message}`)}`,
    );
    return 1;
  }
}

/** `specmate profile <slug> [propose | set <field> <value> | confirm <field> | pick <field>]` (US-17). */
async function profileCommand(
  io: Io,
  deps: CliDeps,
  rest: readonly string[],
  slugArg: string,
  clientsOption: string | undefined,
): Promise<number> {
  const [, sub, fieldArg, valueArg, ...more] = rest;
  const clients = clientsOption || io.env[CLIENTS_ENV];
  const siteDir = path.resolve(io.cwd, slugArg);
  const clientFolder = () => {
    const root = path.resolve(io.cwd, clients as string);
    return { clientsRoot: root, clientDir: path.join(root, parseSlug(slugArg)) };
  };
  if (sub === undefined || sub === 'propose') {
    if (fieldArg !== undefined) return usageError(io, `unexpected arguments: ${rest.join(' ')}`);
    if (sub === 'propose' && !clients)
      return usageError(
        io,
        `profile propose needs the root of the client folders: pass --clients <dir> or set ${CLIENTS_ENV}`,
      );
    return run(
      io,
      'profile',
      async () => {
        parseSlug(slugArg);
        const result =
          sub === 'propose'
            ? await proposeProfile({ ...clientFolder(), siteDir, proposalText: await io.stdin() }, deps)
            : await showProfile({ siteDir, ...(clients ? { client: clientFolder() } : {}) }, deps);
        return formatProfile(result);
      },
      printable,
    );
  }
  if (sub !== 'set' && sub !== 'confirm' && sub !== 'pick')
    return usageError(io, `unknown profile subcommand: ${sub} (use propose, set, confirm or pick)`);
  if (clientsOption !== undefined) return usageError(io, `profile ${sub} does not take --clients`);
  if (fieldArg === undefined || !isFieldName(fieldArg))
    return usageError(
      io,
      fieldArg === undefined
        ? `profile ${sub} needs a field: ${FIELD_NAMES.join(', ')}`
        : `unknown field ${printable(JSON.stringify(fieldArg))}: ${FIELD_NAMES.join(', ')}`,
    );
  if (sub === 'set' ? valueArg === undefined || more.length > 0 : valueArg !== undefined)
    return usageError(
      io,
      sub === 'set' ? 'profile set needs one field and one value' : `profile ${sub} takes only a field`,
    );
  const request: ChangeRequest = {
    siteDir,
    action: sub,
    field: fieldArg,
    ...(valueArg === undefined ? {} : { value: valueArg }),
  };
  return run(
    io,
    'profile',
    async () => {
      parseSlug(slugArg);
      return formatProfile(await changeProfile(request, deps));
    },
    printable,
  );
}

export function formatReferences({ step, file, saved }: ReferencesResult): string {
  const toConfirm = step.items.flatMap((item, i) => (item.state === 'found' ? [i + 1] : []));
  return [
    `References in ${file}`,
    `Step 10 · references (optional): ${step.items.length === 0 ? 'none' : `${step.items.length}`}`,
    ...step.items.map((item, i) => {
      const where = [
        item.note,
        item.source,
        item.quote === undefined ? undefined : `"${item.quote}"`,
        item.state === 'confirmed' ? undefined : 'not confirmed',
      ].filter(Boolean);
      return `  [${i + 1}] ${item.state}: ${item.opinion ?? 'no opinion yet'} ${item.url}${where.length ? ` (${where.join(', ')})` : ''}`;
    }),
    ...(toConfirm.length ? [`To confirm: ${toConfirm.join(', ')}`] : []),
    ...(saved ? [`Saved in ${file}`] : []),
  ]
    .map(printable)
    .join('\n');
}

export function formatLogo({ step, resolved, candidates, file, saved }: LogoResult): string {
  const where = (logo: { source: string; copiedTo: string }) => `${logo.source} -> ${logo.copiedTo}`;
  const state = !step
    ? 'pending (the logo is required: choose a file, a wordmark or quote)'
    : step.resolution === 'file'
      ? `resolved (file: ${where(step.light)}${step.dark ? `, dark ${where(step.dark)}` : ''}; alt "${step.alt}"; ${step.confirmedBy})`
      : step.resolution === 'wordmark'
        ? `resolved (wordmark: ${step.text}; ${step.confirmedBy})`
        : `resolved (quote; ${step.confirmedBy})`;
  return [
    `Logo in ${file}`,
    `Step 7 · logo: ${state}`,
    ...(candidates.length
      ? ['Logo files in the inventory:', ...candidates.map((name, i) => `  [${i + 1}] ${name}`)]
      : resolved
        ? []
        : ['no logo file in the inventory: choose wordmark <text> or quote']),
    'Options: file <number> --alt <text> [--dark <number>] | wordmark <text> | quote',
    ...(saved ? [`Saved in ${file}`] : []),
  ]
    .map(printable)
    .join('\n');
}

function formatCompose(result: ComposeResult): string {
  // The report of the site (plan decision 6): what the library does not have is quoted apart (FR-008).
  const describe = (entry: { type: string; variant: string; reason: string }) =>
    [
      [entry.type, entry.variant].join('/'),
      entry.reason,
      ...(entry.type === CUSTOM_TYPE ? ['a medida', 'se cotiza'] : []),
    ].join(' · ');
  return [
    `Composition (${result.entries.length} sections, in order):`,
    ...result.entries.map((entry, i) => `  ${i + 1}. ${describe(entry)}`),
    ...(result.proposed.length > 0
      ? [
          'Proposed, to confirm (specmate compose <slug> confirm <type>|a-medida/<Name>|all):',
          ...result.proposed.map((change) =>
            change.type === CUSTOM_TYPE
              ? `  ${describe(change)}`
              : `  ${change.type} → ${change.variant} · ${change.reason}`,
          ),
        ]
      : []),
    ...(result.suggested.length > 0
      ? [
          'Chosen before, and the content now suggests another one (specmate compose <slug> set <type> <Variant>):',
          ...result.suggested.map(
            ({ type, chosen, variant, reason }) => `  ${type}: ${chosen} → ${variant} · ${reason}`,
          ),
        ]
      : []),
    ...(result.missing.length > 0
      ? [`Missing (confirmed in step 6, no confirmed data in the brief): ${result.missing.join(', ')}`]
      : []),
    ...(result.reset
      ? [
          result.saved
            ? 'The sections changed since the last time: the order and the changes of a section that left were dropped.'
            : 'The sections changed since the last time: the next change drops the saved order and the changes of a section that left.',
        ]
      : []),
    ...(result.saved ? [`Saved in ${result.file}`] : []),
    ...(result.written ? [`Written: ${result.written}`] : []),
  ]
    .map(printable)
    .join('\n');
}

/** `specmate compose <slug> [propose | set <type> <Variant> | order <list> | remove <type> | confirm [<type>|all]]` (US-25). */
async function composeCommand(io: Io, deps: CliDeps, rest: readonly string[], slugArg: string): Promise<number> {
  const [, sub, ...args] = rest;
  const base = {
    siteDir: path.resolve(io.cwd, slugArg),
    slug: slugArg,
    subdomain: io.env[WORKERS_SUBDOMAIN_ENV] || undefined,
  };
  let request: ComposeRequest | undefined;
  switch (sub) {
    case undefined:
      if (args.length > 0) return usageError(io, `unexpected arguments: ${rest.join(' ')}`);
      request = { ...base, action: 'show' };
      break;
    case 'propose':
      if (args.length > 0)
        return usageError(io, 'compose propose reads the proposal from stdin and takes no arguments');
      break;
    case 'set':
      if (args.length !== 2) return usageError(io, 'compose set needs a type and a variant: set <type> <Variant>');
      request = { ...base, action: 'set', type: args[0] as string, variant: args[1] as string };
      break;
    case 'order':
      if (args.length !== 1) return usageError(io, 'compose order needs one list: <type>,<type>,...');
      request = { ...base, action: 'order', types: (args[0] as string).split(',') };
      break;
    case 'remove':
      if (args.length !== 1) return usageError(io, 'compose remove needs one type');
      request = { ...base, action: 'remove', type: args[0] as string };
      break;
    case 'confirm':
      if (args.length > 1) return usageError(io, 'compose confirm takes one type or all');
      request = { ...base, action: 'confirm', target: args[0] ?? 'all' };
      break;
    default:
      return usageError(
        io,
        `unknown compose subcommand: ${printable(sub)} (use propose, set, order, remove or confirm)`,
      );
  }
  return run(
    io,
    'compose',
    async () => {
      parseSlug(slugArg);
      const given = request ?? { ...base, action: 'propose' as const, proposalText: await io.stdin() };
      return formatCompose(await compose(given, deps));
    },
    printable,
  );
}

/** Everything of an item that the site would publish, in one line: Harvi confirms what this shows. */
function describeContent({ value, photo }: ContentItem): string {
  const author = value.author as Author | undefined;
  const parts = [
    value.name,
    value.role,
    value.bio,
    value.concept,
    value.price,
    value.detail,
    value.title,
    value.text,
    ...((value.items as string[] | undefined) ?? []),
    author && `${[author.given, author.family].filter(Boolean).join(' ')} (published as "${publishedAuthor(author)}")`,
    value.context,
    photo && `photo ${photo.copiedTo ? `${photo.file} -> ${photo.copiedTo}` : photo.file} (alt "${photo.alt}")`,
    value.caption,
  ];
  return parts.filter((part) => part !== undefined).join(' · ');
}

function describePhoto(photo: PhotoEntry): string {
  const low = lowResolutionFor(photo);
  const notices = [
    photo.width === undefined ? 'unknown size' : `${photo.width} px`,
    ...(low.length > 0 && photo.width !== undefined ? [`low resolution for: ${low.join(', ')}`] : []),
    ...photo.notices,
  ];
  return `${photo.file} (${notices.join('; ')})`;
}

export function formatContent(result: ContentResult): string {
  const { step, photos, pending, notices, file, saved, copied, removed } = result;
  const lists = DESTINATIONS.map((destination) => {
    // By name, as the domain numbers them for confirm and remove.
    const items: [string, ContentItem][] =
      destination === 'custom'
        ? Object.keys(step.custom)
            .sort()
            .map((name) => [`${name}: `, step.custom[name] as ContentItem])
        : step[destination].map((item) => ['', item]);
    return { destination, items };
  }).filter(({ items }) => items.length > 0);
  return [
    `Content in ${file}`,
    ...(lists.length === 0 ? ['No content proposed yet'] : []),
    ...lists.flatMap(({ destination, items }) => [
      `${destination}:`,
      ...items.flatMap(([name, item], i) => [
        `  [${i + 1}] ${item.state}: ${name}${describeContent(item)}`,
        `      from ${item.source}${item.quote === undefined ? '' : `: "${item.quote}"`}${item.confirmedBy ? ` (${item.confirmedBy})` : ''}`,
      ]),
    ]),
    ...(step.cover.some((item) => item.state === 'confirmed')
      ? []
      : ['No cover confirmed: the site has no photo at the top nor when its link is shared']),
    ...(photos.length > 0
      ? ['Photos in the inventory:', ...photos.map((photo, i) => `  [${i + 1}] ${describePhoto(photo)}`)]
      : ['No photo in the inventory']),
    ...notices.map((notice) => `Notice: ${notice}`),
    ...(lists.length > 0 ? [`To confirm: ${pending.length > 0 ? pending.join(', ') : 'nothing'}`] : []),
    ...copied.map((copy) => `Copied: ${copy}`),
    ...(removed === undefined ? [] : [`Removed: ${removed}`]),
    ...(saved ? [`Saved in ${file}`] : []),
  ]
    .map(printable)
    .join('\n');
}

/** `specmate content <slug> [propose | confirm <destination>[<n>]|all | remove <destination><n>]` (US-25). */
async function contentCommand(
  io: Io,
  deps: CliDeps,
  rest: readonly string[],
  slugArg: string,
  clientsOption: string | undefined,
): Promise<number> {
  const [, sub, ...args] = rest;
  const clients = clientsOption || io.env[CLIENTS_ENV];
  switch (sub) {
    case undefined:
      break;
    case 'propose':
      if (args.length > 0)
        return usageError(io, 'content propose reads the proposal from stdin and takes no arguments');
      if (!clients)
        return usageError(
          io,
          `content propose needs the root of the client folders: pass --clients <dir> or set ${CLIENTS_ENV}`,
        );
      break;
    case 'confirm':
      if (args.length !== 1)
        return usageError(io, 'content confirm needs one target: all, a destination (team) or one item (team2)');
      break;
    case 'remove':
      if (args.length !== 1) return usageError(io, 'content remove needs one target: one item (team2)');
      break;
    default:
      return usageError(io, `unknown content subcommand: ${printable(sub)} (use propose, confirm or remove)`);
  }
  if (clientsOption !== undefined && sub !== 'propose' && sub !== 'confirm')
    return usageError(
      io,
      sub === undefined ? 'content does not take --clients' : `content ${sub} does not take --clients`,
    );
  return run(
    io,
    'content',
    async () => {
      const slug = parseSlug(slugArg);
      const siteDir = path.resolve(io.cwd, slug);
      const target = args[0] as string;
      let request: ContentRequest;
      if (sub === undefined) request = { siteDir, action: 'show' };
      else if (sub === 'remove') request = { siteDir, action: 'remove', target };
      else {
        const clientsRoot = clients && path.resolve(io.cwd, clients);
        const base = {
          siteDir,
          ...(clientsRoot ? { client: { clientsRoot, clientDir: path.join(clientsRoot, slug) } } : {}),
        };
        request =
          sub === 'propose'
            ? { ...base, action: 'propose', proposalText: await io.stdin() }
            : { ...base, action: 'confirm', target };
      }
      return formatContent(await content(request, deps));
    },
    printable,
  );
}

/** `specmate sections <slug> [confirm <type>... | remove <type> | order <list> | pick]` (US-18). */
async function sectionsCommand(
  io: Io,
  deps: CliDeps,
  rest: readonly string[],
  slugArg: string,
  clientsOption: string | undefined,
): Promise<number> {
  const [, sub, ...args] = rest;
  const clients = clientsOption || io.env[CLIENTS_ENV];
  const siteDir = path.resolve(io.cwd, slugArg);
  if (sub === undefined) {
    if (args.length > 0) return usageError(io, `unexpected arguments: ${rest.join(' ')}`);
    return run(
      io,
      'sections',
      async () => {
        const slug = parseSlug(slugArg);
        const root = clients ? path.resolve(io.cwd, clients) : undefined;
        const client = root ? { clientsRoot: root, clientDir: path.join(root, slug) } : undefined;
        return formatSections(await showSections({ siteDir, ...(client ? { client } : {}) }, deps));
      },
      printable,
    );
  }
  let request: SectionsChangeRequest;
  switch (sub) {
    case 'confirm':
      if (args.length === 0)
        return usageError(io, `sections confirm needs one or more types: ${SECTION_TYPES.join(', ')}`);
      request = { siteDir, action: 'confirm', types: args };
      break;
    case 'remove':
      if (args.length !== 1) return usageError(io, 'sections remove needs one type');
      request = { siteDir, action: 'remove', type: args[0] as string };
      break;
    case 'order':
      if (args.length !== 1) return usageError(io, 'sections order needs one list: <type>,<type>,...');
      request = { siteDir, action: 'order', types: (args[0] as string).split(',') };
      break;
    case 'pick':
      if (args.length > 0) return usageError(io, 'sections pick takes no arguments');
      request = { siteDir, action: 'pick' };
      break;
    default:
      return usageError(io, `unknown sections subcommand: ${printable(sub)} (use confirm, remove, order or pick)`);
  }
  if (clientsOption !== undefined) return usageError(io, `sections ${sub} does not take --clients`);
  return run(
    io,
    'sections',
    async () => {
      parseSlug(slugArg);
      return formatSections(await changeSections(request, deps));
    },
    printable,
  );
}

/** `specmate references <slug> [add <url> like|dislike [--note <text>] | remove <number> | confirm <number>]` (US-18). */
async function referencesCommand(
  io: Io,
  deps: CliDeps,
  rest: readonly string[],
  slugArg: string,
  clientsOption: string | undefined,
  note: string | undefined,
): Promise<number> {
  const [, sub, ...args] = rest;
  const siteDir = path.resolve(io.cwd, slugArg);
  if (clientsOption !== undefined) return usageError(io, 'references does not take --clients');
  if (sub !== 'add' && note !== undefined) return usageError(io, '--note belongs to references add');
  if (sub === undefined) {
    if (args.length > 0) return usageError(io, `unexpected arguments: ${rest.join(' ')}`);
    return run(
      io,
      'references',
      async () => {
        parseSlug(slugArg);
        return formatReferences(await showReferences({ siteDir }, deps));
      },
      printable,
    );
  }
  let request: ReferencesChangeRequest;
  switch (sub) {
    case 'add':
      if (args.length !== 2)
        return usageError(io, 'references add needs an address and an opinion: <url> like|dislike');
      request = {
        siteDir,
        action: 'add',
        url: args[0] as string,
        opinion: args[1] as string,
        ...(note === undefined ? {} : { note }),
      };
      break;
    case 'remove':
    case 'confirm':
      if (args.length !== 1)
        return usageError(io, `references ${sub} needs one number: the one specmate references <slug> prints`);
      request = { siteDir, action: sub, number: args[0] as string };
      break;
    default:
      return usageError(io, `unknown references subcommand: ${printable(sub)} (use add, remove or confirm)`);
  }
  return run(
    io,
    'references',
    async () => {
      parseSlug(slugArg);
      return formatReferences(await changeReferences(request, deps));
    },
    printable,
  );
}

/** `specmate logo <slug> [file <number> --alt <text> [--dark <number>] | wordmark <text> | quote]` (US-18). */
async function logoCommand(
  io: Io,
  deps: CliDeps,
  rest: readonly string[],
  slugArg: string,
  clientsOption: string | undefined,
  alt: string | undefined,
  dark: string | undefined,
): Promise<number> {
  const [, sub, ...args] = rest;
  const clients = clientsOption || io.env[CLIENTS_ENV];
  const siteDir = path.resolve(io.cwd, slugArg);
  const clientFolder = () => {
    const root = path.resolve(io.cwd, clients as string);
    return { clientsRoot: root, clientDir: path.join(root, parseSlug(slugArg)) };
  };
  if (sub !== 'file' && (alt !== undefined || dark !== undefined))
    return usageError(io, '--alt and --dark belong to logo file');
  if (sub === undefined) {
    if (args.length > 0) return usageError(io, `unexpected arguments: ${rest.join(' ')}`);
    return run(
      io,
      'logo',
      async () => {
        parseSlug(slugArg);
        return formatLogo(await showLogo({ siteDir, ...(clients ? { client: clientFolder() } : {}) }, deps));
      },
      printable,
    );
  }
  if (sub === 'file') {
    if (args.length !== 1)
      return usageError(io, 'logo file needs one number: the one specmate logo <slug> prints for a logo file');
    if (alt === undefined) return usageError(io, 'logo file needs --alt <text>: the alternative text of the logo');
    if (!clients)
      return usageError(
        io,
        `logo file needs the root of the client folders: pass --clients <dir> or set ${CLIENTS_ENV}`,
      );
    return run(
      io,
      'logo',
      async () =>
        formatLogo(
          await setLogoFile(
            { ...clientFolder(), siteDir, light: args[0] as string, alt, ...(dark === undefined ? {} : { dark }) },
            deps,
          ),
        ),
      printable,
    );
  }
  if (sub !== 'wordmark' && sub !== 'quote')
    return usageError(io, `unknown logo subcommand: ${printable(sub)} (use file, wordmark or quote)`);
  if (clientsOption !== undefined) return usageError(io, `logo ${sub} does not take --clients`);
  if (args.length !== (sub === 'wordmark' ? 1 : 0))
    return usageError(io, sub === 'wordmark' ? 'logo wordmark needs one text' : 'logo quote takes no arguments');
  return run(
    io,
    'logo',
    async () => {
      parseSlug(slugArg);
      return formatLogo(
        sub === 'wordmark'
          ? await setWordmark({ siteDir, text: args[0] as string }, deps)
          : await setQuote({ siteDir }, deps),
      );
    },
    printable,
  );
}

function formatValue(value: unknown): string {
  if (value === null) return 'no aplica';
  if (typeof value === 'string') return value;
  if (Array.isArray(value))
    return value
      .map((item: string | HoursEntry) =>
        typeof item === 'string'
          ? item
          : `${item.label}: ${item.days.join(',')}${item.opens ? ` ${item.opens}-${item.closes}` : ' closed'}`,
      )
      .join(' | ');
  if ('latitude' in (value as object)) {
    const { latitude, longitude } = value as Geo;
    return `${latitude}, ${longitude}`;
  }
  const record = value as Record<string, string | undefined>;
  return record.e164 !== undefined
    ? `${record.display} (${record.e164})`
    : [record.street, record.locality, record.region, record.postalCode, record.country].filter(Boolean).join(', ');
}

export function formatData({ business, category, gaps, file, saved }: DataResult): string {
  const lines = [`Step 5 · business data in ${file}`, `Category: ${category ?? 'none yet'}`];
  const fields = business.fields as Record<string, DataValue | undefined>;
  const credentials = [
    ...Object.keys(fields).filter((name) => name.startsWith('credential:')),
    ...gaps.filter((gap) => /^credential:\S+$/.test(gap) && !fields[gap]),
  ];
  for (const name of [...DATA_FIELDS, ...credentials]) {
    const field = fields[name];
    if (!field) {
      lines.push(`  missing: ${name}`);
      continue;
    }
    const where = [field.source, field.state === 'confirmed' && field.delegated ? 'delegated' : undefined].filter(
      Boolean,
    );
    lines.push(
      `  ${field.state}: ${name} = ${formatValue(field.value)}${where.length ? ` (${where.join(', ')})` : ''}`,
    );
  }
  lines.push(`Pending: ${gaps.length ? gaps.join(', ') : 'nothing'}`);
  if (saved) lines.push(`Saved in ${file}`);
  return lines.map(printable).join('\n');
}

const TEXT_FIELDS: readonly string[] = ['name', 'tagline', 'about', 'email', 'areaServed', 'mapsUrl'];

/** The change a `data` subcommand asks for, or a usage problem. */
function dataChange(
  sub: string,
  args: readonly string[],
  region: string | undefined,
  postal: string | undefined,
): DataChange | string {
  const [a, b, c, d] = args;
  const count = args.length;
  const known = (name: string | undefined): name is DataField => name !== undefined && isDataField(name);
  if (sub !== 'address' && (region !== undefined || postal !== undefined))
    return `data ${sub} does not take --region or --postal`;
  switch (sub) {
    case 'set':
      if (a === 'geo')
        return count === 3
          ? { action: 'geo', latitude: b as string, longitude: c as string }
          : 'data set geo takes <latitude> <longitude>';
      if (count !== 2) return 'data set takes <field> <value>';
      if (!known(a) || !(TEXT_FIELDS.includes(a) || a.startsWith('credential:')))
        return `data set takes name, tagline, about, email, areaServed, mapsUrl, geo or credential:<id>; got ${JSON.stringify(a)}`;
      return { action: 'set', field: a, value: b };
    case 'phone':
    case 'whatsapp':
      if (count !== 2) return `data ${sub} takes <display> <e164>`;
      return { action: 'set', field: sub, value: { display: a, e164: b } };
    case 'address':
      if (count !== 3) return 'data address takes <street> <locality> <country>';
      return {
        action: 'set',
        field: 'address',
        value: {
          street: a,
          locality: b,
          country: c,
          ...(region === undefined ? {} : { region }),
          ...(postal === undefined ? {} : { postalCode: postal }),
        },
      };
    case 'hours': {
      if (a === 'clear' && count === 1) return { action: 'hours-clear' };
      if (a !== 'add' || (count !== 3 && count !== 4))
        return 'data hours takes add <label> <days> [<opens>-<closes>] or clear';
      const days = (c as string).split(',') as HoursEntry['days'];
      if (d === undefined) return { action: 'hours-add', entry: { label: b as string, days } };
      const [opens, closes, extra] = d.split('-');
      if (opens === undefined || closes === undefined || extra !== undefined)
        return `hours: the times are <opens>-<closes>, like 09:00-18:00; got ${JSON.stringify(d)}`;
      return { action: 'hours-add', entry: { label: b as string, days, opens, closes } };
    }
    case 'profile':
      if ((a !== 'add' && a !== 'remove') || count !== 2) return 'data profile takes add <url> or remove <url>';
      return a === 'add' ? { action: 'profile-add', url: b as string } : { action: 'profile-remove', url: b as string };
    case 'na':
      if (count !== 1 || !known(a)) return `data na takes credential:<id>; got ${JSON.stringify(a)}`;
      return { action: 'na', field: a };
    case 'confirm':
      if (count !== 1) return 'data confirm takes <field> or all';
      if (a === 'all') return { action: 'confirm-all' };
      return known(a)
        ? { action: 'confirm', field: a }
        : `unknown field ${JSON.stringify(a)}: ${DATA_FIELDS.join(', ')}, credential:<id>`;
    case 'pick':
      return a === 'tagline' && count === 1 ? { action: 'pick-tagline' } : 'data pick takes tagline';
    default:
      return `unknown data subcommand: ${sub} (use set, phone, whatsapp, address, hours, profile, na, confirm or pick)`;
  }
}

/** `specmate data <slug> [...]` (US-19, step 5). */
async function dataCommand(
  io: Io,
  deps: CliDeps,
  rest: readonly string[],
  slugArg: string,
  region: string | undefined,
  postal: string | undefined,
): Promise<number> {
  const [, sub, ...args] = rest;
  const siteDir = path.resolve(io.cwd, slugArg);
  if (sub === undefined && (region !== undefined || postal !== undefined))
    return usageError(io, 'data does not take --region or --postal without address');
  const change = sub === undefined ? undefined : dataChange(sub, args, region, postal);
  if (typeof change === 'string') return usageError(io, printable(change));
  return run(
    io,
    'data',
    async () => {
      parseSlug(slugArg);
      return formatData(change ? await changeData({ siteDir, change }, deps) : await showData({ siteDir }, deps));
    },
    printable,
  );
}

export function formatBrief({ ready, gaps, notices, written, file }: BriefResult, check: boolean): string {
  const lines = [`Brief of ${file}`];
  if (written) lines.push(`Written: the brief in ${file}`);
  lines.push(ready ? 'Ready for the options' : 'Not ready for the options');
  if (gaps.length > 0) lines.push(`Pending: ${gaps.join(', ')}`);
  for (const notice of notices) lines.push(`Notice: ${notice}`);
  if (!ready && !check) lines.push('Nothing was written');
  return lines.map(printable).join('\n');
}

export function formatMap({ action, names, check, map, file }: MapResult): string {
  const lines = [`Map of ${file}`];
  if (action === 'draw')
    lines.push(
      `Written ${map}`,
      `Streets named: ${names.length ? names.join(', ') : 'none'}`,
      `To confirm: open ${check} and see that the mark is on the business. If it is, run specmate map confirm`,
    );
  else if (action === 'confirm') lines.push(`Confirmed: ${map}`, 'To publish it, run specmate brief');
  else lines.push(`Removed ${map}`, 'If the brief already had it, run specmate brief');
  lines.push(`Saved in ${file}`);
  return lines.map(printable).join('\n');
}

export function formatDomain({ step, site, file, saved }: DomainResult): string {
  const lines = [`Step 12 · domain in ${file}`];
  if (!step) lines.push('  missing: domain');
  else if (step.kind === 'own') lines.push(`  confirmed: own domain ${step.origin} (DNS run by ${step.dns})`);
  else lines.push('  confirmed: no own domain, the Workers URL');
  lines.push('url' in site ? `Site URL: ${site.url}` : `Pending: ${site.gap}`);
  if (saved) lines.push(`Saved in ${file}`);
  return lines.map(printable).join('\n');
}

/** `specmate domain <slug> [own <origin> --dns <who> | workers]` (US-19, step 12). */
async function domainCommand(
  io: Io,
  deps: CliDeps,
  rest: readonly string[],
  slugArg: string,
  dns: string | undefined,
): Promise<number> {
  const [, sub, origin, ...more] = rest;
  let change: { kind: 'own'; origin: string; dns: string } | { kind: 'workers' } | undefined;
  if (sub === 'own' && origin !== undefined && more.length === 0) {
    if (dns === undefined) return usageError(io, `domain own needs --dns ${DNS_MANAGERS.join('|')}`);
    change = { kind: 'own', origin, dns };
  } else if (sub === 'workers' && origin === undefined) change = { kind: 'workers' };
  else if (sub !== undefined)
    return usageError(io, `unexpected domain arguments: ${printable(rest.slice(1).join(' '))}`);
  if (dns !== undefined && change?.kind !== 'own') return usageError(io, 'only domain own takes --dns');
  const subdomain = io.env[WORKERS_SUBDOMAIN_ENV] || undefined;
  return run(
    io,
    'domain',
    async () =>
      formatDomain(
        await domainStep(
          { siteDir: path.resolve(io.cwd, slugArg), slug: slugArg, subdomain, ...(change ? { change } : {}) },
          deps,
        ),
      ),
    printable,
  );
}

// A number such as -1 would be read as an option and end in a usage error; it is a value that the number check
// rejects naming its field (exit 1), so it is carried through the option parser as plain text.
const NEGATIVE_NUMBER = /^-[0-9]+(?:\.[0-9]+)?$/;
// A coordinate with a comma (-34,6) is a likely slip: it must also reach the check that names it.
const isGeo = ([command, , sub, field]: readonly string[]) => command === 'data' && sub === 'set' && field === 'geo';
const MASK = String.fromCharCode(1);
const mask = (arg: string, _: number, argv: readonly string[]) =>
  NEGATIVE_NUMBER.test(arg) || (isGeo(argv) && /^-[0-9]/.test(arg)) ? `${MASK}${arg}` : arg;
const unmask = (arg: string) => (arg.startsWith(MASK) ? arg.slice(1) : arg);

export async function main(argv: readonly string[], io: Io, deps: CliDeps): Promise<number> {
  let parsed: ReturnType<
    typeof parseArgs<{
      options: {
        help: { type: 'boolean'; short: 'h' };
        clients: { type: 'string' };
        file: { type: 'string' };
        confirm: { type: 'boolean' };
        alt: { type: 'string' };
        note: { type: 'string' };
        dark: { type: 'string' };
        region: { type: 'string' };
        postal: { type: 'string' };
        dns: { type: 'string' };
        check: { type: 'boolean' };
      };
      allowPositionals: true;
      strict: true;
    }>
  >;
  try {
    parsed = parseArgs({
      args: argv.map(mask),
      allowPositionals: true,
      strict: true,
      options: {
        help: { type: 'boolean', short: 'h' },
        clients: { type: 'string' },
        file: { type: 'string' },
        confirm: { type: 'boolean' },
        alt: { type: 'string' },
        note: { type: 'string' },
        dark: { type: 'string' },
        region: { type: 'string' },
        postal: { type: 'string' },
        dns: { type: 'string' },
        check: { type: 'boolean' },
      },
    });
  } catch (error) {
    return usageError(io, (error as Error).message);
  }
  const [command, ...rest] = parsed.positionals.map(unmask);
  if (parsed.values.help === true) {
    io.out(USAGE);
    return 0;
  }
  const slugArg =
    command === 'profile' ||
    command === 'sections' ||
    command === 'logo' ||
    command === 'references' ||
    command === 'data' ||
    command === 'domain' ||
    command === 'brief' ||
    command === 'compose' ||
    command === 'map' ||
    command === 'content'
      ? rest[0]
      : rest.length === 1
        ? rest[0]
        : undefined;
  if (
    (command !== 'new' &&
      command !== 'inventory' &&
      command !== 'texts' &&
      command !== 'tokens' &&
      command !== 'profile' &&
      command !== 'sections' &&
      command !== 'logo' &&
      command !== 'references' &&
      command !== 'data' &&
      command !== 'domain' &&
      command !== 'brief' &&
      command !== 'compose' &&
      command !== 'map' &&
      command !== 'content') ||
    slugArg === undefined
  ) {
    return usageError(
      io,
      command === undefined ? 'missing command' : `unexpected arguments: ${parsed.positionals.join(' ')}`,
    );
  }
  const { confirm } = parsed.values;
  const [clientsOption, file, alt, dark, note] = [
    parsed.values.clients,
    parsed.values.file,
    parsed.values.alt,
    parsed.values.dark,
    parsed.values.note,
  ].map((value) => (value === undefined ? undefined : unmask(value)));
  if (command !== 'tokens' && (file !== undefined || confirm !== undefined))
    return usageError(io, `${command} does not take --file or --confirm`);
  if (command !== 'logo' && (alt !== undefined || dark !== undefined))
    return usageError(io, `${command} does not take --alt or --dark`);
  if (command !== 'references' && note !== undefined) return usageError(io, `${command} does not take --note`);
  const [region, postal] = [parsed.values.region, parsed.values.postal].map((v) => (v === undefined ? v : unmask(v)));
  if (command !== 'data' && (region !== undefined || postal !== undefined))
    return usageError(io, `${command} does not take --region or --postal`);
  if (command === 'new') {
    if (clientsOption !== undefined) return usageError(io, 'new does not take --clients');
    return run(io, 'new', async () => {
      const slug = parseSlug(slugArg);
      const { dir } = await createClientRepo({ slug, targetDir: path.resolve(io.cwd, slug) }, deps);
      return `Created ${dir}\nNext: cd ${slug} && npm ci && npm test`;
    });
  }
  if (command === 'profile') return profileCommand(io, deps, rest, slugArg, clientsOption);
  if (command === 'sections') return sectionsCommand(io, deps, rest, slugArg, clientsOption);
  if (command === 'logo') return logoCommand(io, deps, rest, slugArg, clientsOption, alt, dark);
  if (command === 'references') return referencesCommand(io, deps, rest, slugArg, clientsOption, note);
  const dns = parsed.values.dns === undefined ? undefined : unmask(parsed.values.dns);
  if (command !== 'domain' && dns !== undefined) return usageError(io, `${command} does not take --dns`);
  if (command !== 'brief' && parsed.values.check !== undefined)
    return usageError(io, `${command} does not take --check`);
  if (command === 'brief') {
    if (clientsOption !== undefined) return usageError(io, 'brief does not take --clients');
    if (rest.length !== 1) return usageError(io, `unexpected brief arguments: ${printable(rest.slice(1).join(' '))}`);
    const check = parsed.values.check === true;
    return run(
      io,
      'brief',
      async () => {
        const result = await siteBrief(
          {
            siteDir: path.resolve(io.cwd, slugArg),
            slug: slugArg,
            subdomain: io.env[WORKERS_SUBDOMAIN_ENV] || undefined,
            check,
          },
          deps,
        );
        return { out: formatBrief(result, check), code: result.ready ? 0 : 1 };
      },
      printable,
    );
  }
  if (command === 'content') return contentCommand(io, deps, rest, slugArg, clientsOption);
  if (command === 'compose') {
    if (clientsOption !== undefined) return usageError(io, 'compose does not take --clients');
    return composeCommand(io, deps, rest, slugArg);
  }
  if (command === 'map') {
    if (clientsOption !== undefined) return usageError(io, 'map does not take --clients');
    const [, sub, ...more] = rest;
    if ((sub !== undefined && sub !== 'confirm' && sub !== 'remove') || more.length > 0)
      return usageError(io, `unexpected map arguments: ${printable(rest.slice(1).join(' '))}`);
    const request = { siteDir: path.resolve(io.cwd, slugArg), action: sub ?? 'draw' } as const;
    return run(
      io,
      'map',
      async () => {
        parseSlug(slugArg);
        return formatMap(await siteMap(request, deps));
      },
      printable,
    );
  }
  if (command === 'domain') {
    if (clientsOption !== undefined) return usageError(io, 'domain does not take --clients');
    return domainCommand(io, deps, rest, slugArg, dns);
  }
  if (command === 'data') {
    if (clientsOption !== undefined) return usageError(io, 'data does not take --clients');
    return dataCommand(io, deps, rest, slugArg, region, postal);
  }
  const clients = clientsOption || io.env[CLIENTS_ENV];
  if (!clients)
    return usageError(
      io,
      `${command} needs the root of the client folders: pass --clients <dir> or set ${CLIENTS_ENV}`,
    );
  if (command === 'tokens')
    return run(
      io,
      'tokens',
      async () => {
        const slug = parseSlug(slugArg);
        const clientsRoot = path.resolve(io.cwd, clients);
        const result = await applyClientTokens(
          {
            clientsRoot,
            clientDir: path.join(clientsRoot, slug),
            siteDir: path.resolve(io.cwd, slug),
            ...(file === undefined ? {} : { file }),
            confirm: confirm === true,
          },
          deps,
        );
        return { out: formatTokens(result), code: result.blocked ? 1 : 0 };
      },
      printable,
    );
  if (command === 'texts')
    return run(
      io,
      'texts',
      async () => {
        const slug = parseSlug(slugArg);
        const clientsRoot = path.resolve(io.cwd, clients);
        return formatTexts(
          await clientTexts(
            { clientsRoot, clientDir: path.join(clientsRoot, slug), siteDir: path.resolve(io.cwd, slug) },
            deps,
          ),
        );
      },
      printable,
    );
  return run(
    io,
    'inventory',
    async () => {
      const slug = parseSlug(slugArg);
      const clientsRoot = path.resolve(io.cwd, clients);
      const result = await inventoryClientFolder(
        { clientsRoot, clientDir: path.join(clientsRoot, slug), siteDir: path.resolve(io.cwd, slug) },
        deps,
      );
      return formatInventory(result);
    },
    printable,
  );
}
