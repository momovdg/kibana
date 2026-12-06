/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { synth } from '@elastic/esql';
import type { ESQLCommand } from '@elastic/esql/types';
import type { ESQLColumnData } from '../types';
import { columnsAfter } from './columns_after';

describe('DROP', () => {
  it('removes the columns defined in the command', () => {
    const previousColumns: ESQLColumnData[] = [
      { name: 'field1', type: 'keyword', userDefined: false },
      { name: 'field2', type: 'double', userDefined: false },
    ];

    const result = columnsAfter(synth.cmd`DROP field1`, previousColumns);

    expect(result).toEqual([{ name: 'field2', type: 'double', userDefined: false }]);
  });

  it('removes the columns a pattern matches', () => {
    const columns: ESQLColumnData[] = ['message', 'bytes', 'host.name', 'agent.name'].map(
      (name) => ({ name, type: 'keyword', userDefined: false })
    );
    const namesAfter = (command: ESQLCommand) =>
      columnsAfter(command, columns).map(({ name }) => name);

    expect(namesAfter(synth.cmd`DROP *.name`)).toEqual(['message', 'bytes']);
    expect(namesAfter(synth.cmd`DROP mess*, bytes`)).toEqual(['host.name', 'agent.name']);
    expect(namesAfter(synth.cmd`DROP *`)).toEqual([]);
  });
});
