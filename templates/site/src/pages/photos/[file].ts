// Publishes the files of the confirmed photos, and only those (src/lib/photos.ts): no photo, no file.
import type { APIRoute, GetStaticPaths } from 'astro';
import { site } from '../../data/site.ts';
import type { PublishedFile } from '../../lib/logo.ts';
import { photoFiles } from '../../lib/photos.ts';

export const getStaticPaths = (async () =>
  (await photoFiles(site, __SITE_ROOT__)).map((file) => ({
    params: { file: file.name },
    props: { file },
  }))) satisfies GetStaticPaths;

export const GET: APIRoute = ({ props }) => new Response((props as { file: PublishedFile }).file.bytes);
