/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import type { ESQLFieldWithMetadata } from '@kbn/esql-types';
import { synth } from '@elastic/esql';
import type { ESQLCommand } from '@elastic/esql/types';
import { columnsAfter } from './columns_after';

describe('KEEP', () => {
  it('should return the correct fields after the command', () => {
    const previousCommandFields: ESQLFieldWithMetadata[] = [
      { name: 'field1', type: 'keyword', userDefined: false },
      { name: 'field2', type: 'double', userDefined: false },
    ];

    const result = columnsAfter(synth.cmd`KEEP field1`, previousCommandFields, '');

    expect(result).toEqual([{ name: 'field1', type: 'keyword', userDefined: false }]);
  });

  it('returns fields in the order specified by the command', () => {
    const previousCommandFields: ESQLFieldWithMetadata[] = [
      { name: 'field1', type: 'keyword', userDefined: false },
      { name: 'field2', type: 'double', userDefined: false },
    ];

    const result = columnsAfter(synth.cmd`KEEP field2, field1`, previousCommandFields, '');

    expect(result.map(({ name }) => name)).toEqual(['field2', 'field1']);
  });

  it('keeps the last occurrence of repeated fields', () => {
    const previousCommandFields: ESQLFieldWithMetadata[] = [
      { name: 'field1', type: 'keyword', userDefined: false },
      { name: 'field2', type: 'double', userDefined: false },
    ];

    const result = columnsAfter(synth.cmd`KEEP field1, field2, field1`, previousCommandFields, '');

    expect(result.map(({ name }) => name)).toEqual(['field2', 'field1']);
  });

  describe('with patterns', () => {
    const columns: ESQLFieldWithMetadata[] = [
      'message',
      'bytes',
      'body',
      'host.name',
      'status',
    ].map((name) => ({ name, type: 'keyword', userDefined: false }));
    const namesAfter = (command: ESQLCommand) =>
      columnsAfter(command, columns, '').map(({ name }) => name);

    it('keeps the columns a pattern matches, in the order they had', () => {
      expect(namesAfter(synth.cmd`KEEP mess*, b*`)).toEqual(['message', 'bytes', 'body']);
      expect(namesAfter(synth.cmd`KEEP *.name`)).toEqual(['host.name']);
      expect(namesAfter(synth.cmd`KEEP *`)).toEqual(columns.map(({ name }) => name));
    });

    it('places a column where the most exact of the names that match it is written', () => {
      expect(namesAfter(synth.cmd`KEEP body, b*`)).toEqual(['body', 'bytes']);
      expect(namesAfter(synth.cmd`KEEP b*, status, *`)).toEqual([
        'bytes',
        'body',
        'status',
        'message',
        'host.name',
      ]);
    });

    it('places it at the last of two patterns that are as exact', () => {
      expect(namesAfter(synth.cmd`KEEP b*, mess*, *y*`)).toEqual(['message', 'bytes', 'body']);
    });
  });
});
