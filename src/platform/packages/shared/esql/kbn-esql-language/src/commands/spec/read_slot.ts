/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { expecting, invalid, isAtCursor, nextToken, type Reading } from './reading';
import type { SpecToken } from './tokens';
import type { SlotNode } from './types';

const SEPARATOR = ',';

export const isSeparator = (token: SpecToken | undefined): boolean => token?.text === SEPARATOR;

const isFixed = ({ text }: SpecToken, { fixed }: Reading): boolean => fixed.has(text.toUpperCase());

/** Whether a slot takes several values, separated by commas. */
const isList = (slot: SlotNode): boolean => 'list' in slot && slot.list === true;

/** The index after a value: its first token and the tokens written right against it. */
const endOfValue = (reading: Reading): number => {
  const { tokens } = reading;
  let index = reading.index + 1;

  while (
    index < tokens.length &&
    tokens[index].start === tokens[index - 1].end &&
    !isSeparator(tokens[index]) &&
    !isFixed(tokens[index], reading)
  ) {
    index++;
  }

  return index;
};

/** One value of a slot, or for a list one more value of it after those already listed. */
const readValue = (slot: SlotNode, listed: string[], reading: Reading): Reading => {
  const token = nextToken(reading);

  if (!token) {
    return expecting(reading, { kind: 'slot', slot, listed, followedBy: reading.followedBy });
  }
  if (isSeparator(token) || isFixed(token, reading)) {
    return invalid(reading);
  }

  const end = endOfValue(reading);
  const text = reading.tokens
    .slice(reading.index, end)
    .map((part) => part.text)
    .join('');
  const read = { ...reading, index: end, written: [...reading.written, { slot, text }] };

  if (isList(slot) && isSeparator(read.tokens[end])) {
    return readValue(slot, [...listed, text], { ...read, index: end + 1 });
  }

  // A list can go on after any of its items.
  return isList(slot) && isAtCursor(read)
    ? expecting(read, { kind: 'separator' }, 'written')
    : read;
};

/** One value, or for a list one value after each comma. */
export const readSlot = (slot: SlotNode, reading: Reading): Reading =>
  // An expression is read by the code that offers it: it has the rest of the command.
  slot.role === 'expression'
    ? expecting(reading, { kind: 'slot', slot, listed: [], after: reading.keyword })
    : readValue(slot, [], reading);
