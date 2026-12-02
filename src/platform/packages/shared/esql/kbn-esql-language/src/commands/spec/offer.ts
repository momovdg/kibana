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
  assignCompletionItem,
  commaCompleteItem,
  newLineCompleteItem,
  pipeCompleteItem,
} from '../registry/complete_items';
import type { ICommandCallbacks, ICommandContext, ISuggestionItem } from '../registry/types';
import type { Cursor } from './cursor';
import { format, kindOfSymbol } from './format';
import { buildKeywordItem } from './keyword';
import type { Expected, ExpectedSlot } from './reading';
import type { References } from './references';
import type { SymbolText } from './types';
import { offerColumns } from './slots/column';
import { offerConstants } from './slots/constant';
import { offerEntities } from './slots/entity';
import { offerExpression } from './slots/expression';
import { offerMap } from './slots/map';
import { offerNewName } from './slots/new_name';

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

/** A symbol of a spec, as the editor offers it: each one has its item. */
const symbolItem = (text: SymbolText): ISuggestionItem => {
  switch (text) {
    case '=':
      return assignCompletionItem;
    case ',':
      return commaCompleteItem;
  }
};

const offerSlot = (
  expected: ExpectedSlot,
  context: OfferContext
): Promise<SlotOffer> | SlotOffer => {
  const { slot, listed } = expected;

  switch (slot.role) {
    case 'column':
      return offerColumns(slot, expected, context);
    case 'constant':
      return { items: offerConstants(slot, listed, context) };
    case 'entity':
      return offerEntities(slot, context).then((items) => ({ items }));
    case 'map':
      return offerMap(slot, expected, context).then((items) => ({ items }));
    case 'newName':
      return { items: offerNewName(slot, expected, context) };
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
 * on. The editor shows these once the word is a column it knows.
 */
const offerAfterWord = async (
  expected: Expected[],
  context: OfferContext
): Promise<ISuggestionItem[]> => {
  const afterIt = { ...context.cursor, word: undefined, position: 'after_written' as const };
  const items = await offerAll(expected, { ...context, cursor: afterIt });

  return items.map((item) => ({
    ...item,
    preserveTypedPrefix: true,
    requiresExistingColumnMatch: true,
  }));
};

/** The suggestions for one thing the spec allows at the cursor, by what kind of thing it is. */
export async function offer(expected: Expected, context: OfferContext): Promise<ISuggestionItem[]> {
  const { position } = context.cursor;

  switch (expected.kind) {
    case 'slot': {
      const { items, then = [], afterWord = [] } = await offerSlot(expected, context);

      return [
        ...items,
        ...(await offerAll(then, context)),
        ...(await offerAfterWord(afterWord, context)),
      ];
    }
    case 'keyword':
    case 'word':
      return [buildKeywordItem(expected, position)];
    case 'symbol':
      return [format(symbolItem(expected.text), kindOfSymbol(expected.text), position)];
    case 'separator':
      return [format(commaCompleteItem, 'separator', position)];
    case 'end':
      return [newLineCompleteItem, format(pipeCompleteItem, 'pipe', position)];
  }
}
