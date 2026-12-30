// The Open Graph image, shared by the head of every page and the JSON-LD `image`: the confirmed photo of the hero as a
// JPEG (src/lib/photos.ts, ADR-0030 "Imágenes": <= 250 KB). Without a confirmed photo there is none (US-25 T015).
import { shareImage } from '../lib/photos.ts';
import { site } from './site.ts';

export const ogImage = site.image && {
  src: (await shareImage(site.image.file, __SITE_ROOT__)).url,
  alt: site.image.alt,
};
