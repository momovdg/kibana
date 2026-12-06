/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { endsInBareValue, keysWritten, readPlaceInMap } from './map_place';

describe('the place a map is left at', () => {
  it.each([
    ['{', 'key'],
    ['{ ', 'key'],
    ['{ "ro', 'key'],
    ['{ "rows"', 'key'],
    ['{ "rows": ', 'value'],
    ['{ "rows": 10', 'value'],
    ['{ "rows": 10 ', 'after_value'],
    ['{ "id": "a', 'value'],
    ['{ "id": "a"', 'after_value'],
    ['{ "id": "a" ', 'after_value'],
    ['{ "id": "a", ', 'key'],
    ['{ "id": "a, b: c', 'value'],
    ['{ "id": "a \\" b', 'value'],
    ['{ "tags": [', 'value'],
    ['{ "tags": ["a"', 'value'],
    ['{ "tags": ["a"]', 'after_value'],
    ['{ "inner": { "a": 1 ', 'value'],
    ['{ "inner": { "a": 1 }', 'after_value'],
  ])('%s is at: %s', (written, place) => {
    expect(readPlaceInMap(written)).toBe(place);
  });

  it('knows a value that is no text and that the cursor is against', () => {
    expect(endsInBareValue('{ "rows": 10')).toBe(true);
    expect(endsInBareValue('{ "rows": 10 ')).toBe(false);
    expect(endsInBareValue('{ "id": "a')).toBe(false);
    expect(endsInBareValue('{ "rows": ')).toBe(false);
  });

  it('lists the keys written', () => {
    expect(keysWritten('{ "a": 1, "b": "x", "c')).toEqual(['a', 'b']);
  });
});
