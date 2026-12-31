// The contact links of a site (US-14 FR-005, US-21 S2): one per confirmed channel, in the order phone, WhatsApp, email.
// The contact section and the footer both render these, so no other place builds a tel:, wa.me or mailto: href from
// the brief. Phone and WhatsApp are separate channels: a WhatsApp number makes no "Llamar" link.
import type { Site } from './site.ts';

export interface ContactLink {
  channel: 'phone' | 'whatsapp' | 'email';
  href: string;
  /** The number or address as the visitor reads it (numbers do not wrap: see noBreak). */
  display: string;
  /** External links open with rel="noopener noreferrer". */
  external: boolean;
}

/** Phone numbers must not wrap mid-number: non-breaking spaces (U+00A0) and hyphens (U+2011). */
export const noBreak = (text: string): string => text.replaceAll(' ', ' ').replaceAll('-', '‑');

/** `asks`: what the WhatsApp message says the visitor wants (the main button, src/lib/action.ts). */
export function contactLinks(site: Site, asks = 'hacer un pedido'): ContactLink[] {
  const { phone, whatsapp, email } = site.contact;
  const links: ContactLink[] = [];
  if (phone)
    links.push({ channel: 'phone', href: `tel:${phone.e164}`, display: noBreak(phone.display), external: false });
  if (whatsapp) {
    const text = encodeURIComponent(
      asks === 'hacer un pedido'
        ? `Hola, quiero hacer un pedido a ${site.name}.`
        : `Hola, quiero ${asks} en ${site.name}.`,
    );
    links.push({
      channel: 'whatsapp',
      href: `https://wa.me/${whatsapp.e164.replace(/\D/g, '')}?text=${text}`,
      display: noBreak(whatsapp.display),
      external: true,
    });
  }
  if (email) links.push({ channel: 'email', href: `mailto:${email}`, display: email, external: false });
  return links;
}

/** The name of each channel, as text next to its number or address (US-21 footer, US-23 contact variants). */
export const CHANNEL_NAMES = { phone: 'Teléfono', whatsapp: 'WhatsApp', email: 'Correo' } as const;

/**
 * The text of a contact button (US-14 FR-005): "Llamar al <número>", "Escribir por WhatsApp" and "Enviar un correo a
 * <dirección>". Phone and WhatsApp are separate channels: the WhatsApp button shows its number only when there is no
 * phone number to read it from. The number never wraps (noBreak); the words go apart, so a variant writes a <wbr>
 * between both and, on a phone, the number goes whole to the next line (US-25 T011). The words of a tel: link do not
 * wrap either, as check:html asks (tel-non-breaking).
 */
export function contactLabel(
  site: Site,
  { channel, display }: Pick<ContactLink, 'channel' | 'display'>,
): { words: string; value: string } {
  const { phone, whatsapp } = site.contact;
  if (channel === 'phone') return { words: noBreak('Llamar al '), value: display };
  if (channel === 'email') return { words: 'Enviar un correo a ', value: display };
  return whatsapp && (!phone || phone.e164 !== whatsapp.e164)
    ? { words: 'Escribir por WhatsApp al ', value: display }
    : { words: 'Escribir por WhatsApp', value: '' };
}
