/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { SpecToken } from './cursor';
import { definitionsOf, unquoted } from './names';
import { Location } from '../registry/types';
import { choice, keyword, named, optional, repeat, slot, type CommandSpec } from './types';

const grouping = slot('expression', { functions: Location.STATS_BY });
const aggregation = slot('expression', { functions: Location.STATS, reads: grouping });
const groupings = [keyword('BY'), repeat(named(grouping))] as const;
const spec: CommandSpec = [choice([repeat(named(aggregation)), optional(...groupings)], groupings)];

/** The tokens of a text, split at spaces, with a hole where `◌` is written. */
const tokensOf = (text: string): SpecToken[] =>
  [...text.matchAll(/\S+/g)].map(({ 0: part, index = 0 }) => ({
    text: part === '◌' ? '' : part,
    start: index,
    end: index + part.length,
    isHole: part === '◌',
  }));

const definedIn = (text: string) =>
  definitionsOf(grouping, spec, tokensOf(text), text).map(({ name, expression }) => ({
    name,
    expression,
  }));

describe('what a part of a command defines', () => {
  it('is each expression written for the slot, under the name given to it', () => {
    expect(definedIn('AVG ( ◌ ) BY abc = bytes , total = bytes + 1')).toEqual([
      { name: 'abc', expression: 'bytes' },
      { name: 'total', expression: 'bytes + 1' },
    ]);
  });

  it('has no name where none is given: the expression is its own name', () => {
    expect(definedIn('COUNT ( ) BY BUCKET ( bytes , 10 ) , bytes')).toEqual([
      { name: undefined, expression: 'BUCKET ( bytes , 10 )' },
      { name: undefined, expression: 'bytes' },
    ]);
  });

  it('says where each is written: the name, or the expression that has none', () => {
    const text = 'COUNT ( ) BY abc = bytes , bytes + 1';

    expect(
      definitionsOf(grouping, spec, tokensOf(text), text).map(({ location }) => location)
    ).toEqual([
      { min: 13, max: 15 },
      { min: 27, max: 35 },
    ]);
  });

  it('is nothing of another slot', () => {
    expect(definedIn('total = AVG ( bytes ) BY abc = bytes')).toEqual([
      { name: 'abc', expression: 'bytes' },
    ]);
  });

  it('is found after a bracket left open at the cursor: the hole closes it', () => {
    expect(definedIn('AVG ( ◌ BY abc = bytes')).toEqual([{ name: 'abc', expression: 'bytes' }]);
    expect(definedIn('AVG ( bytes BY abc = bytes')).toEqual([]);
  });

  it('is found after an expression that is not started', () => {
    expect(definedIn('◌ BY abc = bytes')).toEqual([{ name: 'abc', expression: 'bytes' }]);
    expect(definedIn('BY abc = bytes')).toEqual([{ name: 'abc', expression: 'bytes' }]);
  });

  it('is nothing where the part is not written, or not yet with an expression', () => {
    expect(definedIn('AVG ( ◌ )')).toEqual([]);
    expect(definedIn('AVG ( bytes ) BY abc = ◌')).toEqual([]);
  });

  it('has a name without the quotes it can be written in', () => {
    expect(unquoted('`my field`')).toBe('my field');
  });
});
