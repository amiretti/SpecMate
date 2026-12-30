// Tests of the third-party skills command (ADR-0042). Every source is a local git repo made here:
// no test touches the network.
import { after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { check, diff, install, pin, session, status, validateManifest } from "./external-skills.mjs";

const repoRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const local = { protocol: "file", log: () => {} };
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "specmate-ext-"));
after(() => fs.rmSync(scratch, { recursive: true, force: true }));
let n = 0;

function git(cwd, args, input) {
  const r = spawnSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "core.autocrlf=false", ...args], { cwd, encoding: "utf8", input });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
}
const SKILL = "---\nname: demo\ndescription: demo\n---\nBody\n";
const write = (dir, files) => {
  for (const [f, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true });
    fs.writeFileSync(path.join(dir, f), content);
  }
};
function commit(dir, files, extra) {
  write(dir, files);
  git(dir, ["add", "-A", "-f"]); // -f: a global gitignore may hide .claude/
  extra?.(dir);
  git(dir, ["commit", "-qm", "c"]);
  return git(dir, ["rev-parse", "HEAD"]);
}
// A repo with one source pinned to its first commit, and an empty project that declares it.
function setup(files = { "skills/demo/SKILL.md": SKILL }, source = {}, extra) {
  const base = path.join(scratch, String(n++));
  const upstream = path.join(base, "upstream");
  const root = path.join(base, "project");
  fs.mkdirSync(upstream, { recursive: true });
  fs.mkdirSync(path.join(root, ".agents"), { recursive: true });
  git(upstream, ["init", "-q", "-b", "main"]);
  const sha = commit(upstream, files, extra);
  const s = {
    id: "demo", repo: upstream, commit: sha, license: "MIT",
    skills: [{ from: "skills/demo", name: "demo" }],
    review: { date: "2026-12-30", by: "security", verdict: "ok" }, ...source,
  };
  const save = (m) => fs.writeFileSync(path.join(root, ".agents", "external-skills.json"), JSON.stringify(m));
  save({ sources: [s] });
  const load = () => JSON.parse(fs.readFileSync(path.join(root, ".agents", "external-skills.json"), "utf8"));
  return { root, upstream, sha, save, load, skill: (...p) => path.join(root, ".claude", "skills", "demo", ...p) };
}
const pinned = (...args) => {
  const p = setup(...args);
  pin(p.root, "demo", p.sha, { ...local, verdict: "ok" });
  return p;
};

test("installs the pinned commit, bytes untouched, and nothing newer", () => {
  const bin = Buffer.from([0, 255, 13, 10, 200]);
  const p = pinned({ "skills/demo/SKILL.md": SKILL, "skills/demo/a/img.bin": bin, "other/x.txt": "no" });
  commit(p.upstream, { "skills/demo/SKILL.md": SKILL + "newer" });
  install(p.root, local);
  assert.equal(fs.readFileSync(p.skill("SKILL.md"), "utf8"), SKILL);
  assert.deepEqual(fs.readFileSync(p.skill("a", "img.bin")), bin);
  assert.deepEqual(fs.readdirSync(p.skill()).sort(), ["SKILL.md", "a"]);
  assert.deepEqual(status(p.root), []);
});

test("batch files get CRLF, which cmd.exe needs", () => {
  const p = pinned({ "skills/demo/SKILL.md": SKILL, "skills/demo/run.cmd": "@echo off\ngoto x\n" });
  install(p.root, local);
  assert.equal(fs.readFileSync(p.skill("run.cmd"), "utf8"), "@echo off\r\ngoto x\r\n");
});

test("a content hash that does not match installs nothing", () => {
  const p = pinned();
  const m = p.load();
  m.sources[0].content = "0".repeat(64);
  p.save(m);
  assert.throws(() => install(p.root, local), /demo: el contenido no coincide/);
  assert.equal(fs.existsSync(p.skill()), false);
});

test("a failed update keeps the installed version and leaves no temporary folder", () => {
  const p = pinned();
  install(p.root, local);
  const m = p.load();
  m.sources[0].commit = commit(p.upstream, { "skills/demo/SKILL.md": SKILL + "v2" });
  p.save(m);
  assert.throws(() => install(p.root, local), /no coincide/);
  assert.equal(fs.readFileSync(p.skill("SKILL.md"), "utf8"), SKILL);
  assert.deepEqual(fs.readdirSync(path.join(p.root, ".claude")), ["skills"]);
});

test("an update replaces the folder whole: a file removed upstream is gone", () => {
  const p = pinned({ "skills/demo/SKILL.md": SKILL, "skills/demo/old.md": "old" });
  install(p.root, local);
  fs.rmSync(path.join(p.upstream, "skills/demo/old.md"));
  const v2 = commit(p.upstream, { "skills/demo/new.md": "new" });
  pin(p.root, "demo", v2, { ...local, verdict: "ok" });
  assert.deepEqual(status(p.root), ["demo: instalada otra versión"]);
  install(p.root, local);
  assert.deepEqual(fs.readdirSync(p.skill()).sort(), ["SKILL.md", "new.md"]);
});

test("a folder this command did not install is never replaced", () => {
  const p = pinned();
  write(p.root, { ".claude/skills/demo/SKILL.md": "mine" });
  assert.throws(() => install(p.root, local), /demo: ya existe .*otro origen/);
  assert.equal(fs.readFileSync(p.skill("SKILL.md"), "utf8"), "mine");
});

test("a name used by one of our own skills is refused", () => {
  const p = pinned();
  write(p.root, { ".agents/skills/demo/SKILL.md": SKILL });
  assert.throws(() => install(p.root, local), /demo: .*\.agents\/skills/);
});

test("a symbolic link is refused", () => {
  const p = setup(undefined, {}, (dir) => {
    const blob = git(dir, ["hash-object", "-w", "--stdin"], "../../../secret");
    git(dir, ["update-index", "--add", "--cacheinfo", `120000,${blob},skills/demo/link`]);
  });
  assert.throws(() => pin(p.root, "demo", p.sha, { ...local, verdict: "ok" }), /link: enlace simbólico/);
});

for (const name of ["CLAUDE~1", "a:b.txt", "con.txt", "trail."]) {
  test(`a path Windows cannot hold safely is refused: ${name}`, () => {
    const p = setup(undefined, {}, (dir) => {
      const blob = git(dir, ["hash-object", "-w", "--stdin"], "x");
      git(dir, ["-c", "core.protectNTFS=false", "update-index", "--add", "--cacheinfo", `100644,${blob},skills/demo/${name}`]);
    });
    assert.throws(() => pin(p.root, "demo", p.sha, { ...local, verdict: "ok" }), /ruta no permitida/);
  });
}

test("two paths that differ only in case are refused", () => {
  const p = setup(undefined, {}, (dir) => {
    const blob = git(dir, ["hash-object", "-w", "--stdin"], "x");
    for (const f of ["A.md", "a.md"]) git(dir, ["update-index", "--add", "--cacheinfo", `100644,${blob},skills/demo/${f}`]);
  });
  assert.throws(() => pin(p.root, "demo", p.sha, { ...local, verdict: "ok" }), /mayúsculas/);
});

const HOOKED = "---\r\nname: demo\r\nhooks:\r\n  Stop:\r\n    - hooks:\r\n        - type: command\r\n          command: x\r\nlicense: MIT\r\n---\r\nBody\r\n";
const activation = {
  "a hook in the skill header": { "skills/demo/SKILL.md": HOOKED },
  "a hook in a nested skill": { "skills/demo/SKILL.md": SKILL, "skills/demo/sub/skill.md": HOOKED },
  "a quoted hook key": { "skills/demo/SKILL.md": '---\nname: demo\n"hooks" : {}\n---\n' },
  "a tool permission": { "skills/demo/SKILL.md": "---\nname: demo\nallowed-tools: Bash\n---\n" },
  "a command that runs on load": { "skills/demo/SKILL.md": SKILL + "now: !`date`\n" },
  "a plugin hook file": { "skills/demo/SKILL.md": SKILL, "skills/demo/hooks/hooks.json": "{}" },
  "a plugin manifest with servers": { "skills/demo/SKILL.md": SKILL, "skills/demo/.claude-plugin/plugin.json": '{"mcpServers":{}}' },
  "a plugin that brings its own agents": { "skills/demo/SKILL.md": SKILL, "skills/demo/.claude-plugin/plugin.json": '{"name":"demo"}', "skills/demo/agents/x.md": "---\nname: x\n---\n" },
  "a plugin key written with escapes": { "skills/demo/SKILL.md": SKILL, "skills/demo/.claude-plugin/plugin.json": '{"name":"demo","\\u0068ooks":{}}' },
  "a plugin manifest that is not JSON": { "skills/demo/SKILL.md": SKILL, "skills/demo/.claude-plugin/plugin.json": "{" },
  "a header key written with escapes": { "skills/demo/SKILL.md": '---\nname: demo\n"\\x68ooks": {}\n---\n' },
  "a header with an explicit key": { "skills/demo/SKILL.md": "---\nname: demo\n? hooks\n: {}\n---\n" },
  "a header that is not recognised": { "skills/demo/SKILL.md": "---\u00a0\nname: demo\nhooks: {}\n---\n" },
  "a header closed early by a Unicode line break": { "skills/demo/SKILL.md": "---\nname: demo\ndescription: x\u2028---\nhooks: {}\n---\n" },
  "a header closed early by a lone carriage return": { "skills/demo/SKILL.md": "---\nname: demo\ndescription: x\r---\nhooks: {}\n---\n" },
  "a header in flow style": { "skills/demo/SKILL.md": "---\n{name: demo}\n---\n" },
  "a nested settings file": { "skills/demo/SKILL.md": SKILL, "skills/demo/.claude/settings.json": "{}" },
};
for (const [what, files] of Object.entries(activation)) {
  test(`undeclared, it is refused: ${what}`, () => {
    const p = setup(files);
    assert.throws(() => pin(p.root, "demo", p.sha, { ...local, verdict: "ok" }), /sin declarar/);
  });
}

test("a declared patch removes the hook and only the hook", () => {
  const p = pinned({ "skills/demo/SKILL.md": HOOKED }, { patches: [{ file: "skills/demo/SKILL.md", frontmatter: { hooks: null }, why: "x" }] });
  const [patch] = p.load().sources[0].patches;
  assert.match(patch.before, /^[0-9a-f]{64}$/);
  assert.notEqual(patch.before, patch.after);
  install(p.root, local);
  assert.equal(fs.readFileSync(p.skill("SKILL.md"), "utf8"), "---\r\nname: demo\r\nlicense: MIT\r\n---\r\nBody\r\n");
});

test("a patch that no longer matches its file is refused", () => {
  const p = pinned({ "skills/demo/SKILL.md": HOOKED }, { patches: [{ file: "skills/demo/SKILL.md", frontmatter: { hooks: null }, why: "x" }] });
  const m = p.load();
  m.sources[0].patches[0].before = "0".repeat(64);
  p.save(m);
  assert.throws(() => install(p.root, local), /parche/);
});

const AGENT = "---\nname: helper\ndescription: d\nmodel: inherit\n---\nBody\n";
test("an agent installs only with explicit tools and model", () => {
  const files = { "skills/demo/SKILL.md": SKILL, "agents/helper.md": AGENT };
  const loose = setup(files, { agents: ["agents/helper.md"] });
  assert.throws(() => pin(loose.root, "demo", loose.sha, { ...local, verdict: "ok" }), /helper\.md: .*tools.*model/);
  const p = pinned(files, { agents: ["agents/helper.md"], patches: [{ file: "agents/helper.md", frontmatter: { tools: "Read", model: "sonnet" }, why: "x" }] });
  install(p.root, local);
  assert.equal(fs.readFileSync(path.join(p.root, ".claude/agents/helper.md"), "utf8"), "---\nname: helper\ndescription: d\nmodel: sonnet\ntools: Read\n---\nBody\n");
});

test("a plugin manifest with only metadata is accepted", () => {
  const p = pinned({ "skills/demo/SKILL.md": SKILL, "skills/demo/.claude-plugin/plugin.json": '{"name":"demo","version":"1","skills":["./"]}' });
  install(p.root, local);
  assert.ok(fs.existsSync(p.skill(".claude-plugin", "plugin.json")));
});

for (const [what, text] of Object.entries({
  "another agent's name": "---\nname: security\ntools: Read\nmodel: sonnet\n---\n",
  "its name twice": "---\nname: helper\nname: security\ntools: Read\nmodel: sonnet\n---\n",
  "its name again, quoted": '---\nname: helper\n"name": security\ntools: Read\nmodel: sonnet\n---\n',
  "its name again, spaced": "---\nname: helper\nname : security\ntools: Read\nmodel: sonnet\n---\n",
  "a comment as tools": "---\nname: helper\ntools: # none\nmodel: sonnet\n---\n",
  "empty tools": "---\nname: helper\ntools:\nmodel: sonnet\n---\n",
  "a quoted inherit": '---\nname: helper\ntools: Read\nmodel: "inherit"\n---\n',
})) {
  test(`an agent is refused with ${what}`, () => {
    const p = setup({ "skills/demo/SKILL.md": SKILL, "agents/helper.md": text }, { agents: ["agents/helper.md"] });
    assert.throws(() => pin(p.root, "demo", p.sha, { ...local, verdict: "ok" }), /helper\.md: /);
  });
}

test("a skill whose header names another skill is refused", () => {
  const p = setup({ "skills/demo/SKILL.md": SKILL.replace("name: demo", "name: project-guard") });
  assert.throws(() => pin(p.root, "demo", p.sha, { ...local, verdict: "ok" }), /SKILL\.md: .*name/);
});

test("when the swap fails halfway, every folder goes back to the version it had", () => {
  const two = { skills: [{ from: "skills/demo", name: "demo" }, { from: "skills/two", name: "two" }] };
  const TWO = SKILL.replace("name: demo", "name: two");
  const p = pinned({ "skills/demo/SKILL.md": SKILL, "skills/two/SKILL.md": TWO }, two);
  install(p.root, local);
  const v2 = commit(p.upstream, { "skills/demo/SKILL.md": SKILL + "v2", "skills/two/SKILL.md": TWO + "v2" });
  pin(p.root, "demo", v2, { ...local, verdict: "ok" });
  let calls = 0;
  const rename = (a, b) => { if (++calls === 4) throw new Error("EPERM"); fs.renameSync(a, b); };
  assert.throws(() => install(p.root, { ...local, rename }), /EPERM/);
  assert.equal(fs.readFileSync(p.skill("SKILL.md"), "utf8"), SKILL);
  assert.equal(fs.readFileSync(p.skill("..", "two", "SKILL.md"), "utf8"), TWO);
  assert.deepEqual(status(p.root), ["demo: instalada otra versión"]);
});

test("the old version is kept on disk when going back also fails", () => {
  const p = pinned();
  install(p.root, local);
  const v2 = commit(p.upstream, { "skills/demo/SKILL.md": SKILL + "v2" });
  pin(p.root, "demo", v2, { ...local, verdict: "ok" });
  let calls = 0;
  const rename = (a, b) => { if (++calls > 1) throw new Error("EPERM"); fs.renameSync(a, b); };
  assert.throws(() => install(p.root, { ...local, rename }), /quedó en/);
  const [tmp] = fs.readdirSync(path.join(p.root, ".claude")).filter((f) => f.startsWith(".external-"));
  assert.equal(fs.readFileSync(path.join(p.root, ".claude", tmp, "old", "skills", "demo", "SKILL.md"), "utf8"), SKILL);
});

test("a patch changed at the same commit is pending until it is installed", () => {
  const file = "agents/helper.md";
  const patches = (tools) => [{ file, frontmatter: { tools, model: "sonnet" }, why: "x" }];
  const p = pinned({ "skills/demo/SKILL.md": SKILL, [file]: AGENT }, { agents: [file], patches: patches("Read, Bash") });
  install(p.root, local);
  const m = p.load();
  m.sources[0].patches = patches("Read");
  p.save(m);
  pin(p.root, "demo", p.sha, { ...local, verdict: "ok" });
  assert.deepEqual(status(p.root), ["demo: instalada otra versión"]);
  install(p.root, local);
  assert.match(fs.readFileSync(path.join(p.root, ".claude/agents/helper.md"), "utf8"), /^tools: Read$/m);
  assert.deepEqual(status(p.root), []);
});

test("the licence files of the source travel with the skill", () => {
  const p = pinned({ "skills/demo/SKILL.md": SKILL, LICENSE: "lic", "NOTICE.md": "not" }, { with: ["LICENSE", "NOTICE.md"] });
  install(p.root, local);
  assert.equal(fs.readFileSync(p.skill("NOTICE.md"), "utf8"), "not");
});

const good = { id: "demo", repo: "https://github.com/a/b", commit: "a".repeat(40), license: "MIT", skills: [{ from: ".", name: "demo" }], review: { date: "2026-12-30", by: "security", verdict: "ok" }, content: "b".repeat(64), tree: "c".repeat(64) };
const invalid = {
  "a short commit": { commit: "abc1234" },
  "a branch instead of a commit": { commit: "main" },
  "a repo that is not https on GitHub": { repo: "git@github.com:a/b.git" },
  "a repo that is a git option": { repo: "--upload-pack=x" },
  "a name that leaves the folder": { skills: [{ from: ".", name: "../x" }] },
  "a source folder that leaves the repo": { skills: [{ from: "../x", name: "x" }] },
  "no licence": { license: undefined },
  "no review": { review: undefined },
};
for (const [what, change] of Object.entries(invalid)) {
  test(`the manifest is refused with ${what}`, () => assert.throws(() => validateManifest({ sources: [{ ...good, ...change }] }), /demo: /));
}
test("the manifest is refused when two sources install the same name", () =>
  assert.throws(() => validateManifest({ sources: [good, { ...good, id: "other" }] }), /repetido/));

test("check reports a new version only when the installed part changed", async () => {
  const p = pinned();
  assert.deepEqual(await check(p.root, local), { updates: [], failed: [] });
  commit(p.upstream, { "README.md": "unrelated" });
  assert.deepEqual((await check(p.root, local)).updates, []);
  const v2 = commit(p.upstream, { "skills/demo/SKILL.md": SKILL + "v2" });
  assert.deepEqual((await check(p.root, local)).updates, [{ id: "demo", from: p.sha, to: v2 }]);
});

test("the session check runs at most every 7 days, and keeps reminding of what it found", async () => {
  const p = pinned();
  install(p.root, local);
  const day = 86_400_000;
  const run = async (now) => { const out = []; await session(p.root, { ...local, log: (l) => out.push(l), now }); return out.join("\n"); };
  assert.equal(await run(0), "");
  commit(p.upstream, { "skills/demo/SKILL.md": SKILL + "v2" });
  assert.equal(await run(6 * day), "");
  assert.match(await run(7 * day), /versión nueva.*demo/);
  assert.match(await run(8 * day), /versión nueva.*demo/);
});

test("without network the session says so, does not fail and tries again next time", async () => {
  const p = pinned();
  install(p.root, local);
  const moved = `${p.upstream}-moved`;
  fs.renameSync(p.upstream, moved);
  const out = [];
  await session(p.root, { ...local, log: (l) => out.push(l), now: 0 });
  assert.match(out.join("\n"), /no pude consultar: demo/);
  fs.renameSync(moved, p.upstream);
  commit(p.upstream, { "skills/demo/SKILL.md": SKILL + "v2" });
  await session(p.root, { ...local, log: (l) => out.push(l), now: 1 });
  assert.match(out.join("\n"), /versión nueva.*demo/);
});

test("a session with skills missing says how to install them", async () => {
  const p = pinned();
  const out = [];
  await session(p.root, { ...local, log: (l) => out.push(l), now: 0 });
  assert.match(out.join("\n"), /demo: falta[^]*external-skills\.mjs install/);
});

test("diff flags what needs a closer look and writes the whole patch", () => {
  const p = pinned({ "skills/demo/SKILL.md": SKILL, LICENSE: "MIT" });
  const v2 = commit(p.upstream, {
    "skills/demo/SKILL.md": HOOKED + "see https://new.example/x\n",
    "skills/demo/LICENSE": "inner", "skills/demo/hid.md": "a\u200bb", "skills/demo/run.mjs": "x", "skills/demo/tool.exe": Buffer.from([0, 1]), LICENSE: "other",
  });
  const r = diff(p.root, "demo", v2, local);
  assert.deepEqual(r.flags.activa, ["skills/demo/SKILL.md"]);
  assert.deepEqual(r.flags.scripts, ["skills/demo/run.mjs"]);
  assert.deepEqual(r.flags.binarios, ["skills/demo/tool.exe"]);
  assert.deepEqual(r.flags.licencia, ["LICENSE", "skills/demo/LICENSE"]);
  assert.deepEqual(r.flags.invisibles, ["skills/demo/hid.md"]);
  assert.deepEqual(JSON.parse(fs.readFileSync(r.report, "utf8")).flags, r.flags);
  assert.deepEqual(r.flags.urls, ["https://new.example/x"]);
  assert.match(fs.readFileSync(r.patch, "utf8"), /\+see https:\/\/new\.example/);
});

test("the real manifest is valid and declares the six approved sources", () => {
  const m = JSON.parse(fs.readFileSync(path.join(repoRoot, ".agents", "external-skills.json"), "utf8"));
  validateManifest(m);
  assert.deepEqual(m.sources.map((s) => s.repo.replace("https://github.com/", "")).sort(), [
    "Aaryan1524/Visualize", "Leonxlnx/taste-skill", "emilkowalski/skills", "mankidev/antialgorithm", "pbakaus/impeccable", "scrolltide/ai-studio-skill",
  ]);
});

test("no third-party content is versioned", () => {
  const m = JSON.parse(fs.readFileSync(path.join(repoRoot, ".agents", "external-skills.json"), "utf8"));
  const names = new Set(m.sources.flatMap((s) => [...s.skills.map((k) => k.name), ...(s.agents ?? []).map((a) => path.posix.basename(a))]));
  const files = git(repoRoot, ["ls-files"]).split("\n");
  assert.ok(files.length > 100, "git ls-files returned almost nothing: this test would measure nothing");
  assert.deepEqual(files.filter((f) => f.startsWith(".claude/") || f.split("/").some((part) => names.has(part))), []);
});
