/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ESQLAstAllCommands } from '@elastic/esql/types';
import { offerRestOfName } from './command_name';

const PIPELINE = 'FROM a | ';

/** What is left of a name, with what is written of the command, the cursor at its end. */
const restAt = (written: string, name: string): string[] | undefined => {
  const query = `${PIPELINE}${written}`;
  const command = {
    name,
    location: { min: PIPELINE.length, max: query.length },
  } as ESQLAstAllCommands;

  return offerRestOfName(query, command, query.length)?.map(({ text }) => text);
};

describe('the name of a command that is written in several words', () => {
  it('is finished before anything of the command: what is left of it is offered', () => {
    expect(restAt('INLINE ', 'inline stats')).toEqual(['STATS ']);
    expect(restAt('INLINE ST', 'inline stats')).toEqual(['STATS ']);
    expect(restAt('inline   stats', 'inline stats')).toEqual(['STATS ']);
    expect(restAt('INL', 'inline stats')).toEqual(['INLINE STATS ']);
  });

  it('is one of the names the command has: its type comes first', () => {
    expect(restAt('LOOKUP J', 'join')).toEqual(['JOIN ']);
    expect(restAt('LOOKUP X', 'join')).toEqual([]);
  });

  it('is written once all its words are: the spec of the command goes on', () => {
    expect(restAt('INLINE STATS ', 'inline stats')).toBeUndefined();
    expect(restAt('LOOKUP JOIN idx', 'join')).toBeUndefined();
    // Whatever the words are: the grammar took them for the name.
    expect(restAt('LEFT JOIN ', 'join')).toBeUndefined();
  });

  it('has nothing to say of a name that is one word', () => {
    expect(restAt('KEE', 'keep')).toBeUndefined();
    expect(restAt('KEEP ', 'keep')).toBeUndefined();
  });
});
