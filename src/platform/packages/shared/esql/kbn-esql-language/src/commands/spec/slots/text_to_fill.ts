/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { SuggestionCategory } from '../../../language/autocomplete/utils/sorting/types';
import { buildConstantsDefinitions } from '../../definitions/utils/literals';
import type { ISuggestionItem } from '../../registry/types';
import type { CursorPosition } from '../cursor';

/**
 * A text in quotes for the user to fill in, named by what it stands for: the cursor is left
 * on it, so what is typed takes its place.
 */
export const buildTextToFill = (label: string, position: CursorPosition): ISuggestionItem => {
  const [item] = buildConstantsDefinitions(
    [`"$\{0:${label}}"`],
    '',
    undefined,
    undefined,
    SuggestionCategory.CONSTANT_VALUE
  );

  // Right against something written, it starts with a space, as every value does.
  const text = position === 'after_written' ? ` ${item.text}` : item.text;

  return { ...item, text, label, asSnippet: true };
};

/**
 * A vector for the user to fill in, named by what it stands for: its numbers are there to be
 * typed over, one after the other.
 */
export const buildVectorToFill = (label: string, position: CursorPosition): ISuggestionItem => {
  const text = '[${0:0.1}, ${1:0.2}]::dense_vector ';

  return {
    label,
    text: position === 'after_written' ? ` ${text}` : text,
    asSnippet: true,
    kind: 'Value',
    detail: '',
    category: SuggestionCategory.VALUE,
  };
};
