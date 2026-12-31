// "Cómo llegar" (ADR-0035; US-27, first round of the pilot): the map apps a phone can open, all to the confirmed address
// or, when they are confirmed, to its coordinates. Plain links of each app, with no key and no script.
import { addressText, directionsUrl, type Site } from './site.ts';

export interface DirectionsApp {
  name: 'Google Maps' | 'Waze' | 'Apple Maps';
  href: string;
}

export function directionsApps(site: Pick<Site, 'address' | 'mapsUrl' | 'geo'>): DirectionsApp[] {
  const google = directionsUrl(site);
  if (!site.address || google === undefined) return [];
  const text = addressText(site.address);
  const point = site.geo && `${site.geo.latitude},${site.geo.longitude}`;
  const link = (base: string, params: Record<string, string>): string => {
    const url = new URL(base);
    for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
    return url.href;
  };
  return [
    { name: 'Google Maps', href: google },
    // https://developers.google.com/waze/deeplinks
    {
      name: 'Waze',
      href: link('https://waze.com/ul', { ...(point ? { ll: point } : { q: text }), navigate: 'yes' }),
    },
    { name: 'Apple Maps', href: link('https://maps.apple.com/', { q: text, ...(point ? { ll: point } : {}) }) },
  ];
}
