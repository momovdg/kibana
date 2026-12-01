/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { SuggestionCategory } from '../../../language/autocomplete/utils/sorting/types';
import type { ISuggestionItem } from '../../registry/types';
import type { Cursor } from '../cursor';
import { formatExpressionItem } from './expression_format';

const item = (text: string, rest: Partial<ISuggestionItem> = {}): ISuggestionItem => ({
  label: text,
  text,
  kind: 'Variable',
  detail: '',
  ...rest,
});

type At = Pick<Cursor, 'position' | 'openBrackets'>;

const afterSpace: At = { position: 'at_start', openBrackets: 0 };
const inBrackets: At = { position: 'at_start', openBrackets: 1 };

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
    ['a value with its comma', item('"day", ', { kind: 'Constant' })],
    ['a key with its colon', item('"boost": ', { kind: 'Constant' })],
  ])('leaves %s as it is', (_name, given) => {
    expect(formatExpressionItem(given, afterSpace)).toBe(given);
  });

  describe('right against something written', () => {
    const afterWritten: At = { position: 'after_written', openBrackets: 0 };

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
