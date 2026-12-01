/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { isSeparator, readSlot } from './read_slot';
import { expecting, invalid, isAtCursor, nextToken, type Reading } from './reading';
import type {
  ChoiceNode,
  KeywordNode,
  OptionalNode,
  RepeatNode,
  SpecNode,
  SymbolNode,
  WordNode,
} from './types';

type FixedNode = KeywordNode | WordNode | SymbolNode;

const symbolOf = (node: SpecNode | undefined): SymbolNode['text'] | undefined =>
  node?.kind === 'symbol' ? node.text : undefined;

const isWritten = (node: FixedNode, reading: Reading): boolean =>
  nextToken(reading)?.text.toUpperCase() === node.text;

/** What can come at the cursor for it: a word is offered with the symbol that follows it. */
const expectedFor = (node: FixedNode, followedBy: Reading['followedBy']) =>
  node.kind === 'symbol' ? node : { ...node, followedBy };

/** A keyword, a word or a symbol is written as it is, in any case. */
const readFixed = (node: FixedNode, reading: Reading): Reading => {
  if (isAtCursor(reading)) {
    return expecting(reading, expectedFor(node, reading.followedBy));
  }
  if (!isWritten(node, reading)) {
    return invalid(reading);
  }

  return {
    ...reading,
    index: reading.index + 1,
    keyword: node.kind === 'keyword' ? node.text : reading.keyword,
  };
};

/** A part that may be left out is there when its keyword is written. */
const readOptional = ({ nodes }: OptionalNode, reading: Reading): Reading[] => {
  const [first] = nodes;

  // It can start at the cursor, and so can what comes after it.
  if (isAtCursor(reading)) {
    return [expecting(reading, expectedFor(first, symbolOf(nodes[1])), 'written')];
  }

  return isWritten(first, reading) ? readNodes(nodes, reading) : [reading];
};

/** Each form the text follows is a way to read it. */
const readChoice = ({ forms }: ChoiceNode, reading: Reading): Reading[] =>
  forms.flatMap((form) => readNodes(form, reading));

/** The parts once, then again after each comma. */
const readRepeat = (node: RepeatNode, reading: Reading): Reading[] =>
  readNodes(node.nodes, reading).flatMap((read) => {
    if (read.outcome !== 'written') {
      return [read];
    }
    // It can go on after any of its items.
    if (isAtCursor(read)) {
      return [expecting(read, { kind: 'separator' }, 'written')];
    }

    return isSeparator(nextToken(read))
      ? readRepeat(node, { ...read, index: read.index + 1 })
      : [read];
  });

const readNode = (node: SpecNode, reading: Reading): Reading[] => {
  switch (node.kind) {
    case 'slot':
      return [readSlot(node, reading)];
    case 'keyword':
    case 'word':
    case 'symbol':
      return [readFixed(node, reading)];
    case 'optional':
      return readOptional(node, reading);
    case 'choice':
      return readChoice(node, reading);
    case 'repeat':
      return readRepeat(node, reading);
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
          ? readNode(node, { ...read, followedBy: symbolOf(nodes[position + 1]) })
          : [read]
      ),
    [reading]
  );
}
