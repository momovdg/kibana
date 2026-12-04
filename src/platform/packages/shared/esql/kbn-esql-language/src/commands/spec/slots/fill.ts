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
import { buildAddValuePlaceholder } from '../../registry/complete_items';
import type { ISuggestionItem } from '../../registry/types';
import type { CursorPosition } from '../cursor';
import { afterWritten, write } from '../format';
import type { ConstantSlot } from '../slot_types';

/*
 * What the editor proposes for the user to fill in: the cursor is left on it, so what is
 * typed takes its place.
 */

const QUOTE = '"';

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

  return { ...item, text: afterWritten(item.text, 'filled', position), label, asSnippet: true };
};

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

/** A value to type over, shown as one of its kind: in quotes where it is a text. */
export const buildValueToFill = (
  { value, label, detail, quoted }: NonNullable<ConstantSlot['valueToFill']>,
  position: CursorPosition
): ISuggestionItem => {
  const snippet = `$\{0:${value}}`;

  return {
    ...buildAddValuePlaceholder('value'),
    label,
    detail,
    text: afterWritten(quoted ? `${QUOTE}${snippet}${QUOTE}` : snippet, 'filled', position),
  };
};
