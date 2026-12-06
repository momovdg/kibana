/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { followsOf } from './follows';
import { isWrittenAt, readAnyOrder, startingAtCursor } from './read_any_order';
import { readFixed } from './read_fixed';
import { isGivenName, namesColumn, slotNamedBy } from './named';
import { isSeparator } from './read_slot';
import { isListClosed, readSlot } from './slots/roles';
import { expecting, isAtCursor, listedFor, nextToken, type Reading } from './reading';
import type { ChoiceNode, OptionalNode, SlotNode, SpecNode, SymbolText } from './types';

/** A part that may be left out is there when its keyword is written. */
const readOptional = (node: OptionalNode, reading: Reading): Reading[] => {
  if (isAtCursor(reading)) {
    return [startingAtCursor(node, reading)];
  }

  return isWrittenAt(node, reading) ? readNodes(node.nodes, reading) : [reading];
};

/** Each form the text follows is a way to read it. */
const readChoice = ({ forms }: ChoiceNode, reading: Reading): Reading[] =>
  // The symbol after the choice is the one after the last part of whichever form is written.
  forms.flatMap((form) => readNodes(form, reading, reading.followedBy));

/** The slots an item of a list can start with: none where it starts with something else. */
const startsOf = ([first]: readonly SpecNode[]): SlotNode[] => {
  if (first?.kind === 'slot') {
    return [first];
  }

  return first?.kind === 'choice' ? first.forms.flatMap(startsOf) : [];
};

/** Something once, then again after each comma: the items of a list, while it can go on. */
const readListed = (
  readItem: (reading: Reading) => Reading[],
  reading: Reading,
  items: SlotNode[],
  isClosed: (read: Reading) => boolean = () => false
): Reading[] =>
  // What a comma can follow is written as an item of a list.
  readItem({ ...reading, endsItem: true }).flatMap((given) => {
    // What comes after the list is no item of it.
    const read = { ...given, endsItem: reading.endsItem };

    if (read.outcome !== 'written' || isClosed(read)) {
      return [read];
    }
    // It can go on after any of its items.
    if (isAtCursor(read)) {
      return [expecting(read, { kind: 'separator', items }, 'written')];
    }

    return isSeparator(nextToken(read))
      ? readListed(readItem, { ...read, index: read.index + 1 }, items, isClosed)
      : [read];
  });

/**
 * Something once, then again right after it, with nothing between the two: the next one
 * starts where this one ends.
 */
const readSeveral = (
  nodes: readonly SpecNode[],
  reading: Reading,
  left: number = Infinity
): Reading[] =>
  readNodes(nodes, reading).flatMap((read) => {
    // One that is not all written is where the text ends. So is one that took nothing of
    // the text: another would take nothing either. And so is the last one there can be.
    if (read.outcome !== 'written' || read.index === reading.index || left <= 1) {
      return [read];
    }

    const next = readSeveral(nodes, read, left - 1);

    // At the cursor another can come, and so can what is after them all.
    if (isAtCursor(read)) {
      return [read, ...next];
    }

    // Elsewhere the next one is there or it is not.
    return next.some(({ outcome }) => outcome !== 'invalid') ? next : [read];
  });

const readNode = (node: SpecNode, reading: Reading): Reading[] => {
  switch (node.kind) {
    case 'slot':
      return 'list' in node && node.list
        ? readListed(
            (item) => readSlot(node, item),
            reading,
            [node],
            (read) => isListClosed(node, listedFor(node, read))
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
      return node.unseparated
        ? readSeveral(node.nodes, reading, node.atMost)
        : readListed((item) => readNodes(node.nodes, item), reading, startsOf(node.nodes));
    case 'anyOrder':
      return readAnyOrder(node, node.clauses, reading);
  }
};

/**
 * Reads the parts of a spec in order, each way the text can be read: a reading goes on while
 * its parts are written, and stops at the part the cursor is in.
 */
export function readNodes(
  nodes: readonly SpecNode[],
  reading: Reading,
  symbolAfter?: SymbolText
): Reading[] {
  // The parts end an item of a list where they are the item: the last of them does.
  const { endsItem = false } = reading;

  return nodes.reduce<Reading[]>(
    (readings, node, position) =>
      readings.flatMap((read) =>
        read.outcome === 'written'
          ? readNode(node, {
              ...read,
              ...followsOf(nodes, position),
              endsItem: endsItem && position === nodes.length - 1,
              ...(position === nodes.length - 1 && symbolAfter && { followedBy: symbolAfter }),
              isNamed: isGivenName(nodes, position),
              namesColumn: namesColumn(nodes, position),
              naming: slotNamedBy(nodes, position),
            })
          : [read]
      ),
    [reading]
  );
}
