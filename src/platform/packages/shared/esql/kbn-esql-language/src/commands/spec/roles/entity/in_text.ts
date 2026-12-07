/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { ReplacementRangeStrategyKind } from '../../../../language/autocomplete/utils/prefix_range';
import type { ISuggestionItem } from '../../../registry/types';
import { isText, QUOTE } from '../../offer/format';
import type { OfferContext } from '../../offer/offer';
import type { EntitySlot } from '../../types';

/*
 * A list of entities written as one text in quotes, with the commas in it, as `"a, b"`:
 * what a slot that says so offers inside the quotes, and what it no longer does outside them.
 */

/** A list written in one text whose quote is still open: its items, and the one being typed. */
interface OpenText {
  listed: string[];
  typed: string;
}

/** The text in a quote that is open at the cursor, right after what is read of the command. */
export const openTextAt = ({
  query,
  cursor,
  cursorPosition,
}: OfferContext): OpenText | undefined => {
  const last = cursor.tokens[cursor.tokens.length - 1];
  const unread = last ? query.slice(last.end, cursorPosition).trimStart() : '';

  if (!isText(unread)) {
    return undefined;
  }

  const items = unread.slice(QUOTE.length).split(',');

  return {
    listed: items.slice(0, -1).map((item) => item.trim()),
    typed: items[items.length - 1].trimStart(),
  };
};

/**
 * The entities a list in one text can still take, each as its name alone: it takes the place
 * of what is typed of it, and the text goes on after it.
 */
export const offerInText = (
  entities: ISuggestionItem[],
  { listed, typed }: OpenText,
  { cursorPosition }: OfferContext
): ISuggestionItem[] =>
  entities
    .filter(({ label }) => !listed.includes(label))
    .map((item) => ({
      ...item,
      text: item.label,
      replacementRangeStrategy: {
        kind: ReplacementRangeStrategyKind.WHOLE_SCOPE,
        scopeText: typed,
        startOffset: cursorPosition - typed.length,
      },
    }));

/** Whether the list of a slot is written as one text already: its commas are in the quotes. */
export const isWrittenInOneText = (slot: EntitySlot, { references }: OfferContext): boolean =>
  slot.inOneText === true &&
  references.writtenFor(slot).some(({ expression }) => isText(expression));
