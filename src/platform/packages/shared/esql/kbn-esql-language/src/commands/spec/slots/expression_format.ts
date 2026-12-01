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
import { format } from '../format';

/** Where the cursor is in an expression, as far as spacing goes. */
export interface ExpressionCursor {
  /** In brackets, as the arguments of a function: a comma or the closing bracket follows. */
  isInBrackets: boolean;
  /** Right against a word, with no space between. */
  followsWord: boolean;
}

// A value that comes with the symbol after it, as `name = `, `"key": ` or `column, `.
const WITH_ITS_SYMBOL = /[=:,]\s*$/;

/**
 * An item of an expression, spaced by the rules every command shares. The code the commands
 * share for expressions says what can come; how it is spaced is decided here. What inserts
 * more than itself, as a function with its brackets or a value with its comma, is left as it
 * is.
 */
export const formatExpressionItem = (
  item: ISuggestionItem,
  { isInBrackets, followsWord }: ExpressionCursor
): ISuggestionItem => {
  if (item.category === SuggestionCategory.COMMA) {
    return format(item, 'separator', { followsWord });
  }
  if (item.asSnippet || WITH_ITS_SYMBOL.test(item.text)) {
    return item;
  }
  // An operator that takes nothing after it, as `IS NULL`.
  if (item.kind === 'Operator') {
    return format(item, 'keyword');
  }
  // A column or a literal.
  if (item.kind === 'Variable' || item.kind === 'Constant') {
    return format(item, isInBrackets ? 'listed' : 'value');
  }

  return item;
};
