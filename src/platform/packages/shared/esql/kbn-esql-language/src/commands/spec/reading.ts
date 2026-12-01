/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { SpecToken } from './tokens';
import type { Keyword, KeywordNode, SlotNode, SymbolNode, SymbolText, WordNode } from './types';

/** What the spec allows at the cursor. */
export type Expected =
  /**
   * A slot, with what is already written of it where it is a list, the keyword it comes after
   * where there is one, and the symbol that comes right after it where there is one.
   */
  | { kind: 'slot'; slot: SlotNode; listed: string[]; after?: Keyword; followedBy?: SymbolText }
  /** A keyword, or a word that acts as one, with the symbol right after it where there is one. */
  | ((KeywordNode | WordNode) & { followedBy?: SymbolText })
  | SymbolNode
  /** The comma before the next item of a list. */
  | { kind: 'separator' }
  | { kind: 'end' };

/** A value that is written, with the slot it is read as. */
export interface WrittenValue {
  slot: SlotNode;
  text: string;
}

/**
 * How reading a part of the spec ended: it is all written, or the cursor is in it and nothing
 * after it can come yet, or the text does not follow it.
 */
export type Outcome = 'written' | 'cursor' | 'invalid';

/**
 * One way to read the tokens by the spec, as far as it goes. Where the spec has a choice, the
 * tokens are read each way, so there are several.
 */
export interface Reading {
  tokens: SpecToken[];
  /** The keywords and symbols of the spec: one of them is never the value of a slot. */
  fixed: ReadonlySet<string>;
  /** How many tokens are read. */
  index: number;
  outcome: Outcome;
  /** What can come at the cursor, in the order of the spec. */
  expected: Expected[];
  /** The values read, each with its slot. */
  written: WrittenValue[];
  /** The last keyword read. */
  keyword?: Keyword;
  /** The symbol right after the part being read, where there is one. */
  followedBy?: SymbolText;
}

export const isAtCursor = ({ tokens, index }: Reading): boolean => index >= tokens.length;

export const nextToken = ({ tokens, index }: Reading): SpecToken | undefined => tokens[index];

/** The reading, with something more that can come at the cursor. */
export const expecting = (
  reading: Reading,
  expected: Expected,
  outcome: Outcome = 'cursor'
): Reading => ({ ...reading, outcome, expected: [...reading.expected, expected] });

export const invalid = (reading: Reading): Reading => ({ ...reading, outcome: 'invalid' });
