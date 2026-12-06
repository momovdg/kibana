/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { synth } from '@elastic/esql';
import type { ESQLFieldWithMetadata } from '@kbn/esql-types';
import type { ESQLColumnData } from '../types';
import { columnsAfter } from './columns_after';

const join = synth.cmd`LOOKUP JOIN join_index ON fieldA`;

describe('JOIN columnsAfter', () => {
  it('asks for the columns of the index it looks rows up in, by its name', async () => {
    const lookupIndexColumns = jest.fn().mockResolvedValue([]);

    await columnsAfter(join, [], '', {
      lookupIndexColumns,
      policyColumns: () => Promise.resolve([]),
      sourceColumns: () => Promise.resolve([]),
    });

    expect(lookupIndexColumns).toHaveBeenCalledWith('join_index');
  });

  it('returns previousColumns when no join columns', async () => {
    const previousColumns: ESQLColumnData[] = [
      { name: 'fieldA', type: 'keyword', userDefined: false },
      { name: 'fieldB', type: 'long', userDefined: false },
    ];

    const result = await columnsAfter(join, previousColumns, '', {
      lookupIndexColumns: () => Promise.resolve([]),
      policyColumns: () => Promise.resolve([]),
      sourceColumns: () => Promise.resolve([]),
    });

    expect(result).toEqual(previousColumns);
  });

  it('prepends joinColumns to previousColumns when joinColumns is provided', async () => {
    const previousColumns: ESQLColumnData[] = [
      { name: 'fieldA', type: 'keyword', userDefined: false },
      { name: 'fieldB', type: 'long', userDefined: false },
    ];
    const joinColumns: ESQLFieldWithMetadata[] = [
      { name: 'joinField1', type: 'keyword', userDefined: false },
      { name: 'joinField2', type: 'double', userDefined: false },
    ];

    const result = await columnsAfter(join, previousColumns, '', {
      lookupIndexColumns: () => Promise.resolve(joinColumns),
      policyColumns: () => Promise.resolve([]),
      sourceColumns: () => Promise.resolve([]),
    });

    expect(result).toEqual([...joinColumns, ...previousColumns]);
  });

  it('overwrites previous columns with the same name', async () => {
    const previousColumns: ESQLColumnData[] = [
      { name: 'fieldA', type: 'keyword', userDefined: false },
      { name: 'fieldB', type: 'long', userDefined: false },
    ];
    const joinColumns: ESQLFieldWithMetadata[] = [
      { name: 'fieldA', type: 'text', userDefined: false },
      { name: 'fieldC', type: 'double', userDefined: false },
    ];

    const result = await columnsAfter(join, previousColumns, '', {
      lookupIndexColumns: () => Promise.resolve(joinColumns),
      policyColumns: () => Promise.resolve([]),
      sourceColumns: () => Promise.resolve([]),
    });

    expect(result).toEqual([
      { name: 'fieldA', type: 'text', userDefined: false },
      { name: 'fieldC', type: 'double', userDefined: false },
      { name: 'fieldB', type: 'long', userDefined: false },
    ]);
  });
});
