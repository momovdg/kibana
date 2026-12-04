/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ISuggestionItem } from '../../registry/types';
import { offerAround } from './typed_word';

const item = (label: string, text = label): ISuggestionItem =>
  ({ label, text, kind: 'Variable', detail: '' }) as ISuggestionItem;

const items = [item('bytes'), item('bytes_total'), item('`bytes in`'), item('host')];
const afterWord = [{ kind: 'end' } as const];

describe('what a slot offers around the word being typed', () => {
  it('is every value while the word is a part of one: the editor filters by it', () => {
    expect(offerAround(items, 'byt', false, afterWord)).toEqual({ items });
    expect(offerAround(items, undefined, false, afterWord)).toEqual({ items });
  });

  it('is what follows the word once it is all of a value, next to the longer names', () => {
    const offered = offerAround(items, 'bytes', true, afterWord);

    expect(offered.afterWord).toBe(afterWord);
    expect(offered.items.map(({ label }) => label)).toEqual(['bytes_total', '`bytes in`']);
  });

  it('takes an item for its name: what it writes can come with more, as a symbol', () => {
    const withSymbol = [item('bytes', 'bytes = '), item('bytes_total', 'bytes_total = ')];
    const offered = offerAround(withSymbol, 'bytes', true, afterWord);

    expect(offered.items.map(({ label }) => label)).toEqual(['bytes_total']);
  });

  it('compares names whatever their case and the quotes they are written in', () => {
    const offered = offerAround([item('Logs-Prod', '"Logs-Prod" ')], 'logs', true, afterWord);

    expect(offered.items).toHaveLength(1);
  });
});
