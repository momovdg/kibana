/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ESQLAstAllCommands } from '@elastic/esql/types';
import type { ICommandCallbacks, ICommandContext, ISuggestionItem } from '../../registry/types';
import { ReplacementRangeStrategyKind } from '../../../language/autocomplete/utils/prefix_range';
import type { Cursor } from '../read/cursor';
import { beforeSymbol } from './format';
import { buildKeywordItem } from './keyword';
import type { Expected } from '../read/reading';
import type { References } from '../read/references';
import { offerEnd, offerSeparator, offerSymbol } from './punctuation';
import { offerSlot } from '../roles';
import { isKeywordWrittenNext, symbolWrittenAfter } from '../read/written_next';

/** The cursor, as an offer reads it. */
type OfferCursor = Omit<Cursor, 'hasUnreadText' | 'isInText'> &
  Partial<Pick<Cursor, 'hasUnreadText' | 'isInText'>>;

/** What an offer can read: the query and its command, what the editor knows, the cursor. */
export interface OfferContext {
  query: string;
  command: ESQLAstAllCommands;
  callbacks?: ICommandCallbacks;
  context?: ICommandContext;
  cursorPosition: number;
  cursor: OfferCursor;
  /** What is written in the command for each slot, wherever it is written. */
  references: References;
  /** The same, as it reads with the cursor somewhere else in what is written. */
  readReferences: (cursor: OfferCursor) => References;
}

/**
 * What a slot offers: its own items, and of what the spec has after it, what can come now.
 * Only the slot can tell: an expression has to be whole, a word has to be all of a value.
 */
export interface SlotOffer {
  items: ISuggestionItem[];
  then?: Expected[];
  afterWord?: Expected[];
  /** The word being typed is all of a value of the slot. */
  isWordWhole?: true;
}

export const offerAll = async (
  expected: Expected[],
  context: OfferContext
): Promise<ISuggestionItem[]> =>
  (await Promise.all(expected.map((item) => offer(item, context)))).flat();

/**
 * What comes after the word being typed, offered with it: one choice ends the word and goes
 * on. It is offered as it would be with the word written, and the cursor right after it.
 */
const offerAfterWord = async (
  expected: Expected[],
  context: OfferContext
): Promise<ISuggestionItem[]> => {
  const { word, tokens } = context.cursor;

  if (!word || !expected.length) {
    return [];
  }

  const cursor: OfferCursor = {
    ...context.cursor,
    tokens: [...tokens, word],
    word: undefined,
    position: 'after_written',
  };
  const afterIt = { ...context, cursor, references: context.readReferences(cursor) };

  return (await offerAll(expected, afterIt)).map(
    ({ rangeToReplace, replacementRangeStrategy: strategy, ...item }) => ({
      ...item,
      // What is to be written right after the word comes with the word, and the two take its
      // place: a place of its own is kept only where it is another one, and no space is
      // written before it to take the place of.
      ...(rangeToReplace && rangeToReplace.start !== rangeToReplace.end && { rangeToReplace }),
      ...(strategy &&
        strategy.kind !== ReplacementRangeStrategyKind.TRAILING_WHITESPACE && {
          replacementRangeStrategy: strategy,
        }),
      preserveTypedPrefix: true,
    })
  );
};

/** What one thing the spec allows at the cursor offers, and whether the word typed is all of it. */
interface Offered {
  items: ISuggestionItem[];
  isWordWhole?: true;
}

/**
 * What is offered at the cursor, of all the spec allows there. Where the word being typed is
 * all of a value, it is what its slot offers alone: what follows the word, with it, and the
 * longer names it can still go on to be. Anything else would take the place of the word.
 */
export const offerAtCursor = async (
  expected: Expected[],
  context: OfferContext
): Promise<ISuggestionItem[]> => {
  const offered = await Promise.all(expected.map((item) => offerOne(item, context)));
  const whole = offered.filter(({ isWordWhole }) => isWordWhole);

  return (whole.length ? whole : offered).flatMap(({ items }) => items);
};

/** The suggestions for one thing the spec allows at the cursor, by what kind of thing it is. */
export async function offer(given: Expected, context: OfferContext): Promise<ISuggestionItem[]> {
  return (await offerOne(given, context)).items;
}

async function offerOne(given: Expected, context: OfferContext): Promise<Offered> {
  const { position } = context.cursor;
  // What comes with a symbol does not write it again where it is written already.
  const written = symbolWrittenAfter(given, context);
  const expected = written ? { ...given, followedBy: undefined } : given;

  switch (expected.kind) {
    case 'slot': {
      const offered = await offerSlot(expected, context);
      const { items, then = [], afterWord = [], isWordWhole } = offered;

      return {
        items: [
          ...(written ? items.map((item) => beforeSymbol(item, written)) : items),
          ...(await offerAll(then, context)),
          ...(await offerAfterWord(afterWord, context)),
        ],
        isWordWhole,
      };
    }
    case 'keyword':
    case 'word':
      // One that is written right after the cursor is not written again.
      return {
        items: isKeywordWrittenNext(expected.rest ?? expected.text, context)
          ? []
          : [buildKeywordItem(expected, position)],
      };
    case 'symbol':
      return { items: await offerSymbol(expected, context) };
    case 'separator':
      return { items: await offerSeparator(expected, context) };
    case 'end':
      return { items: await offerEnd(expected, context) };
  }
}
