/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { readMapText, readOpenList, valuesByKey } from './map_list';

describe('a list of a map', () => {
  it('is read where the text ends in one: its key and the texts in it', () => {
    expect(readOpenList('WITH { "properties": [')).toMatchObject({
      key: 'properties',
      written: [],
    });
    expect(readOpenList('WITH { "a": 1, "properties": ["name", "os", ')).toMatchObject({
      key: 'properties',
      written: ['name', 'os'],
    });
  });

  it('says whether the text ends after one of its texts, with or without a space', () => {
    const isAfterText = (text: string) => readOpenList(text)?.isAfterText;

    expect(isAfterText('WITH { "properties": ["name"')).toBe(true);
    expect(isAfterText('WITH { "properties": ["name", "os" ')).toBe(true);
    expect(isAfterText('WITH { "properties": [')).toBe(false);
    expect(isAfterText('WITH { "properties": ["name", ')).toBe(false);
    expect(isAfterText('WITH { "properties": ["name", "o')).toBe(false);
    expect(isAfterText('WITH { "properties": ["name", "')).toBe(false);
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
    expect(valuesByKey(values, '{ "database_file": "geolite2-asn.mmdb", "properties": [')).toEqual([
      'asn',
    ]);
  });

  it('are those of the pattern that holds while the key is not written', () => {
    expect(valuesByKey(values, '{ "properties": [')).toEqual(['city_name', 'location']);
  });

  it('are every value there is where the key matches no pattern, or is no text', () => {
    const all = ['asn', 'city_name', 'location'];

    expect(valuesByKey(values, '{ "database_file": "other.mmdb", "properties": [')).toEqual(all);
    expect(valuesByKey(values, '{ "database_file": ?file, "properties": [')).toEqual(all);
  });

  it('follow the key wherever it is written in the map', () => {
    expect(valuesByKey(values, '{ "properties": [ ], "database_file": "x-ASN.mmdb"')).toEqual([
      'asn',
    ]);
  });
});

describe('the text of a map of a query', () => {
  const from = (query: string) => readMapText(query, query.indexOf('{'));

  it('goes from the brace that opens it to the one that closes it, maps inside it too', () => {
    expect(from('X WITH { "a": { "b": 1 }, "c": 2 } | LIMIT 1')).toBe(
      '{ "a": { "b": 1 }, "c": 2 }'
    );
  });

  it('takes a brace, a pipe or a quote inside a text as a part of that text', () => {
    expect(from('X WITH { "a": "}|", "b": 1 } | Y')).toBe('{ "a": "}|", "b": 1 }');
    expect(from('X WITH { "a": "\\"}", "b": 1 } | Y')).toBe('{ "a": "\\"}", "b": 1 }');
    expect(from('X WITH { "a": "\\\\", "b": 1 } | Y')).toBe('{ "a": "\\\\", "b": 1 }');
  });

  it('ends with its command where it is not closed, whether a text is left open or not', () => {
    expect(from('X WITH { "a": 1, | LIMIT 1')).toBe('{ "a": 1, ');
    expect(from('X WITH { "a": "b | LIMIT 1')).toBe('{ "a": "b ');
  });
});
