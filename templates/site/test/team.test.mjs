// Rules (US-27 T015; Harvi, 2026-12-31: "que luzca super moderno y vanguardista"): Equipo Escena holds the section still
// while the scroll changes the person: their photo wipes over the one before and takes color, and the name rolls. It is
// for 2 to 6 people with a photo each; with any other team, with reduced motion or without support, everybody is there at
// once, still and whole. Equipo Letras (T016) is the same scene for a team that is missing a photo, with the initial of each
// person as the portrait over a color of the brand of their own. No text ever depends on opacity, and nobody is out of the page for a screen reader.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { chromium } from 'playwright';
import section from './fixtures/sites/section.mjs';
import workshop from './fixtures/sites/workshop.mjs';
import { buildSite, root, writeFixturePhotos } from './lib/build.mjs';
import { serve } from './lib/serve.mjs';
import { removeCopy, templateCopy } from './lib/template-copy.mjs';

const photo = section.brief.team.find((member) => member.photo).photo;
const person = (name, withPhoto = true, bio = 'Atiende el taller.') => ({
  name,
  role: 'Mecánica',
  bio,
  ...(withPhoto ? { photo } : {}),
  source: 'equipo.txt',
  confirmedBy: 'Harvi',
});
const VARIANTS = {
  Escena: {
    still: [
      ['mixed', 'someone has no photo'],
      ['one', 'one person alone'],
      ['seven', 'more than six'],
    ],
  },
  Letras: {
    still: [
      ['one', 'one person alone'],
      ['seven', 'more than six'],
    ],
  },
};
const BIO = 'Repara motores y cajas de autos, y atiende a quien llega. '.repeat(8);
const long = (n) => `${BIO.slice(0, n - 1).trim()}.`;
const TEAMS = {
  two: [person('Carla Ríos'), person('Maximiliano Echeverría Goicoechea')],
  three: ['Ana Paz', 'Bruno Sol', 'Elsa'].map((name) => person(name)),
  mixed: [person('Carla Ríos'), person('Diego Luna', false)],
  // A line, two or three, and more than a scene can hold: the longest a bio may be (TEXT_LIMITS).
  words: [90, 160].map((n, i) => person(['Ana Paz', 'Bruno Sol'][i], true, long(n))),
  essay: [person('Ana Paz'), person('Bruno Sol', true, long(400))],
  one: [person('Carla Ríos')],
  seven: ['Ana', 'Beto', 'Caro', 'Dani', 'Elsa', 'Fede', 'Gabi'].map((name) => person(name)),
};

for (const [variant, { still }] of Object.entries(VARIANTS))
  describe(`Equipo ${variant} (Chromium)`, { concurrency: false }, () => {
    let copy;
    let browser;
    const servers = {};
    before(async () => {
      copy = await templateCopy();
      await writeFixturePhotos('section', copy);
      const tokens = await readFile(path.join(root, 'test', 'fixtures', 'tokens', 'workshop.json'), 'utf8');
      await writeFile(path.join(copy, 'src', 'data', 'tokens.json'), tokens);
      for (const [name, team] of Object.entries(TEAMS)) {
        const file = structuredClone(workshop);
        file.brief.team = team;
        const data = path.join(copy, `${name}.relevamiento.json`);
        await writeFile(data, JSON.stringify(file));
        const out = path.join(copy, `out-${name}`);
        const built = buildSite({
          data,
          out,
          site: copy,
          composition: ['hero/Banda', `team/${variant}`, 'contact/Clasica'],
        });
        assert.equal(built.status, 0, built.output);
        servers[name] = await serve(out);
      }
      browser = await chromium.launch();
    });
    after(async () => {
      await browser?.close();
      for (const server of Object.values(servers)) await server.close();
      if (copy) await removeCopy(copy);
    });

    async function open(name, { width = 1280, height = 800, reducedMotion = 'no-preference' } = {}, use) {
      const context = await browser.newContext({ viewport: { width, height }, reducedMotion });
      try {
        const page = await context.newPage();
        await page.goto(`${servers[name].url}/`, { waitUntil: 'load' });
        await page.evaluate(async () => {
          document.documentElement.style.scrollBehavior = 'auto';
          await document.fonts.ready;
        });
        return await use(page);
      } finally {
        await context.close();
      }
    }
    /** Scrolls to a part (0 to 1) of what the section holds the page, and says who is on the stage. */
    const at = async (page, part) => {
      await page.evaluate((p) => {
        const box = document.querySelector('#equipo').getBoundingClientRect();
        scrollTo(0, scrollY + box.top + p * (box.height - innerHeight));
      }, part);
      await page.waitForTimeout(120);
      return page.evaluate(() => {
        const stage = document.querySelector('#equipo .stage').getBoundingClientRect();
        const names = [...document.querySelectorAll('#equipo h3')].filter((h3) =>
          [...h3.querySelectorAll('.roll')].every((word) => {
            const [a, b] = [word.getBoundingClientRect(), word.parentElement.getBoundingClientRect()];
            return Math.abs(a.top - b.top) < b.height * 0.25;
          }),
        );
        return {
          stage: Math.round(stage.top),
          header: Math.round(document.querySelector('header').getBoundingClientRect().bottom),
          // Any part of a role inside its cut is on the screen.
          roles: [...document.querySelectorAll('#equipo .who')].filter((who) => {
            const text = document.createRange();
            text.selectNodeContents(who.querySelector('.roll'));
            const [a, b] = [text.getBoundingClientRect(), who.getBoundingClientRect()];
            return a.bottom > b.top + 1 && a.top < b.bottom - 1;
          }).length,
          names: names.map((n) => n.textContent.replace(/\s+/g, ' ').trim()),
          wide: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        };
      });
    };

    for (const width of [1280, 360])
      it(`at ${width} px the stage holds under the header while the scroll changes the person, one at a time`, () =>
        open('three', { width }, async (page) => {
          const parts = [await at(page, 0.06), await at(page, 0.5), await at(page, 0.99)];
          assert.deepEqual(
            parts.map((p) => p.names),
            [['Ana Paz'], ['Bruno Sol'], ['Elsa']],
          );
          for (const p of parts) {
            assert.equal(p.roles, 1, 'the role of that person and of nobody else');
            assert.ok(Math.abs(p.stage - p.header) <= 1, JSON.stringify(p));
            assert.ok(p.wide <= 0, 'nothing goes sideways');
          }
        }));

    it('a very long name fits whole on a phone and on a wide screen', async () => {
      for (const width of [320, 1280])
        await open('two', { width }, async (page) => {
          await at(page, 0.99);
          const rights = await page.$$eval('#equipo li:last-child .roll', (all) =>
            all.map((node) => {
              const range = document.createRange();
              range.selectNodeContents(node);
              return range.getBoundingClientRect().right;
            }),
          );
          for (const right of rights) assert.ok(right <= width, `${right} of ${width}`);
        });
    });

    it('what is said of each person is whole on the screen when it is their turn, on any screen', async () => {
      for (const [width, height] of [
        [320, 740],
        [360, 640],
        [1280, 650],
      ])
        await open('words', { width, height }, async (page) => {
          for (const [i, part] of [0.1, 0.97].entries()) {
            await at(page, part);
            const { cut, name } = await page.evaluate((k) => {
              const li = document.querySelectorAll('#equipo li')[k];
              const boxOf = (node) => {
                const range = document.createRange();
                range.selectNodeContents(node);
                return range.getBoundingClientRect();
              };
              const [text, box] = [boxOf(li.querySelector('.who p')), li.querySelector('.who').getBoundingClientRect()];
              return {
                cut: Math.round(Math.max(text.bottom - box.bottom, text.bottom - innerHeight, box.top - text.top)),
                name: Math.round(boxOf(li.querySelector('h3 .line:last-child .roll')).bottom - text.top),
              };
            }, i);
            assert.ok(cut <= 1, `${width}x${height}, person ${i}: ${cut} px cut`);
            assert.ok(name <= 24, `${width}x${height}, person ${i}: the name over the words, ${name} px`);
          }
        });
    });

    for (const [name, options, why] of [
      ['essay', {}, 'a long bio'],
      ['three', { width: 740, height: 360 }, 'a low screen'],
    ])
      it(`${why}: everybody at once, still, and nothing is cut`, () =>
        open(name, options, async (page) => {
          const seen = await everybody(page);
          assert.deepEqual([seen.positions, seen.hidden, seen.moving], [seen.people, 0, 0]);
        }));

    const everybody = (page) =>
      page.evaluate(() => {
        const items = [...document.querySelectorAll('#equipo li')].map((li) => li.getBoundingClientRect());
        return {
          positions: new Set(items.map((b) => `${Math.round(b.left)},${Math.round(b.top)}`)).size,
          people: items.length,
          height: document.querySelector('#equipo').getBoundingClientRect().height,
          hidden: [...document.querySelectorAll('#equipo :is(h3, p, strong)')].filter(
            (n) => !n.checkVisibility({ opacityProperty: true, visibilityProperty: true }),
          ).length,
          moving: [...document.querySelectorAll('#equipo *')].filter(
            (n) => getComputedStyle(n).animationName !== 'none',
          ).length,
        };
      });

    for (const [name, why] of still)
      it(`${why}: everybody at once, still`, () =>
        open(name, {}, async (page) => {
          const seen = await everybody(page);
          assert.equal(seen.positions, seen.people);
          assert.deepEqual([seen.hidden, seen.moving], [0, 0]);
        }));

    if (variant === 'Letras')
      it('someone has no photo: the scene is of letters for everybody, each on a color that is not the one before', () =>
        open('mixed', {}, async (page) => {
          assert.deepEqual((await at(page, 0.05)).names, ['Carla Ríos']);
          const seen = await page.$$eval('#equipo li', (all) =>
            all.map((li) => ({
              letter: li.querySelector('[data-initial]').dataset.initial,
              spoken: li.querySelector('[data-initial]').getAttribute('aria-hidden'),
              photo: li.querySelectorAll('img').length,
              ground: getComputedStyle(li).backgroundColor,
            })),
          );
          assert.deepEqual(
            seen.map((p) => [p.letter, p.spoken, p.photo]),
            [
              ['C', 'true', 0],
              ['D', 'true', 0],
            ],
          );
          assert.notEqual(seen[0].ground, seen[1].ground);
        }));

    it('with reduced motion everybody is there at once, still, with no empty scroll', () =>
      open('three', { reducedMotion: 'reduce' }, async (page) => {
        const seen = await everybody(page);
        assert.equal(seen.positions, 3);
        assert.deepEqual([seen.hidden, seen.moving], [0, 0]);
        assert.ok(seen.height < 1400, `${seen.height}`);
      }));

    it('no text animates its opacity, and the whole team is in order for a screen reader', () =>
      open('three', {}, async (page) => {
        const css = await page.$$eval('#equipo :is(h3, h3 *, p, p *)', (all) =>
          all.flatMap((n) => n.getAnimations().flatMap((a) => a.effect.getKeyframes().filter((k) => 'opacity' in k))),
        );
        assert.deepEqual(css, []);
        const tree = await page.locator('#equipo').ariaSnapshot();
        const order = ['Ana Paz', 'Bruno Sol', 'Elsa'].map((n) => tree.indexOf(n));
        assert.ok(
          order.every((p, i) => p > (order[i - 1] ?? -1)),
          tree,
        );
      }));
  });
