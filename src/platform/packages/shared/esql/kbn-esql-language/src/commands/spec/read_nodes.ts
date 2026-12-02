/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { isGivenName, slotNamedBy } from './named';
import { isSeparator, readSlot } from './read_slot';
import { expecting, invalid, isAtCursor, nextToken, type Reading } from './reading';
import type {
  ChoiceNode,
  KeywordNode,
  OptionalNode,
  SpecNode,
  SymbolNode,
  WordNode,
} from './types';

type FixedNode = KeywordNode | WordNode | SymbolNode;

const symbolOf = (node: SpecNode | undefined): SymbolNode['text'] | undefined =>
  node?.kind === 'symbol' ? node.text : undefined;

const wordsOf = ({ text }: FixedNode): string[] => text.split(' ');

/** How many of the words of a keyword are written next, one after the other. */
const countWritten = (node: FixedNode, { tokens, index }: Reading): number => {
  const count = wordsOf(node).findIndex(
    (word, position) => tokens[index + position]?.text.toUpperCase() !== word
  );

  return count === -1 ? wordsOf(node).length : count;
};

/**
 * What can come at the cursor for it. A word is offered with the symbol that follows it, and
 * what is left of a keyword of several words where its first words are written.
 */
const isMap = (node: SpecNode | undefined): boolean => node?.kind === 'slot' && node.role === 'map';

type Follows = Pick<Reading, 'followedBy' | 'opensMap'>;

const expectedFor = (node: FixedNode, { followedBy, opensMap }: Follows, written = 0) =>
  node.kind === 'symbol'
    ? node
    : {
        ...node,
        followedBy,
        ...(opensMap && { opensMap }),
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
    const follows = { followedBy: symbolOf(nodes[1]), opensMap: isMap(nodes[1]) };

    return [expecting(reading, expectedFor(first, follows), 'written')];
  }

  return countWritten(first, reading) > 0 ? readNodes(nodes, reading) : [reading];
};

/** Each form the text follows is a way to read it. */
const readChoice = ({ forms }: ChoiceNode, reading: Reading): Reading[] =>
  forms.flatMap((form) => readNodes(form, reading));

/** Something once, then again after each comma: the items of a list. */
const readRepeated = (readItem: (reading: Reading) => Reading[], reading: Reading): Reading[] =>
  readItem(reading).flatMap((read) => {
    if (read.outcome !== 'written') {
      return [read];
    }
    // It can go on after any of its items.
    if (isAtCursor(read)) {
      return [expecting(read, { kind: 'separator' }, 'written')];
    }

    return isSeparator(nextToken(read))
      ? readRepeated(readItem, { ...read, index: read.index + 1 })
      : [read];
  });

const readNode = (node: SpecNode, reading: Reading): Reading[] => {
  switch (node.kind) {
    case 'slot':
      return 'list' in node && node.list
        ? readRepeated((item) => readSlot(node, item), reading)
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
              followedBy: symbolOf(nodes[position + 1]),
              opensMap: isMap(nodes[position + 1]),
              isNamed: isGivenName(nodes, position),
              naming: slotNamedBy(nodes, position),
            })
          : [read]
      ),
    [reading]
  );
}
