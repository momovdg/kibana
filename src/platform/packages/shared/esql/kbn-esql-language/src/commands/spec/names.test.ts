/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { SpecToken } from './cursor';
import { namesDefinedFor } from './names';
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

const namesIn = (text: string) => namesDefinedFor(grouping, spec, tokensOf(text), text);

describe('the names a part of a command defines', () => {
  it('are the ones given to what is written for the slot', () => {
    expect(namesIn('AVG ( ◌ ) BY abc = bytes , total = bytes + 1')).toEqual([
      { name: 'abc', expression: 'bytes' },
      { name: 'total', expression: 'bytes + 1' },
    ]);
  });

  it('are left out where no name is given: the expression is its own name', () => {
    expect(namesIn('COUNT ( ) BY BUCKET ( bytes , 10 ) , bytes')).toEqual([
      { name: undefined, expression: 'BUCKET ( bytes , 10 )' },
      { name: undefined, expression: 'bytes' },
    ]);
  });

  it('are not those of another slot', () => {
    expect(namesIn('total = AVG ( bytes ) BY abc = bytes')).toEqual([
      { name: 'abc', expression: 'bytes' },
    ]);
  });

  it('are found after a bracket left open at the cursor: the hole closes it', () => {
    expect(namesIn('AVG ( ◌ BY abc = bytes')).toEqual([{ name: 'abc', expression: 'bytes' }]);
    expect(namesIn('AVG ( bytes BY abc = bytes')).toEqual([]);
  });

  it('are found after an expression that is not started', () => {
    expect(namesIn('◌ BY abc = bytes')).toEqual([{ name: 'abc', expression: 'bytes' }]);
    expect(namesIn('BY abc = bytes')).toEqual([{ name: 'abc', expression: 'bytes' }]);
  });

  it('are none where the part is not written, or not yet with an expression', () => {
    expect(namesIn('AVG ( ◌ )')).toEqual([]);
    expect(namesIn('AVG ( bytes ) BY abc = ◌')).toEqual([]);
  });
});
