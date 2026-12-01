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
import { format } from './format';
import { buildKeywordItem } from './keyword';
import type { Expected, ExpectedSlot } from './reading';
import { offerColumns } from './slots/column';
import { offerConstants } from './slots/constant';
import { offerExpressions } from './slots/expression';
import { offerNewName } from './slots/new_name';

/** What an offer can read: the query and its command, what the editor knows, the cursor. */
export interface OfferContext {
  query: string;
  command: ESQLAstAllCommands;
  callbacks?: ICommandCallbacks;
  context?: ICommandContext;
  cursorPosition: number;
  /** What is being typed at the cursor. */
  typed: string;
  /** How many brackets are open at the cursor. */
  openBrackets: number;
  /** The cursor is right against something written, with nothing being typed. */
  followsWord: boolean;
  /** The token that ends right at the cursor, where there is one. */
  touching?: string;
}

export type Offer = Promise<ISuggestionItem[]> | ISuggestionItem[];

const offerSlot = (expected: ExpectedSlot, context: OfferContext): Offer => {
  const { slot, listed, followedBy } = expected;

  switch (slot.role) {
    case 'column':
      return offerColumns(slot, listed, context);
    case 'constant':
      return offerConstants(slot, listed, context);
    case 'newName':
      return offerNewName(followedBy, context);
    case 'expression':
      return offerExpressions(slot, expected, context, offer);
  }
};

/** The suggestions for one thing the spec allows at the cursor, by what kind of thing it is. */
export function offer(expected: Expected, context: OfferContext): Offer {
  const { followsWord } = context;

  switch (expected.kind) {
    case 'slot':
      return offerSlot(expected, context);
    case 'keyword':
    case 'word':
      return [buildKeywordItem(expected, context)];
    case 'symbol':
      return [format(assignCompletionItem, 'assignment', { followsWord })];
    case 'separator':
      return [format(commaCompleteItem, 'separator', { followsWord })];
    case 'end':
      return [newLineCompleteItem, format(pipeCompleteItem, 'pipe', { followsWord })];
  }
}
