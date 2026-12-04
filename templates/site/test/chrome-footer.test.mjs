// Rules (US-21 S2, #61): the footer is a chrome variant with the business name, its confirmed contact channels as links
// and its credentials. The links come from the same helper as the contact section, so the footer builds no href of its
// own from the brief; a channel or a credential that is not there leaves neither a gap nor an empty label or list.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { CONTENT } from './fixtures/sites/content.mjs';
import { SMALL } from './fixtures/sites/small.mjs';
import { FIXTURES, readPages, relevamientoOf, VARIANTS } from './lib/build.mjs';
import { element, tags } from './lib/html.mjs';

const page = async (out, rel) => (await readPages(out)).find((p) => p.rel === rel).html;
const home = (out) => page(out, 'index.html');
const CONTACT_HREF = /^(tel:|mailto:|https:\/\/wa\.me\/)/;
const contactHrefs = (html) =>
  tags(html, 'a')
    .map((a) => a.href ?? '')
    .filter((href) => CONTACT_HREF.test(href));
const contactSection = (html) => html.match(/<section\b[^>]*id="contacto"[\s\S]*?<\/section>/)?.[0] ?? '';

describe('the footer (S2)', () => {
  for (const [name, target] of Object.entries({ ...VARIANTS, content: FIXTURES.content, small: FIXTURES.small })) {
    it(`${name}: name and the same contact links as the contact section, in the same order`, async () => {
      const html = await home(target.out);
      const footer = element(html, 'footer') ?? '';
      const { brief } = relevamientoOf(target);
      assert.ok(footer.includes(brief.name.text), 'the business name');
      const inFooter = contactHrefs(footer);
      assert.ok(inFooter.length > 0, 'at least one contact link');
      assert.deepEqual(inFooter, contactHrefs(contactSection(html)));
    });

    it(`${name}: no empty list, list item, paragraph or label`, async () => {
      const footer = element(await home(target.out), 'footer') ?? '';
      assert.doesNotMatch(footer, /<ul\b[^>]*>\s*<\/ul>/, 'no empty list');
      assert.doesNotMatch(footer, /<(li|p|dt|dd|span)\b[^>]*>\s*<\/\1>/, 'no empty element');
    });
  }

  it('shows each channel with its label and its number or address', async () => {
    const footer = element(await home(FIXTURES.small.out), 'footer') ?? '';
    const links = tags(footer, 'a').filter((a) => CONTACT_HREF.test(a.href ?? ''));
    assert.equal(links.length, 1, 'only the WhatsApp channel of the small site');
    assert.match(links[0].href, /^https:\/\/wa\.me\//);
    assert.equal(links[0].rel, 'noopener noreferrer');
    assert.match(footer, /WhatsApp/);
    assert.ok(footer.includes(SMALL.whatsapp.display.replaceAll(' ', ' ').replaceAll('-', '‑')));
    assert.doesNotMatch(footer, /Teléfono|Correo/, 'no label for a channel the site does not have');
  });

  it('lists the confirmed credentials, escaped, and only them', async () => {
    const footer = element(await home(FIXTURES.content.out), 'footer') ?? '';
    assert.ok(footer.includes(CONTENT.credential.label));
    assert.ok(footer.includes('MP 0000 &lt;b&gt;inventada&lt;/b&gt;'));
    assert.equal(footer.includes(CONTENT.unconfirmed.credential.label), false);
  });

  it('without credentials there is no credentials list', async () => {
    const footer = element(await home(FIXTURES.small.out), 'footer') ?? '';
    assert.doesNotMatch(footer, /credentials/);
  });

  // The 404 keeps the frame without business contact data (spec 005 FR-007, test/seo-files.test.mjs).
  for (const [name, target] of Object.entries(VARIANTS)) {
    it(`${name}: the 404 footer has the name and no contact link`, async () => {
      const footer = element(await page(target.out, '404.html'), 'footer') ?? '';
      assert.ok(footer.includes(relevamientoOf(target).brief.name.text), 'the business name');
      assert.deepEqual(contactHrefs(footer), []);
      assert.doesNotMatch(footer, /<ul\b[^>]*>\s*<\/ul>/, 'no empty list');
    });
  }
});
