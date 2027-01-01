// Rules (US-22 FR-004, AC-3, AC-4; plan decision 5): a team photo (team[].photo) and a gallery photo (gallery[]) are
// PNG, JPEG or WebP files directly in src/assets/photos/, inside the repo, with the guarantees of the logo: a path that
// leaves the folder, an absolute path, a symlink that resolves outside it or another format fails naming the field,
// confirmed or not. Only confirmed photos are published, processed with sharp to AVIF and WebP (a team photo at most
// 1040 px wide, a gallery photo at most 1600 px, never enlarged) as /photos/photo.<hash>.<ext>: neither the original,
// nor its metadata (EXIF, GPS, XMP, ICC), nor the client's file name reaches dist/. A file used twice is published
// once per size, and a photo over MAX_PHOTO_MEGAPIXELS fails before it is decoded.
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { crc32, deflateSync } from 'node:zlib';
import sharp from 'sharp';
import {
  coverImage,
  GALLERY_WIDTH,
  MAX_PHOTO_BYTES,
  MAX_PHOTO_MEGAPIXELS,
  photoFiles,
  photoVariant,
  TEAM_WIDTH,
} from '../src/lib/photos.ts';
import { parseRelevamiento } from '../src/lib/site.ts';
import people from './fixtures/sites/people.mjs';
import { buildSite } from './lib/build.mjs';
import { listFiles } from './lib/scan.mjs';
import { removeCopy, templateCopy } from './lib/template-copy.mjs';

const CONFIRMED = 'fixture: cliente inventado, por WhatsApp, 2026-01-01';
const SOURCED = { source: 'fixture: fotos del cliente', confirmedBy: CONFIRMED };
const ARTIST = 'Fotografa Inventada';
const GPS_MARK = 'GPS-INVENTADO';
const XMP_MARK = 'XMP-INVENTADO';
const XMP = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description xmlns:dc="http://purl.org/dc/elements/1.1/" dc:creator="${XMP_MARK}"/></rdf:RDF></x:xmpmeta>`;
/** Every invented metadata mark the source photos carry: none may reach a published file. */
const MARKS = [ARTIST, GPS_MARK, XMP_MARK];

/** A JPEG of `width` x `height` with invented EXIF, GPS and XMP data, so a test can prove they are stripped. */
const jpeg = (width, height, color = '#7a3e0c') =>
  sharp({ create: { width, height, channels: 3, background: color } })
    .withExif({
      IFD0: { Artist: ARTIST, Copyright: ARTIST },
      IFD3: { GPSLatitudeRef: 'S', GPSMapDatum: GPS_MARK },
    })
    .withXmp(XMP)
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
  delete d.brief.image; // only the photos under test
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

  /** A PNG that declares `width` x `height` px in its header and holds one byte of pixel data. */
  function headerOnlyPng(width, height) {
    const chunk = (type, data) => {
      const head = Buffer.alloc(4);
      head.writeUInt32BE(data.length);
      const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
      const crc = Buffer.alloc(4);
      crc.writeUInt32BE(crc32(body));
      return Buffer.concat([head, body, crc]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr.set([8, 2, 0, 0, 0], 8);
    return Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      chunk('IHDR', ihdr),
      chunk('IDAT', deflateSync(Buffer.alloc(1))),
      chunk('IEND', Buffer.alloc(0)),
    ]);
  }

  // Security review of US-22 (Low 4): a huge or decompression-bomb photo must not take GBs of RAM in the build. The
  // check reads only the header: this PNG declares 20000 x 20000 px.
  it(`a photo over ${MAX_PHOTO_MEGAPIXELS} megapixels fails naming the file, before it is decoded`, async () => {
    await assert.rejects(
      publish('enorme.png', headerOnlyPng(20_000, 20_000), 'gallery'),
      new RegExp(
        `^Error: relevamiento: "src/assets/photos/enorme\\.png" has 400 megapixels \\(max ${MAX_PHOTO_MEGAPIXELS}\\)`,
      ),
    );
  });

  /** A JPEG of deterministic noise, softened by `sigma` (0: pure noise, which no encoder can shrink). */
  async function noisy(width, height, sigma) {
    let seed = 7;
    const pixels = Buffer.alloc(width * height * 3);
    for (let i = 0; i < pixels.length; i += 1) {
      seed = (seed * 1_103_515_245 + 12_345) & 0x7fffffff;
      pixels[i] = (seed >> 16) & 255;
    }
    const image = sharp(pixels, { raw: { width, height, channels: 3 } });
    return (sigma > 0 ? image.blur(sigma) : image).jpeg({ quality: 95 }).toBuffer();
  }

  // US-24 S2, S6 (ADR-0030: every image <= 250 KB): a detailed photo that weighs more at the first quality is encoded
  // again at lower qualities, step by step, until each format fits.
  it(`a detailed gallery photo is compressed further until each format weighs at most ${MAX_PHOTO_BYTES} bytes (S6)`, async () => {
    const source = await noisy(1600, 1067, 1.2);
    const first = await sharp(source).webp({ quality: 80 }).toBuffer();
    assert.ok(
      first.length > MAX_PHOTO_BYTES,
      `the case needs a photo over the cap at the first quality (${first.length})`,
    );
    const variant = await publish('detalle.jpg', source, 'gallery');
    for (const file of variant.files)
      assert.ok(file.bytes.length <= MAX_PHOTO_BYTES, `${file.name}: ${file.bytes.length}`);
  });

  it('a photo over the cap even at the lowest quality fails naming the file (S6)', async () => {
    await assert.rejects(
      publish('ruido.jpg', await noisy(1600, 1067, 0), 'gallery'),
      new RegExp(
        `^Error: relevamiento: "src/assets/photos/ruido\\.jpg" weighs more than ${MAX_PHOTO_BYTES / 1000} KB as (AVIF|WebP) even at quality \\d+`,
      ),
    );
  });

  // #116: sharp stops at exactly MAX_PHOTO_MEGAPIXELS * 1_000_000 px, so a photo barely over it must fail on our check,
  // naming the file, and not on sharp's error, which names no file. 10000 x 12001 px is 120.01 MP.
  it(`a photo barely over ${MAX_PHOTO_MEGAPIXELS} megapixels fails naming the file`, async () => {
    await assert.rejects(
      publish('justa.png', headerOnlyPng(10_000, 12_001), 'gallery'),
      new RegExp(
        `^Error: relevamiento: "src/assets/photos/justa\\.png" has 120\\.01 megapixels \\(max ${MAX_PHOTO_MEGAPIXELS}\\)`,
      ),
    );
  });

  it('a small photo is not enlarged', async () => {
    const small = await publish('chica.png', await png(200, 100), 'gallery');
    assert.deepEqual([small.width, small.height], [200, 100]);
  });

  it('no EXIF, GPS, XMP nor ICC data reaches the published files', async () => {
    const source = await jpeg(600, 400);
    const before = await sharp(source).metadata();
    assert.ok(before.exif && before.xmp, 'the source carries EXIF and XMP');
    const variant = await publish('lucia.jpg', source, 'team');
    for (const file of variant.files) {
      const meta = await sharp(Buffer.from(file.bytes)).metadata();
      for (const key of ['exif', 'xmp', 'icc', 'iptc']) assert.equal(meta[key], undefined, `${file.name} has ${key}`);
      const raw = Buffer.from(file.bytes).toString('latin1');
      for (const mark of MARKS) assert.ok(!raw.includes(mark), `${file.name} carries ${mark}`);
    }
  });

  // US-25 T015 (security review B2): the hero photo has the same guarantees, its link preview included.
  async function publishCover(bytes) {
    const file = 'src/assets/photos/cover-0a1b2c3d.jpg';
    let files;
    await withRepo({ 'cover-0a1b2c3d.jpg': bytes }, async (_dir, repo) => {
      files = await photoFiles({ team: [], gallery: [], image: { file, alt: 'El local' } }, repo);
    });
    return [...files.values()];
  }

  it('the hero photo: 4 widths in 2 formats and a JPEG, without the metadata of the client', async () => {
    const files = await publishCover(await jpeg(2400, 1600));
    assert.deepEqual(files.map((f) => f.type).sort(), [
      ...Array(4).fill('image/avif'),
      'image/jpeg',
      ...Array(4).fill('image/webp'),
    ]);
    for (const file of files) {
      assert.match(file.name, /^photo\.[0-9a-f]{8}\.(avif|webp|jpg)$/);
      const meta = await sharp(Buffer.from(file.bytes)).metadata();
      for (const key of ['exif', 'xmp', 'icc', 'iptc']) assert.equal(meta[key], undefined, `${file.name} has ${key}`);
      const raw = Buffer.from(file.bytes).toString('latin1');
      for (const mark of MARKS) assert.ok(!raw.includes(mark), `${file.name} carries ${mark}`);
    }
  });

  it('the hero photo: one too detailed for the widest size is published without it, in the page and in the files', async () => {
    const file = 'src/assets/photos/cover-0a1b2c3d.jpg';
    await withRepo({ 'cover-0a1b2c3d.jpg': await noisy(1600, 2400, 1.65) }, async (_dir, repo) => {
      const { width, sources } = await coverImage({ file, alt: 'El local' }, repo);
      assert.equal(width, 1200);
      const names = (await photoFiles({ team: [], gallery: [], image: { file, alt: 'El local' } }, repo)).map(
        (f) => f.url,
      );
      for (const { srcset } of sources)
        assert.deepEqual(
          srcset.split(', ').map((one) => [one.split(' ')[1], names.includes(one.split(' ')[0])]),
          [
            ['480w', true],
            ['800w', true],
            ['1200w', true],
          ],
        );
      assert.equal(names.length, 7);
    });
  });

  it(`the hero photo: each file weighs at most ${MAX_PHOTO_BYTES} bytes, and over ${MAX_PHOTO_MEGAPIXELS} megapixels fails naming it`, async () => {
    for (const file of await publishCover(await noisy(1600, 1067, 1.2)))
      assert.ok(file.bytes.length <= MAX_PHOTO_BYTES, `${file.name}: ${file.bytes.length}`);
    await assert.rejects(publishCover(headerOnlyPng(20_000, 20_000)), /cover-0a1b2c3d\.jpg" has 400 megapixels/);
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
    // lucia: team (1040) and gallery (1200, not enlarged); mesa: gallery once, though listed twice. Two formats each.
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

  it('no file of dist/ carries the metadata or the client file names in its content', async () => {
    assert.ok(names.length > 0, 'dist/ has files');
    for (const name of names) {
      const raw = (await readFile(path.join(out, ...name.split('/')))).toString('latin1');
      for (const mark of [...MARKS, 'lucia-ferreyra-dni', 'mesa-roble', 'privada', 'src/assets/photos'])
        assert.ok(!raw.includes(mark), `${mark} in ${name}`);
    }
  });
});
