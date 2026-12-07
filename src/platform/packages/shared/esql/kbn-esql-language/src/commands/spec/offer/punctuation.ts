/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import {
  assignCompletionItem,
  commaCompleteItem,
  headerSemiColonCompleteItem,
  newLineCompleteItem,
  pipeCompleteItem,
} from '../../registry/complete_items';
import type { ISuggestionItem } from '../../registry/types';
import { format, kindOfSymbol } from './format';
import type { OfferContext } from './offer';
import type { Expected } from '../read/reading';
import { offerAtEnd, takesMore } from '../roles';
import { OPENS_QUERY } from '../read/tokens';
import type { SymbolText } from '../types';
import { isWrittenNext } from '../read/written_next';

/*
 * What stands between the parts of a command, and what ends it, as the editor offers them:
 * a symbol, the comma of a list, the end of the command.
 */

/**
 * A symbol of a spec, as the editor offers it: each one has its item. An `=` says that it
 * defines a column only where it does.
 */
export const symbolItem = (text: SymbolText, namesColumn = false): ISuggestionItem => {
  switch (text) {
    case '=':
      return namesColumn ? assignCompletionItem : { ...assignCompletionItem, detail: '' };
    case ',':
      return commaCompleteItem;
    // The next statement starts on the line below.
    case ';':
      return headerSemiColonCompleteItem;
  }
};

/** A symbol: one that is written right after the cursor is not written again. */
export const offerSymbol = (
  { text, namesColumn }: Extract<Expected, { kind: 'symbol' }>,
  context: OfferContext
): ISuggestionItem[] =>
  isWrittenNext(text, context)
    ? []
    : [format(symbolItem(text, namesColumn), kindOfSymbol(text), context.cursor.position)];

/**
 * The comma before the next item of a list: none where the list can take nothing more, nor
 * where one is written next.
 */
export const offerSeparator = async (
  { items }: Extract<Expected, { kind: 'separator' }>,
  context: OfferContext
): Promise<ISuggestionItem[]> => {
  const canGoOn = await Promise.all(items.map((slot) => takesMore(slot, context)));
  const isWritten = isWrittenNext(',', context);

  return !isWritten && (canGoOn.includes(true) || !items.length)
    ? [format(commaCompleteItem, 'separator', context.cursor.position)]
    : [];
};

/**
 * The end of a command: the next line, the pipe, and what the editor proposes after what it
 * ends with. A command does not end right before a bracket that opens: what is in it is a
 * part of the command. While a word is typed the command is not at its end: what the editor
 * proposes there takes the place of no word, so it waits for the word to be written.
 */
export const offerEnd = async (
  { after }: Extract<Expected, { kind: 'end' }>,
  context: OfferContext
): Promise<ISuggestionItem[]> =>
  isWrittenNext(OPENS_QUERY, context)
    ? []
    : [
        newLineCompleteItem,
        format(pipeCompleteItem, 'pipe', context.cursor.position),
        ...(context.cursor.word ? [] : await offerAtEnd(after, context)),
      ];
