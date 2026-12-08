// Rules (US-22 FR-004, AC-3, AC-4; plan decision 5): a team photo (team[].photo) and a gallery photo (gallery[]) are
// PNG, JPEG or WebP files directly in src/assets/photos/, inside the repo, with the guarantees of the logo: a path that
// leaves the folder, an absolute path, a symlink that resolves outside it or another format fails naming the field,
// confirmed or not. Only confirmed photos are published, processed with sharp to AVIF and WebP (a team photo at most
// 480 px wide, a gallery photo at most 1600 px, never enlarged) as /photos/photo.<hash>.<ext>: neither the original,
// nor its metadata (EXIF, GPS), nor the client's file name reaches dist/. A file used twice is published once per size.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import sharp from 'sharp';
import { GALLERY_WIDTH, photoVariant, TEAM_WIDTH } from '../src/lib/photos.ts';
import { parseRelevamiento } from '../src/lib/site.ts';
import people from './fixtures/sites/people.mjs';
import { buildSite } from './lib/build.mjs';
import { listFiles } from './lib/scan.mjs';
import { removeCopy, templateCopy } from './lib/template-copy.mjs';

const CONFIRMED = 'fixture: cliente inventado, por WhatsApp, 2026-01-01';
const SOURCED = { source: 'fixture: fotos del cliente', confirmedBy: CONFIRMED };
const ARTIST = 'Fotografa Inventada';
const GPS_MARK = 'GPS-INVENTADO';

/** A JPEG of `width` x `height` with invented EXIF and GPS data, so a test can prove they are stripped. */
const jpeg = (width, height, color = '#7a3e0c') =>
  sharp({ create: { width, height, channels: 3, background: color } })
    .withExif({
      IFD0: { Artist: ARTIST, Copyright: ARTIST },
      IFD3: { GPSLatitudeRef: 'S', GPSMapDatum: GPS_MARK },
    })
    .jpeg()
    .toBuffer();
const png = (width, height) =>
  sharp({ create: { width, height, channels: 4, background: '#2a6f4e' } })
    .png()
    .toBuffer();

/** A scratch repo with the given files under src/assets/photos/; `run(dir, repo)`; removed after. */
async function withRepo(files, run) {
  const dir = await mkdtemp(path.join(tmpdir(), 'site-photos-'));
  try {
    const repo = path.join(dir, 'repo');
    await mkdir(path.join(repo, 'src', 'assets', 'photos'), { recursive: true });
    for (const [name, bytes] of Object.entries(files))
      await writeFile(path.join(repo, 'src', 'assets', 'photos', name), bytes);
    await run(dir, repo);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** The people fixture with a team photo and a gallery. */
function withPhotos({ photo = 'src/assets/photos/lucia.jpg', gallery = [] } = {}, alt = 'Lucía en el taller') {
  const d = structuredClone(people);
  d.brief.team[0].photo = { file: photo, alt };
  d.brief.gallery = gallery;
  return d;
}
const item = (file, extra = {}) => ({ file, alt: 'Mesa de roble terminada', ...SOURCED, ...extra });

function throwsAt(input, repo, at, pattern) {
  assert.throws(
    () => parseRelevamiento(input, { root: repo }),
    (error) => {
      assert.ok(error instanceof Error);
      assert.ok(error.message.startsWith(`relevamiento: "${at}" `), error.message);
      if (pattern) assert.match(error.message, pattern);
      return true;
    },
  );
}

describe('a photo is a PNG, JPEG or WebP directly in src/assets/photos/ (FR-004)', () => {
  let files;
  before(async () => {
    files = { 'lucia.jpg': await jpeg(40, 40), 'mesa.png': await png(40, 40), 'mesa.webp': await png(40, 40) };
  });

  it('the confirmed photos reach the site: team photo and gallery, with alt and caption', () =>
    withRepo(files, (_dir, repo) => {
      const site = parseRelevamiento(
        withPhotos({
          gallery: [
            item('src/assets/photos/mesa.png', { caption: 'Mesa a medida, 2025' }),
            item('src/assets/photos/mesa.webp', { confirmedBy: undefined }),
          ],
        }),
        { root: repo },
      );
      assert.deepEqual(site.team[0].photo, { file: 'src/assets/photos/lucia.jpg', alt: 'Lucía en el taller' });
      assert.deepEqual(site.gallery, [
        { file: 'src/assets/photos/mesa.png', alt: 'Mesa de roble terminada', caption: 'Mesa a medida, 2025' },
      ]);
    }));

  it('without a gallery the site gets an empty one', () =>
    withRepo(files, (_dir, repo) => {
      const d = withPhotos();
      delete d.brief.gallery;
      assert.deepEqual(parseRelevamiento(d, { root: repo }).gallery, []);
    }));

  const bad = [
    ['a path that leaves the repo', '../x.jpg', /no "\.\.", "\." or empty segments/],
    ['a path that leaves the folder midway', 'src/assets/photos/../../../x.jpg', /no "\.\."/],
    ['an absolute path', 'C:/fotos/lucia.jpg', /relative to the repo/],
    ['a root-relative path', '/src/assets/photos/lucia.jpg', /relative to the repo/],
    ['a backslash', 'src\\assets\\photos\\lucia.jpg', /forward slashes/],
    ['a file that does not exist', 'src/assets/photos/no-existe.jpg', /does not exist/],
    ['an image outside src/assets/photos/', 'src/assets/vidriera.jpg', /directly in src\/assets\/photos\//],
    ['a logo used as a photo', 'src/assets/brand/logo-claro.svg', /directly in src\/assets\/photos\//],
    ['a subfolder of photos/', 'src/assets/photos/sub/lucia.jpg', /directly in src\/assets\/photos\//],
    ...['foto.svg', 'foto.gif', 'foto.avif', 'foto.heic'].map((file) => [
      `an unsupported format (${file})`,
      `src/assets/photos/${file}`,
      /png, jpg, jpeg or webp/,
    ]),
  ];
  for (const [label, file, pattern] of bad) {
    it(`${label} fails naming the field, confirmed or not`, () =>
      withRepo(files, (_dir, repo) => {
        throwsAt(withPhotos({ photo: file }), repo, 'brief.team[0].photo.file', pattern);
        const unconfirmed = withPhotos({ gallery: [item(file, { confirmedBy: undefined })] });
        throwsAt(unconfirmed, repo, 'brief.gallery[0].file', pattern);
      }));
  }

  it('a gallery item without source, alt or file, or with an unknown key, fails naming it', () =>
    withRepo(files, (_dir, repo) => {
      const at = (change) => {
        const g = item('src/assets/photos/mesa.png');
        change(g);
        return withPhotos({ gallery: [g] });
      };
      throwsAt(
        at((g) => delete g.source),
        repo,
        'brief.gallery[0].source',
      );
      throwsAt(
        at((g) => delete g.alt),
        repo,
        'brief.gallery[0].alt',
      );
      throwsAt(
        at((g) => delete g.file),
        repo,
        'brief.gallery[0].file',
      );
      throwsAt(
        at((g) => (g.titulo = 'x')),
        repo,
        'brief.gallery[0].titulo',
        /not a known field/,
      );
    }));

  it('the alt of a photo and a caption take 160 characters and fail at 161 (FR-007)', () =>
    withRepo(files, (_dir, repo) => {
      const text = (n) => 'a'.repeat(n);
      const gallery = (extra) => withPhotos({ gallery: [item('src/assets/photos/mesa.png', extra)] });
      const team = (alt) => withPhotos({ photo: 'src/assets/photos/lucia.jpg' }, alt);
      for (const [build, at] of [
        [(n) => gallery({ alt: text(n) }), 'brief.gallery[0].alt'],
        [(n) => gallery({ caption: text(n) }), 'brief.gallery[0].caption'],
        [(n) => team(text(n)), 'brief.team[0].photo.alt'],
      ]) {
        assert.doesNotThrow(() => parseRelevamiento(build(160), { root: repo }));
        throwsAt(build(161), repo, at, /has 161 characters \(max 160\)/);
      }
    }));

  it('a team photo without alt, or with an unknown key, fails naming it', () =>
    withRepo(files, (_dir, repo) => {
      const d = withPhotos();
      delete d.brief.team[0].photo.alt;
      throwsAt(d, repo, 'brief.team[0].photo.alt');
      const e = withPhotos();
      e.brief.team[0].photo.src = 'x';
      throwsAt(e, repo, 'brief.team[0].photo.src', /not a known field/);
    }));

  // Junctions need no privileges on Windows, so these cases always run.
  it('a src/assets/photos/ that links to a folder outside the repo fails naming the field', () =>
    withRepo({}, async (dir, repo) => {
      const outside = path.join(dir, 'outside');
      await mkdir(outside);
      await writeFile(path.join(outside, 'lucia.jpg'), files['lucia.jpg']);
      await rm(path.join(repo, 'src', 'assets', 'photos'), { recursive: true });
      await symlink(outside, path.join(repo, 'src', 'assets', 'photos'), 'junction');
      throwsAt(withPhotos(), repo, 'brief.team[0].photo.file', /must not leave the repo/);
    }));

  it('a src/assets/photos/ that links to another folder of the repo fails naming the field', () =>
    withRepo({}, async (_dir, repo) => {
      const other = path.join(repo, 'src', 'other');
      await mkdir(other);
      await writeFile(path.join(other, 'lucia.jpg'), files['lucia.jpg']);
      await rm(path.join(repo, 'src', 'assets', 'photos'), { recursive: true });
      await symlink(other, path.join(repo, 'src', 'assets', 'photos'), 'junction');
      throwsAt(withPhotos(), repo, 'brief.team[0].photo.file', /must not leave src\/assets\/photos\//);
    }));

  it('a photo symlink that resolves outside src/assets/photos/ fails naming the field', (t) =>
    withRepo({}, async (_dir, repo) => {
      await writeFile(path.join(repo, 'src', 'assets', 'otra.jpg'), files['lucia.jpg']);
      try {
        await symlink(
          path.join(repo, 'src', 'assets', 'otra.jpg'),
          path.join(repo, 'src', 'assets', 'photos', 'lucia.jpg'),
        );
      } catch (error) {
        if (error.code === 'EPERM') return t.skip('creating file symlinks needs Developer Mode or admin on Windows');
        throw error;
      }
      throwsAt(withPhotos(), repo, 'brief.team[0].photo.file', /must not leave src\/assets\/photos\//);
    }));
});

describe('a published photo is processed, sized and stripped (AC-4)', () => {
  /** The published variant of `bytes` as `name` in a scratch repo. */
  async function publish(name, bytes, kind) {
    let variant;
    await withRepo({ [name]: bytes }, async (_dir, repo) => {
      variant = await photoVariant(`src/assets/photos/${name}`, kind, repo);
    });
    return variant;
  }

  it(`a gallery photo is at most ${GALLERY_WIDTH} px wide and a team photo ${TEAM_WIDTH} px, in AVIF and WebP`, async () => {
    const big = await jpeg(3000, 2000);
    const gallery = await publish('mesa.jpg', big, 'gallery');
    assert.deepEqual([gallery.width, gallery.height], [GALLERY_WIDTH, Math.round((GALLERY_WIDTH * 2000) / 3000)]);
    const team = await publish('lucia.jpg', big, 'team');
    assert.equal(team.width, TEAM_WIDTH);
    for (const variant of [gallery, team]) {
      assert.deepEqual(
        variant.files.map((f) => f.type),
        ['image/avif', 'image/webp'],
      );
      for (const file of variant.files) {
        assert.match(file.name, /^photo\.[0-9a-f]{8}\.(avif|webp)$/);
        assert.equal(file.url, `/photos/${file.name}`);
      }
    }
  });

  it('a small photo is not enlarged', async () => {
    const small = await publish('chica.png', await png(200, 100), 'gallery');
    assert.deepEqual([small.width, small.height], [200, 100]);
  });

  it('no EXIF nor GPS data reaches the published files', async () => {
    const source = await jpeg(600, 400);
    assert.ok((await sharp(source).metadata()).exif, 'the source carries EXIF');
    const variant = await publish('lucia.jpg', source, 'team');
    for (const file of variant.files) {
      const meta = await sharp(Buffer.from(file.bytes)).metadata();
      assert.equal(meta.exif, undefined, `${file.name} has EXIF`);
      const raw = Buffer.from(file.bytes).toString('latin1');
      assert.ok(!raw.includes(ARTIST) && !raw.includes(GPS_MARK), `${file.name} carries the metadata`);
    }
  });
});

describe('dist/ holds only the processed confirmed photos (AC-3, AC-4)', () => {
  let copy;
  let out;
  let names;
  let unconfirmedNames;
  before(async () => {
    copy = await templateCopy();
    const photos = path.join(copy, 'src', 'assets', 'photos');
    await mkdir(photos, { recursive: true });
    await writeFile(path.join(photos, 'lucia-ferreyra-dni.jpg'), await jpeg(1200, 1200));
    await writeFile(path.join(photos, 'mesa-roble.jpg'), await jpeg(2400, 1600, '#553311'));
    await writeFile(path.join(photos, 'privada.png'), await png(800, 600));
    const data = withPhotos({
      photo: 'src/assets/photos/lucia-ferreyra-dni.jpg',
      gallery: [
        item('src/assets/photos/mesa-roble.jpg'),
        item('src/assets/photos/mesa-roble.jpg', { alt: 'La misma mesa, otra vez' }),
        item('src/assets/photos/lucia-ferreyra-dni.jpg', { alt: 'Lucía, en la galería' }),
        item('src/assets/photos/privada.png', { confirmedBy: undefined }),
      ],
    });
    const file = path.join(copy, 'people-photos.relevamiento.json');
    await writeFile(file, JSON.stringify(data));
    out = path.join(copy, 'out-photos');
    const built = buildSite({ data: file, out, site: copy });
    assert.equal(built.status, 0, built.output);
    names = (await listFiles(out)).map((f) => path.relative(out, f).split(path.sep).join('/'));
    unconfirmedNames = (await photoVariant('src/assets/photos/privada.png', 'gallery', copy)).files.map((f) => f.name);
  });
  after(() => copy && removeCopy(copy));

  it('each confirmed photo is published once per size, as AVIF and WebP, under /photos/', () => {
    const photos = names.filter((n) => n.startsWith('photos/'));
    // lucia: team (480) and gallery (1200, not enlarged); mesa: gallery once, though listed twice. Two formats each.
    assert.equal(photos.length, 6, photos.join(', '));
    for (const name of photos) assert.match(name, /^photos\/photo\.[0-9a-f]{8}\.(avif|webp)$/);
  });

  it('the unconfirmed photo is not published', () => {
    for (const name of unconfirmedNames) assert.ok(!names.includes(`photos/${name}`), name);
  });

  it('no original file and no client file name reach dist/', () => {
    for (const name of names) assert.doesNotMatch(name, /lucia|ferreyra|dni|mesa|roble|privada/i, name);
    for (const name of names.filter((n) => n.startsWith('photos/'))) assert.doesNotMatch(name, /\.(jpe?g|png)$/i, name);
  });

  it('no file of dist/ carries the EXIF or GPS data', async () => {
    for (const name of names) {
      const raw = (await readFile(path.join(out, ...name.split('/')))).toString('latin1');
      assert.ok(!raw.includes(ARTIST) && !raw.includes(GPS_MARK), name);
    }
  });
});
