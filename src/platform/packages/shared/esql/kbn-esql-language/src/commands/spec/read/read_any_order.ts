/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { followsOf } from './follows';
import { countWritten, expectedFor } from './read_fixed';
import { readNodes } from './read_nodes';
import { expecting, isAtCursor, type Reading } from './reading';
import { depthOf, type SpecToken } from './tokens';
import type { AnyOrderNode, OptionalNode } from '../types';

/*
 * Parts that may each be left out and come in any order, each once: how they are read, and
 * how a part that may be left out is found to be written.
 */

type Place = Pick<Reading, 'tokens' | 'index'>;

/**
 * Whether a part that may be left out is written at a place: its keyword is. A word that
 * acts as one is a name for the grammar, so it is that word only where its symbol comes
 * after it, or nothing does yet: anywhere else it is a name like any other.
 */
export const isWrittenAt = (
  { nodes: [first, second] }: OptionalNode,
  place: Place,
  // Where the text goes on to its end, a word with nothing after it is a name too.
  isStillWritten = true
): boolean => {
  const written = countWritten(first, place);
  const next = place.tokens[place.index + written];

  return (
    written > 0 &&
    (first.kind !== 'word' ||
      second?.kind !== 'symbol' ||
      (!next && isStillWritten) ||
      next?.text === second.text)
  );
};

/** A part that may be left out, as it can start at the cursor: what comes after it can too. */
export const startingAtCursor = ({ nodes }: OptionalNode, reading: Reading): Reading =>
  expecting(reading, expectedFor(nodes[0], followsOf(nodes, 0)), 'written');

/** Whether a part is written somewhere in tokens that are all written, outside any brackets. */
const isWrittenIn = (clause: OptionalNode, tokens: SpecToken[]): boolean => {
  let depth = 0;

  return tokens.some((token, index) => {
    const isThere = depth === 0 && isWrittenAt(clause, { tokens, index }, false);

    depth += depthOf(token);

    return isThere;
  });
};

/**
 * Parts in any order, each once: the one whose keyword is written next is read, then the
 * ones that are left in turn. At the cursor, each one that is not written can start: not
 * one written after the cursor, nor one that is not written together with one that is.
 */
export const readAnyOrder = (
  node: AnyOrderNode,
  left: readonly OptionalNode[],
  reading: Reading
): Reading[] => {
  if (isAtCursor(reading)) {
    const after = reading.after?.() ?? [];
    const writtenAfter = left.filter((clause) => isWrittenIn(clause, after));
    const written = [...node.clauses.filter((clause) => !left.includes(clause)), ...writtenAfter];
    const isApart = (clause: OptionalNode) =>
      (node.apart ?? []).some(
        (pair) => pair.includes(clause) && pair.some((other) => written.includes(other))
      );
    const read = left
      .filter((clause) => !written.includes(clause) && !isApart(clause))
      .reduce((given, clause) => startingAtCursor(clause, given), reading);

    // Before one that is written right after the cursor, nothing that comes after them all
    // can come.
    return writtenAfter.some((clause) => isWrittenAt(clause, { tokens: after, index: 0 }, false))
      ? [{ ...read, outcome: 'cursor' }]
      : [read];
  }

  const next = left.find((clause) => isWrittenAt(clause, reading));
  const others = left.filter((clause) => clause !== next);

  if (!next) {
    return [reading];
  }

  return readNodes(next.nodes, reading).flatMap((read) => {
    if (read.outcome === 'written') {
      return readAnyOrder(node, others, read);
    }

    // The cursor is in the part.
    return [read];
  });
};
