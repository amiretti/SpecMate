// Rules (US-27 T014, ADR-0043 point 4; data-model.md, "Mapa de Ubicación"): `geo` is an optional datum of step 5 with the
// range of the brief schema. Harvi types it with decimal points; it is found until confirmed, changing it asks for
// confirmation again, and the reading agent cannot propose it. Places are invented.
import { describe, expect, it } from 'vitest';
import {
  businessGaps,
  confirmAll,
  confirmData,
  emptyBusiness,
  geoFromText,
  InvalidBusinessDataError,
  parseBusinessStep,
  parseProposedBusiness,
  setData,
} from '../src/domain/business-data.ts';

const PLACE = { latitude: -20.5, longitude: 10.25 };

describe('geo as Harvi types it', () => {
  it.each([
    ['-20.5', '10.25', PLACE],
    ['60.1', '-20', { latitude: 60.1, longitude: -20 }],
    ['90', '180', { latitude: 90, longitude: 180 }],
    ['-90.0', '-180.0', { latitude: -90, longitude: -180 }],
    ['-0', '0', { latitude: 0, longitude: 0 }],
  ])('%s %s is taken', (latitude, longitude, value) => {
    const b = setData(emptyBusiness(), 'geo', geoFromText(latitude, longitude));
    expect(b.fields.geo).toEqual({ state: 'found', value, source: 'Harvi' });
  });

  it.each([
    ['90.0001', '0', 'latitude'],
    ['-91', '0', 'latitude'],
    ['0', '180.0001', 'longitude'],
    ['-20,5', '10.25', 'latitude'],
    ['-20.5', '10.25,', 'longitude'],
    ['1e1', '0', 'latitude'],
    ['0x10', '0', 'latitude'],
    ['', '0', 'latitude'],
    ['NaN', '0', 'latitude'],
    ['0', 'Infinity', 'longitude'],
  ])('%s %s fails naming geo and %s', (latitude, longitude, name) => {
    const run = () => setData(emptyBusiness(), 'geo', geoFromText(latitude, longitude));
    expect(run).toThrow(InvalidBusinessDataError);
    expect(run).toThrow(new RegExp(`^geo: ${name}`));
  });
});

describe('geo in steps.business', () => {
  it('is optional: without it nothing is pending; found, it is to confirm; changed, again', () => {
    expect(businessGaps(emptyBusiness(), undefined).join()).not.toContain('geo');
    const found = setData(emptyBusiness(), 'geo', PLACE);
    expect(businessGaps(found, undefined)).toContain('geo (to confirm)');
    const sure = confirmData(found, 'geo', 'Harvi');
    expect(confirmAll(found, 'Harvi')).toEqual(sure);
    expect(businessGaps(sure, undefined).join()).not.toContain('geo');
    expect(setData(sure, 'geo', { ...PLACE, latitude: 1 }).fields.geo?.state).toBe('found');
    expect(parseBusinessStep(JSON.parse(JSON.stringify(sure)))).toEqual(sure);
  });

  it.each([
    ['x'],
    [{ latitude: 1 }],
    [{ latitude: '1', longitude: 1 }],
    [{ latitude: 1, longitude: null }],
    [{ ...PLACE, altitude: 3 }],
  ])('%j, edited by hand, fails naming the field', (value) => {
    const saved = { version: 1, fields: { geo: { state: 'found', value } } };
    expect(() => parseBusinessStep(saved)).toThrow('steps.business.fields["geo"].value');
  });
});

it('the reading agent cannot propose it (ADR-0043 point 4)', () => {
  const proposal = { geo: { value: PLACE, kind: 'inferred', source: 'a.txt' } };
  const run = () =>
    parseProposedBusiness(proposal, new Set(['a.txt']), 200, (at, problem) => new Error(`${at} ${problem}`));
  expect(run).toThrow('.business["geo"] is not a known field');
  expect(run).not.toThrow(/allowed: .*geo/);
});
