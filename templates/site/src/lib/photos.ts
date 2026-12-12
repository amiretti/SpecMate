// The photos a site publishes (US-22 FR-004, AC-3, AC-4; plan decision 5): only the files of confirmed team members
// and gallery items, already validated by parseRelevamiento (PNG, JPEG or WebP directly under src/assets/photos/,
// inside the repo). Like the logo (src/lib/logo.ts), they are read from disk, not through astro:assets, so nothing
// else of src/assets/ reaches dist/. Each is converted with sharp to AVIF and WebP, at most TEAM_WIDTH or GALLERY_WIDTH
// wide and never enlarged; sharp drops the metadata (EXIF, GPS) unless asked to keep it. The published name is
// "photo.<hash>.<ext>", so the client's file name never reaches dist/, and the same file at the same size is
// published once. No section shows them until US-24.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import type { PublishedFile } from './logo.ts';
import type { Site } from './site.ts';

/** Widest a team photo is published: a card at most 240 px wide, twice for high-density screens. */
export const TEAM_WIDTH = 480;
/** Widest a gallery photo is published: a full-width image of the page container, for high-density screens. */
export const GALLERY_WIDTH = 1600;

/**
 * Largest photo accepted, in megapixels (security review of US-22): a 108 MP phone photo fits; a bigger file, or one
 * that declares a huge size to exhaust memory, fails from its header, before it is decoded.
 */
export const MAX_PHOTO_MEGAPIXELS = 120;

export type PhotoKind = 'team' | 'gallery';

export interface PhotoVariant {
  /** Best format first; the last one is the `<img>` fallback. */
  files: PublishedFile[];
  width: number;
  height: number;
}

const WIDTH: Record<PhotoKind, number> = { team: TEAM_WIDTH, gallery: GALLERY_WIDTH };
const cache = new Map<string, Promise<PhotoVariant>>();

function published(bytes: Uint8Array, ext: string, type: string): PublishedFile {
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 8);
  const name = `photo.${hash}.${ext}`;
  return { name, url: `/photos/${name}`, type, bytes: new Uint8Array(bytes) };
}

async function build(rel: string, kind: PhotoKind, root: string): Promise<PhotoVariant> {
  const source = readFileSync(path.resolve(root, ...rel.split('/')));
  // The size comes from the header, without decoding (so with no pixel limit of its own); limitInputPixels below
  // guards the decoder too.
  const { width = 0, height = 0 } = await sharp(source, { limitInputPixels: false }).metadata();
  // Compared in pixels, the same limit sharp applies below (#116): a rounded megapixel count let a photo barely over it
  // through to sharp, whose error names no file. The count shown rounds up, so it never reads as the maximum.
  if (width * height > MAX_PHOTO_MEGAPIXELS * 1_000_000) {
    const megapixels = Math.ceil((width * height) / 10_000) / 100;
    throw new Error(`relevamiento: "${rel}" has ${megapixels} megapixels (max ${MAX_PHOTO_MEGAPIXELS}): resize it`);
  }
  // rotate() applies the EXIF orientation before the metadata is dropped, so a phone photo is not published sideways.
  const resized = sharp(source, { limitInputPixels: MAX_PHOTO_MEGAPIXELS * 1_000_000 })
    .rotate()
    .resize({ width: WIDTH[kind], withoutEnlargement: true });
  const avif = await resized.clone().avif({ quality: 60 }).toBuffer();
  const { data: webp, info } = await resized.clone().webp({ quality: 80 }).toBuffer({ resolveWithObject: true });
  return {
    files: [published(avif, 'avif', 'image/avif'), published(webp, 'webp', 'image/webp')],
    width: info.width,
    height: info.height,
  };
}

/** The published variant of a validated photo file at the size of its kind. */
export function photoVariant(rel: string, kind: PhotoKind, root: string): Promise<PhotoVariant> {
  const key = `${kind}:${path.resolve(root, rel)}`;
  let entry = cache.get(key);
  if (!entry) {
    entry = build(rel, kind, root);
    cache.set(key, entry);
  }
  return entry;
}

/** Every file to publish for the confirmed photos of the site, each name once. */
export async function photoFiles(site: Pick<Site, 'team' | 'gallery'>, root: string): Promise<PublishedFile[]> {
  const wanted: Array<[string, PhotoKind]> = [
    ...site.team.flatMap((member): Array<[string, PhotoKind]> => (member.photo ? [[member.photo.file, 'team']] : [])),
    ...site.gallery.map((item): [string, PhotoKind] => [item.file, 'gallery']),
  ];
  const variants = await Promise.all(wanted.map(([file, kind]) => photoVariant(file, kind, root)));
  const byName = new Map<string, PublishedFile>();
  for (const file of variants.flatMap((variant) => variant.files)) byName.set(file.name, file);
  return [...byName.values()];
}
