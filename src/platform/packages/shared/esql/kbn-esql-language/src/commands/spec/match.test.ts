/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { matchSpec } from './match';
import type { SpecToken } from './tokens';
import { Location } from '../registry/types';
import {
  choice,
  keyword,
  listOf,
  optional,
  optionalOneOf,
  repeat,
  slot,
  symbol,
  type CommandSpec,
} from './types';

/** The tokens of a text, split at spaces: enough to say where each one starts and ends. */
const tokensOf = (text: string): SpecToken[] =>
  [...text.matchAll(/\S+/g)].map(({ 0: word, index = 0 }) => ({
    text: word,
    start: index,
    end: index + word.length,
  }));

const column = slot('column');
const spec: CommandSpec = [column];

describe('matchSpec', () => {
  it('expects the first slot where nothing is written', () => {
    expect(matchSpec(spec, [])).toEqual({
      expected: [{ kind: 'slot', slot: column, listed: [] }],
      isInvalid: false,
    });
  });

  it('offers nothing where something is written that the lexer made no token of', () => {
    expect(matchSpec(spec, [], { hasUnreadText: true }).isInvalid).toBe(true);
  });

  it('expects the end of a command that has nothing after its name', () => {
    expect(matchSpec([], [])).toEqual({ expected: [{ kind: 'end' }], isInvalid: false });
    expect(matchSpec([], tokensOf('bytes')).isInvalid).toBe(true);
  });

  it('expects the end of the command once every slot is written', () => {
    expect(matchSpec(spec, tokensOf('bytes'))).toEqual({
      expected: [{ kind: 'end' }],
      isInvalid: false,
    });
  });

  it('reads the tokens written against each other as one value', () => {
    const dotted: SpecToken[] = [
      { text: 'host', start: 0, end: 4 },
      { text: '.', start: 4, end: 5 },
      { text: 'name', start: 5, end: 9 },
    ];

    expect(matchSpec(spec, dotted).expected).toEqual([{ kind: 'end' }]);
  });

  it('offers nothing where more is written than the spec has', () => {
    expect(matchSpec(spec, tokensOf('bytes extension'))).toEqual({
      expected: [],
      isInvalid: true,
    });
  });

  describe('a list', () => {
    const columns = listOf(column);
    const list: CommandSpec = [columns];

    it('expects an item after a comma, with what is listed before it', () => {
      expect(matchSpec(list, tokensOf('bytes , extension ,')).expected).toEqual([
        { kind: 'slot', slot: columns, listed: ['bytes', 'extension'] },
      ]);
    });

    it('expects the comma or the end of the command after an item', () => {
      expect(matchSpec(list, tokensOf('bytes , extension')).expected).toEqual([
        { kind: 'separator' },
        { kind: 'end' },
      ]);
    });

    it('offers nothing where an item is missing between two commas', () => {
      expect(matchSpec(list, tokensOf('bytes , ,')).isInvalid).toBe(true);
    });
  });

  describe('a part that may be left out', () => {
    const constant = slot('constant');
    const expressions = listOf(slot('expression', { functions: Location.SORT }));
    const withOptional: CommandSpec = [constant, optional(keyword('BY'), expressions)];

    it('expects its keyword or the end of the command where it can start', () => {
      expect(matchSpec(withOptional, tokensOf('10')).expected).toEqual([
        { kind: 'keyword', text: 'BY' },
        { kind: 'end' },
      ]);
    });

    it('reads its keyword in any case', () => {
      expect(matchSpec(withOptional, tokensOf('10 by')).expected).toEqual([
        { kind: 'slot', slot: expressions, listed: [], after: 'BY' },
      ]);
    });

    it('leaves the rest of the command to an expression', () => {
      expect(matchSpec(withOptional, tokensOf('10 BY bytes + 1 , extension')).expected).toEqual([
        { kind: 'slot', slot: expressions, listed: [], after: 'BY', start: 6 },
      ]);
    });

    it('offers nothing where something else is written in its place', () => {
      expect(matchSpec(withOptional, tokensOf('10 20')).isInvalid).toBe(true);
    });

    it('offers nothing where its keyword is written in the place of a value', () => {
      expect(matchSpec(withOptional, tokensOf('by')).isInvalid).toBe(true);
    });
  });

  describe('a keyword', () => {
    const withKeyword: CommandSpec = [keyword('BY'), column];

    it('is expected where it has to be written', () => {
      expect(matchSpec(withKeyword, []).expected).toEqual([{ kind: 'keyword', text: 'BY' }]);
    });

    it('offers nothing where something else is written in its place', () => {
      expect(matchSpec(withKeyword, tokensOf('bytes')).isInvalid).toBe(true);
    });
  });

  describe('a symbol', () => {
    const name = slot('newName');
    const assigned: CommandSpec = [name, symbol('='), column];

    it('is expected after what comes before it', () => {
      expect(matchSpec(assigned, tokensOf('prefix')).expected).toEqual([
        { kind: 'symbol', text: '=' },
      ]);
    });

    it('ends the value it is written against', () => {
      const tokens = [
        { text: 'prefix', start: 0, end: 6 },
        { text: '=', start: 6, end: 7 },
      ];

      expect(matchSpec(assigned, tokens).expected).toEqual([
        { kind: 'slot', slot: column, listed: [] },
      ]);
    });

    it('offers nothing where it is written in the place of a value', () => {
      expect(matchSpec(assigned, tokensOf('=')).isInvalid).toBe(true);
    });
  });

  describe('a choice of forms, repeated', () => {
    const name = slot('newName');
    const pairs: CommandSpec = [
      repeat(choice([column, keyword('AS'), name], [name, symbol('='), column])),
    ];
    const kinds = (text: string, options?: Parameters<typeof matchSpec>[2]) =>
      matchSpec(pairs, tokensOf(text), options).expected.map((expected) =>
        expected.kind === 'slot' ? expected.slot.role : expected.kind
      );

    it('expects what starts any of the forms', () => {
      expect(matchSpec(pairs, []).expected).toEqual([
        { kind: 'slot', slot: column, listed: [] },
        { kind: 'slot', slot: name, listed: [], followedBy: '=' },
      ]);
    });

    it('expects what goes on any form the text can be', () => {
      expect(kinds('bytes')).toEqual(['keyword', 'symbol']);
    });

    it('keeps the forms whose values fit their slots', () => {
      const isColumn = ({ slot: { role } }: { slot: { role: string } }) => role === 'column';

      expect(kinds('bytes', { fits: isColumn })).toEqual(['keyword']);
      expect(kinds('bytes', { fits: (value) => !isColumn(value) })).toEqual(['symbol']);
    });

    it('keeps every form where no form fits', () => {
      expect(kinds('bytes', { fits: () => false })).toEqual(['keyword', 'symbol']);
    });

    it('follows the form that is written', () => {
      expect(kinds('bytes AS')).toEqual(['newName']);
      expect(kinds('size =')).toEqual(['column']);
    });

    it('expects the comma or the end of the command after an item', () => {
      expect(kinds('bytes AS size')).toEqual(['separator', 'end']);
    });

    it('starts again after a comma', () => {
      expect(kinds('bytes AS size , total = sum ,')).toEqual(['column', 'newName']);
    });

    it('offers nothing where an item is not finished before a comma', () => {
      expect(matchSpec(pairs, tokensOf('bytes AS ,')).isInvalid).toBe(true);
    });
  });

  describe('an expression that is not the last part', () => {
    const expression = slot('expression', { functions: Location.SORT });
    const ordered: CommandSpec = [
      repeat(
        expression,
        optionalOneOf(keyword('ASC'), keyword('DESC')),
        optionalOneOf(keyword('NULLS FIRST'), keyword('NULLS LAST'))
      ),
    ];
    // Each form of a choice is read in turn, so what is expected comes form by form: the
    // order is not that of the spec, and it is not what orders the suggestions.
    const texts = (text: string) =>
      matchSpec(ordered, tokensOf(text))
        .expected.map((expected) =>
          expected.kind === 'keyword' ? (expected.rest ?? expected.text) : expected.kind
        )
        .sort();

    it('goes on at the cursor, with what the spec has after it for when it is whole', () => {
      const [expected] = matchSpec(ordered, tokensOf('bytes + 1')).expected;

      expect(expected).toMatchObject({ kind: 'slot', slot: expression, start: 0 });
      expect(
        expected.kind === 'slot' &&
          expected.then?.map((next) => (next.kind === 'keyword' ? next.text : next.kind)).sort()
      ).toEqual(['ASC', 'DESC', 'NULLS FIRST', 'NULLS LAST', 'end', 'separator']);
    });

    it('ends where a keyword of the spec is written', () => {
      expect(texts('bytes + 1 ASC')).toEqual(['NULLS FIRST', 'NULLS LAST', 'end', 'separator']);
    });

    it('ends at a comma outside its brackets, where it is repeated', () => {
      expect(texts('round ( bytes , 1 ) , extension DESC')).toEqual([
        'NULLS FIRST',
        'NULLS LAST',
        'end',
        'separator',
      ]);
    });

    it('expects what is left of a keyword of several words', () => {
      expect(texts('bytes NULLS')).toEqual(['FIRST', 'LAST']);
      expect(texts('bytes NULLS FIRST')).toEqual(['end', 'separator']);
    });

    it('offers nothing where a keyword comes with no expression before it', () => {
      expect(matchSpec(ordered, tokensOf('ASC')).isInvalid).toBe(true);
      expect(matchSpec(ordered, tokensOf('bytes ASC DESC')).isInvalid).toBe(true);
    });
  });
});
