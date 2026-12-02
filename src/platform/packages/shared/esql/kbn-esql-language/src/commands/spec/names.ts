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

/** A name a part of a command defines, with the text of the expression it stands for. */
export interface DefinedName {
  /** The name given to the expression, where one is: its own text is its name otherwise. */
  name?: string;
  expression: string;
}

/**
 * What is written in a command for a slot, each with the name given to it where the spec
 * lets it be named, as `name = expression`. The tokens are those of the whole command.
 */
export const namesDefinedFor = (
  slot: SlotNode,
  spec: CommandSpec,
  tokens: SpecToken[],
  query: string
): DefinedName[] => {
  const found = new Map<number, DefinedName>();

  for (const { written } of readSpec(spec, tokens)) {
    written.forEach((value, position) => {
      const valueTokens = tokens.slice(value.index, value.end);

      // What is at the cursor is not written yet: it defines nothing.
      if (value.slot !== slot || valueTokens.every(({ isHole }) => isHole)) {
        return;
      }

      const before = written[position - 1];
      // The name, its symbol, and then the expression.
      const isNamed = before?.slot.role === 'newName' && before.end + 1 === value.index;

      found.set(value.index, {
        name: isNamed ? before.text : undefined,
        expression: query.slice(tokens[value.index].start, tokens[value.end - 1].end),
      });
    });
  }

  return [...found.values()];
};
