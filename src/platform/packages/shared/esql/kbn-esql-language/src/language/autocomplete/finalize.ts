/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ISuggestionItem } from '../../commands/registry/types';
import type { CursorPlace } from './cursor_place';
import type { QueryAtCursor } from './query_at_cursor';
import { SuggestionCategory, SuggestionOrderingEngine } from './utils';
import { attachReplacementRanges } from './utils/prefix_range';

const orderingEngine = new SuggestionOrderingEngine();

/** In the order of the place: inside a command, the one its command and its option give. */
const orderForPlace = (suggestions: ISuggestionItem[], place: CursorPlace): ISuggestionItem[] =>
  orderingEngine.sort(
    suggestions,
    place.kind === 'inCommand'
      ? { command: place.command.name.toUpperCase(), location: place.option?.name.toUpperCase() }
      : { command: '' }
  );

/** A new line is not offered on a line that has nothing written on it yet. */
const withoutNewLineOnEmptyLine = (
  suggestions: ISuggestionItem[],
  { fullText, offset }: QueryAtCursor
): ISuggestionItem[] => {
  const lineStart = fullText.lastIndexOf('\n', offset - 1) + 1;
  const isOnEmptyLine = fullText.slice(lineStart, offset).trim() === '';

  return isOnEmptyLine
    ? suggestions.filter(({ category }) => category !== SuggestionCategory.NEW_LINE)
    : suggestions;
};

/**
 * Each with the text it takes the place of. This is the one place where that is worked out.
 * A suggestion takes the place of the word being typed, unless the code that made it says
 * otherwise: by a strategy (`replacementRangeStrategy`: the space before it, a value in
 * quotes, the whole query), or by the range itself (`rangeToReplace`) where only that code
 * can know it, as for a name in quotes. The code that reads specs has its own reading of the
 * word being typed, to match the spec with; it is not what is replaced: `status::` is one
 * word to it, and a type takes the place of what follows the `::`.
 *
 * The question marks of a control stay as they are typed: its name is written after them.
 */
const withReplacementRanges = (
  suggestions: ISuggestionItem[],
  place: CursorPlace,
  { innerText, fullText, offset, tokens }: QueryAtCursor
): ISuggestionItem[] =>
  place.kind === 'control'
    ? suggestions
    : attachReplacementRanges(innerText, suggestions, { fullText, offset, tokens });

/**
 * What is done to the suggestions of every place, in one place: their order, the rules that
 * hold whatever is offered, and the text each one takes the place of.
 */
export const finalizeSuggestions = (
  suggestions: ISuggestionItem[],
  place: CursorPlace,
  query: QueryAtCursor
): ISuggestionItem[] => {
  const ordered = orderForPlace(suggestions, place);
  const visible = withoutNewLineOnEmptyLine(ordered, query);

  return withReplacementRanges(visible, place, query);
};
