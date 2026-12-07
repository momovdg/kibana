/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { SuggestionCategory } from '../../../../language/autocomplete/utils/sorting/types';
import type { ISuggestionItem } from '../../../registry/types';
import type { Cursor } from '../../read/cursor';
import { formatExpressionItem } from './format';

const item = (text: string, rest: Partial<ISuggestionItem> = {}): ISuggestionItem => ({
  label: text,
  text,
  kind: 'Variable',
  detail: '',
  ...rest,
});

type At = Pick<Cursor, 'position' | 'open'>;

const afterSpace: At = { position: 'at_start', open: [] };
const inBrackets: At = { position: 'at_start', open: ['round'] };

describe('the spacing of what an expression offers', () => {
  it('follows a column or a literal with a space', () => {
    expect(formatExpressionItem(item('bytes'), afterSpace).text).toBe('bytes ');
    expect(formatExpressionItem(item('?_tstart', { kind: 'Constant' }), afterSpace).text).toBe(
      '?_tstart '
    );
  });

  it('leaves a column or a literal bare in brackets', () => {
    expect(formatExpressionItem(item('bytes '), inBrackets).text).toBe('bytes');
  });

  it('follows an operator that takes nothing after it with a space', () => {
    expect(formatExpressionItem(item('IS NULL', { kind: 'Operator' }), inBrackets).text).toBe(
      'IS NULL '
    );
  });

  it('makes a comma stick to the word before it', () => {
    const comma = item(',', { kind: 'Keyword', category: SuggestionCategory.COMMA });

    expect(formatExpressionItem(comma, inBrackets)).toMatchObject({
      text: ', ',
      replacementRangeStrategy: { kind: 'trailing_whitespace' },
    });
    expect(
      formatExpressionItem(comma, { ...inBrackets, position: 'in_word' }).replacementRangeStrategy
    ).toBeUndefined();
  });

  it.each([
    ['a function with its brackets', item('ABS($0)', { kind: 'Function', asSnippet: true })],
    ['an operator with its operand', item('AND $0', { kind: 'Operator', asSnippet: true })],
    ['a name with its assignment', item('col0 = ')],
    ['a key with its colon', item('"boost": ', { kind: 'Constant' })],
  ])('leaves %s as it is', (_name, given) => {
    expect(formatExpressionItem(given, afterSpace)).toBe(given);
  });

  it.each([
    ['a value', item('"day",', { kind: 'Constant' }), '"day", '],
    ['a column', item('status,', { kind: 'Variable' }), 'status, '],
    ['a function with its brackets', item('NOW(),', { kind: 'Function' }), 'NOW(), '],
    ['a function to fill in', item('ABS($0),', { kind: 'Function', asSnippet: true }), 'ABS($0), '],
  ])(
    'writes the comma %s comes with as every comma: with a space after it',
    (_name, given, text) => {
      expect(formatExpressionItem(given, afterSpace).text).toBe(text);
      expect(formatExpressionItem(given, inBrackets).text).toBe(text);
    }
  );

  it('leaves a control that stands for a function as it is: its bracket comes against it', () => {
    const control = item('??function', { kind: 'Constant' });

    expect(formatExpressionItem(control, afterSpace, { controlsAreFunctions: true })).toBe(control);
    expect(formatExpressionItem(control, afterSpace).text).toBe('??function ');
    expect(
      formatExpressionItem(item('?value', { kind: 'Constant' }), afterSpace, {
        controlsAreFunctions: true,
      }).text
    ).toBe('?value ');
  });

  describe('right against something written', () => {
    const afterWritten: At = { position: 'after_written', open: [] };

    it('starts what comes next with a space', () => {
      expect(formatExpressionItem(item('bytes'), afterWritten).text).toBe(' bytes ');
      expect(
        formatExpressionItem(item('ABS($0)', { kind: 'Function', asSnippet: true }), afterWritten)
          .text
      ).toBe(' ABS($0)');
      expect(formatExpressionItem(item('| ', { kind: 'Keyword' }), afterWritten).text).toBe(' | ');
    });

    it('leaves the comma, the new line and what inserts nothing as they are', () => {
      const comma = item(',', { kind: 'Keyword', category: SuggestionCategory.COMMA });

      expect(formatExpressionItem(comma, afterWritten).text).toBe(', ');
      expect(formatExpressionItem(item('\n', { kind: 'Keyword' }), afterWritten).text).toBe('\n');
      expect(formatExpressionItem(item('', { kind: 'Issue' }), afterWritten).text).toBe('');
    });
  });
});
