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
import { afterWritten, format, withSymbol } from '../../offer/format';

// A value that comes with the symbol after it, as `name = ` or `"key": `.
const WITH_ITS_SYMBOL = /[=:]\s*$/;

const COMMA = ',';

const spaceAfter = (item: ISuggestionItem, isInBrackets: boolean): ISuggestionItem => {
  // A value another one must follow comes with its comma, written as every comma is.
  if (item.text.endsWith(COMMA)) {
    return withSymbol({ ...item, text: item.text.slice(0, -COMMA.length) }, COMMA);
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

// A control that stands for a name, as the name of a function.
const NAME_CONTROL = /^\?\?/;

interface ExpressionFormat {
  /** A control for a name stands for a function here: its bracket comes right against it. */
  controlsAreFunctions?: boolean;
}

/**
 * An item of an expression, spaced by the rules every command shares. The code the commands
 * share for expressions says what can come, with no space around it; how it is spaced is
 * decided here. What inserts more than itself, as a function with its brackets, keeps what it
 * has after it, and so does what a bracket comes right against. The comma a value comes with
 * is written as every comma is.
 */
export const formatExpressionItem = (
  item: ISuggestionItem,
  { position, open }: Pick<Cursor, 'position' | 'open'>,
  { controlsAreFunctions = false }: ExpressionFormat = {}
): ISuggestionItem => {
  if (item.category === SuggestionCategory.COMMA) {
    return format(item, 'separator', position);
  }
  if (controlsAreFunctions && NAME_CONTROL.test(item.text)) {
    return item;
  }

  // In brackets, as the arguments of a function, a comma or the closing bracket follows.
  const spaced = spaceAfter(item, open.length > 0);
  // The new line, and what inserts nothing, have no text to space.
  const hasText = spaced.text.trim().length > 0;

  const text = hasText ? afterWritten(spaced.text, 'value', position) : spaced.text;

  return text === spaced.text ? spaced : { ...spaced, text };
};
