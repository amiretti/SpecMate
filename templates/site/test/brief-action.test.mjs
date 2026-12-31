// Rules (US-27 FR-002, FR-003, FR-011, AC-3, AC-13; data-model.md; T002): the brief takes the confirmed differentiator
// and the confirmed main action, both optional, with their source; unconfirmed they do not reach the site. The main
// button says the action and links only to a confirmed datum: the first channel the site has, in the order of the
// table; "visit" needs the confirmed address. When the channel is not the one the action names, the text is that of the
// real channel. A brief without the two keys reads as before.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { mainAction } from '../src/lib/action.ts';
import { ACTIONS, parseRelevamiento, TEXT_LIMITS } from '../src/lib/site.ts';
import people from './fixtures/sites/people.mjs';
import { root } from './lib/build.mjs';

const BY = 'Harvi, por WhatsApp, 2026-12-31';
const parse = (change = {}) => {
  const d = structuredClone(people);
  Object.assign(d.brief, change);
  return parseRelevamiento(d, { root });
};
const fails = (change, message) => assert.throws(() => parse(change), { message });
const text = (value) => ({ text: value, source: 'info.txt', confirmedBy: BY });
const action = (value) => ({ value, source: 'tabla de rubros', confirmedBy: BY });

describe('brief.differentiator and brief.action: optional, sourced, only confirmed', () => {
  it('confirmed, they reach the site without provenance', () => {
    const site = parse({ differentiator: text('Vendemos <b>por unidad</b>.'), action: action('visit') });
    assert.equal(site.differentiator, 'Vendemos <b>por unidad</b>.');
    assert.equal(site.action, 'visit');
  });

  it('without confirmedBy they do not reach the site', () => {
    const site = parse({
      differentiator: { text: 'x', source: 'info.txt' },
      action: { value: 'quote', source: 'tabla de rubros', confirmedBy: ' ' },
    });
    assert.ok(!('differentiator' in site) && !('action' in site));
  });

  it('a brief without them reads as before (FR-011)', () => {
    const site = parse();
    assert.ok(!('differentiator' in site) && !('action' in site));
  });

  it('a bad form fails naming the path, confirmed or not', () => {
    const rest = { source: 'info.txt', confirmedBy: BY };
    fails({ differentiator: { ...text('x'), quote: 'x' } }, /brief\.differentiator\.quote.*known field/);
    fails({ differentiator: { text: 'x', confirmedBy: BY } }, /brief\.differentiator\.source/);
    fails({ differentiator: rest }, /brief\.differentiator\.text/);
    fails({ differentiator: text('x'.repeat(TEXT_LIMITS.differentiator + 1)) }, /brief\.differentiator\.text/);
    fails({ action: { value: 'buy', source: 'x' } }, /brief\.action\.value.*call, whatsapp, book, visit, quote/);
    fails({ action: { value: 'quote' } }, /brief\.action\.source/);
    fails({ action: { ...action('quote'), text: 'x' } }, /brief\.action\.text.*known field/);
  });
});

describe('the main button (AC-3)', () => {
  const phone = { display: '011 5555-0101', e164: '+541155550101' };
  const whatsapp = { display: '11 5555-0202', e164: '+5491155550202' };
  const email = 'hola@prueba.example';
  const address = { street: 'Falsa 123', locality: 'Parque Ficticio', country: 'Argentina' };
  const button = (value, contact, rest = {}) => {
    const { action: _, address: __, mapsUrl: ___, ...site } = parse();
    return mainAction({ ...site, ...(value ? { action: value } : {}), contact, ...rest });
  };
  const all = { phone, whatsapp, email };
  const message = (href) => new URL(href).searchParams.get('text');

  it('each action has its words and its channel, and the table covers every action', () => {
    const expected = {
      quote: ['Pedir presupuesto', 'https://wa.me/5491155550202'],
      book: ['Reservar', 'https://wa.me/5491155550202'],
      call: ['Llamar', 'tel:+541155550101'],
      whatsapp: ['Escribir por WhatsApp', 'https://wa.me/5491155550202'],
      visit: ['Cómo llegar', 'https://www.google.com/maps/search/'],
    };
    assert.deepEqual(Object.keys(expected).sort(), [...ACTIONS].sort());
    for (const [value, [label, href]] of Object.entries(expected)) {
      const result = button(value, all, { address });
      assert.equal(result.label, label);
      assert.ok(result.href.startsWith(href), `${value}: ${result.href}`);
      assert.equal(result.external, !href.startsWith('tel:'));
    }
  });

  it('the WhatsApp message says what the visitor wants', () => {
    assert.match(message(button('quote', all).href), /pedir un presupuesto/);
    assert.match(message(button('book', all).href), /reservar/);
  });

  it('a name with characters of a URL stays inside the message', () => {
    const { href } = button('quote', all, { name: 'Pérez & Hijos #1 100%' });
    assert.equal(message(href), 'Hola, quiero pedir un presupuesto en Pérez & Hijos #1 100%.');
    assert.equal(new URL(href).hash, '');
    assert.deepEqual([...new URL(href).searchParams.keys()], ['text']);
  });

  it('without the first channel it takes the next confirmed one', () => {
    assert.equal(button('quote', { phone, email }).href, 'tel:+541155550101');
    assert.deepEqual(button('book', { email }), { label: 'Reservar', href: `mailto:${email}`, external: false });
  });

  it('never names a channel it does not use', () => {
    assert.equal(button('call', { whatsapp }).label, 'Escribir por WhatsApp');
    assert.equal(button('whatsapp', { phone }).label, 'Llamar');
    assert.equal(button('call', { email }).label, 'Enviar un correo');
  });

  it('there is no button without a confirmed action, nor to visit a place with no address', () => {
    assert.equal(button(undefined, all), undefined);
    assert.equal(button('visit', all), undefined);
    assert.equal(button('visit', all, { mapsUrl: 'https://maps.app.goo.gl/x' }), undefined);
  });
});
