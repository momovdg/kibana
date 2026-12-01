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
  /**
   * Right against something that is written whole, as an operator, a comma, a closing bracket
   * or a closing quote: what comes next is not a part of it.
   */
  followsWritten: boolean;
}

// A word is still being typed. An opening bracket or brace, the `::` of a cast and the dot of
// a name take what comes next right against them.
const TAKES_NO_SPACE_AFTER = /[\w`(\[{.:?]$/;

/** Whether what ends at the cursor is written whole, and what comes next stands apart from it. */
export const isWrittenWhole = (touching: string | undefined): boolean =>
  touching !== undefined && !TAKES_NO_SPACE_AFTER.test(touching);

// A value that comes with the symbol after it, as `name = `, `"key": ` or `column, `.
const WITH_ITS_SYMBOL = /[=:,]\s*$/;

const spaceAfter = (item: ISuggestionItem, { isInBrackets }: ExpressionCursor): ISuggestionItem => {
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

/**
 * An item of an expression, spaced by the rules every command shares. The code the commands
 * share for expressions says what can come; how it is spaced is decided here. What inserts
 * more than itself, as a function with its brackets or a value with its comma, keeps what it
 * has after it.
 */
export const formatExpressionItem = (
  item: ISuggestionItem,
  cursor: ExpressionCursor
): ISuggestionItem => {
  if (item.category === SuggestionCategory.COMMA) {
    return format(item, 'separator', { followsWord: cursor.followsWord });
  }

  const spaced = spaceAfter(item, cursor);
  // The new line, and what inserts nothing, have no text to space.
  const hasText = spaced.text.trim().length > 0;

  return cursor.followsWritten && hasText && !spaced.text.startsWith(' ')
    ? { ...spaced, text: ` ${spaced.text}` }
    : spaced;
};
