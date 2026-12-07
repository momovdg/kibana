/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ISuggestionItem } from '../../registry/types';
import { format, withSymbol, write, type Inserted } from './format';

const item = (text: string): ISuggestionItem => ({
  label: text,
  text,
  kind: 'Keyword',
  detail: '',
});

describe('the spacing of what the editor inserts', () => {
  it.each<[Inserted, string, string]>([
    ['value', 'bytes', 'bytes '],
    ['listed', 'bytes', 'bytes'],
    ['keyword', 'BY', 'BY '],
    ['assignment', '=', '= '],
    ['separator', ',', ', '],
    ['pipe', '|', '| '],
  ])('writes a %s after a space', (kind, text, expected) => {
    expect(format(item(text), kind).text).toBe(expected);
    expect(write(text, kind)).toBe(expected);
  });

  it.each<[Inserted, string, string]>([
    ['separator', ',', ', '],
    ['pipe', '|', ' | '],
    ['keyword', 'BY', ' BY '],
  ])('writes a %s right against something written', (kind, text, expected) => {
    expect(format(item(text), kind, 'after_written').text).toBe(expected);
  });

  it.each<[Inserted, string, string]>([
    ['value', 'bytes', ' bytes '],
    ['listed', 'bytes', ' bytes'],
    ['assignment', '=', ' = '],
  ])('writes a %s right against what is written with a space before it', (kind, text, expected) => {
    expect(format(item(text), kind, 'after_written').text).toBe(expected);
  });

  it('leaves the space before to the editor while a word is typed: the item takes its place', () => {
    expect(format(item('BY'), 'keyword', 'in_word').text).toBe('BY ');
  });

  it('replaces whatever spacing an item came with', () => {
    expect(format(item('| '), 'pipe').text).toBe('| ');
    expect(format(item(' , '), 'separator').text).toBe(', ');
  });

  it('makes a comma take the place of the space before it', () => {
    expect(format(item(','), 'separator').replacementRangeStrategy).toEqual({
      kind: 'trailing_whitespace',
    });
    expect(
      format(item(','), 'separator', 'after_written').replacementRangeStrategy
    ).toBeUndefined();
    expect(format(item(','), 'separator', 'in_word').replacementRangeStrategy).toBeUndefined();
    expect(format(item('|'), 'pipe').replacementRangeStrategy).toBeUndefined();
  });

  it('opens the suggestions again after an item', () => {
    expect(format(item('bytes'), 'value').command).toBeDefined();
  });

  describe('an item with the symbol that always follows it', () => {
    it('has a space before an `=`', () => {
      expect(withSymbol(format(item('total'), 'value'), '=').text).toBe('total = ');
    });

    it('has the comma right against it', () => {
      expect(withSymbol(format(item('type'), 'value'), ',').text).toBe('type, ');
      expect(withSymbol(format(item('type'), 'value', 'after_written'), ',').text).toBe(' type, ');
    });

    it('is the item as it is where no symbol follows', () => {
      const name = format(item('pValue'), 'value');

      expect(withSymbol(name, undefined)).toBe(name);
    });
  });
});
