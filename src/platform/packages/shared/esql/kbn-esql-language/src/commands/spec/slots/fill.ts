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
import type { CursorPosition } from '../cursor';
import { afterWritten, quoted, write } from '../format';
import type { ValueToFill } from '../slot_types';

/*
 * What the editor proposes for the user to fill in: the cursor is left on it, so what is
 * typed takes its place.
 */

/**
 * A vector for the user to fill in, named by what it stands for: its numbers are there to be
 * typed over, one after the other.
 */
export const buildVectorToFill = (label: string, position: CursorPosition): ISuggestionItem => {
  const text = write('[${0:0.1}, ${1:0.2}]::dense_vector', 'value');

  return {
    label,
    text: afterWritten(text, 'value', position),
    asSnippet: true,
    kind: 'Value',
    detail: '',
    category: SuggestionCategory.VALUE,
  };
};

/**
 * A value to type over, named by itself where it has no other name: in quotes where it is a
 * text. The cursor is left on it, so what is typed takes its place.
 */
export const buildValueToFill = (
  { value, label = value, detail = '', quoted: isQuoted }: ValueToFill,
  position: CursorPosition
): ISuggestionItem => {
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
