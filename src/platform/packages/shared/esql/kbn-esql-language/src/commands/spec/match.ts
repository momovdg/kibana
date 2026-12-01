/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { readNodes } from './read_nodes';
import { isAtCursor, type Expected, type Reading, type WrittenValue } from './reading';
import type { SpecToken } from './tokens';
import type { CommandSpec, SpecNode } from './types';

/** Where the cursor is in the spec of a command. */
export interface SpecPosition {
  /** What can come at the cursor, in the order of the spec. */
  expected: Expected[];
  /** The text does not follow the spec: nothing is offered. */
  isInvalid: boolean;
}

interface MatchOptions {
  /** Something is written that the lexer made no token of. */
  hasUnreadText?: boolean;
  /** Whether a written value can be what its slot takes. It tells two readings apart. */
  fits?: (value: WrittenValue) => boolean;
}

const INVALID: SpecPosition = { expected: [], isInvalid: true };

const fixedOf = (nodes: readonly SpecNode[]): string[] =>
  nodes.flatMap((node) => {
    switch (node.kind) {
      case 'slot':
        return [];
      case 'keyword':
      case 'word':
      case 'symbol':
        return [node.text];
      case 'optional':
      case 'repeat':
        return fixedOf(node.nodes);
      case 'choice':
        return node.forms.flatMap(fixedOf);
    }
  });

const isExpression = (expected: Expected): boolean =>
  expected.kind === 'slot' && expected.slot.role === 'expression';

// Tokens that are left over once everything is written do not belong to the spec.
const followsSpec = (reading: Reading): boolean =>
  reading.outcome === 'cursor' || (reading.outcome === 'written' && isAtCursor(reading));

const expectedOf = ({ outcome, expected }: Reading): Expected[] =>
  outcome === 'written' ? [...expected, { kind: 'end' }] : expected;

const withoutDuplicates = (expected: Expected[]): Expected[] => {
  const seen = new Set<string>();

  return expected.filter((item) => {
    const key = JSON.stringify(item);

    return seen.has(key) ? false : Boolean(seen.add(key));
  });
};

/**
 * Finds where the end of the tokens is in the spec of a command: what can come next there.
 * The tokens are what is written of the command after its name, up to the cursor.
 *
 * Where the text can be read in several ways, the readings whose values fit their slots are
 * the ones kept, and all of them where none does. Where something is written that the lexer
 * made no token of, only an expression can go on: it reads the text itself.
 */
export const matchSpec = (
  spec: CommandSpec,
  tokens: SpecToken[],
  { hasUnreadText = false, fits = () => true }: MatchOptions = {}
): SpecPosition => {
  const start: Reading = {
    tokens,
    fixed: new Set(fixedOf(spec)),
    index: 0,
    outcome: 'written',
    expected: [],
    written: [],
  };
  const readings = readNodes(spec, start).filter(followsSpec);
  const fitting = readings.filter(({ written }) => written.every(fits));
  const expected = withoutDuplicates((fitting.length ? fitting : readings).flatMap(expectedOf));

  if (!expected.length || (hasUnreadText && !expected.some(isExpression))) {
    return INVALID;
  }

  return { expected, isInvalid: false };
};
