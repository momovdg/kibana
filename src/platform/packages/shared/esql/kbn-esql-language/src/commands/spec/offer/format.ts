/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { ReplacementRangeStrategyKind } from '../../../language/autocomplete/utils/prefix_range';
import { withAutoSuggest } from '../../definitions/utils/autocomplete/helpers';
import type { ISuggestionItem } from '../../registry/types';
import type { CursorPosition } from '../read/cursor';
import type { SymbolText } from '../types';

/*
 * How what the editor inserts is spaced, so that a query reads the same whatever command is
 * being written. It is decided here, by the kind of thing inserted, and nowhere else: the
 * code that offers something says what it is, not how it is spaced.
 */

/** Whether a space stands before and after a kind of thing. */
interface Spacing {
  before: boolean;
  after: boolean;
}

/**
 * The kinds of thing a spec has, each with its spacing. A new kind (a bracket, a brace) is a
 * line here.
 */
const SPACING = {
  /** A value on its own: a column, a constant, a name. */
  value: { before: true, after: true },
  /** A value of a list: the comma that can follow sticks to it. */
  listed: { before: true, after: false },
  keyword: { before: true, after: true },
  /** The `=` between a name and what it is given. */
  assignment: { before: true, after: true },
  /** The comma of a list: it sticks to the word before it. */
  separator: { before: false, after: true },
  pipe: { before: true, after: true },
  /** The `;` that ends a statement: it sticks to what it ends. */
  terminator: { before: false, after: false },
  /** A text for the user to fill in: the cursor stays on it. */
  filled: { before: true, after: false },
} as const satisfies Record<string, Spacing>;

export type Inserted = keyof typeof SPACING;

/** A text with the space that follows a thing of its kind. */
export const write = (text: string, kind: Inserted): string =>
  SPACING[kind].after ? `${text} ` : text;

/** What a text is written in. */
export const QUOTE = '"';

/** A text as it is written: in quotes. */
export const quoted = (text: string): string => `${QUOTE}${text}${QUOTE}`;

/** Whether something written is a text, or the start of one: it opens with a quote. */
export const isText = (written: string | undefined): boolean => written?.startsWith(QUOTE) === true;

/** The braces of a map as the editor writes them: the cursor is left between them. */
export const BRACES = '{ $0 }';

/** The brackets of a query as the editor writes them: the cursor is left between them. */
export const BRACKETS = '($0)';

/**
 * A text as it starts right against something written: with a space, where a thing of its
 * kind has one before it.
 */
export const afterWritten = (text: string, kind: Inserted, position: CursorPosition): string =>
  SPACING[kind].before && position === 'after_written' && !text.startsWith(' ') ? ` ${text}` : text;

/**
 * An item as the editor inserts it: spaced by the rule of its kind, whatever spacing it came
 * with, and the suggestions open again after it. Right against something written, what has a
 * space before it starts with one; after a space, what sticks to the word before it takes the
 * place of that space.
 */
export const format = (
  item: ISuggestionItem,
  kind: Inserted,
  position: CursorPosition = 'at_start'
): ISuggestionItem => {
  const { before } = SPACING[kind];
  // A line that an item ends with is a part of it, as the one after a `;`.
  const text = write(item.text.replace(/^ +| +$/g, ''), kind);

  return withAutoSuggest({
    ...item,
    text: afterWritten(text, kind, position),
    ...(!before &&
      position === 'at_start' && {
        replacementRangeStrategy: { kind: ReplacementRangeStrategyKind.TRAILING_WHITESPACE },
      }),
  });
};

/** How each symbol of a spec is spaced: as which kind of thing. */
const SYMBOL_KINDS: Record<SymbolText, Inserted> = {
  '=': 'assignment',
  ',': 'separator',
  ';': 'terminator',
};

export const kindOfSymbol = (symbol: SymbolText): Inserted => SYMBOL_KINDS[symbol];

/**
 * An item right before a symbol that is written already: where that symbol sticks to what is
 * before it, the item leaves no space there.
 */
export const beforeSymbol = (item: ISuggestionItem, symbol: SymbolText): ISuggestionItem =>
  SPACING[kindOfSymbol(symbol)].before ? item : { ...item, text: item.text.trimEnd() };

/** An item that is always followed by a symbol, as a name by its `=`, with that symbol. */
export const withSymbol = (
  item: ISuggestionItem,
  symbol: SymbolText | undefined
): ISuggestionItem => {
  if (!symbol) {
    return item;
  }

  const kind = kindOfSymbol(symbol);
  // A symbol that sticks to the word before it takes the place of the space after the item.
  const text = SPACING[kind].before ? item.text : item.text.trimEnd();

  return { ...item, text: text + write(symbol, kind) };
};
