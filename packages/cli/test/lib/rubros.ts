// The three invented trades of US-25 (FR-011, AC-10; plan decision 7), shared by the integration test and the e2e: the
// client folders are test/fixtures/rubros/clientes/<slug> and the agent's fixed proposals are
// test/fixtures/rubros/propuestas/<slug>/{profile,content,compose}.json. Here is what Harvi answers, as the commands she
// would run. The CLI refuses a client folder inside the SpecMate repo, so the folders are copied to a temp dir first.
import { cp, mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { specmate } from './client-fixture.ts';

const fixtures = fileURLToPath(new URL('../fixtures/rubros', import.meta.url));

export interface Rubro {
  slug: string;
  category: string;
  action: string;
  tagline: string;
  /** Sections Harvi adds to the ones the category suggests, and the order she wants. */
  sections: string[][];
  domain: string[];
  /** What composition.json must hold at the end. */
  composition: string[];
}

export const RUBROS: readonly Rubro[] = [
  {
    slug: 'restaurante-demo',
    category: 'restaurante',
    action: 'book',
    tagline: 'Cocina a leña para cenar sin apuro',
    sections: [],
    domain: ['workers'],
    composition: [
      'hero/Centrada',
      'about/Clasica',
      'gallery/Mosaico',
      'prices/Carta',
      'testimonials/Destacado',
      'hours/Clasica',
      'location/Clasica',
      'contact/Clasica',
    ],
  },
  {
    slug: 'taller-demo',
    category: 'taller-mecanico',
    action: 'quote',
    tagline: 'Tu auto reparado con presupuesto por escrito',
    // The FAQ stays confirmed and without data: compose leaves it out as missing, never invented (FR-003).
    sections: [
      ['confirm', 'team'],
      ['order', 'hero,services,prices,about,team,testimonials,faq,hours,location,contact'],
    ],
    domain: ['own', 'https://boxesdelsur.example', '--dns', 'client'],
    composition: [
      'hero/Banda',
      'services/Tarjetas',
      'prices/Clasica',
      'about/Columnas',
      'team/Directorio',
      'testimonials/Clasica',
      'hours/Clasica',
      'location/Lateral',
      'contact/Banda',
    ],
  },
  {
    slug: 'ferreteria-demo',
    category: 'ferreteria',
    action: 'visit',
    tagline: 'Te vendemos el tornillo que te falta, no la caja',
    sections: [
      ['confirm', 'gallery'],
      ['order', 'hero,hours,location,services,gallery,prices,about,contact'],
    ],
    domain: ['own', 'https://eltornillofeliz.example', '--dns', 'harvi'],
    composition: [
      'hero/Clasica',
      'hours/Franja',
      'location/Panel',
      'services/Lateral',
      'gallery/Cinta',
      'prices/Tarjetas',
      'about/Clasica',
      'contact/Clasica',
    ],
  },
];

export const proposal = (slug: string, name: string) =>
  readFile(path.join(fixtures, 'propuestas', slug, `${name}.json`), 'utf8');

export interface Workspace {
  sites: string;
  clientsRoot: string;
  /** Runs one command and returns what it printed; throws with its output when it does not exit 0. */
  run: (args: string[], input?: string) => string;
  cleanup: () => Promise<void>;
}

export async function makeWorkspace(): Promise<Workspace> {
  const work = await mkdtemp(path.join(tmpdir(), 'specmate-rubros-'));
  const clientsRoot = path.join(work, 'clientes');
  const sites = path.join(work, 'sitios');
  await cp(path.join(fixtures, 'clientes'), clientsRoot, { recursive: true });
  await mkdir(sites);
  return {
    sites,
    clientsRoot,
    run(args, input) {
      const res = specmate(args, sites, input, { SPECMATE_WORKERS_SUBDOMAIN: 'harvi-demo' });
      if (res.status !== 0) throw new Error(`specmate ${args.join(' ')} -> exit ${res.status}\n${res.out}${res.err}`);
      return res.out;
    },
    cleanup: () => rm(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }),
  };
}

/** From an empty folder to the written brief and composition.json: every step of US-17 to US-19 and US-25, in order. */
export async function relevar({ run, clientsRoot }: Workspace, rubro: Rubro): Promise<void> {
  const { slug } = rubro;
  const clients = ['--clients', clientsRoot];
  run(['new', slug]);
  run(['inventory', slug, ...clients]);
  run(['tokens', slug, ...clients, '--confirm']);
  run(['profile', slug, 'propose', ...clients], await proposal(slug, 'profile'));
  for (const field of [
    'business.category',
    'business.differentiator',
    'business.audience',
    'goal.action',
    'tone.choice',
  ])
    run(['profile', slug, 'confirm', field]);
  run(['sections', slug, 'pick']);
  for (const change of rubro.sections) run(['sections', slug, ...change]);
  run(['logo', slug, 'file', '1', '--alt', 'Logo del negocio', ...clients]);
  run(['data', slug, 'set', 'tagline', rubro.tagline]);
  run(['data', slug, 'set', 'imageAlt', 'Foto de ejemplo de la plantilla: una vidriera']);
  run(['data', slug, 'confirm', 'all']);
  run(['domain', slug, ...rubro.domain]);
  run(['content', slug, 'propose', ...clients], await proposal(slug, 'content'));
  run(['content', slug, 'confirm', 'all', ...clients]);
  run(['compose', slug, 'propose'], await proposal(slug, 'compose'));
  run(['compose', slug, 'confirm', 'all']);
  run(['brief', slug]);
}
