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
import { afterWritten, write } from '../../offer/format';
import type { OfferContext, SlotOffer } from '../../offer/offer';
import type { ExpectedSlot } from '../../read/reading';
import { endOfCommand } from '../../read/rest';
import type { EmbeddedSlot } from '../types';
import { depthOf, lex, OPENS_QUERY } from '../../read/tokens';
import { withControls } from '../controls';
import { languageOf } from './languages';
import { offerAround } from '../typed_word';

// A word of letters alone: it can still become anything a query starts with, a name or not.
const PLAIN_NAME = /^[A-Za-z_]\w*$/;

/**
 * Where a query starts, given where what is written of it does: inside its brackets, where
 * it is all in brackets. It is, where the bracket it starts with closes at its end, or is
 * not closed yet. Nowhere, where nothing is written in them.
 */
const startInside = (context: OfferContext, start: number, end: number): number | undefined => {
  const { query } = context;
  const tokens = lex(query).tokens.filter((token) => token.start >= start && token.end <= end);
  let depth = 0;
  const closing = tokens.findIndex((token) => {
    depth += depthOf(token);

    return depth === 0;
  });

  if (tokens[0]?.text !== OPENS_QUERY || (closing !== -1 && closing !== tokens.length - 1)) {
    return start;
  }

  // The query starts with what is written first inside them.
  return closing === 1 ? undefined : tokens[1]?.start;
};

// The pipe that ends the query is not a word of its language: it is spaced as every pipe is.
const asEnd = (item: ISuggestionItem): ISuggestionItem =>
  item.category === SuggestionCategory.PIPE ? { ...item, text: write(item.text, 'pipe') } : item;

/**
 * What a query in another language offers: what its language takes at the cursor, given the
 * text of the query. The language reads all of it, to the end of the command: the word being
 * typed too, where it is more than a name. A name can be the start of the query as well.
 */
export const offerEmbedded = async (
  { language }: EmbeddedSlot,
  expected: ExpectedSlot,
  context: OfferContext
): Promise<SlotOffer> => {
  const { start: startOfWritten, isNamed = false } = expected;
  const { query, cursor, cursorPosition, callbacks } = context;
  // A language says where a value of its query can be a control: it knows the ones there are.
  const { context: known } = withControls(context);
  // A name being typed can still become anything a query starts with: the editor filters by
  // it. A word that is more than a name is the start of the query already.
  const isTypingName = cursor.word !== undefined && PLAIN_NAME.test(cursor.word.text);
  const start = startOfWritten ?? (isTypingName ? undefined : cursor.word?.start);
  const { offer, isWholeName, replaces } = languageOf(language);
  const end = endOfCommand(query, cursorPosition, context.command, cursor);
  const from = start === undefined ? undefined : startInside(context, start, end);

  if (from === undefined) {
    // A query that is given a name is written in brackets. What starts a query is spaced as
    // a value of the command: inside its text, the language spaces what it offers.
    const starters = await offer({
      opensBrackets: isNamed && start === undefined,
      context: known,
      callbacks,
    });
    const items = starters.map((item) => ({
      ...item,
      text: afterWritten(item.text, 'value', cursor.position),
    }));
    const name = isTypingName ? cursor.word?.text : undefined;
    // The name can be all of what starts the query too: what the language takes after it
    // comes with it then, next to the longer names.
    const isWhole = name !== undefined && isWholeName(name, context.context);

    return offerAround(items, name, isWhole, [{ ...expected, start: cursor.word?.start }]);
  }

  const text = query.slice(from, end).trimEnd();
  const items = await offer({
    text,
    cursor: Math.max(0, Math.min(cursorPosition - from, text.length)),
    isPastText: cursorPosition - from > text.length,
    opensBrackets: false,
    context: known,
    callbacks,
  });
  const written = query.slice(from, cursorPosition);

  return {
    // The words of the query are the language's, not the ones the query around it is read
    // in: each item takes the place of what the language says it does.
    items: items.map(asEnd).map((item) =>
      item.rangeToReplace || item.replacementRangeStrategy
        ? item
        : {
            ...item,
            rangeToReplace: {
              start: cursorPosition - replaces(item, written),
              end: cursorPosition,
            },
          }
    ),
  };
};
