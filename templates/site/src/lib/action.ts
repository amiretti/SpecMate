// The main button of a site (US-27 FR-003; data-model.md): what the visitor is asked to do, from the confirmed action.
// It links only to confirmed data: the first channel of the row the site has or, to visit, its address. When that is
// not the channel the action names, the text is that of the real channel, never a false one.
import { type ContactLink, contactLinks } from './contact.ts';
import { type Action, directionsUrl, type Site } from './site.ts';

type Channel = ContactLink['channel'];
const CHANNEL_LABELS: Record<Channel, string> = {
  phone: 'Llamar',
  whatsapp: 'Escribir por WhatsApp',
  email: 'Enviar un correo',
};
const WRITE_FIRST: readonly Channel[] = ['whatsapp', 'phone', 'email'];

/** Per action: its words (none: those of the channel), its channels in order, and what the WhatsApp message asks. */
const TABLE: Record<Exclude<Action, 'visit'>, { label?: string; channels: readonly Channel[]; asks?: string }> = {
  quote: { label: 'Pedir presupuesto', channels: WRITE_FIRST, asks: 'pedir un presupuesto' },
  book: { label: 'Reservar', channels: WRITE_FIRST, asks: 'reservar' },
  call: { channels: ['phone', 'whatsapp', 'email'] },
  whatsapp: { channels: WRITE_FIRST },
};

export interface MainAction {
  label: string;
  href: string;
  /** External links open with rel="noopener noreferrer". */
  external: boolean;
}

/** The main button, or nothing: without a confirmed action, or to visit a place whose address is not confirmed. */
export function mainAction(site: Site): MainAction | undefined {
  if (site.action === undefined) return undefined;
  if (site.action === 'visit') {
    const href = directionsUrl(site);
    return href === undefined ? undefined : { label: 'Cómo llegar', href, external: true };
  }
  const { label, channels, asks } = TABLE[site.action];
  const links = contactLinks(site, asks);
  const link = channels.flatMap((channel) => links.find((l) => l.channel === channel) ?? [])[0];
  return link && { label: label ?? CHANNEL_LABELS[link.channel], href: link.href, external: link.external };
}
