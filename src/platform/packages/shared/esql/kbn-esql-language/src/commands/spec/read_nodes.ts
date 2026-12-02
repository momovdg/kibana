/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { followsOf, type Follows } from './follows';
import { isGivenName, slotNamedBy } from './named';
import { isSeparator, readSlot } from './read_slot';
import { expecting, invalid, isAtCursor, listedFor, nextToken, type Reading } from './reading';
import type {
  ChoiceNode,
  KeywordNode,
  OptionalNode,
  SpecNode,
  SymbolNode,
  WordNode,
} from './types';

type FixedNode = KeywordNode | WordNode | SymbolNode;

const wordsOf = ({ text }: FixedNode): string[] => text.toUpperCase().split(' ');

/** How many of the words of a keyword are written next, one after the other. */
const countWritten = (node: FixedNode, { tokens, index }: Reading): number => {
  const count = wordsOf(node).findIndex(
    (word, position) => tokens[index + position]?.text.toUpperCase() !== word
  );

  return count === -1 ? wordsOf(node).length : count;
};

/**
 * What can come at the cursor for it. A word is offered with what always follows it, and
 * what is left of a keyword of several words where its first words are written.
 */
const expectedFor = (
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
        ...(node.kind === 'word' && filled && { filledWith: filled }),
        ...(written > 0 && { rest: wordsOf(node).slice(written).join(' ') }),
      };

/** A keyword, a word or a symbol is written as it is, in any case. */
const readFixed = (node: FixedNode, reading: Reading): Reading => {
  const written = countWritten(node, reading);
  const read = { ...reading, index: reading.index + written };

  if (written === wordsOf(node).length) {
    return read;
  }

  // The cursor is before it, or in it: what is left of it is what comes next.
  return isAtCursor(read) ? expecting(read, expectedFor(node, reading, written)) : invalid(reading);
};

/** A part that may be left out is there when its keyword is written. */
const readOptional = ({ nodes }: OptionalNode, reading: Reading): Reading[] => {
  const [first] = nodes;

  // It can start at the cursor, and so can what comes after it.
  if (isAtCursor(reading)) {
    return [expecting(reading, expectedFor(first, followsOf(nodes, 0)), 'written')];
  }

  return countWritten(first, reading) > 0 ? readNodes(nodes, reading) : [reading];
};

/** Each form the text follows is a way to read it. */
const readChoice = ({ forms }: ChoiceNode, reading: Reading): Reading[] =>
  forms.flatMap((form) => readNodes(form, reading));

/** A list of columns that is `*` alone has nothing after that `*`. */
const isClosedList = (node: SpecNode, reading: Reading): boolean =>
  node.kind === 'slot' &&
  node.role === 'column' &&
  node.list?.wildcard === 'alone' &&
  listedFor(node, reading).includes('*');

/** Something once, then again after each comma: the items of a list, while it can go on. */
const readRepeated = (
  readItem: (reading: Reading) => Reading[],
  reading: Reading,
  isClosed: (read: Reading) => boolean = () => false
): Reading[] =>
  readItem(reading).flatMap((read) => {
    if (read.outcome !== 'written' || isClosed(read)) {
      return [read];
    }
    // It can go on after any of its items.
    if (isAtCursor(read)) {
      return [expecting(read, { kind: 'separator' }, 'written')];
    }

    return isSeparator(nextToken(read))
      ? readRepeated(readItem, { ...read, index: read.index + 1 }, isClosed)
      : [read];
  });

const readNode = (node: SpecNode, reading: Reading): Reading[] => {
  switch (node.kind) {
    case 'slot':
      return 'list' in node && node.list
        ? readRepeated(
            (item) => readSlot(node, item),
            reading,
            (read) => isClosedList(node, read)
          )
        : readSlot(node, reading);
    case 'keyword':
    case 'word':
    case 'symbol':
      return [readFixed(node, reading)];
    case 'optional':
      return readOptional(node, reading);
    case 'choice':
      return readChoice(node, reading);
    case 'repeat':
      return readRepeated((item) => readNodes(node.nodes, item), reading);
  }
};

/**
 * Reads the parts of a spec in order, each way the text can be read: a reading goes on while
 * its parts are written, and stops at the part the cursor is in.
 */
export function readNodes(nodes: readonly SpecNode[], reading: Reading): Reading[] {
  return nodes.reduce<Reading[]>(
    (readings, node, position) =>
      readings.flatMap((read) =>
        read.outcome === 'written'
          ? readNode(node, {
              ...read,
              ...followsOf(nodes, position),
              isNamed: isGivenName(nodes, position),
              naming: slotNamedBy(nodes, position),
            })
          : [read]
      ),
    [reading]
  );
}
