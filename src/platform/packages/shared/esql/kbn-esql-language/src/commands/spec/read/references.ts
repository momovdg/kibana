/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ESQLAstAllCommands } from '@elastic/esql/types';
import type { Cursor } from './cursor';
import { readSpec } from './match';
import { readWithRest } from './rest';
import type { SpecToken } from './tokens';
import type { CommandSpec, SlotNode } from '../types';

/*
 * What a slot points at: another slot of the same command, whose values it depends on. They
 * are read here, once, from the whole command: what is written after the cursor counts too.
 */

// esql-js: `Parser.parseExpression(name).root.parts` is the name as the grammar reads it, a
// quote written twice inside quotes too. It throws on a pattern and on a word still being
// typed, so the quotes are taken off here. To take up again with a way to read a name alone.
/** A name without the quotes it can be written in. */
export const unquoted = (name: string): string => name.replace(/`/g, '');

/** A value written for a slot, under the name given to it where it has one. */
export interface Definition {
  /** The name given to the value, where one is, as `name = value`. */
  name?: string;
  /** The text of the value, as it is written. */
  expression: string;
  /** Where the name is written in the query, or the value where it has no name. */
  location: { min: number; max: number };
}

/** What is written in a command for the slots other slots point at. */
export interface References {
  /** Every value written for a slot, in the order they are written. */
  writtenFor: (slot: SlotNode) => Definition[];
  /**
   * The one value written for a slot that is written once, as an entity: the last before the
   * cursor, or the first after it where none comes before.
   */
  valueOf: (slot: SlotNode) => string | undefined;
  /** Whether nothing is written in the command but what is at the cursor. */
  isEmptyBesidesCursor: () => boolean;
  /** What is written of the command after the cursor. */
  after: () => SpecToken[];
}

interface Where {
  spec: CommandSpec;
  query: string;
  command: ESQLAstAllCommands;
  cursorPosition: number;
  cursor: Pick<Cursor, 'tokens' | 'open'>;
}

/** Reads what is written for slots, when one is first asked for: most commands point at none. */
export const createReferences = ({
  spec,
  query,
  command,
  cursorPosition,
  cursor,
}: Where): References => {
  let read: Array<{ slot: SlotNode } & Definition> | undefined;
  let rest: SpecToken[] | undefined;
  // The command as it is written, with a hole where the cursor is.
  const withRest = () => (rest ??= readWithRest(query, cursorPosition, command, cursor));

  const readAll = () => {
    const withHole = withRest();
    // The hole stands for what is being written at the cursor. Where nothing is, as after a
    // value that is whole, the command is read without it.
    const readWithHole = readSpec(spec, withHole);
    const tokens = readWithHole.length ? withHole : withHole.filter(({ isHole }) => !isHole);
    const readings = readWithHole.length ? readWithHole : readSpec(spec, tokens);
    const found = new Map<number, { slot: SlotNode } & Definition>();

    for (const { written } of readings) {
      written.forEach((value, position) => {
        const valueTokens = tokens.slice(value.index, value.end);

        // What is at the cursor is not written yet.
        if (valueTokens.every(({ isHole }) => isHole)) {
          return;
        }

        const [first, last] = [valueTokens[0], valueTokens[valueTokens.length - 1]];
        const named = value.name ? tokens[written[position - 1].index] : undefined;

        found.set(value.index, {
          slot: value.slot,
          name: value.name,
          expression: query.slice(first.start, last.end),
          location: { min: (named ?? first).start, max: (named ?? last).end - 1 },
        });
      });
    }

    return [...found.values()].sort((a, b) => a.location.min - b.location.min);
  };

  const writtenFor: References['writtenFor'] = (slot) =>
    (read ??= readAll()).filter((value) => value.slot === slot);

  return {
    writtenFor,
    isEmptyBesidesCursor: () => withRest().every(({ isHole }) => isHole),
    after: () => withRest().slice(withRest().findIndex(({ isHole }) => isHole) + 1),
    valueOf: (slot) => {
      const values = writtenFor(slot);
      const before = values.filter(({ location }) => location.max < cursorPosition);

      return (before[before.length - 1] ?? values[0])?.expression;
    },
  };
};
