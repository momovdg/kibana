/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { esqlCommandRegistry } from '../../commands';
import type { ISuggestionItem } from '../../commands/registry/types';
import type { CursorPlace } from './cursor_place';
import type { QueryAtCursor } from './query_at_cursor';
import { SuggestionCategory, SuggestionOrderingEngine } from './utils';
import { attachReplacementRanges } from './utils/prefix_range';

const orderingEngine = new SuggestionOrderingEngine();

// A command that is made of the parts of another says so, and is ordered as that one.
const orderedAs = (name: string): string =>
  esqlCommandRegistry.getCommandByName(name)?.metadata.orderedAs ?? name;

/** In the order of the place: inside a command, the one its command and its option give. */
const orderForPlace = (suggestions: ISuggestionItem[], place: CursorPlace): ISuggestionItem[] =>
  orderingEngine.sort(
    suggestions,
    place.kind === 'inCommand'
      ? {
          command: orderedAs(place.command.name).toUpperCase(),
          location: place.option?.name.toUpperCase(),
        }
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
 * Each with the text it takes the place of: the word being typed, unless the code that made
 * it says otherwise by a strategy (`replacementRangeStrategy`) or a range (`rangeToReplace`).
 * The word the code that reads specs matches with is not what is replaced: `status::` is one
 * word to it, and a type takes the place of what follows the `::`.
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

/** Orders the suggestions of any place, applies the rules that hold everywhere, and ranges them. */
export const finalizeSuggestions = (
  suggestions: ISuggestionItem[],
  place: CursorPlace,
  query: QueryAtCursor
): ISuggestionItem[] => {
  const ordered = orderForPlace(suggestions, place);
  const visible = withoutNewLineOnEmptyLine(ordered, query);

  return withReplacementRanges(visible, place, query);
};
