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
import type { CursorPosition } from '../read/cursor';
import { afterWritten, quoted, write } from '../offer/format';
import type { ValueToFill } from './types';

/** A value to type over, in quotes where it is a text: the cursor is left on it. */
export const buildValueToFill = (
  toFill: ValueToFill,
  position: CursorPosition
): ISuggestionItem => {
  const { detail = '' } = toFill;

  // A ready-made text is a value like another: the cursor goes through its places, to its end.
  if (toFill.snippet !== undefined) {
    return {
      label: toFill.label,
      text: afterWritten(write(toFill.snippet, 'value'), 'value', position),
      asSnippet: true,
      kind: 'Value',
      detail,
      category: SuggestionCategory.VALUE,
    };
  }

  const { value, label = value, quoted: isQuoted } = toFill;
  const snippet = `$\{0:${value}}`;

  return {
    label,
    text: afterWritten(isQuoted ? quoted(snippet) : snippet, 'filled', position),
    asSnippet: true,
    kind: 'Value',
    detail,
    category: isQuoted ? SuggestionCategory.CONSTANT_VALUE : SuggestionCategory.VALUE,
  };
};
