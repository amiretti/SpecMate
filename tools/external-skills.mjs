#!/usr/bin/env node
// Skills de terceros (ADR-0042): se instalan completas desde .agents/external-skills.json, en el
// commit exacto que se revisó. No ejecuta nada de lo que baja: lee los blobs de git y los escribe.
// Uso: node tools/external-skills.mjs <comando> [--into <carpeta del checkout>]
//   install [id]            baja, verifica e instala en .claude/ (idempotente)
//   status                  qué falta o quedó en otra versión
//   check                   busca versiones nuevas ahora
//   session                 lo que corre al abrir una sesión: status + check cada 7 días; nunca falla
//   diff <id> <commit>      qué cambia una versión nueva, para la revisión de security
//   pin <id> <commit> --verdict "<texto>"   fija una versión. Solo con el OK de Andy sobre ese diff
// Sin dependencias.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFile, spawnSync } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const WEEK = 7 * 86_400_000;
const MAX = 1024 ** 3;
const HOW = "node tools/external-skills.mjs";
const sha256 = (x) => crypto.createHash("sha256").update(x).digest("hex");
const manifestFile = (root) => path.join(root, ".agents", "external-skills.json");
const stateFile = (into) => path.join(into, ".workspace", "external-skills.json");

// --- Manifiesto y estado ---------------------------------------------------------------------

const NAME = /^[a-z0-9][a-z0-9-]*$/;
const SHA1 = /^[0-9a-f]{40}$/;
const SHA256 = /^[0-9a-f]{64}$/;
const isInside = (p) => typeof p === "string" && p !== "" && !path.posix.isAbsolute(p) && !p.includes("\\") && !p.split("/").includes("..");

export function validateManifest(m, { protocol = "https", pinning } = {}) {
  const names = new Set();
  const ids = new Set();
  for (const s of m.sources ?? []) {
    const bad = (why) => { throw new Error(`${s.id}: ${why}`); };
    if (!NAME.test(s.id ?? "") || ids.has(s.id)) bad("id inválido o repetido");
    ids.add(s.id);
    if (protocol === "https" && !/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+$/.test(s.repo ?? "")) bad("el repo va como https://github.com/<dueño>/<repo>");
    if (!SHA1.test(s.commit ?? "")) bad("el commit va completo (40 caracteres)");
    if (!s.license) bad("falta la licencia");
    if (!s.review?.date || !s.review?.by || !s.review?.verdict) bad("falta la revisión (fecha, quién, veredicto)");
    if (!pinning && protocol === "https" && !(SHA256.test(s.content ?? "") && SHA256.test(s.tree ?? ""))) bad(`faltan los hashes: ${HOW} pin`);
    if (!s.skills?.length) bad("no declara ninguna skill");
    const files = [...s.skills.map((k) => k.from), ...(s.agents ?? []), ...(s.with ?? []), ...(s.patches ?? []).map((p) => p.file)];
    for (const f of files) if (!isInside(f)) bad(`ruta no permitida: ${f}`);
    for (const { name } of s.skills) if (!NAME.test(name ?? "")) bad(`nombre inválido: ${name}`);
    for (const a of s.agents ?? []) if (!NAME.test(path.posix.basename(a, ".md"))) bad(`agente inválido: ${a}`);
    for (const target of targetsOf(s)) {
      if (names.has(target)) bad(`nombre repetido: ${target}`);
      names.add(target);
    }
  }
}
const targetsOf = (s) => [...s.skills.map((k) => `skills/${k.name}`), ...(s.agents ?? []).map((a) => `agents/${path.posix.basename(a)}`)];

function load(root, opts) {
  const m = JSON.parse(fs.readFileSync(manifestFile(root), "utf8"));
  validateManifest(m, opts);
  return m;
}
function find(m, id) {
  const s = m.sources.find((x) => x.id === id);
  if (!s) throw new Error(`${id}: no está en el manifiesto`);
  return s;
}
const readState = (into) => (fs.existsSync(stateFile(into)) ? JSON.parse(fs.readFileSync(stateFile(into), "utf8")) : { installed: {} });
function writeState(into, state) {
  fs.mkdirSync(path.dirname(stateFile(into)), { recursive: true });
  fs.writeFileSync(stateFile(into), JSON.stringify(state, null, 2) + "\n");
}

// --- Git: siempre sin checkout, sin hooks, sin credenciales y con un solo protocolo -----------

const gitArgs = (dir, protocol, args) => [
  "-C", dir, "-c", "core.hooksPath=/dev/null", "-c", "credential.helper=", "-c", "protocol.allow=never",
  "-c", `protocol.${protocol}.allow=always`, ...args,
];
const gitEnv = { ...process.env, GIT_TERMINAL_PROMPT: "0", GIT_ASKPASS: "", GIT_CONFIG_NOSYSTEM: "1" };
function git(dir, protocol, args, input) {
  const r = spawnSync("git", gitArgs(dir, protocol, args), { input, maxBuffer: MAX, env: gitEnv, timeout: 10 * 60_000 });
  if (r.status !== 0) throw new Error(`git ${args[0]}: ${(r.stderr?.toString() || r.error?.message || "falló").trim()}`);
  return r.stdout;
}
// Borrar un temporal nunca decide el resultado: en Windows puede quedar tomado un rato.
function discard(dir) {
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* queda en el disco */ }
}
function withRepo(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "specmate-skills-"));
  const drop = () => discard(dir);
  let r;
  try { r = fn(dir); } catch (e) { drop(); throw e; }
  if (r instanceof Promise) return r.finally(drop);
  drop();
  return r;
}
const fetchArgs = (repo, commits, extra = []) => ["fetch", "-q", "--depth=1", "--no-tags", "--no-recurse-submodules", ...extra, "--", repo, ...commits];
const parseTree = (out) => out.toString().split("\0").filter(Boolean).map((line) => {
  const [, mode, , sha, file] = line.match(/^(\d+) (\w+) ([0-9a-f]+)\t([^]*)$/);
  return { mode, sha, file };
});

// Archivos de una fuente, con su destino: { file, to, mode, sha }. Un archivo de `with` va a cada skill.
function select(s, tree) {
  const out = [];
  for (const { from, name } of s.skills) {
    const prefix = from === "." ? "" : `${from}/`;
    const own = tree.filter((e) => e.file.startsWith(prefix)).map((e) => ({ ...e, to: `skills/${name}/${e.file.slice(prefix.length)}` }));
    if (!own.some((e) => e.to === `skills/${name}/SKILL.md`)) throw new Error(`${s.id}: ${from} no tiene SKILL.md`);
    out.push(...own);
    for (const f of s.with ?? []) out.push({ ...one(s, tree, f), to: `skills/${name}/${path.posix.basename(f)}` });
  }
  for (const a of s.agents ?? []) out.push({ ...one(s, tree, a), to: `agents/${path.posix.basename(a)}` });
  return out;
}
function one(s, tree, file) {
  const e = tree.find((x) => x.file === file);
  if (!e) throw new Error(`${s.id}: no existe ${file}`);
  return e;
}
const treeHash = (files) => sha256(files.map((e) => `${e.mode} ${e.sha} ${e.to}\n`).sort().join(""));

// Rutas que Windows interpreta distinto (flujo alterno, dispositivo, punto final) o que se pisan.
function checkPaths(s, files) {
  const seen = new Set();
  for (const { mode, to } of files) {
    if (mode === "120000") throw new Error(`${s.id}: ${to}: enlace simbólico`);
    if (mode !== "100644" && mode !== "100755") throw new Error(`${s.id}: ${to}: tipo no permitido (${mode})`);
    const odd = to.split("/").some((p) => p === "" || /^\.+$/.test(p) || /[\x00-\x1f<>:"|?*\\]|[. ]$|~\d/.test(p) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(p) || /^\.git$/i.test(p));
    if (odd) throw new Error(`${s.id}: ruta no permitida: ${to}`);
    if (seen.has(to.toLowerCase())) throw new Error(`${s.id}: ${to}: repetida, o distinta solo en mayúsculas`);
    seen.add(to.toLowerCase());
  }
}

function readBlobs(dir, protocol, files) {
  const shas = [...new Set(files.map((f) => f.sha))];
  const out = git(dir, protocol, ["cat-file", "--batch"], shas.join("\n") + "\n");
  const blobs = new Map();
  for (let at = 0; at < out.length;) {
    const eol = out.indexOf(10, at);
    const [sha, type, size] = out.toString("latin1", at, eol).split(" ");
    if (type !== "blob") throw new Error(`git cat-file: falta ${sha}`);
    blobs.set(sha, out.subarray(eol + 1, eol + 1 + Number(size)));
    at = eol + 1 + Number(size) + 1;
  }
  return blobs;
}

// --- Lo que se activa solo, y los parches ------------------------------------------------------

// Cabecera de un .md: [inicio, fin) del texto entre las dos líneas `---`, o null si no tiene.
// Si parece una cabecera y no se la puede leer con certeza, falla: no se instala lo que no se entiende.
function header(txt) {
  const open = txt.match(/^\uFEFF?---[ \t]*\r?\n/);
  if (!open) {
    if (/^\s*---/.test(txt)) throw new Error("la cabecera no se reconoce y podría activar algo sin declarar");
    return null;
  }
  const close = /^---[ \t]*\r?$/m.exec(txt.slice(open[0].length));
  if (!close) throw new Error("la cabecera no cierra y podría activar algo sin declarar");
  return [open[0].length, open[0].length + close.index];
}
// Lista cerrada: cada línea de primer nivel es `clave: valor`, sin comillas ni espacios en la clave, y
// ninguna clave se repite. Así lo que leen estas reglas es lo mismo que lee cualquier parser de YAML.
function fm(txt) {
  const h = header(txt);
  if (!h) return "";
  const odd = (why) => { throw new Error(`la cabecera ${why} y podría activar algo sin declarar`); };
  const head = txt.slice(...h);
  if (/\r(?!\n)|[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u0085\u2028\u2029]/.test(txt)) odd("trae saltos de línea o controles raros");
  const keys = new Set();
  for (const line of head.split(/\r?\n/)) {
    if (line === "" || /^[ \t#]|^- /.test(line)) continue;
    const key = line.match(/^([A-Za-z][\w-]*):(?:[ \t]|$)/)?.[1].toLowerCase();
    if (!key) odd("tiene una línea que no es clave: valor");
    if (keys.has(key)) odd(`repite ${key}`);
    keys.add(key);
  }
  return head;
}
// Valor de una clave simple de la cabecera, solo si aparece una vez.
function value(head, key) {
  const all = [...head.matchAll(new RegExp(`^${key}:[ \\t]*(.*?)[ \\t]*\\r?$`, "gm"))];
  return all.length === 1 && !all[0][1].startsWith("#") ? all[0][1].replace(/^(["'])(.*)\1$/, "$2") : "";
}

const isPrompt = (to) => path.posix.basename(to).toLowerCase() === "skill.md" || to.startsWith("agents/");
// Un plugin.json convierte la carpeta en un plugin de Claude Code, que carga solo lo que tenga al lado.
const PLUGIN_META = new Set(["name", "version", "description", "author", "homepage", "repository", "license", "keywords", "skills"]);
const PLUGIN_PARTS = /^(agents|commands|hooks|bin|monitors|output-styles|themes|workflows)\/|^settings\.json$/i;

// Por qué un archivo haría algo sin que nadie lo pida: hooks, servidores, permisos o comandos al cargar.
function activates(to, bytes, all) {
  const base = path.posix.basename(to).toLowerCase();
  if (isPrompt(to)) {
    const txt = bytes.toString("utf8");
    const head = fm(txt);
    const key = head.match(/(hooks|mcpServers|allowed-tools|permissionMode)["']?\s*:/i);
    if (key) return key[1];
    if (/"[^"\n]*\\[^"\n]*"\s*:|^\s*\?/m.test(head)) return "clave escrita de forma rara";
    if (/!`[^`\n]+`|^\s*```!/m.test(txt)) return "comando al cargar";
  }
  if (/(^|\/)hooks\/hooks\.json$/i.test(to) || [".mcp.json", ".lsp.json"].includes(base)) return base;
  if (/(^|\/)\.claude\/settings[^/]*\.json$/i.test(to)) return base;
  const plugin = to.match(/^(.*\/)?\.claude-plugin\/plugin\.json$/i);
  if (plugin) {
    let json;
    try { json = JSON.parse(bytes.toString("utf8").replace(/^\uFEFF/, "")); } catch { return "plugin.json ilegible"; }
    const extra = Object.keys(json).find((k) => !PLUGIN_META.has(k));
    if (extra) return `plugin.json: ${extra}`;
    const dir = plugin[1] ?? "";
    const part = all.find((f) => f.startsWith(dir) && PLUGIN_PARTS.test(f.slice(dir.length)));
    if (part) return `plugin con ${part}`;
  }
  return null;
}

// La identidad de una skill o de un agente es el `name` de su cabecera: tiene que ser el que
// declara el manifiesto, o uno ajeno podría hacerse pasar por uno de los nuestros.
function checkIdentity(to, bytes) {
  const [kind, target, ...rest] = to.split("/");
  if (!(kind === "agents" || (rest.length === 1 && rest[0].toLowerCase() === "skill.md"))) return;
  const head = fm(bytes.toString("utf8"));
  const expected = target.replace(/\.md$/, "");
  if (value(head, "name") !== expected) throw new Error(`el name de la cabecera tiene que ser "${expected}", una sola vez`);
  if (kind === "agents" && (!value(head, "tools") || ["", "inherit"].includes(value(head, "model")))) throw new Error("un agente de terceros lleva tools y model explícitos");
}

// Parche sobre la cabecera: null borra la clave (con su bloque), un texto la reemplaza o la agrega.
function patchHeader(bytes, changes) {
  const txt = bytes.toString("utf8");
  const h = header(txt);
  if (!h) return bytes;
  const eol = txt.slice(0, h[0]).endsWith("\r\n") ? "\r\n" : "\n";
  let lines = txt.slice(...h).split(/(?<=\n)/);
  for (const [key, value] of Object.entries(changes)) {
    const at = lines.findIndex((l) => l.startsWith(`${key}:`));
    const put = value === null ? [] : [`${key}: ${value}${eol}`];
    if (at < 0) { lines.push(...put); continue; }
    let end = at + 1;
    while (end < lines.length && /^(\s|-|$)/.test(lines[end])) end++;
    lines = [...lines.slice(0, at), ...put, ...lines.slice(end)];
  }
  return Buffer.from(txt.slice(0, h[0]) + lines.join("") + txt.slice(h[1]));
}

// Baja una fuente en `commit` y devuelve los archivos listos para escribir, con sus hashes.
// `pinning`: calcula los hashes de los parches en vez de exigirlos.
function prepare(dir, s, commit, protocol, pinning) {
  git(dir, protocol, ["init", "-q", "--bare"]);
  git(dir, protocol, fetchArgs(s.repo, [commit]));
  const files = select(s, parseTree(git(dir, protocol, ["ls-tree", "-r", "-z", commit])));
  checkPaths(s, files);
  const blobs = readBlobs(dir, protocol, files);
  const content = sha256(files.map((e) => `${e.mode} ${sha256(blobs.get(e.sha))} ${e.to}\n`).sort().join(""));
  const patches = structuredClone(s.patches ?? []);
  for (const p of patches) if (!files.some((f) => f.file === p.file)) throw new Error(`${s.id}: el parche apunta a ${p.file}, que no se instala`);
  const ready = files.map((e) => {
    let bytes = blobs.get(e.sha);
    const p = patches.find((x) => x.file === e.file);
    if (p) {
      const before = sha256(bytes);
      bytes = patchHeader(bytes, p.frontmatter);
      const after = sha256(bytes);
      if (pinning) Object.assign(p, { before, after });
      else if (p.before !== before || p.after !== after) throw new Error(`${s.id}: el parche de ${e.file} ya no corresponde a ese archivo`);
    }
    try {
      const why = activates(e.to, bytes, files.map((f) => f.to));
      if (why) throw new Error(`se activa solo (${why}) y está sin declarar`);
      checkIdentity(e.to, bytes);
    } catch (err) { throw new Error(`${s.id}: ${e.file}: ${err.message}`); }
    // cmd.exe salta mal a las etiquetas de un .cmd con LF; git lo resuelve en el checkout, que acá no hay.
    if (/\.(cmd|bat)$/i.test(e.to)) bytes = Buffer.from(bytes.toString("latin1").replace(/\r?\n/g, "\r\n"), "latin1");
    return { to: e.to, bytes };
  });
  return { files: ready, content, tree: treeHash(files), patches };
}

// --- Comandos ----------------------------------------------------------------------------------

export function install(root, { into = root, only, protocol = "https", log = console.log, rename = fs.renameSync } = {}) {
  const m = load(root, { protocol });
  const state = readState(into);
  const claude = path.join(into, ".claude");
  for (const s of only ? [find(m, only)] : m.sources) {
    const targets = targetsOf(s);
    for (const t of targets) {
      if (fs.existsSync(path.join(root, ".agents", t.replace(/^agents/, "roles")))) throw new Error(`${s.id}: ${t} ya existe en .agents/${t.replace(/^agents/, "roles")}`);
      if (fs.existsSync(path.join(claude, t)) && state.installed[t]?.source !== s.id) throw new Error(`${s.id}: ya existe .claude/${t}, de otro origen`);
    }
    if (!pending(into, state, s).length) { log(`${s.id}: al día`); continue; }
    const { files, content } = withRepo((dir) => prepare(dir, s, s.commit, protocol));
    if (content !== s.content) throw new Error(`${s.id}: el contenido no coincide con el hash del manifiesto`);
    swap(claude, targets, files, state, s.id, rename);
    for (const t of targets) state.installed[t] = { source: s.id, commit: s.commit, content, patches: patchesHash(s) };
    writeState(into, state);
    log(`${s.id}: instalada (${files.length} archivos)`);
  }
}

// Escribe todo en una carpeta temporal y cambia de una vez; si un cambio falla, vuelve atrás.
function swap(claude, targets, files, state, id, rename) {
  fs.mkdirSync(claude, { recursive: true });
  const tmp = fs.mkdtempSync(path.join(claude, ".external-"));
  const undo = [];
  const move = (from, to) => { fs.mkdirSync(path.dirname(to), { recursive: true }); rename(from, to); undo.push(() => rename(to, from)); };
  try {
    for (const f of files) {
      const abs = path.join(tmp, "new", f.to);
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      fs.writeFileSync(abs, f.bytes);
    }
    // Lo que esta fuente instaló antes y ya no declara, también sale.
    const gone = Object.keys(state.installed).filter((t) => state.installed[t].source === id && !targets.includes(t));
    for (const t of [...targets, ...gone]) if (fs.existsSync(path.join(claude, t))) move(path.join(claude, t), path.join(tmp, "old", t));
    for (const t of targets) move(path.join(tmp, "new", t), path.join(claude, t));
    gone.forEach((t) => delete state.installed[t]);
  } catch (e) {
    let stuck = false;
    for (const back of undo.reverse()) try { back(); } catch { stuck = true; }
    if (stuck) throw new Error(`${id}: ${e.message}. No pude volver atrás del todo: la versión anterior quedó en ${path.join(tmp, "old")}`);
    discard(tmp);
    throw e;
  }
  discard(tmp);
}

// `content` es de los blobs originales: un parche que cambia con el mismo commit se ve solo acá.
const patchesHash = (s) => sha256(JSON.stringify((s.patches ?? []).map((p) => [p.file, p.before, p.after])));
function pending(into, state, s) {
  const out = new Set();
  for (const t of targetsOf(s)) {
    const got = state.installed[t];
    if (!got || !fs.existsSync(path.join(into, ".claude", t))) out.add(`${s.id}: falta instalar`);
    else if (got.commit !== s.commit || got.content !== s.content || got.patches !== patchesHash(s)) out.add(`${s.id}: instalada otra versión`);
  }
  return [...out];
}
export function status(root, { into = root, protocol } = {}) {
  const state = readState(into);
  return load(root, { protocol: protocol ?? "any" }).sources.flatMap((s) => pending(into, state, s));
}

const run = promisify(execFile);
// Una versión es nueva solo si cambió algo de lo que se instala: el resto del repo no hace ruido.
export async function check(root, { protocol = "https", timeout = 20_000, ids } = {}) {
  const signal = AbortSignal.timeout(timeout); // un solo plazo para todas las fuentes
  const updates = [], failed = [];
  await Promise.all(load(root, { protocol }).sources.filter((s) => !ids || ids.includes(s.id)).map((s) => withRepo(async (dir) => {
    const g = async (args) => (await run("git", gitArgs(dir, protocol, args), { env: gitEnv, signal, maxBuffer: MAX })).stdout;
    try {
      const to = (await g(["ls-remote", "--", s.repo, "HEAD"])).slice(0, 40);
      if (!SHA1.test(to)) throw new Error("sin HEAD");
      if (to === s.commit) return;
      await g(["init", "-q", "--bare"]);
      await g(fetchArgs(s.repo, [to], ["--filter=blob:none"]));
      const tree = parseTree(await g(["ls-tree", "-r", "-z", to]));
      let same = false;
      try { same = treeHash(select(s, tree)) === s.tree; } catch { /* movieron o borraron lo que se instala: es un cambio */ }
      if (!same) updates.push({ id: s.id, from: s.commit, to });
    } catch { failed.push(s.id); }
  })));
  return { updates, failed };
}

export async function session(root, { into = root, protocol = "https", log = console.log, now = Date.now() } = {}) {
  try {
    const missing = status(root, { into, protocol });
    if (missing.length) log(`⚠️ skills de terceros: ${missing.join(" · ")}. Corré ${HOW} install`);
    const state = readState(into);
    const last = state.lastCheck ?? {};
    const due = load(root, { protocol }).sources.map((s) => s.id).filter((id) => last[id] === undefined || now - last[id] >= WEEK);
    if (due.length) {
      const r = await check(root, { protocol, ids: due });
      const done = due.filter((id) => !r.failed.includes(id));
      state.updates = [...(state.updates ?? []).filter((u) => !done.includes(u.id)), ...r.updates];
      state.lastCheck = { ...last, ...Object.fromEntries(done.map((id) => [id, now])) };
      if (r.failed.length) log(`⚠️ skills de terceros: no pude consultar: ${r.failed.join(", ")}. Se reintenta en la próxima sesión`);
      writeState(into, state);
    }
    const commits = new Map(load(root, { protocol }).sources.map((s) => [s.id, s.commit]));
    for (const u of (state.updates ?? []).filter((x) => commits.get(x.id) === x.from)) {
      log(`🔔 skills de terceros: versión nueva de ${u.id} (${u.to}). Corré ${HOW} diff ${u.id} ${u.to}, pedile la revisión a security y llevale el veredicto a Andy. No se instala sin su OK (ADR-0042)`);
    }
  } catch (e) {
    log(`⚠️ skills de terceros: ${e.message}`);
  }
}

export function diff(root, id, commit, { protocol = "https", into = root } = {}) {
  if (!SHA1.test(commit ?? "")) throw new Error(`${id}: el commit va completo (40 caracteres)`);
  const s = find(load(root, { protocol }), id);
  return withRepo((dir) => {
    git(dir, protocol, ["init", "-q", "--bare"]);
    git(dir, protocol, fetchArgs(s.repo, [s.commit, commit]));
    const legal = (f) => /(^|\/)(licen[cs]e|notice|copying)[^/]*$/i.test(f);
    const roots = s.skills.map((k) => (k.from === "." ? "" : `${k.from}/`));
    const mine = (f) => (legal(f) && !f.includes("/")) || (s.with ?? []).includes(f) || roots.some((r) => f.startsWith(r)) || (s.agents ?? []).includes(f);
    const at = (c) => new Map(parseTree(git(dir, protocol, ["ls-tree", "-r", "-z", c])).filter((e) => mine(e.file)).map((e) => [e.file, e]));
    const [old, next] = [at(s.commit), at(commit)];
    const removed = [...old.keys()].filter((f) => !next.has(f));
    const changed = [...next.values()].filter((e) => old.get(e.file)?.sha !== e.sha || old.get(e.file)?.mode !== e.mode);
    const read = (list) => { const b = list.length ? readBlobs(dir, protocol, list) : new Map(); return list.map((e) => ({ ...e, bytes: b.get(e.sha) ?? Buffer.alloc(0) })); };
    const now = read(changed.filter((e) => e.mode !== "160000"));
    const urls = (list) => new Set(list.flatMap((e) => (isBinary(e.bytes) ? [] : e.bytes.toString().match(/https?:\/\/[^\s"'`<>)\]]+/g) ?? [])));
    const before = read(changed.map((e) => old.get(e.file)).filter((e) => e && e.mode !== "160000"));
    const known = urls(before);
    const wasBinary = new Set(before.filter((e) => isBinary(e.bytes)).map((e) => e.file));
    const pick = (test) => now.filter(test).map((e) => e.file);
    const flags = {
      activa: pick((e) => { try { return activates((s.agents ?? []).includes(e.file) ? `agents/${e.file}` : e.file, e.bytes, [...next.keys()]); } catch { return true; } }),
      agentes: pick((e) => (s.agents ?? []).includes(e.file)),
      enlaces: changed.filter((e) => e.mode === "120000" || e.mode === "160000").map((e) => e.file),
      scripts: pick((e) => e.mode === "100755" || /\.(mjs|cjs|js|ts|tsx|jsx|sh|ps1|py|rb|cmd|bat|wasm)$/i.test(e.file) || e.bytes.subarray(0, 2).toString() === "#!"),
      dependencias: pick((e) => /(^|\/)(package(-lock)?\.json|pnpm-lock\.yaml|yarn\.lock|requirements[^/]*\.txt)$/.test(e.file)),
      binarios: pick((e) => isBinary(e.bytes) || wasBinary.has(e.file)), // el parche no muestra su contenido
      invisibles: pick((e) => !isBinary(e.bytes) && INVISIBLE.test(e.bytes.toString().replace(/^\uFEFF/, ""))),
      licencia: [...changed.map((e) => e.file), ...removed].filter(legal).sort(),
      urls: [...urls(now)].filter((u) => !known.has(u)),
    };
    const patch = path.join(into, ".workspace", "external-review", `${id}-${commit.slice(0, 12)}.diff`);
    fs.mkdirSync(path.dirname(patch), { recursive: true });
    const only = [...new Set([...s.skills.map((k) => k.from), ...(s.agents ?? []), ...(s.with ?? []), ...changed.map((e) => e.file).filter(legal), ...removed.filter(legal)])];
    const specs = only.includes(".") ? [] : only.map((f) => `:(literal)${f}`);
    fs.writeFileSync(patch, git(dir, protocol, ["diff", "--no-ext-diff", "--no-textconv", "--no-renames", s.commit, commit, "--", ...specs]));
    const report = patch.replace(/\.diff$/, ".json");
    fs.writeFileSync(report, JSON.stringify({ id, from: s.commit, to: commit, changed: changed.map((e) => e.file), removed, flags }, null, 2) + "\n");
    return { changed: changed.map((e) => e.file), removed, flags, patch, report };
  });
}
// Caracteres que no se ven y pueden esconder órdenes: ancho cero, dirección del texto y etiquetas.
const INVISIBLE = /[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u{E0000}-\u{E007F}]/u;
const isBinary = (b) => b.subarray(0, 8000).includes(0);

export function pin(root, id, commit, { verdict, by = "security", protocol = "https", date = new Date().toISOString().slice(0, 10) } = {}) {
  if (!verdict) throw new Error(`${id}: falta --verdict con el veredicto de la revisión`);
  if (!SHA1.test(commit ?? "")) throw new Error(`${id}: el commit va completo (40 caracteres)`);
  const m = load(root, { protocol, pinning: true });
  const s = find(m, id);
  const { content, tree, patches } = withRepo((dir) => prepare(dir, s, commit, protocol, true));
  Object.assign(s, { commit, content, tree, review: { ...s.review, date, by, verdict } });
  if (patches.length) s.patches = patches;
  fs.writeFileSync(manifestFile(root), JSON.stringify(m, null, 2) + "\n");
}

async function main(argv) {
  const args = [...argv];
  const option = (name) => { const i = args.indexOf(name); return i < 0 ? undefined : args.splice(i, 2)[1]; };
  const into = option("--into");
  const verdict = option("--verdict");
  const [command, id, commit] = args;
  const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
  const opts = into ? { into: path.resolve(into) } : {};
  if (command === "session") return session(root, opts);
  if (command === "install") return install(root, { ...opts, only: id });
  if (command === "status") { const s = status(root, opts); console.log(s.join("\n") || "✅ skills de terceros al día"); process.exitCode = s.length ? 1 : 0; return; }
  if (command === "check") {
    const r = await check(root);
    r.updates.forEach((u) => console.log(`versión nueva: ${u.id} ${u.from} -> ${u.to}`));
    if (r.failed.length) { console.error(`no pude consultar: ${r.failed.join(", ")}`); process.exitCode = 1; }
    else if (!r.updates.length) console.log("✅ sin versiones nuevas");
    return;
  }
  if (command === "diff" && commit) {
    const r = diff(root, id, commit, opts);
    console.log(`cambian ${r.changed.length} · se borran ${r.removed.length} · parche: ${r.patch} · listas completas: ${r.report}`);
    for (const [k, v] of Object.entries(r.flags)) if (v.length) console.log(`${k} (${v.length}): ${v.slice(0, 40).map((x) => JSON.stringify(x)).join(", ")}${v.length > 40 ? " … (ver listas completas)" : ""}`);
    return;
  }
  if (command === "pin" && commit) { pin(root, id, commit, { verdict }); console.log(`${id}: fijada en ${commit}. Falta ${HOW} install ${id}`); return; }
  console.error(`uso: ${HOW} install [id] | status | check | session | diff <id> <commit> | pin <id> <commit> --verdict "<texto>"  [--into <carpeta>]`);
  process.exitCode = 2;
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((e) => { console.error(`❌ ${e.message}`); process.exitCode = 1; });
}
