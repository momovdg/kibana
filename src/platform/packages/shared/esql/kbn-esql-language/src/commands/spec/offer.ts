/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ESQLAstAllCommands } from '@elastic/esql/types';
import {
  commaCompleteItem,
  newLineCompleteItem,
  pipeCompleteItem,
} from '../registry/complete_items';
import type { ICommandCallbacks, ICommandContext, ISuggestionItem } from '../registry/types';
import type { Cursor } from './cursor';
import { beforeSymbol, format, kindOfSymbol } from './format';
import { buildKeywordItem } from './keyword';
import type { Expected } from './reading';
import type { References } from './references';
import { offerAtEnd, offerSlot, takesMore } from './slots/roles';
import { isWrittenNext, symbolItem, symbolWrittenAfter } from './written_next';

/** The cursor, as an offer reads it. */
type OfferCursor = Omit<Cursor, 'hasUnreadText'> & Partial<Pick<Cursor, 'hasUnreadText'>>;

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
  /**
   * The slot cannot tell whether the word is all of a value: the editor shows what follows
   * it once the word is a column it knows.
   */
  afterWordIfColumn?: true;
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
  context: OfferContext,
  ifColumn = false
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

  return (await offerAll(expected, afterIt)).map((item) => ({
    ...item,
    preserveTypedPrefix: true,
    ...(ifColumn && { requiresExistingColumnMatch: true }),
  }));
};

/** The suggestions for one thing the spec allows at the cursor, by what kind of thing it is. */
export async function offer(given: Expected, context: OfferContext): Promise<ISuggestionItem[]> {
  const { position } = context.cursor;
  // What comes with a symbol does not write it again where it is written already.
  const written = symbolWrittenAfter(given, context);
  const expected = written ? { ...given, followedBy: undefined } : given;

  switch (expected.kind) {
    case 'slot': {
      const {
        items,
        then = [],
        afterWord = [],
        afterWordIfColumn,
      } = await offerSlot(expected, context);

      return [
        ...(written ? items.map((item) => beforeSymbol(item, written)) : items),
        ...(await offerAll(then, context)),
        ...(await offerAfterWord(afterWord, context, afterWordIfColumn)),
      ];
    }
    case 'keyword':
    case 'word':
      return [buildKeywordItem(expected, position)];
    case 'symbol':
      // A symbol that is written right after the cursor is not written again.
      return isWrittenNext(expected.text, context)
        ? []
        : [
            format(
              symbolItem(expected.text, expected.namesColumn),
              kindOfSymbol(expected.text),
              position
            ),
          ];
    case 'separator': {
      // No comma where the list can take nothing more, nor where one is written next.
      const canGoOn = await Promise.all(expected.items.map((slot) => takesMore(slot, context)));

      const isWritten = isWrittenNext(',', context);

      return !isWritten && (canGoOn.includes(true) || !expected.items.length)
        ? [format(commaCompleteItem, 'separator', position)]
        : [];
    }
    case 'end':
      // A command does not end right before a bracket that opens: what is in it is a part
      // of the command.
      return isWrittenNext('(', context)
        ? []
        : [
            newLineCompleteItem,
            format(pipeCompleteItem, 'pipe', position),
            ...(await offerAtEnd(expected.after, context)),
          ];
  }
}
