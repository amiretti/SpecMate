// Use case of `specmate map` (US-27 T014, ADR-0043): ask once for the streets around the confirmed coordinates, draw the
// map and record it as found; Harvi looks at it and confirms it, or removes it. Whatever fails, the earlier map and its
// step stay as they were. The streets are the only thing asked outside, and the query has only a box of coordinates.
import { parseBusinessStep } from '../domain/business-data.ts';
import { SpecmateError } from '../domain/errors.ts';
import {
  checkUrl,
  confirmMap,
  drawMap,
  MAP_FILE,
  MAP_MAX_BYTES,
  type MapStep,
  parseMapStep,
  placeOf,
  streetsQuery,
} from '../domain/map.ts';
import { type InventoryDeps, resolveSite } from './inventory-client-folder.ts';
import type { SiteMap, StreetSource } from './ports.ts';

export interface MapDeps extends Pick<InventoryDeps, 'folder' | 'relevamiento' | 'specmateRoot'> {
  streetMap: StreetSource;
  siteMap: SiteMap;
  now: () => Date;
}

export interface MapRequest {
  siteDir: string;
  action: 'draw' | 'confirm' | 'remove';
}

export interface MapResult {
  action: MapRequest['action'];
  /** The streets the new map names. */
  names: string[];
  /** Where to check the point of a new map before confirming it. */
  check?: string;
  /** Path of the map. */
  map: string;
  /** relevamiento.json. */
  file: string;
}

/** Fails unless the map of the site is, byte by byte, the one steps.map recorded, and not behind a link. */
export async function checkMapFile(site: string, step: MapStep, deps: Pick<MapDeps, 'folder'>): Promise<void> {
  const read = await deps.folder.readFile(site, MAP_FILE, MAP_MAX_BYTES).catch(() => undefined);
  if (read?.sha256 !== step.sha256)
    throw new SpecmateError(
      `${MAP_FILE} is not the map recorded in steps.map (changed or missing): run specmate map again`,
    );
}

export async function siteMap(request: MapRequest, deps: MapDeps): Promise<MapResult> {
  const site = await resolveSite(request.siteDir, deps, 'map');
  const { relevamiento } = deps;
  const file = relevamiento.file(site);
  const result = (names: string[] = []): MapResult => ({
    action: request.action,
    names,
    map: deps.siteMap.file(site),
    file,
  });
  const saved = await relevamiento.readStep(site, 'map');
  const none = () => new SpecmateError(`there is no map in ${file}: run specmate map first`);
  const place = async () => placeOf(parseBusinessStep(await relevamiento.readStep(site, 'business')));

  switch (request.action) {
    case 'draw': {
      const geo = await place();
      const { svg, names } = drawMap(geo, await deps.streetMap.ask(streetsQuery(geo)));
      const staged = await deps.siteMap.stage(site, svg);
      const step: MapStep = {
        version: 1,
        state: 'found',
        file: MAP_FILE,
        sha256: staged.sha256,
        latitude: geo.latitude,
        longitude: geo.longitude,
        fetchedAt: deps.now().toISOString(),
      };
      // Stage, record, then put in place: a failure before the rename leaves the old map and the old step.
      try {
        await relevamiento.writeStep(site, 'map', step);
      } catch (error) {
        await staged.discard();
        throw error;
      }
      try {
        await staged.commit();
      } catch (error) {
        const problem = `the map could not be put in place (${(error as Error).message})`;
        await staged.discard().catch(() => undefined);
        try {
          await relevamiento.writeStep(site, 'map', saved);
        } catch {
          throw new SpecmateError(`${problem} and ${file} could not be restored: run specmate map again`);
        }
        throw new SpecmateError(`${problem}: nothing was changed; free the file and run specmate map again`);
      }
      return { ...result(names), check: checkUrl(geo) };
    }

    case 'confirm': {
      const step = parseMapStep(saved);
      if (!step) throw none();
      const by = `Harvi, specmate map confirm, ${deps.now().toISOString().slice(0, 10)}`;
      const confirmed = confirmMap(step, await place(), by);
      await checkMapFile(site, step, deps);
      await relevamiento.writeStep(site, 'map', confirmed);
      return result();
    }

    case 'remove': {
      const removed = await deps.siteMap.remove(site);
      if (!removed && saved === undefined) throw none();
      await relevamiento.writeStep(site, 'map', undefined);
      return result();
    }
  }
}
