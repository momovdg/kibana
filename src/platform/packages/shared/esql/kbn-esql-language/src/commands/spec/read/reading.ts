/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { SpecToken } from './tokens';
import type { KeywordNode, SlotNode, SymbolNode, SymbolText, WordNode } from '../types';

/** A slot the spec allows at the cursor. */
export interface ExpectedSlot {
  kind: 'slot';
  slot: SlotNode;
  /** What is already written for the slot, where it comes more than once. */
  listed: string[];
  /** The symbol that comes right after it, where there is one. */
  followedBy?: SymbolText;
  /** It ends an item of a list: a comma can come right after it. */
  endsItem?: boolean;
  /** A name is given to it: a new name and its symbol are written right before it. */
  isNamed?: boolean;
  /** For a new name: the slot of what it is the name of. */
  naming?: SlotNode;
  /** Where what is written of it starts in the query, where something is. */
  start?: number;
  /** What can come once its value is whole, which only the code that offers it can tell. */
  then?: Expected[];
  /** What the spec allows after the word being typed, once that word is all of its value. */
  afterWord?: Expected[];
}

/** What the spec allows at the cursor. */
export type Expected =
  | ExpectedSlot
  /** A keyword, or a word that acts as one, with what is left of it to write (`rest`). */
  | ((KeywordNode | WordNode) & {
      followedBy?: SymbolText;
      /** A map is what always follows it: it comes with the braces of that map. */
      opensMap?: boolean;
      /** A text to fill in is what its symbol is always followed by: it comes with that too. */
      filledWith?: FilledWith;
      rest?: string;
    })
  /** A symbol. An `=` says what it does where it gives a column its name. */
  | (SymbolNode & { namesColumn?: boolean })
  /** The comma before the next item of a list, with the slots an item can start with. */
  | { kind: 'separator'; items: SlotNode[] }
  /** The end of the command, with the slot of the value it ends after where there is one. */
  | { kind: 'end'; after?: SlotNode };

/** The text to fill in after `word =`, and the keyword that closes the clause, if any. */
export interface FilledWith {
  text: string;
  closedBy?: string;
}

/** A value that is written, with the slot it is read as. */
export interface WrittenValue {
  slot: SlotNode;
  text: string;
  /** The name given to it, where one is, as `name = value`. */
  name?: string;
  /** For a new name: the slot of what it is the name of, as the value in `name = value`. */
  naming?: SlotNode;
  /** How many tokens are read before it. */
  index: number;
  /** How many tokens are read once it is. */
  end: number;
}

/** How reading a part ended: all written, the cursor is in it, or the text does not follow it. */
export type Outcome = 'written' | 'cursor' | 'invalid';

/** One way to read the tokens by the spec, as far as it goes. */
export interface Reading {
  tokens: SpecToken[];
  /** What is written of the command after the cursor, read when a part asks for it. */
  after?: () => SpecToken[];
  /** The keywords, words and symbols of the spec: what ends a value. */
  fixed: ReadonlySet<string>;
  /** Of those, the words that are names for the grammar: one can be the value of a name. */
  nameWords: ReadonlySet<string>;
  /** How many tokens are read. */
  index: number;
  outcome: Outcome;
  /** What can come at the cursor, in the order of the spec. */
  expected: Expected[];
  /** The values read, each with its slot. */
  written: WrittenValue[];
  /** The symbol right after the part being read, where there is one. */
  followedBy?: SymbolText;
  /** A map comes right after the part being read. */
  opensMap?: boolean;
  /** The part being read ends an item of a list: a comma can come right after it. */
  endsItem?: boolean;
  /** A text to fill in comes right after the symbol that follows the part being read. */
  filledWith?: FilledWith;
  /** The part being read is given a name: a new name and its symbol are read right before it. */
  isNamed?: boolean;
  /** The part being read is the `=` that gives a column its name. */
  namesColumn?: boolean;
  /** The part being read is a new name: the slot of what it is the name of. */
  naming?: SlotNode;
  /** An expression reaching the cursor is read as if it were whole, to see what would follow. */
  pending?: boolean;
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

/** The reading, with a value that is written from where it is up to a token. */
export const withValue = (reading: Reading, slot: SlotNode, end: number): Reading => {
  const { tokens, index, written, isNamed } = reading;
  const naming = slot.role === 'newName' ? reading.naming : undefined;
  const text = tokens
    .slice(index, end)
    .map((token) => token.text)
    .join('');
  // The name is the value read right before: the symbol between the two is no value.
  const name = isNamed ? written[written.length - 1]?.text : undefined;

  return {
    ...reading,
    index: end,
    written: [...written, { slot, text, name, naming, index, end }],
  };
};

/** What is written on its own for a slot of a list: what is given a name does not count. */
export const listedFor = (slot: SlotNode, { written }: Reading): string[] =>
  written.filter((value) => value.slot === slot && !value.name).map(({ text }) => text);
