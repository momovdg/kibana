/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { OfferContext } from '../../offer/offer';
import type { ConstantSlot } from '../types';
import { slot } from '../../types';
import { offerConstants } from './offer';

const setting = slot('entity', { entity: 'setting' });
const value = slot('constant', {
  valuesBy: {
    slot: setting,
    values: {
      routing: { quoted: true, values: { '_alias:*': 'All projects' } },
      approximation: { values: { true: 'Allow', false: 'Do not allow' } },
    },
  },
});

const at = (written: string | undefined, typed = ''): OfferContext =>
  ({
    cursor: {
      position: typed ? 'in_word' : 'at_start',
      word: typed ? { text: typed, start: 10, end: 10 + typed.length } : undefined,
    },
    references: { valueOf: () => written, writtenFor: () => [], isEmptyBesidesCursor: () => true },
  }) as unknown as OfferContext;

const offered = (context: OfferContext, followedBy?: ';') =>
  offerConstants(value, { kind: 'slot', slot: value, listed: [], followedBy }, context);

describe('the values of a constant that depend on what is written for a slot', () => {
  it('are those of the name written, in either case, and none for another name', () => {
    expect(offered(at('approximation')).items.map(({ text }) => text)).toEqual(['true ', 'false ']);
    expect(offered(at('APPROXIMATION')).items).toHaveLength(2);
    expect(offered(at('other')).items).toEqual([]);
    expect(offered(at(undefined)).items).toEqual([]);
  });

  it('are written in quotes where they are texts, each with what the editor says of it', () => {
    expect(offered(at('routing')).items).toEqual([
      expect.objectContaining({ label: '_alias:*', text: '"_alias:*" ', detail: 'All projects' }),
    ]);
  });

  it('come with the symbol that always follows the value', () => {
    expect(offered(at('routing'), ';').items.map(({ text }) => text)).toEqual(['"_alias:*";']);
    expect(offered(at('approximation'), ';').items.map(({ text }) => text)).toEqual([
      'true;',
      'false;',
    ]);
  });

  it('take the place of what is typed inside a quote that is open, without quotes', () => {
    const [item] = offered(at('routing', '"_al'), ';').items;

    expect(item).toMatchObject({
      text: '_alias:*',
      replacementRangeStrategy: { scopeText: '_al', startOffset: 11 },
    });
    // No other value can be chosen inside a quote.
    expect(offered(at('approximation', '"t')).items).toEqual([]);
  });
});

describe('a literal typed in full', () => {
  const afterWord = [{ kind: 'symbol', text: ';' } as const];
  const withWord = (typed: string) =>
    offerConstants(
      value,
      { kind: 'slot', slot: value, listed: [], afterWord },
      at('routing', typed)
    );

  it('comes with what follows it: a number, or a word that is a value', () => {
    expect(withWord('123').afterWord).toEqual(afterWord);
    expect(withWord('0.5').afterWord).toEqual(afterWord);
    expect(withWord('TRUE').afterWord).toEqual(afterWord);
  });

  it('is not the start of a text, and a word that is none is not whole', () => {
    expect(withWord('123').items).toEqual([]);
    expect(withWord('L').afterWord).toBeUndefined();
    expect(withWord('L').items).toHaveLength(1);
  });
});

describe('a constant the editor has a value to type over for', () => {
  const offeredFor = (constant: Parameters<typeof offerConstants>[0], typed = '') =>
    offerConstants(constant, { kind: 'slot', slot: constant, listed: [] }, at(undefined, typed));

  it('offers it as a snippet, in quotes where it is a text, with what the editor says of it', () => {
    const text = { value: '5m', label: 'Insert duration', detail: 'Units', quoted: true } as const;
    const number = { value: '100', label: 'Insert number', detail: 'Positive' };

    expect(offeredFor(slot('constant', { valueToFill: text })).items).toEqual([
      expect.objectContaining({ label: 'Insert duration', detail: 'Units', text: '"${0:5m}"' }),
    ]);
    expect(offeredFor(slot('constant', { valueToFill: number })).items).toEqual([
      expect.objectContaining({ label: 'Insert number', text: '${0:100}' }),
    ]);
  });

  it('takes a number with its unit as typed in full where it has one, and nowhere else', () => {
    const afterWord = [{ kind: 'end' } as const];
    const followingFor = (constant: ConstantSlot, typed: string) =>
      offerConstants(
        constant,
        { kind: 'slot', slot: constant, listed: [], afterWord },
        at(undefined, typed)
      ).afterWord;

    expect(followingFor(slot('constant', { withUnit: true }), '5m')).toEqual(afterWord);
    expect(followingFor(slot('constant'), '5m')).toBeUndefined();
    expect(followingFor(slot('constant'), '5')).toEqual(afterWord);
  });

  it('is not proposed to be filled in again once it is typed in full', () => {
    const duration = slot('constant', {
      withUnit: true,
      valueToFill: { value: '5m', label: 'Insert duration', detail: 'Units' },
    });
    const { items } = offerConstants(
      duration,
      { kind: 'slot', slot: duration, listed: [] },
      at(undefined, '5m')
    );

    expect(items).toEqual([]);
  });
});

describe('a constant that is a point in time', () => {
  const moment = slot('constant', { pointInTime: true });
  const { items } = offerConstants(
    moment,
    { kind: 'slot', slot: moment, listed: [] },
    at(undefined)
  );

  it('is offered the ways the editor has to give one, each written as a value', () => {
    expect(items.length).toBeGreaterThan(0);
    expect(items.filter(({ text }) => text).every(({ text }) => text.endsWith(' '))).toBe(true);
  });

  it('leaves the one that inserts nothing as it is: it opens a picker', () => {
    expect(items.filter(({ text }) => !text).every(({ command }) => command)).toBe(true);
  });
});
