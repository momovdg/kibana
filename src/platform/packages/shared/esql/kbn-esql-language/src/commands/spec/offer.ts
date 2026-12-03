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
import type { Expected, ExpectedSlot } from './reading';
import type { References } from './references';
import { isWrittenNext, symbolItem, symbolWrittenAfter } from './symbols';
import type { SlotNode } from './types';
import { offerColumns } from './slots/column';
import { offerConstants } from './slots/constant';
import { offerEntities } from './slots/entity';
import { offerExpression } from './slots/expression';
import { offerMap } from './slots/map';
import { offerNewName } from './slots/new_name';
import { offerSubquery } from './slots/subquery';

/** What an offer can read: the query and its command, what the editor knows, the cursor. */
export interface OfferContext {
  query: string;
  command: ESQLAstAllCommands;
  callbacks?: ICommandCallbacks;
  context?: ICommandContext;
  cursorPosition: number;
  cursor: Omit<Cursor, 'hasUnreadText'>;
  /** What is written in the command for the slots other slots point at. */
  references: References;
}

/**
 * What a slot offers: its own items, and of what the spec has after it, what can come now.
 * Only the slot can tell: an expression has to be whole, a word has to be all of a value.
 */
export interface SlotOffer {
  items: ISuggestionItem[];
  then?: Expected[];
  afterWord?: Expected[];
}

const offerSlot = (
  expected: ExpectedSlot,
  context: OfferContext
): Promise<SlotOffer> | SlotOffer => {
  const { slot } = expected;

  switch (slot.role) {
    case 'column':
      return offerColumns(slot, expected, context);
    case 'constant':
      return offerConstants(slot, expected, context);
    case 'entity':
      return offerEntities(slot, expected, context).then((items) => ({ items }));
    case 'map':
      return offerMap(slot, expected, context).then((items) => ({ items }));
    case 'newName':
      return { items: offerNewName(slot, expected, context) };
    case 'subquery':
      return { items: offerSubquery(expected) };
    case 'expression':
      return offerExpression(slot, expected, context);
  }
};

export const offerAll = async (
  expected: Expected[],
  context: OfferContext
): Promise<ISuggestionItem[]> =>
  (await Promise.all(expected.map((item) => offer(item, context)))).flat();

/**
 * What comes after the word being typed, offered with it: one choice ends the word and goes
 * on. Where the word is a name, the editor shows these once it is a column it knows; a
 * literal that is written whole is known to be one.
 */
const offerAfterWord = async (
  expected: Expected[],
  { role }: SlotNode,
  context: OfferContext
): Promise<ISuggestionItem[]> => {
  const afterIt = { ...context.cursor, word: undefined, position: 'after_written' as const };
  const items = await offerAll(expected, { ...context, cursor: afterIt });

  return items.map((item) => ({
    ...item,
    preserveTypedPrefix: true,
    ...(role !== 'constant' && { requiresExistingColumnMatch: true }),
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
      const { items, then = [], afterWord = [] } = await offerSlot(expected, context);

      return [
        ...(written ? items.map((item) => beforeSymbol(item, written)) : items),
        ...(await offerAll(then, context)),
        ...(await offerAfterWord(afterWord, expected.slot, context)),
      ];
    }
    case 'keyword':
    case 'word':
      return [buildKeywordItem(expected, position)];
    case 'symbol':
      // A symbol that is written right after the cursor is not written again.
      return isWrittenNext(expected.text, context)
        ? []
        : [format(symbolItem(expected.text), kindOfSymbol(expected.text), position)];
    case 'separator':
      return [format(commaCompleteItem, 'separator', position)];
    case 'end':
      return [newLineCompleteItem, format(pipeCompleteItem, 'pipe', position)];
  }
}
