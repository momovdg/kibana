/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { SpecToken } from './cursor';
import { readSpec } from './match';
import type { CommandSpec, SlotNode } from './types';

/** A name without the quotes it can be written in. */
export const unquoted = (name: string): string => name.replace(/`/g, '');

/** What a part of a command defines: an expression, under the name given to it or its own text. */
export interface Definition {
  /** The name given to the expression, where one is. */
  name?: string;
  expression: string;
  /** Where the name is written in the query, or the expression where it has no name. */
  location: { min: number; max: number };
}

/**
 * What is written in a command for a slot, each with the name given to it where the spec
 * lets it be named, as `name = expression`. The tokens are those of the whole command.
 */
export const definitionsOf = (
  slot: SlotNode,
  spec: CommandSpec,
  tokens: SpecToken[],
  query: string
): Definition[] => {
  const found = new Map<number, Definition>();

  for (const { written } of readSpec(spec, tokens)) {
    written.forEach((value, position) => {
      const valueTokens = tokens.slice(value.index, value.end);

      // What is at the cursor is not written yet: it defines nothing.
      if (value.slot !== slot || valueTokens.every(({ isHole }) => isHole)) {
        return;
      }

      const [first, last] = [valueTokens[0], valueTokens[valueTokens.length - 1]];
      const named = value.name ? tokens[written[position - 1].index] : undefined;

      found.set(value.index, {
        name: value.name,
        expression: query.slice(first.start, last.end),
        location: { min: (named ?? first).start, max: (named ?? last).end - 1 },
      });
    });
  }

  return [...found.values()];
};
