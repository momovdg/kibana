/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { depthOf } from './tokens';
import { expecting, invalid, nextToken, withValue, type Reading } from './reading';
import type { SlotNode } from '../types';

/**
 * A map, or a query in brackets, is read by the code that offers it: from the bracket that
 * opens it to the one that closes it. Where it is not closed, the cursor is in it.
 */
export const readBracketed = (slot: SlotNode, opens: '{' | '(', reading: Reading): Reading => {
  const token = nextToken(reading);
  const atCursor = expecting(reading, {
    kind: 'slot',
    slot,
    listed: [],
    start: token?.start,
    followedBy: reading.followedBy,
  });

  if (!token) {
    return atCursor;
  }
  if (token.text !== opens) {
    return invalid(reading);
  }

  let depth = 0;

  for (let index = reading.index; index < reading.tokens.length; index++) {
    const current = reading.tokens[index];

    // What stands for the cursor closes the brackets that are left open there.
    depth = current.isHole ? 0 : depth + depthOf(current);

    if (depth === 0) {
      return withValue(reading, slot, index + 1);
    }
  }

  return atCursor;
};
