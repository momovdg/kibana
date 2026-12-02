/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { readOpenList, valuesBy } from './map_list';

describe('a list of a map', () => {
  it('is read where the text ends in one: its key and the texts in it', () => {
    expect(readOpenList('WITH { "properties": [')).toEqual({ key: 'properties', written: [] });
    expect(readOpenList('WITH { "a": 1, "properties": ["name", "os", ')).toEqual({
      key: 'properties',
      written: ['name', 'os'],
    });
  });

  it('is not read once it is closed, or where the text ends in none', () => {
    expect(readOpenList('WITH { "properties": ["name"], ')).toBeUndefined();
    expect(readOpenList('WITH { "properties": ')).toBeUndefined();
    expect(readOpenList('WITH { ')).toBeUndefined();
  });
});

describe('the values of a list that depend on another key', () => {
  const values = {
    key: 'database_file',
    matching: { '*-City.mmdb': ['city_name', 'location'], '*-ASN.mmdb': ['asn'] },
    whenNotWritten: '*-City.mmdb',
  };

  it('are those of the pattern the value of that key matches, whatever its case', () => {
    expect(valuesBy(values, '{ "database_file": "geolite2-asn.mmdb", "properties": [')).toEqual([
      'asn',
    ]);
  });

  it('are those of the pattern that holds while the key is not written', () => {
    expect(valuesBy(values, '{ "properties": [')).toEqual(['city_name', 'location']);
  });

  it('are every value there is where the key matches no pattern, or is no text', () => {
    const all = ['asn', 'city_name', 'location'];

    expect(valuesBy(values, '{ "database_file": "other.mmdb", "properties": [')).toEqual(all);
    expect(valuesBy(values, '{ "database_file": ?file, "properties": [')).toEqual(all);
  });

  it('follow the key wherever it is written in the map', () => {
    expect(valuesBy(values, '{ "properties": [ ], "database_file": "x-ASN.mmdb"')).toEqual(['asn']);
  });
});
