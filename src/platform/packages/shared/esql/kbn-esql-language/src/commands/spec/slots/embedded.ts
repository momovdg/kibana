/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { findPipeOutsideQuotes } from '../../definitions/utils/shared';
import type { OfferContext, SlotOffer } from '../offer';
import type { ExpectedSlot } from '../reading';
import type { EmbeddedSlot, QueryLanguage } from '../slot_types';
import { depthOf, lex } from '../tokens';
import { promql } from './languages/promql';
import type { LanguageDefinition } from './languages/types';
import { offerAround } from './typed_word';

// Read when asked for: the languages are not all loaded when this file is.
const languages = (): Record<QueryLanguage, LanguageDefinition> => ({ promql });

const OPENS = '(';

const PLAIN_NAME = /^[A-Za-z_]\w*$/;

/** Where the command a query is written in ends: at the pipe after it, or with the text. */
const endOfCommand = ({ query, command }: OfferContext): number => {
  const pipe = findPipeOutsideQuotes(query, command.location.min);

  return pipe === -1 ? query.length : pipe;
};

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

  if (tokens[0]?.text !== OPENS || (closing !== -1 && closing !== tokens.length - 1)) {
    return start;
  }

  // The query starts with what is written first inside them.
  return closing === 1 ? undefined : tokens[1]?.start;
};

/**
 * What a query in another language offers: what its language takes at the cursor, given the
 * text of the query. The language reads all of it, to the end of the command: the word being
 * typed too, where it is more than a name. A name can be the start of the query as well.
 */
export const offerEmbedded = (
  { language }: EmbeddedSlot,
  expected: ExpectedSlot,
  context: OfferContext
): SlotOffer => {
  const { start: startOfWritten, isNamed = false } = expected;
  const { query, command, cursor, cursorPosition } = context;
  // A name being typed can still become anything a query starts with: the editor filters by
  // it. A word that is more than a name is the start of the query already.
  const isTypingName = cursor.word !== undefined && PLAIN_NAME.test(cursor.word.text);
  const start = startOfWritten ?? (isTypingName ? undefined : cursor.word?.start);
  const { offer } = languages()[language];
  const written = query.slice(command.location.min, cursorPosition);
  const end = endOfCommand(context);
  const from = start === undefined ? undefined : startInside(context, start, end);

  if (from === undefined) {
    const items = offer({
      written,
      needsBrackets: isNamed && start === undefined,
      context: context.context,
    });
    const name = isTypingName ? cursor.word?.text : undefined;
    // The name can be all of what starts the query too: once it is a column the editor
    // knows, what the language takes after it comes with it, next to the longer names.
    const isColumn = name !== undefined && context.context?.columns.has(name) === true;

    return offerAround(items, name, isColumn, [{ ...expected, start: cursor.word?.start }]);
  }

  const text = query.slice(from, end).trimEnd();

  return {
    items: offer({
      text,
      cursor: Math.max(0, Math.min(cursorPosition - from, text.length)),
      written,
      needsBrackets: false,
      context: context.context,
    }),
  };
};
