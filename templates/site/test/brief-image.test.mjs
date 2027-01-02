// Rules (US-25 T015, AC-10; principle XI): the photo of the hero is a photo of the client, `brief.image`: a file directly
// in src/assets/photos/ with its alt, its source and who confirmed it. Like any optional datum, unconfirmed it is not
// published; no photo of the template ever stands in for it, so without one the site has no hero photo, no og:image and no
// image in the JSON-LD. It is published as AVIF and WebP at 480, 800, 1200 and 1600 px, never enlarged, and as one JPEG for the
// link previews, each at most 250 KB (ADR-0030). `exampleNotice` stays a text of the template, outside XI (US-22 D2): it
// is the notice that the business is invented, written by Harvi, not by the client, so it takes no provenance.
import assert from 'node:assert/strict';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import sharp from 'sharp';
import { parseRelevamiento } from '../src/lib/site.ts';
import { buildSite, readExample, root } from './lib/build.mjs';
import { removeCopy, templateCopy } from './lib/template-copy.mjs';

const parse = (input) => parseRelevamiento(input, { root });

function withImage(change) {
  const d = readExample('address');
  change(d.brief.image);
  return d;
}

const failsWith = (input, message) => assert.throws(() => parse(input), message);

describe('the photo of the hero is a confirmed photo of the client (T015)', () => {
  it('confirmed, the site gets its file and alt and none of its provenance', () => {
    const d = readExample('address');
    assert.deepEqual(parse(d).image, { file: d.brief.image.file, alt: d.brief.image.alt });
  });

  it('it is optional: without it, or without who confirmed it, the site has none', () => {
    const d = readExample('address');
    delete d.brief.image;
    assert.equal(parse(d).image, undefined);
    assert.equal(parse(withImage((image) => delete image.confirmedBy)).image, undefined);
  });

  it('without file, alt or source the build fails naming the path', () => {
    for (const key of ['file', 'alt', 'source'])
      failsWith(
        withImage((image) => delete image[key]),
        new RegExp(`"brief\\.image\\.${key}"`),
      );
  });

  it('a file that is not a photo in src/assets/photos/ fails, confirmed or not', () => {
    for (const file of [
      'src/assets/vidriera.jpg',
      'src/assets/photos/../brand/logo-ejemplo-claro.png',
      '/vidriera.jpg',
    ])
      failsWith(
        withImage((image) => {
          image.file = file;
          delete image.confirmedBy;
        }),
        /"brief\.image\.file"/,
      );
  });

  it('an unknown key still fails', () => {
    failsWith(
      withImage((image) => (image.src = 'vidriera.jpg')),
      /"brief\.image\.src" is not a known field/,
    );
  });
});

describe('the built page shows that photo, or none (T015)', { concurrency: false }, () => {
  let copy;
  let example;
  const COLOR = { r: 10, g: 120, b: 200 };
  before(async () => {
    copy = await templateCopy();
    // The photo of the template, by what it is published as when a brief does name it.
    example = (await sharp(await readFile(path.join(copy, 'src', 'assets', 'photos', 'vidriera.jpg'))).stats())
      .channels[0].mean;
    await mkdir(path.join(copy, 'src', 'assets', 'photos'), { recursive: true });
    await writeFile(
      path.join(copy, 'src', 'assets', 'photos', 'cover-0a1b2c3d.png'),
      await sharp({ create: { width: 900, height: 600, channels: 3, background: COLOR } })
        .png()
        .toBuffer(),
    );
  });
  after(async () => {
    if (copy) await removeCopy(copy);
  });

  async function build(name, change, composition) {
    const d = readExample('address');
    change(d.brief);
    const data = path.join(copy, `${name}.relevamiento.json`);
    await writeFile(data, JSON.stringify(d));
    const out = path.join(copy, `out-${name}`);
    const built = buildSite({ data, out, site: copy, composition });
    assert.equal(built.status, 0, built.output);
    const files = await readdir(path.join(out, 'photos')).catch(() => []);
    return { html: await readFile(path.join(out, 'index.html'), 'utf8'), files, out };
  }

  for (const variant of ['Clasica', 'Centrada', 'Banda']) {
    it(`hero/${variant}: the photo of the brief, one srcset per format, never enlarged`, async () => {
      const { html, files, out } = await build(
        `con-${variant}`,
        (brief) => (brief.image.file = 'src/assets/photos/cover-0a1b2c3d.png'),
        [`hero/${variant}`],
      );
      const [picture] = html.match(/<picture[\s\S]*?<\/picture>/) ?? [''];
      assert.match(picture, /type="image\/avif" srcset="[^"]+ 480w, [^"]+ 800w, [^"]+ 900w"/);
      assert.match(picture, /type="image\/webp" srcset="[^"]+ 480w, [^"]+ 800w, [^"]+ 900w"/);
      assert.match(picture, /width="900" height="600"/);
      const share = html.match(/property="og:image" content="https:\/\/[^/]+\/photos\/([^"]+\.jpg)"/)?.[1];
      assert.ok(share, 'og:image is a JPEG of the photo');
      assert.match(html, new RegExp(`"image":"[^"]+/photos/${share.replaceAll('.', '\\.')}"`));
      assert.equal(files.length, 7, `3 widths in 2 formats and one JPEG: ${files}`);
      for (const file of files) {
        const { channels } = await sharp(await readFile(path.join(out, 'photos', file))).stats();
        assert.ok(Math.abs(channels[0].mean - COLOR.r) < 12, `${file} is the photo of the brief`);
        assert.ok(Math.abs(channels[0].mean - example) > 50, `${file} is not the one of the template`);
      }
    });

    it(`hero/${variant}: without a photo, no picture, no og:image and no image in the JSON-LD`, async () => {
      const { html, files } = await build(`sin-${variant}`, (brief) => delete brief.image, [`hero/${variant}`]);
      assert.match(html, /<h1\b/);
      assert.doesNotMatch(html.match(/<main[\s\S]*<\/main>/)[0], /<picture|<img/);
      assert.doesNotMatch(html, /og:image|"image":/);
      assert.deepEqual(files, []);
    });
  }
});

describe('exampleNotice is a text of the template, outside principle XI (D2)', () => {
  it('a plain string with no provenance is published as is', () => {
    const d = readExample('address');
    d.brief.exampleNotice = 'Sitio de ejemplo: el negocio es inventado.';
    assert.equal(parse(d).exampleNotice, 'Sitio de ejemplo: el negocio es inventado.');
  });

  it('it is optional: without it the site has no notice', () => {
    const d = readExample('address');
    delete d.brief.exampleNotice;
    assert.equal(parse(d).exampleNotice, undefined);
  });
});
