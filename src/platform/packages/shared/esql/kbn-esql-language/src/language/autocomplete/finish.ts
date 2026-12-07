/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ISuggestionItem } from '../../commands/registry/types';
import type { Place } from './place';
import type { AutocompleteRequest } from './request';
import { SuggestionCategory, SuggestionOrderingEngine } from './utils';
import { attachReplacementRanges } from './utils/prefix_range';
import type { SortingContext } from './utils/sorting/types';

const orderingEngine = new SuggestionOrderingEngine();

/** What the order of the items of a place goes by: inside a command, the command and its option. */
const orderedBy = (place: Place): SortingContext =>
  place.kind === 'inCommand'
    ? { command: place.command.name.toUpperCase(), location: place.option?.name.toUpperCase() }
    : { command: '' };

/** Whether nothing is written yet on the line the cursor is on. */
const isOnEmptyLine = ({ fullText, offset }: AutocompleteRequest): boolean =>
  fullText.slice(fullText.lastIndexOf('\n', offset - 1) + 1, offset).trim() === '';

/**
 * What every place has done to its items, in one place: their order, the rules that hold
 * whatever is offered, and the text each one takes the place of.
 */
export const finish = (
  items: ISuggestionItem[],
  place: Place,
  request: AutocompleteRequest
): ISuggestionItem[] => {
  const ordered = orderingEngine.sort(items, orderedBy(place));
  // A new line is not offered on a line that has nothing written on it yet.
  const visible = isOnEmptyLine(request)
    ? ordered.filter(({ category }) => category !== SuggestionCategory.NEW_LINE)
    : ordered;

  // The question marks of a control stay as they are typed: its name is written after them.
  if (place.kind === 'control') {
    return visible;
  }

  const { innerText, fullText, offset, tokens } = request;

  return attachReplacementRanges(innerText, visible, { fullText, offset, tokens });
};
