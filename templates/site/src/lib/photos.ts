// The photos a site publishes (US-22 FR-004, AC-3, AC-4; plan decision 5): only the files of the confirmed hero photo,
// team members and gallery items, already validated by parseRelevamiento (PNG, JPEG or WebP directly under src/assets/photos/,
// inside the repo). Like the logo (src/lib/logo.ts), they are read from disk, not through astro:assets, so nothing
// else of src/assets/ reaches dist/. Each is converted with sharp to AVIF and WebP, at most TEAM_WIDTH, GALLERY_WIDTH or,
// for the hero, each of COVER_WIDTHS and COVER_WIDEST wide and never enlarged; sharp drops the metadata (EXIF, GPS) unless asked to keep it. The published name is
// "photo.<hash>.<ext>", so the client's file name never reaches dist/, and the same file at the same size is
// published once. A format that weighs more than MAX_PHOTO_BYTES is encoded again at lower qualities (US-24 S6).
// The team and gallery variants of US-24 show them with photoImage, each writing its own <picture> so its scoped styles
// reach the image.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import sharp, { type Sharp } from 'sharp';
import type { PublishedFile } from './logo.ts';
import type { Photo, Site } from './site.ts';

/** Widest a team photo is published: a portrait half the content wide (US-27 T015), for high-density screens. */
export const TEAM_WIDTH = 1040;
/** Widest a gallery photo is published: a full-width image of the page container, for high-density screens. */
export const GALLERY_WIDTH = 1600;
/** The widths the hero photo is published at (US-25 T015): it is what the visitor waits for, so a phone gets a small one. */
export const COVER_WIDTHS = [480, 800, 1200] as const;
/** One more for a cover that fills a large screen; a photo too detailed for it under the cap goes without it. */
export const COVER_WIDEST = 1600;
/** Width of the JPEG shown when the link of the site is shared. */
export const SHARE_WIDTH = 1200;

/**
 * Largest photo accepted, in megapixels (security review of US-22): a 108 MP phone photo fits; a bigger file, or one
 * that declares a huge size to exhaust memory, fails from its header, before it is decoded.
 */
export const MAX_PHOTO_MEGAPIXELS = 120;

/** Heaviest published photo file, per format (ADR-0030: every image <= 250 KB, as test/dist-assets measures it). */
export const MAX_PHOTO_BYTES = 250 * 1000;

/**
 * The qualities each format is tried at, in order (US-24 S6): the first is the usual one; a detailed photo that
 * weighs more than MAX_PHOTO_BYTES steps down until it fits, and fails naming its file if it never does.
 */
const QUALITIES = { avif: [60, 50, 40], webp: [80, 70, 60, 50], jpeg: [80, 70, 60, 50] } as const;
const FORMAT_NAMES = { avif: 'AVIF', webp: 'WebP', jpeg: 'JPEG' } as const;

export type PhotoKind = 'team' | 'gallery';

export interface PhotoVariant {
  /** Best format first; the last one is the `<img>` fallback. */
  files: PublishedFile[];
  width: number;
  height: number;
}

const WIDTH: Record<PhotoKind, number> = { team: TEAM_WIDTH, gallery: GALLERY_WIDTH };
const cache = new Map<string, Promise<PhotoVariant>>();
const shareCache = new Map<string, Promise<PublishedFile>>();

function published(bytes: Uint8Array, ext: string, type: string): PublishedFile {
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 8);
  const name = `photo.${hash}.${ext}`;
  return { name, url: `/photos/${name}`, type, bytes: new Uint8Array(bytes) };
}

/** The photo at most `width` wide, upright, ready to encode; fails naming its file when it has too many pixels. */
async function resize(rel: string, maxWidth: number, root: string): Promise<Sharp> {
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
  return sharp(source, { limitInputPixels: MAX_PHOTO_MEGAPIXELS * 1_000_000 })
    .rotate()
    .resize({ width: maxWidth, withoutEnlargement: true });
}

async function build(rel: string, maxWidth: number, root: string): Promise<PhotoVariant> {
  const resized = await resize(rel, maxWidth, root);
  const avif = await fitting(rel, 'avif', (quality) => resized.clone().avif({ quality }).toBuffer());
  const webp = await fitting(rel, 'webp', (quality) => resized.clone().webp({ quality }).toBuffer());
  const { width: outWidth = 0, height: outHeight = 0 } = await sharp(webp).metadata();
  return {
    files: [published(avif, 'avif', 'image/avif'), published(webp, 'webp', 'image/webp')],
    width: outWidth,
    height: outHeight,
  };
}

/** A photo that no quality brings under MAX_PHOTO_BYTES. */
class TooHeavyError extends Error {}

/** The first encoding of `format`, from its qualities in order, that weighs at most MAX_PHOTO_BYTES (US-24 S6). */
async function fitting(rel: string, format: keyof typeof QUALITIES, encode: (quality: number) => Promise<Buffer>) {
  const qualities = QUALITIES[format];
  for (const quality of qualities) {
    const bytes = await encode(quality);
    if (bytes.length <= MAX_PHOTO_BYTES) return bytes;
  }
  throw new TooHeavyError(
    `relevamiento: "${rel}" weighs more than ${MAX_PHOTO_BYTES / 1000} KB as ${FORMAT_NAMES[format]} even at quality ${qualities.at(-1)}: use a smaller or less detailed photo`,
  );
}

/** The published variant of a validated photo file at the size of its kind. */
export function photoVariant(rel: string, kind: PhotoKind, root: string): Promise<PhotoVariant> {
  return variantAt(rel, WIDTH[kind], root);
}

function variantAt(rel: string, maxWidth: number, root: string): Promise<PhotoVariant> {
  const key = `${maxWidth}:${path.resolve(root, rel)}`;
  let entry = cache.get(key);
  if (!entry) {
    entry = build(rel, maxWidth, root);
    cache.set(key, entry);
  }
  return entry;
}

/** What a variant needs to show a confirmed photo in a <picture>: never the client's file path. */
export interface PhotoImage {
  /** One <source> per format, best first. */
  sources: { type: string; srcset: string }[];
  /** The fallback of the <img>: the last format. */
  src: string;
  alt: string;
  width: number;
  height: number;
}

/** The <picture> data of a confirmed photo at the size of its kind (US-24 S2). */
export async function photoImage(photo: Photo, kind: PhotoKind, root: string): Promise<PhotoImage> {
  const variant = await photoVariant(photo.file, kind, root);
  const fallback = variant.files.at(-1);
  if (!fallback) throw new Error(`relevamiento: "${photo.file}" has no published file`);
  return {
    sources: variant.files.map((file) => ({ type: file.type, srcset: file.url })),
    src: fallback.url,
    alt: photo.alt,
    width: variant.width,
    height: variant.height,
  };
}

/** The hero photo at each of its widths, narrowest first. */
async function coverVariants(rel: string, root: string): Promise<PhotoVariant[]> {
  const variants = await Promise.all(COVER_WIDTHS.map((width) => variantAt(rel, width, root)));
  try {
    variants.push(await variantAt(rel, COVER_WIDEST, root));
  } catch (error) {
    if (!(error instanceof TooHeavyError)) throw error;
  }
  return variants;
}

/** The <picture> data of the hero photo: every width the file reaches, in each srcset. */
export async function coverImage(photo: Photo, root: string): Promise<PhotoImage> {
  const variants = await coverVariants(photo.file, root);
  // A file narrower than a width is not enlarged, so the wider ones repeat it: each width once.
  const byWidth = [...new Map(variants.map((variant) => [variant.width, variant])).values()];
  const widest = byWidth.at(-1) as PhotoVariant;
  return {
    sources: widest.files.map(({ type }, i) => ({
      type,
      srcset: byWidth.map((variant) => `${variant.files[i]?.url} ${variant.width}w`).join(', '),
    })),
    src: widest.files.at(-1)?.url as string,
    alt: photo.alt,
    width: widest.width,
    height: widest.height,
  };
}

/** The hero photo as the JPEG of og:image, the format every network reads; a transparent PNG gets a white ground. */
export function shareImage(rel: string, root: string): Promise<PublishedFile> {
  const key = path.resolve(root, rel);
  let entry = shareCache.get(key);
  if (!entry) {
    entry = resize(rel, SHARE_WIDTH, root)
      .then((resized) => resized.flatten({ background: '#ffffff' }))
      .then((resized) => fitting(rel, 'jpeg', (quality) => resized.clone().jpeg({ quality }).toBuffer()))
      .then((bytes) => published(bytes, 'jpg', 'image/jpeg'));
    shareCache.set(key, entry);
  }
  return entry;
}

/** Every file to publish for the confirmed photos of the site, each name once. */
export async function photoFiles(
  site: Pick<Site, 'team' | 'gallery' | 'image'>,
  root: string,
): Promise<PublishedFile[]> {
  const wanted: Array<[string, PhotoKind]> = [
    ...site.team.flatMap((member): Array<[string, PhotoKind]> => (member.photo ? [[member.photo.file, 'team']] : [])),
    ...site.gallery.map((item): [string, PhotoKind] => [item.file, 'gallery']),
  ];
  const { image } = site;
  const variants = [
    ...(await Promise.all(wanted.map(([file, kind]) => photoVariant(file, kind, root)))),
    ...(image ? await coverVariants(image.file, root) : []),
  ];
  const byName = new Map<string, PublishedFile>();
  const share = image ? [await shareImage(image.file, root)] : [];
  for (const file of [...variants.flatMap((variant) => variant.files), ...share]) byName.set(file.name, file);
  return [...byName.values()];
}
