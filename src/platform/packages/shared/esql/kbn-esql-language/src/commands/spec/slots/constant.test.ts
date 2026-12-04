/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { OfferContext } from '../offer';
import { slot } from '../types';
import { offerConstants } from './constant';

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
