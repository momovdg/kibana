/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { getCommandNameSuggestions, type CommandStart } from './command_names';

const namesAt = (start: CommandStart, options = {}): string[] =>
  getCommandNameSuggestions(start, options).map(({ label }) => label);

describe('the names of the commands that can start at a place', () => {
  it('are those a query starts with, at the start of a query', () => {
    expect(namesAt('query').sort()).toEqual(['FROM', 'LET', 'PROMQL', 'ROW', 'SET', 'SHOW', 'TS']);
  });

  it('are those that read rows from somewhere, in brackets that stand for a source', () => {
    expect(namesAt('sourceInBrackets').sort()).toEqual(['FROM', 'ROW', 'TS']);
  });

  it('are those that work on rows, after another command', () => {
    const names = namesAt('afterCommand');

    expect(names).toEqual(
      expect.arrayContaining(['WHERE', 'LIMIT', 'LOOKUP JOIN', 'INLINE STATS'])
    );
    expect(names).not.toEqual(expect.arrayContaining(['FROM']));
    expect(names).not.toEqual(expect.arrayContaining(['SET']));
  });

  it('leave out a command that cannot come next, and the one that is excepted', () => {
    expect(namesAt('query', { precedingCommandNames: ['let'] })).not.toContain('SET');
    expect(namesAt('afterCommand')).toContain('FORK');
    expect(namesAt('afterCommand', { except: 'fork' })).not.toContain('FORK');
  });
});
