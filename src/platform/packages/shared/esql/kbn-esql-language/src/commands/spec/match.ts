/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { holdsBracket, type SpecToken } from './tokens';
import { readNodes } from './read_nodes';
import { readsText } from './slots/roles';
import { isAtCursor, type Expected, type Reading, type WrittenValue } from './reading';
import type { CommandSpec, SlotNode, SpecNode } from './types';

interface MatchOptions {
  /** The word being typed at the cursor, which is not one of the tokens. */
  word?: SpecToken;
  /** Something is written that the lexer made no token of. */
  hasUnreadText?: boolean;
  /** Whether a written value can be what its slot takes. It tells two readings apart. */
  fits?: (value: WrittenValue) => boolean;
  /** What is written of the command after the cursor, read when a part asks for it. */
  after?: () => SpecToken[];
}

// A word that holds a bracket after its start, and is not written in quotes.
const isMoreThanName = (word: string): boolean =>
  !/^[`"]/.test(word) && holdsBracket(word.slice(1));

/** The keywords, words and symbols of a spec, by kind. */
const fixedOf = (
  nodes: readonly SpecNode[]
): Array<{ kind: 'keyword' | 'word' | 'symbol'; text: string }> =>
  nodes.flatMap((node) => {
    switch (node.kind) {
      case 'slot':
        return [];
      case 'keyword':
      case 'word':
      case 'symbol':
        // Each word of a keyword of several words.
        return node.text.split(' ').map((text) => ({ kind: node.kind, text }));
      case 'optional':
      case 'repeat':
        return fixedOf(node.nodes);
      case 'choice':
        return node.forms.flatMap(fixedOf);
      case 'anyOrder':
        return node.clauses.flatMap(({ nodes: parts }) => fixedOf(parts));
    }
  });

// Tokens that are left over once everything is written do not belong to the spec.
const followsSpec = (reading: Reading): boolean =>
  reading.outcome === 'cursor' || (reading.outcome === 'written' && isAtCursor(reading));

/** Each way the tokens can be read by the spec, as far as they follow it. */
export const readSpec = (
  spec: CommandSpec,
  tokens: SpecToken[],
  after?: () => SpecToken[]
): Reading[] => {
  const fixed = fixedOf(spec);

  return readNodes(spec, {
    tokens,
    after,
    // A word is written in either case: it is compared in one.
    fixed: new Set(fixed.map(({ text }) => text.toUpperCase())),
    nameWords: new Set(
      fixed.filter(({ kind }) => kind === 'word').map(({ text }) => text.toUpperCase())
    ),
    index: 0,
    outcome: 'written',
    expected: [],
    written: [],
  }).filter(followsSpec);
};

// A slot of a spec is written out once, however often it is compared: it does not change.
const slotKeys = new WeakMap<object, string>();

const keyOfSlot = (slot: object): string => {
  const kept = slotKeys.get(slot);

  if (kept !== undefined) {
    return kept;
  }

  const key = JSON.stringify(slot);

  slotKeys.set(slot, key);

  return key;
};

const isSlot = (value: unknown): value is object =>
  typeof value === 'object' && value !== null && 'kind' in value && value.kind === 'slot';

/** What tells two expected things apart: two slots written the same way are the same. */
const keyOf = (expected: Expected): string =>
  JSON.stringify(expected, (name, value) =>
    name !== '' && isSlot(value) && 'role' in value ? keyOfSlot(value) : value
  );

const withoutDuplicates = (expected: Expected[]): Expected[] => {
  const seen = new Set<string>();
  // A symbol is offered once, whatever it does in each way to read the text: where it gives
  // a column its name in one of them, it says so.
  const namesColumn = (text: string) =>
    expected.some((item) => item.kind === 'symbol' && item.text === text && item.namesColumn);

  return expected
    .map((item) =>
      item.kind === 'symbol' && namesColumn(item.text) ? { ...item, namesColumn: true } : item
    )
    .filter((item) => {
      const key = keyOf(item);

      return seen.has(key) ? false : Boolean(seen.add(key));
    });
};

const expectedBy = (readings: Reading[]): Expected[] =>
  withoutDuplicates(
    readings.flatMap(({ outcome, expected, written }) =>
      outcome === 'written'
        ? [...expected, { kind: 'end', after: written[written.length - 1]?.slot } as const]
        : expected
    )
  );

/** What the readings that end with a value of the slot expect: what can follow that value. */
const expectedAfter = (slot: SlotNode, readings: Reading[]): Expected[] =>
  expectedBy(
    readings.filter(({ written, tokens }) => {
      const last = written[written.length - 1];

      return last?.slot === slot && last.end === tokens.length;
    })
  );

/**
 * What can come at the cursor by the spec of a command, given the tokens written after its
 * name. Nothing where the text does not follow the spec.
 *
 * Where the value the text ends with can be read in several ways, the readings in which it
 * fits its slot are the ones kept, and all of them where it fits none. While a word is typed
 * every reading is kept: the editor filters by the word.
 *
 * A slot comes with what can follow it. `then`: where an expression reaches the cursor, what
 * the spec has after it, for the code that knows whether it is whole. `afterWord`: what the
 * spec has after the word being typed, read as a value of the slot.
 *
 * Where something is written that the lexer made no token of, or the word being typed is more
 * than a name, only what reads the text itself can go on: an expression, a map.
 */
export const matchSpec = (
  spec: CommandSpec,
  tokens: SpecToken[],
  { word, hasUnreadText = false, fits = () => true, after }: MatchOptions = {}
): Expected[] => {
  // Only a value the text ends with can be read in several ways: what is written after a
  // value tells what it is.
  const fitting = (readings: Reading[]): Reading[] => {
    const kept = readings.filter((reading) => {
      const last = reading.written[reading.written.length - 1];

      return !last || last.end < reading.tokens.length || fits(last);
    });

    return kept.length ? kept : readings;
  };
  const readings = readSpec(spec, tokens, after);
  const pending = readings.filter((reading) => reading.pending);
  const sure = readings.filter((reading) => !reading.pending);
  // What is written after the cursor counts for what follows the word too.
  const withWord = word ? fitting(readSpec(spec, [...tokens, word], after)) : [];
  const read = word ? sure : fitting(sure);
  // A word that is read as a new name is not also a whole value: what follows a value does not
  // come after it.
  const isNameAsRead = (value: WrittenValue | undefined): boolean =>
    value !== undefined &&
    read.some(({ written }) => {
      const name = written[written.length - 1];

      return name?.slot.role === 'newName' && name.index === value.index && name.end === value.end;
    });
  const valued = pending.filter(({ written }) => !isNameAsRead(written[written.length - 1]));
  const expected = expectedBy(read).map((item) => {
    if (item.kind !== 'slot') {
      return item;
    }

    const then = expectedAfter(item.slot, valued);
    const afterWord = expectedAfter(item.slot, withWord);

    return {
      ...item,
      ...(then.length ? { then } : {}),
      ...(afterWord.length ? { afterWord } : {}),
    };
  });

  // A word that holds a bracket is more than a name: as with what the lexer could not read,
  // only what reads the text itself can take it.
  const holdsMore = word !== undefined && isMoreThanName(word.text);

  return hasUnreadText || holdsMore ? expected.filter(readsText) : expected;
};
