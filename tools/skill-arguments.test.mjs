// Rule (US-25 T013): Claude Code numbers the arguments of a skill from 0 and leaves an index without its argument as
// written, so "$1" in a skill that takes one argument reaches the agent as "$1" and never as the client's slug. A skill
// of this repo takes one argument: `$0` (its first word) or `$ARGUMENTS` (the whole text).
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

const SKILLS = path.join(import.meta.dirname, "..", ".agents", "skills");
const wrongIndexes = (text) => text.match(/\$(?:[1-9]\d*\b|ARGUMENTS\[[1-9]\d*\])/g) ?? [];

test("no skill reads an argument that is never given", () => {
  const files = readdirSync(SKILLS, { recursive: true }).filter((file) => path.basename(file) === "SKILL.md");
  assert.ok(files.length > 0, "there are skills to check");
  for (const file of files) assert.deepEqual(wrongIndexes(readFileSync(path.join(SKILLS, file), "utf8")), [], file);
});

test("the check finds the wrong index and accepts the right ones", () => {
  assert.deepEqual(wrongIndexes("specmate brief $1 y $ARGUMENTS[2]"), ["$1", "$ARGUMENTS[2]"]);
  assert.deepEqual(wrongIndexes("specmate brief $0, $ARGUMENTS y $ARGUMENTS[0]"), []);
});
