/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { Follows } from './follows';
import { expecting, invalid, isAtCursor, type Reading } from './reading';
import type { KeywordNode, SymbolNode, WordNode } from '../types';

export type FixedNode = KeywordNode | WordNode | SymbolNode;

const wordsOf = ({ text }: FixedNode): string[] => text.toUpperCase().split(' ');

/** How many of the words of a keyword are written next, one after the other. */
export const countWritten = (
  node: FixedNode,
  { tokens, index }: Pick<Reading, 'tokens' | 'index'>
): number => {
  const count = wordsOf(node).findIndex(
    (word, position) => tokens[index + position]?.text.toUpperCase() !== word
  );

  return count === -1 ? wordsOf(node).length : count;
};

/**
 * What can come at the cursor for it. A word is offered with what always follows it, and
 * what is left of a keyword of several words where its first words are written.
 */
export const expectedFor = (
  node: FixedNode,
  { followedBy, opensMap, filledWith: filled }: Follows,
  written = 0
) =>
  node.kind === 'symbol'
    ? node
    : {
        ...node,
        followedBy,
        ...(opensMap && { opensMap }),
        ...(filled && { filledWith: filled }),
        ...(written > 0 && { rest: wordsOf(node).slice(written).join(' ') }),
      };

/** A keyword, a word or a symbol is written as it is, in any case. */
export const readFixed = (node: FixedNode, reading: Reading): Reading => {
  const written = countWritten(node, reading);
  const read = { ...reading, index: reading.index + written };

  if (written === wordsOf(node).length) {
    return read;
  }

  // The cursor is before it, or in it: what is left of it is what comes next.
  if (!isAtCursor(read)) {
    return invalid(reading);
  }

  return expecting(
    read,
    node.kind === 'symbol'
      ? { ...node, ...(reading.namesColumn && { namesColumn: true }) }
      : expectedFor(node, reading, written)
  );
};
