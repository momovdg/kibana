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
import { formatExpressionItem, type ExpressionCursor } from './expression_format';

const item = (text: string, rest: Partial<ISuggestionItem> = {}): ISuggestionItem => ({
  label: text,
  text,
  kind: 'Variable',
  detail: '',
  ...rest,
});

const afterSpace: ExpressionCursor = { isInBrackets: false, followsWord: false };
const inBrackets: ExpressionCursor = { isInBrackets: true, followsWord: false };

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
      formatExpressionItem(comma, { isInBrackets: true, followsWord: true })
        .replacementRangeStrategy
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
});
