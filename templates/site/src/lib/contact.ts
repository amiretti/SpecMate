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

export function contactLinks(site: Site): ContactLink[] {
  const { phone, whatsapp, email } = site.contact;
  const links: ContactLink[] = [];
  if (phone)
    links.push({ channel: 'phone', href: `tel:${phone.e164}`, display: noBreak(phone.display), external: false });
  if (whatsapp) {
    const text = encodeURIComponent(`Hola, quiero hacer un pedido a ${site.name}.`);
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
