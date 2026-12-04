/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { followsOf } from './follows';
import { countWritten, expectedFor, readFixed } from './read_fixed';
import { isGivenName, namesColumn, slotNamedBy } from './named';
import { isSeparator, readSlot } from './read_slot';
import { expecting, isAtCursor, listedFor, nextToken, type Reading } from './reading';
import { depthOf, type SpecToken } from './tokens';
import { canBeValueOf } from './value_rules';
import type {
  AnyOrderNode,
  ChoiceNode,
  OptionalNode,
  SlotNode,
  SpecNode,
  SymbolText,
} from './types';

type Place = Pick<Reading, 'tokens' | 'index'>;

/**
 * Whether a part that may be left out is written at a place: its keyword is. A word that
 * acts as one is a name for the grammar, so it is that word only where its symbol comes
 * after it, or nothing does yet: anywhere else it is a name like any other.
 */
const isWrittenAt = (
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
const startingAtCursor = ({ nodes }: OptionalNode, reading: Reading): Reading =>
  expecting(reading, expectedFor(nodes[0], followsOf(nodes, 0)), 'written');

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

/** A list of columns that is `*` alone has nothing after that `*`. */
const isClosedList = (node: SpecNode, reading: Reading): boolean =>
  node.kind === 'slot' &&
  node.role === 'column' &&
  node.list?.wildcard === 'alone' &&
  listedFor(node, reading).includes('*');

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
const readSeveral = (nodes: readonly SpecNode[], reading: Reading): Reading[] =>
  readNodes(nodes, reading).flatMap((read) => {
    // One that is not all written is where the text ends. So is one that took nothing of
    // the text: another would take nothing either.
    if (read.outcome !== 'written' || read.index === reading.index) {
      return [read];
    }

    const next = readSeveral(nodes, read);

    // At the cursor another can come, and so can what is after them all.
    if (isAtCursor(read)) {
      return [read, ...next];
    }

    // Elsewhere the next one is there or it is not.
    return next.some(({ outcome }) => outcome !== 'invalid') ? next : [read];
  });

/** Whether a part is written somewhere in tokens that are all written, outside any brackets. */
const isWrittenIn = (clause: OptionalNode, tokens: SpecToken[]): boolean => {
  let depth = 0;

  return tokens.some((token, index) => {
    const isThere = depth === 0 && isWrittenAt(clause, { tokens, index }, false);

    depth += depthOf(token);

    return isThere;
  });
};

// What a value written on its own holds none of: it opens something larger, as a call.
const OPENS = /[(){}[\]]/;

/**
 * Whether the value of the part the cursor is in is written right after the cursor: what
 * comes next there can be that value, and is no other part, nor the start of something larger.
 */
const isValueWrittenNext = (reading: Reading, clauses: readonly OptionalNode[]): boolean => {
  const after = reading.after?.() ?? [];
  const [first, second] = after;

  if (!isAtCursor(reading) || !first || OPENS.test(first.text) || OPENS.test(second?.text ?? '')) {
    return false;
  }

  return (
    !clauses.some((clause) => isWrittenAt(clause, { tokens: after, index: 0 }, false)) &&
    reading.expected.some(
      (expected) => expected.kind === 'slot' && canBeValueOf(expected.slot, [first])
    )
  );
};

/**
 * Parts in any order, each once: the one whose keyword is written next is read, then the
 * ones that are left in turn. At the cursor, each one that is not written can start: not
 * one written after the cursor, nor one that is not written together with one that is.
 */
const readAnyOrder = (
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

    // The cursor is in the part. Right in front of the value written for it, none is offered.
    return isValueWrittenNext(read, node.clauses) ? [] : [read];
  });
};

const readNode = (node: SpecNode, reading: Reading): Reading[] => {
  switch (node.kind) {
    case 'slot':
      return 'list' in node && node.list
        ? readListed(
            (item) => readSlot(node, item),
            reading,
            [node],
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
      return node.unseparated
        ? readSeveral(node.nodes, reading)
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
