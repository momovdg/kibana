/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { depthOf, type SpecToken } from './cursor';
import {
  expecting,
  invalid,
  isAtCursor,
  listedFor,
  nextToken,
  withValue,
  type Reading,
} from './reading';
import type { SlotNode } from './types';

const SEPARATOR = ',';

export const isSeparator = (token: SpecToken | undefined): boolean => token?.text === SEPARATOR;

const isFixed = ({ text }: SpecToken, { fixed }: Reading): boolean => fixed.has(text.toUpperCase());

/** What ends a value: the comma, and a keyword or a symbol of the spec. */
const endsValue = (token: SpecToken, reading: Reading): boolean =>
  isSeparator(token) || isFixed(token, reading);

/** The index after a value: its first token and the tokens written right against it. */
const endOfValue = (reading: Reading): number => {
  const { tokens } = reading;
  let index = reading.index + 1;

  while (
    index < tokens.length &&
    tokens[index].start === tokens[index - 1].end &&
    !endsValue(tokens[index], reading)
  ) {
    index++;
  }

  return index;
};

/**
 * Whether a token can start the value of a slot. A comma cannot, nor a keyword or a symbol of
 * the spec. A word of the spec that the grammar reads as a name can be a name: a column, or a
 * new name.
 */
const canStartValue = (token: SpecToken, slot: SlotNode, reading: Reading): boolean =>
  !endsValue(token, reading) ||
  (slot.role !== 'constant' && reading.nameWords.has(token.text.toUpperCase()));

/** The value of a slot. */
const readValue = (slot: SlotNode, reading: Reading): Reading => {
  const token = nextToken(reading);

  if (!token) {
    return expecting(reading, {
      kind: 'slot',
      slot,
      listed: listedFor(slot, reading),
      followedBy: reading.followedBy,
      ...(slot.role === 'newName' && { naming: reading.naming }),
    });
  }

  if (!canStartValue(token, slot, reading)) {
    return invalid(reading);
  }

  const end = endOfValue(reading);
  const valueTokens = reading.tokens.slice(reading.index, end);
  // A new name is a name for the grammar too: not a word of the language, nor a bracket. And
  // a constant is a literal: no name is one.
  const isNoName = slot.role === 'newName' && valueTokens.some(({ isName }) => isName === false);
  const isNoLiteral =
    slot.role === 'constant' && valueTokens.some(({ isName, text }) => isName && text !== '.');
  // And a text in quotes is no column.
  const isNoColumn = slot.role === 'column' && token.text.startsWith('"');

  return isNoName || isNoLiteral || isNoColumn ? invalid(reading) : withValue(reading, slot, end);
};

/** The index where an expression ends: the first thing that ends a value outside its brackets. */
const endOfExpression = (reading: Reading): number => {
  const { tokens } = reading;
  let depth = 0;

  for (let index = reading.index; index < tokens.length; index++) {
    if (depth === 0 && endsValue(tokens[index], reading)) {
      return index;
    }

    // A closing bracket with none open is not its own. A hole closes what is left open.
    depth = tokens[index].isHole ? 0 : Math.max(0, depth + depthOf(tokens[index]));
  }

  return tokens.length;
};

/**
 * An expression is read by the code that offers it: it ends where the spec goes on. Where it
 * reaches the cursor it can go on there, and what follows it can come too once it is whole,
 * which only that code can tell: so there is a second reading, of what follows it.
 */
const readExpression = (slot: SlotNode, reading: Reading): Reading[] => {
  const end = endOfExpression(reading);

  if (end < reading.tokens.length) {
    return [end === reading.index ? invalid(reading) : withValue(reading, slot, end)];
  }

  const atCursor = expecting(reading, {
    kind: 'slot',
    slot,
    listed: listedFor(slot, reading),
    ...(reading.isNamed && { isNamed: true }),
    start: nextToken(reading)?.start,
  });

  // Nothing of it is written: it is not whole.
  return isAtCursor(reading)
    ? [atCursor]
    : [atCursor, { ...withValue(reading, slot, end), pending: true }];
};

const OPENS_MAP = '{';

/**
 * A map is read by the code that offers it: from its opening brace to the brace that closes
 * it. Where it is not closed, the cursor is in it.
 */
const readMap = (slot: SlotNode, reading: Reading): Reading => {
  const token = nextToken(reading);
  const atCursor = expecting(reading, { kind: 'slot', slot, listed: [], start: token?.start });

  if (!token) {
    return atCursor;
  }
  if (token.text !== OPENS_MAP) {
    return invalid(reading);
  }

  let depth = 0;

  for (let index = reading.index; index < reading.tokens.length; index++) {
    depth += depthOf(reading.tokens[index]);

    if (depth === 0) {
      return withValue(reading, slot, index + 1);
    }
  }

  return atCursor;
};

const readOne = (slot: SlotNode, reading: Reading): Reading[] => {
  switch (slot.role) {
    case 'expression':
      return readExpression(slot, reading);
    case 'map':
      return [readMap(slot, reading)];
    case 'column':
    case 'constant':
    case 'entity':
    case 'newName':
      return [readValue(slot, reading)];
  }
};

/** A slot, each way it can be read. */
export const readSlot = (slot: SlotNode, reading: Reading): Reading[] => readOne(slot, reading);
