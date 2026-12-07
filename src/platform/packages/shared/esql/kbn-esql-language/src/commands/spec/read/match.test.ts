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
import { Location } from '../../registry/types';
import {
  anyOrder,
  choice,
  keyword,
  listOf,
  named,
  optional,
  notTogether,
  optionalOneOf,
  repeat,
  slot,
  symbol,
  word,
  type CommandSpec,
  type SlotNode,
  several,
} from '../types';

/** The tokens of a text, split at spaces: enough to say where each one starts and ends. */
const tokensOf = (text: string): SpecToken[] =>
  [...text.matchAll(/\S+/g)].map(({ 0: part, index = 0 }) => ({
    text: part,
    start: index,
    end: index + part.length,
  }));

// The end of the command, whatever it comes after.
const END = expect.objectContaining({ kind: 'end' });

// The comma of a list, whatever item it comes after.
const SEPARATOR = expect.objectContaining({ kind: 'separator' });

const column = slot('column');
const spec: CommandSpec = [column];

describe('matchSpec', () => {
  it('expects the first slot where nothing is written', () => {
    expect(matchSpec(spec, [])).toEqual([{ kind: 'slot', slot: column, listed: [] }]);
  });

  it('offers nothing where something is written that the lexer made no token of', () => {
    expect(matchSpec(spec, [], { hasUnreadText: true })).toEqual([]);
  });

  it('expects the end of a command that has nothing after its name', () => {
    expect(matchSpec([], [])).toEqual([END]);
    expect(matchSpec([], tokensOf('bytes'))).toEqual([]);
  });

  it('expects the end of the command once every slot is written', () => {
    expect(matchSpec(spec, tokensOf('bytes'))).toEqual([END]);
  });

  it('reads the tokens written against each other as one value', () => {
    const dotted: SpecToken[] = [
      { text: 'host', start: 0, end: 4 },
      { text: '.', start: 4, end: 5 },
      { text: 'name', start: 5, end: 9 },
    ];

    expect(matchSpec(spec, dotted)).toEqual([END]);
  });

  it('offers nothing where more is written than the spec has', () => {
    expect(matchSpec(spec, tokensOf('bytes extension'))).toEqual([]);
  });

  describe('a list', () => {
    const columns = listOf(column);
    const list: CommandSpec = [columns];

    it('expects an item after a comma, with what is listed before it', () => {
      expect(matchSpec(list, tokensOf('bytes , extension ,'))).toEqual([
        { kind: 'slot', slot: columns, listed: ['bytes', 'extension'], endsItem: true },
      ]);
    });

    it('expects the comma or the end of the command after an item', () => {
      expect(matchSpec(list, tokensOf('bytes , extension'))).toEqual([SEPARATOR, END]);
    });

    it('offers nothing where an item is missing between two commas', () => {
      expect(matchSpec(list, tokensOf('bytes , ,'))).toEqual([]);
    });
  });

  describe('a part that may be left out', () => {
    const constant = slot('constant');
    const expressions = slot('expression', { functions: Location.SORT });
    const withOptional: CommandSpec = [constant, optional(keyword('BY'), repeat(expressions))];

    it('expects its keyword or the end of the command where it can start', () => {
      expect(matchSpec(withOptional, tokensOf('10'))).toEqual([
        { kind: 'keyword', text: 'BY' },
        END,
      ]);
    });

    it('reads its keyword in any case', () => {
      expect(matchSpec(withOptional, tokensOf('10 by'))).toEqual([
        { kind: 'slot', slot: expressions, listed: [] },
      ]);
    });

    it('reads each expression after it up to its comma', () => {
      expect(matchSpec(withOptional, tokensOf('10 BY bytes + 1 , extension'))).toEqual([
        {
          kind: 'slot',
          slot: expressions,
          listed: ['bytes+1'],
          start: 18,
          then: [SEPARATOR, END],
        },
      ]);
    });

    it('offers nothing where something else is written in its place', () => {
      expect(matchSpec(withOptional, tokensOf('10 20'))).toEqual([]);
    });

    it('offers nothing where its keyword is written in the place of a value', () => {
      expect(matchSpec(withOptional, tokensOf('by'))).toEqual([]);
    });
  });

  describe('a keyword', () => {
    const withKeyword: CommandSpec = [keyword('BY'), column];

    it('is expected where it has to be written', () => {
      expect(matchSpec(withKeyword, [])).toEqual([{ kind: 'keyword', text: 'BY' }]);
    });

    it('offers nothing where something else is written in its place', () => {
      expect(matchSpec(withKeyword, tokensOf('bytes'))).toEqual([]);
    });
  });

  describe('a symbol', () => {
    const name = slot('newName');
    const assigned: CommandSpec = [name, symbol('='), column];

    it('is expected after what comes before it', () => {
      expect(matchSpec(assigned, tokensOf('prefix'))).toEqual([
        { kind: 'symbol', text: '=', namesColumn: true },
      ]);
    });

    it('ends the value it is written against', () => {
      const tokens = [
        { text: 'prefix', start: 0, end: 6 },
        { text: '=', start: 6, end: 7 },
      ];

      // The column is given the name written before the symbol.
      expect(matchSpec(assigned, tokens)).toEqual([
        { kind: 'slot', slot: column, listed: [], isNamed: true },
      ]);
    });

    it('can be a comma between two parts that are not a list', () => {
      const first = slot('newName', { suggestedName: 'type' });
      const second = slot('newName', { suggestedName: 'pValue' });
      const pair: CommandSpec = [keyword('AS'), first, symbol(','), second];

      expect(matchSpec(pair, tokensOf('AS'))).toEqual([
        { kind: 'slot', slot: first, listed: [], followedBy: ',' },
      ]);
      expect(matchSpec(pair, tokensOf('AS type'))).toEqual([{ kind: 'symbol', text: ',' }]);
      // The second is not given a name by the first: a comma is between them, not an `=`.
      expect(matchSpec(pair, tokensOf('AS type ,'))).toEqual([
        { kind: 'slot', slot: second, listed: [] },
      ]);
      expect(matchSpec(pair, tokensOf('AS type , pv'))).toEqual([END]);
      expect(matchSpec(pair, tokensOf('AS type , pv , more'))).toEqual([]);
    });

    it('offers nothing where it is written in the place of a value', () => {
      expect(matchSpec(assigned, tokensOf('='))).toEqual([]);
    });
  });

  describe('a choice of forms, repeated', () => {
    const name = slot('newName');
    const pairs: CommandSpec = [
      repeat(choice([column, keyword('AS'), name], [name, symbol('='), column])),
    ];
    const kinds = (text: string, options?: Parameters<typeof matchSpec>[2]) =>
      matchSpec(pairs, tokensOf(text), options).map((expected) =>
        expected.kind === 'slot' ? expected.slot.role : expected.kind
      );

    it('expects what starts any of the forms', () => {
      // Neither ends an item of the list: a keyword or a symbol comes after each.
      expect(matchSpec(pairs, [])).toEqual([
        { kind: 'slot', slot: column, listed: [] },
        { kind: 'slot', slot: name, listed: [], followedBy: '=', naming: column },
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
      expect(matchSpec(pairs, tokensOf('bytes AS ,'))).toEqual([]);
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
        .map((expected) =>
          expected.kind === 'keyword' ? (expected.rest ?? expected.text) : expected.kind
        )
        .sort();

    it('goes on at the cursor, with what the spec has after it for when it is whole', () => {
      const [expected] = matchSpec(ordered, tokensOf('bytes + 1'));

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
      expect(matchSpec(ordered, tokensOf('ASC'))).toEqual([]);
      expect(matchSpec(ordered, tokensOf('bytes ASC DESC'))).toEqual([]);
    });
  });

  describe('a part that can be given a name', () => {
    const expression = slot('expression', { functions: Location.EVAL });
    const fields: CommandSpec = [repeat(named(expression))];
    const exists = (name: string) => name === 'bytes';
    const fits = ({ slot: { role }, text }: { slot: { role: string }; text: string }) =>
      role === 'newName' ? !exists(text) : true;
    const kinds = (text: string) =>
      matchSpec(fields, tokensOf(text), { fits }).map((expected) =>
        expected.kind === 'slot' ? expected.slot.role : expected.kind
      );

    it('starts with the name or with the expression', () => {
      expect(kinds('')).toEqual(['newName', 'expression']);
    });

    it('says of the expression whether a name is given to it', () => {
      const [, unnamed] = matchSpec(fields, [], { fits });
      const [given] = matchSpec(fields, tokensOf('total ='), { fits });

      expect(unnamed.kind === 'slot' && unnamed.isNamed).toBeUndefined();
      expect(given).toMatchObject({ slot: expression, isNamed: true });
    });

    it('takes the expression after the name and its symbol', () => {
      expect(kinds('total =')).toEqual(['expression']);
      expect(kinds('bytes =')).toEqual(['expression']);
    });

    it('reads a word that fits no name as the expression', () => {
      expect(kinds('bytes')).toEqual(['expression']);
      expect(kinds('total')).toEqual(['symbol', 'expression']);
    });

    it('reads as a name only what the grammar reads as one', () => {
      const [not, ...rest] = tokensOf('NOT');

      expect(
        matchSpec(fields, [{ ...not, isName: false }, ...rest], { fits }).map(({ kind }) => kind)
      ).toEqual(['slot']);
    });

    it('judges only the value the text ends with: what follows a value tells what it is', () => {
      expect(kinds('bytes = 1 , total')).toEqual(['symbol', 'expression']);
      expect(kinds('bytes = 1 , bytes')).toEqual(['expression']);
    });

    it('starts again after a comma, with the expressions written on their own so far', () => {
      const [, next] = matchSpec(fields, tokensOf('total = bytes , extension , bytes + 1 ,'), {
        fits,
      });

      expect(next).toMatchObject({
        kind: 'slot',
        slot: expression,
        listed: ['extension', 'bytes+1'],
      });
    });
  });

  describe('a word being typed', () => {
    const columns = listOf(column);
    const typed = (text: string, start: number): SpecToken => ({
      text,
      start,
      end: start + text.length,
    });

    it('comes with what the spec has after it, read as a value of the slot', () => {
      expect(matchSpec([columns], tokensOf('bytes ,'), { word: typed('ext', 8) })).toEqual([
        {
          kind: 'slot',
          slot: columns,
          listed: ['bytes'],
          endsItem: true,
          afterWord: [SEPARATOR, END],
        },
      ]);
    });

    it('keeps every form at the cursor, and after the word the forms it fits', () => {
      const name = slot('newName');
      const pairs: CommandSpec = [
        repeat(choice([column, keyword('AS'), name], [name, symbol('='), column])),
      ];
      const isColumn = ({ slot: { role } }: { slot: { role: string } }) => role === 'column';
      const [asColumn, asName] = matchSpec(pairs, [], { word: typed('bytes', 0), fits: isColumn });

      expect(asColumn).toMatchObject({
        slot: column,
        afterWord: [{ kind: 'keyword', text: 'AS' }],
      });
      expect(asName).toMatchObject({ slot: name });
      expect(asName.kind === 'slot' && asName.afterWord).toBeUndefined();
    });

    it('can be all of an expression, or what comes after one', () => {
      const expression = slot('expression', { functions: Location.SORT });
      const ordered: CommandSpec = [repeat(expression, optional(keyword('ASC')))];
      const [first] = matchSpec(ordered, [], { word: typed('bytes', 0) });
      const [second] = matchSpec(ordered, tokensOf('bytes'), { word: typed('AS', 6) });
      const texts = (expected: unknown) =>
        (expected as Array<{ kind: string; text?: string }>).map(({ kind, text }) => text ?? kind);

      expect(first.kind === 'slot' && first.then).toBeUndefined();
      expect(first.kind === 'slot' && texts(first.afterWord)).toEqual(['ASC', 'separator', 'end']);
      expect(second.kind === 'slot' && texts(second.then)).toEqual(['ASC', 'separator', 'end']);
    });
  });

  describe('what ends a value', () => {
    it('is a comma for an expression too: one that is not repeated has nothing after it', () => {
      const condition: CommandSpec = [slot('expression', { functions: Location.WHERE })];

      expect(matchSpec(condition, tokensOf('bytes > 1 ,'))).toEqual([]);
      expect(matchSpec(condition, tokensOf('round ( bytes , 1'))).toHaveLength(1);
    });

    it('is not a word that acts as a keyword, for a name: the grammar reads it as one', () => {
      const pattern = slot('constant');
      const withWord: CommandSpec = [
        column,
        pattern,
        optional(word('APPEND_SEPARATOR'), symbol('='), pattern),
      ];

      expect(matchSpec(withWord, tokensOf('append_separator'))).toEqual([
        { kind: 'slot', slot: pattern, listed: [] },
      ]);
      expect(matchSpec(withWord, tokensOf('message APPEND_SEPARATOR'))).toEqual([]);
    });
  });

  describe('parts that can be left out, with a keyword after them that cannot be then', () => {
    const aggregation = slot('expression', { functions: Location.STATS });
    const filter = slot('expression', { functions: Location.STATS_WHERE, type: 'boolean' });
    const grouping = slot('expression', { functions: Location.STATS_BY });
    const groupings = [keyword('BY'), repeat(named(grouping))] as const;
    const aggregated: CommandSpec = [
      choice(
        [repeat(named(aggregation), optional(keyword('WHERE'), filter)), optional(...groupings)],
        groupings
      ),
    ];
    const names = new Map<unknown, string>([
      [aggregation, 'aggregation'],
      [filter, 'filter'],
      [grouping, 'grouping'],
    ]);
    const kinds = (text: string) =>
      matchSpec(aggregated, tokensOf(text))
        .map((expected) =>
          expected.kind === 'slot'
            ? (names.get(expected.slot) ?? expected.slot.role)
            : expected.kind === 'keyword'
              ? expected.text
              : expected.kind
        )
        .sort();

    it('starts with the parts or with the keyword, and does not end before either', () => {
      expect(kinds('')).toEqual(['BY', 'aggregation', 'newName']);
      expect(kinds('BY')).toEqual(['grouping', 'newName']);
    });

    it('keeps what follows an expression for when it is whole', () => {
      const [expected] = matchSpec(aggregated, tokensOf('avg ( bytes )'));

      expect(
        expected.kind === 'slot' &&
          expected.then?.map((next) => (next.kind === 'keyword' ? next.text : next.kind)).sort()
      ).toEqual(['BY', 'WHERE', 'end', 'separator']);
    });

    it('reads each expression up to the keyword or the comma that ends it', () => {
      expect(kinds('avg ( bytes ) WHERE')).toEqual(['filter']);
      expect(kinds('avg ( bytes ) WHERE a > 1 ,')).toEqual(['aggregation', 'newName']);
      expect(kinds('total = avg ( bytes ) , max ( bytes ) BY')).toEqual(['grouping', 'newName']);
    });
  });

  describe('a new name', () => {
    const policy = slot('entity', { entity: 'policy' });
    const field = slot('column', { of: policy });
    const enriched: CommandSpec = [policy, optional(keyword('WITH'), repeat(named(field)))];

    it('comes with the slot of what it is the name of', () => {
      const [name, value] = matchSpec(enriched, tokensOf('languages WITH'));

      expect(name).toMatchObject({ slot: { role: 'newName' }, naming: field });
      expect(value).toMatchObject({ slot: field });
    });

    it('is told from a value with the slot it names, where it is written', () => {
      const fits = jest.fn(({ slot: { role } }: { slot: { role: string } }) => role === 'newName');
      const kinds = matchSpec(enriched, tokensOf('languages WITH total'), { fits }).map(
        ({ kind }) => kind
      );

      expect(kinds).toEqual(['symbol']);
      expect(fits).toHaveBeenCalledWith(expect.objectContaining({ text: 'total', naming: field }));
    });
  });

  describe('a map', () => {
    const map = slot('map', { parameters: { inference_id: { type: 'string' } } });
    const withMap: CommandSpec = [column, optional(keyword('WITH'), map)];
    const kinds = (text: string) =>
      matchSpec(withMap, tokensOf(text)).map((expected) =>
        expected.kind === 'slot' ? expected.slot.role : expected.kind
      );

    it('comes with the keyword before it: that keyword opens it', () => {
      expect(matchSpec(withMap, tokensOf('bytes'))).toEqual([
        { kind: 'keyword', text: 'WITH', opensMap: true },
        END,
      ]);
    });

    it('is expected before its brace, and from its brace on while it is not closed', () => {
      expect(matchSpec(withMap, tokensOf('bytes WITH'))).toEqual([
        { kind: 'slot', slot: map, listed: [] },
      ]);
      expect(matchSpec(withMap, tokensOf('bytes WITH { "inference_id" :'))).toEqual([
        { kind: 'slot', slot: map, listed: [], start: 11 },
      ]);
      expect(kinds('bytes WITH { "a" : { "b" : 1 } ,')).toEqual(['map']);
    });

    it('ends at the brace that closes it', () => {
      expect(kinds('bytes WITH { "inference_id" : "x" }')).toEqual(['end']);
      expect(kinds('bytes WITH { "a" : { "b" : 1 } }')).toEqual(['end']);
    });

    it('offers nothing where something else is written in its place', () => {
      expect(kinds('bytes WITH extension')).toEqual([]);
    });

    it('goes on where the lexer made no token of what is written, as an expression does', () => {
      expect(
        matchSpec(withMap, tokensOf('bytes WITH {'), { hasUnreadText: true }).map(
          ({ kind }) => kind
        )
      ).toEqual(['slot']);
    });
  });

  describe('a constant', () => {
    const query = slot('constant');
    const withName: CommandSpec = [choice([slot('newName'), symbol('='), query], [query])];
    const token = (text: string, isName: boolean): SpecToken => ({
      text,
      start: 0,
      end: text.length,
      isName,
    });

    it('is a literal: a name of the grammar is not read as one', () => {
      expect(matchSpec(withName, [token('total', true)])).toEqual([
        { kind: 'symbol', text: '=', namesColumn: true },
      ]);
      expect(matchSpec(withName, [token('"text"', false)])).toEqual([END]);
    });
  });

  describe('a column', () => {
    const fields = listOf(slot('column'), { wildcard: 'alone' });
    const on: CommandSpec = [optional(keyword('ON'), fields), optional(keyword('WITH'), column)];
    const kinds = (text: string) => matchSpec(on, tokensOf(text)).map(({ kind }) => kind);

    it('is no text in quotes', () => {
      expect(matchSpec(spec, tokensOf('"bytes"'))).toEqual([]);
    });

    it('has nothing listed after it where it is `*` and `*` is all of the list', () => {
      expect(kinds('ON bytes')).toEqual(['separator', 'keyword', 'end']);
      expect(kinds('ON *')).toEqual(['keyword', 'end']);
      expect(kinds('ON * ,')).toEqual([]);
    });
  });

  describe('a word that opens a clause', () => {
    const suffix = slot('constant', { valueToFill: { value: '_dense_vector', quoted: true } });
    const clause: CommandSpec = [
      choice(
        [word('suffix', { opensClause: true }), symbol('='), suffix, keyword('ON'), column],
        [column]
      ),
    ];
    const prefix: CommandSpec = [
      optional(word('prefix', { opensClause: true }), symbol('='), suffix),
      column,
    ];
    const plain: CommandSpec = [optional(word('prefix'), symbol('='), suffix), column];

    it('is written in small letters or in capitals', () => {
      expect(matchSpec(clause, tokensOf('SUFFIX'))).toContainEqual({ kind: 'symbol', text: '=' });
      expect(matchSpec(clause, tokensOf('suffix'))).toContainEqual({ kind: 'symbol', text: '=' });
    });

    it('comes with the text that always follows its symbol, and the keyword after that text', () => {
      expect(matchSpec(clause, [])).toContainEqual({
        kind: 'word',
        text: 'suffix',
        opensClause: true,
        followedBy: '=',
        filledWith: { text: '_dense_vector', closedBy: 'ON' },
      });
      expect(matchSpec(prefix, [])).toContainEqual({
        kind: 'word',
        text: 'prefix',
        opensClause: true,
        followedBy: '=',
        filledWith: { text: '_dense_vector' },
      });
      // A word that is not said to open a clause comes with its symbol alone.
      expect(matchSpec(plain, [])).toContainEqual({
        kind: 'word',
        text: 'prefix',
        followedBy: '=',
      });
    });
  });

  describe('where the lexer made no token of what is written', () => {
    const query = slot('expression', { functions: Location.WHERE });
    const withQuery: CommandSpec = [
      choice([query, keyword('ON'), column], [keyword('ON'), column]),
    ];

    it('only what reads the text itself goes on: no keyword next to it', () => {
      expect(matchSpec(withQuery, []).map(({ kind }) => kind)).toEqual(['slot', 'keyword']);
      expect(matchSpec(withQuery, [], { hasUnreadText: true }).map(({ kind }) => kind)).toEqual([
        'slot',
      ]);
    });
  });

  describe('parts in any order', () => {
    const method = slot('constant', { words: { linear: 'Linear', rrf: 'Reciprocal rank' } });
    const clauses = anyOrder(
      optional(keyword('SCORE BY'), column),
      optional(keyword('KEY BY'), listOf(slot('column'))),
      optional(keyword('WITH'), column)
    );
    const fuse: CommandSpec = [choice([method, clauses], [clauses])];
    const texts = (text: string) =>
      matchSpec(fuse, tokensOf(text))
        .map((item) => ('text' in item ? item.text : item.kind))
        .sort();

    it('can each start where none is written, and the command can end', () => {
      expect(texts('linear')).toEqual(['KEY BY', 'SCORE BY', 'WITH', 'end']);
    });

    it('are read whichever comes first, and each is written once', () => {
      expect(texts('KEY BY a')).toEqual(['SCORE BY', 'WITH', 'end', 'separator']);
      expect(texts('WITH a KEY BY b SCORE BY c')).toEqual(['end']);
      expect(texts('SCORE BY a SCORE BY')).toEqual([]);
    });

    it('expect what is left of a keyword of several words', () => {
      expect(matchSpec(fuse, tokensOf('SCORE'))).toEqual([
        { kind: 'keyword', text: 'SCORE BY', followedBy: undefined, rest: 'BY' },
      ]);
    });

    it('come after a constant that is one of a few words, and no other word', () => {
      const name = (text: string): SpecToken => ({
        text,
        start: 0,
        end: text.length,
        isName: true,
      });

      expect(matchSpec(fuse, [name('rrf')]).map(({ kind }) => kind)).toContain('end');
      expect(matchSpec(fuse, [name('other')])).toEqual([]);
    });
  });

  describe('a statement that a symbol ends', () => {
    const name = slot('entity', { entity: 'setting' });
    const value = slot('constant');
    const options = slot('map', { parameters: {} });
    const statement: CommandSpec = [name, symbol('='), choice([value], [options]), symbol(';')];
    const at = (text: string) => matchSpec(statement, tokensOf(text));

    it('tells each form of a choice the symbol that follows the choice', () => {
      expect(at('timezone =')).toEqual([
        { kind: 'slot', slot: value, listed: [], followedBy: ';' },
        { kind: 'slot', slot: options, listed: [], start: undefined, followedBy: ';' },
      ]);
    });

    it('expects that symbol once the value is written, and nothing after it', () => {
      expect(at('timezone = 1')).toEqual([{ kind: 'symbol', text: ';' }]);
      expect(at('timezone = { }')).toEqual([{ kind: 'symbol', text: ';' }]);
      expect(at('timezone = 1 ;')).toEqual([END]);
    });

    it('does not read what a bracket opens as a constant', () => {
      expect(at('timezone = {').map(({ kind }) => kind)).toEqual(['slot']);
      expect(at('timezone = {')[0]).toMatchObject({ slot: options });
    });
  });

  describe('parts that come one after the other, with nothing between them', () => {
    const branch = slot('subquery', { continues: { opening: { label: 'New', detail: '' } } });
    const branches: CommandSpec = [several(branch)];
    const kindsAt = (text: string, options = {}) =>
      matchSpec(branches, tokensOf(text), options).map(({ kind }) => kind);

    it('start with the first one', () => {
      expect(kindsAt('')).toEqual(['slot']);
    });

    it('can go on with another one after each, or end there: no comma comes between', () => {
      expect(kindsAt('( LIMIT 1 )')).toEqual(['end', 'slot']);
      expect(kindsAt('( LIMIT 1 ) ( LIMIT 2 )')).toEqual(['end', 'slot']);
    });

    it('are where the cursor is while one is not closed', () => {
      const [inside, ...others] = matchSpec(branches, tokensOf('( LIMIT 1 ) ( LIMIT'));

      expect(others).toEqual([]);
      expect(inside).toMatchObject({ kind: 'slot', slot: branch, start: expect.any(Number) });
    });

    it('take nothing else between them', () => {
      expect(kindsAt('( LIMIT 1 ) ,')).toEqual([]);
      expect(kindsAt('( LIMIT 1 ) x')).toEqual([]);
    });

    it('end where one would take nothing of the text: another would take nothing either', () => {
      // No spec is built so: what may be left out starts none of them.
      const empty: CommandSpec = [
        { kind: 'repeat', unseparated: true, nodes: [optional(keyword('BY'), slot('column'))] },
      ];

      expect(matchSpec(empty, tokensOf('')).map(({ kind }) => kind)).toEqual(['keyword', 'end']);
    });

    it('go on where the lexer could not read the text only inside one: its command reads it', () => {
      expect(kindsAt('( LIMIT 1 )', { hasUnreadText: true })).toEqual([]);
      expect(kindsAt('( WHERE a ==', { hasUnreadText: true })).toEqual(['slot']);
    });
  });

  describe('a query in brackets', () => {
    const query = slot('subquery');
    const binding: CommandSpec = [slot('newName'), symbol('='), query, symbol(';')];
    const at = (text: string) => matchSpec(binding, tokensOf(text));

    it('is expected before its bracket, with the symbol that follows it', () => {
      expect(at('sub =')).toEqual([
        { kind: 'slot', slot: query, listed: [], start: undefined, followedBy: ';' },
      ]);
    });

    it('is read to the bracket that closes it, whatever is written in it', () => {
      expect(at('sub = ( FROM a | WHERE f ( b ) )')).toEqual([{ kind: 'symbol', text: ';' }]);
    });

    it('is where the cursor is while it is not closed', () => {
      expect(at('sub = ( FROM a').map(({ kind }) => kind)).toEqual(['slot']);
    });

    it('names its name as that of a query', () => {
      expect(at('')).toEqual([
        { kind: 'slot', slot: binding[0], listed: [], followedBy: '=', naming: query },
      ]);
    });
  });

  describe('a list of entities, or of queries in brackets', () => {
    const source = slot('entity', { entity: 'source' });
    const query = slot('subquery', { standsFor: 'source' });
    const field = slot('entity', { entity: 'metadataField' });
    const sources: CommandSpec = [
      repeat(choice([source], [query])),
      optional(keyword('METADATA'), repeat(field)),
    ];
    const at = (text: string) => matchSpec(sources, tokensOf(text));

    it('expects either, the entity as one of several', () => {
      expect(at('')).toEqual([
        { kind: 'slot', slot: source, listed: [], endsItem: true },
        { kind: 'slot', slot: query, listed: [], start: undefined },
      ]);
    });

    it('says what an item can start with at the comma, and what the command ends after', () => {
      expect(at('logs')).toEqual([
        { kind: 'separator', items: [source, query] },
        { kind: 'keyword', text: 'METADATA', followedBy: undefined },
        { kind: 'end', after: source },
      ]);
      expect(at('( FROM a )').at(-1)).toEqual({ kind: 'end', after: query });
      expect(at('logs METADATA _id').at(-1)).toEqual({ kind: 'end', after: field });
    });

    it('lists what is written for each slot apart', () => {
      expect(at('logs , ( FROM a ) ,')[0]).toMatchObject({ slot: source, listed: ['logs'] });
    });
  });

  describe('what stands for the cursor, where what comes after it is read too', () => {
    const options = slot('map', { parameters: {} });
    const withOptions: CommandSpec = [column, keyword('WITH'), options, keyword('ON'), column];
    const hole: SpecToken = { text: '', start: 0, end: 0, isHole: true };

    it('closes a map that is left open there: what follows is read as what follows', () => {
      const tokens = [...tokensOf('bytes WITH { "a" :'), hole, ...tokensOf('ON extension')];

      expect(matchSpec(withOptions, tokens)).toEqual([END]);
    });
  });

  describe('parts in any order that each start with a word and its symbol', () => {
    const value = slot('constant');
    const step = optional(word('step'), symbol('='), value);
    const buckets = optional(word('buckets'), symbol('='), value);
    const index = optional(word('index'), symbol('='), value);
    const query = slot('embedded', { language: 'promql' });
    const options: CommandSpec = [
      notTogether(anyOrder(step, buckets, index), [step, buckets]),
      named(query),
    ];
    const texts = (text: string, after = '') =>
      matchSpec(options, tokensOf(text), { after: () => tokensOf(after) })
        .map((item) => ('text' in item ? item.text : item.kind === 'slot' ? item.slot.role : ''))
        .sort();

    it('can each start where none is written, and so can what comes after them all', () => {
      expect(texts('')).toEqual(['buckets', 'embedded', 'index', 'newName', 'step']);
    });

    it('leave out the one that is not written together with one that is', () => {
      expect(texts('step = 5m')).toEqual(['embedded', 'index', 'newName']);
      expect(texts('index = a')).toEqual(['buckets', 'embedded', 'newName', 'step']);
    });

    it('leave out the one written after the cursor, and what is not written with it', () => {
      expect(texts('index = a', 'rate ( b ) step = 5m')).toEqual(['embedded', 'newName']);
    });

    it('are all that can come before one that is written right after the cursor', () => {
      expect(texts('', 'index = a')).toEqual(['buckets', 'step']);
      expect(texts('', 'step = 5m')).toEqual(['index']);
    });

    it('start with their word only where its symbol follows it, or nothing does', () => {
      expect(texts('step')).toEqual(['=']);
      // With anything else after it, the word is a part of what comes after them all.
      expect(texts('step ( a')).toEqual(['embedded']);
    });

    it('take as a value what starts with a digit or a quote, though it reads as a name', () => {
      const name = (text: string, start: number): SpecToken => ({
        text,
        start,
        end: start + text.length,
        isName: true,
      });
      const written = (last: string) => [...tokensOf('step ='), name(last, 7)];
      const roles = (tokens: SpecToken[]) =>
        matchSpec(options, tokens).map((item) => ('text' in item ? item.text : item.kind));

      expect(roles(written('5m'))).toContain('index');
      expect(roles(written("'2024-01-01'"))).toContain('index');
      expect(roles(written('later'))).toEqual([]);
    });
  });

  describe('a query in another language', () => {
    const query = slot('embedded', { language: 'promql' });
    const named_: CommandSpec = [named(query)];
    const at = (text: string) => matchSpec(named_, tokensOf(text));

    it('is where the cursor is from its start on, whatever is written of it', () => {
      expect(at('rate ( a [ 5m ] ) + b')).toEqual([
        { kind: 'slot', slot: query, listed: [], start: 0 },
      ]);
    });

    it('does not start with a name and its symbol: that is the name it is given', () => {
      expect(at('col =')).toEqual([
        { kind: 'slot', slot: query, listed: [], isNamed: true, start: undefined },
      ]);
      expect(at('col = rate ( a')).toEqual([
        { kind: 'slot', slot: query, listed: [], isNamed: true, start: 6 },
      ]);
    });

    it('leaves a quote that is open to a list of entities that can be written in one text', () => {
      const entity = (inOneText?: true) =>
        slot('entity', { entity: 'timeSeriesSource', ...(inOneText && { inOneText }) });
      const expectedIn = (item: SlotNode) =>
        matchSpec([word('index'), symbol('='), item], tokensOf('index ='), { hasUnreadText: true });

      expect(expectedIn(entity(true))).toHaveLength(1);
      expect(expectedIn(entity())).toEqual([]);
    });

    it('does not start with what stands between the parts of a command', () => {
      expect(at(', rate')).toEqual([]);
    });

    it('is all that takes a word that holds a bracket: such a word is no name', () => {
      const word_ = (text: string): SpecToken => ({ text, start: 0, end: text.length });
      const roles = (text: string) =>
        matchSpec(named_, [], { word: word_(text) }).map((item) =>
          item.kind === 'slot' ? item.slot.role : item.kind
        );

      expect(roles('metric')).toEqual(['newName', 'embedded']);
      expect(roles('metric{job')).toEqual(['embedded']);
      expect(roles('`metric{job`')).toEqual(['newName', 'embedded']);
    });

    it('is no new name where it holds a bracket, though the grammar reads one', () => {
      const naming: CommandSpec = [slot('newName'), symbol('=')];
      const name = (text: string): SpecToken => ({
        text,
        start: 0,
        end: text.length,
        isName: true,
      });

      expect(matchSpec(naming, [name('plain')])).toHaveLength(1);
      expect(matchSpec(naming, [name('metric{job')])).toEqual([]);
    });
  });

  describe('what comes after a list', () => {
    const keys = listOf(slot('column'));
    const group = slot('column');
    const clauses: CommandSpec = [
      anyOrder(optional(keyword('KEY BY'), keys), optional(keyword('GROUP BY'), group)),
    ];

    it('is no item of it: only the items of the list end one', () => {
      const [expected] = matchSpec(clauses, tokensOf('KEY BY a GROUP BY'));

      expect(expected).toMatchObject({ slot: group });
      expect(expected).not.toHaveProperty('endsItem', true);
    });
  });
});
