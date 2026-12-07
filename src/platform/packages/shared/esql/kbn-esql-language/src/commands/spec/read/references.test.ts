/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { Parser, Walker } from '@elastic/esql';
import { readCursor } from './cursor';
import { createReferences, unquoted } from './references';
import { Location } from '../../registry/types';
import { choice, keyword, named, optional, repeat, slot, type CommandSpec } from '../types';

const grouping = slot('expression', { functions: Location.STATS_BY });
const aggregation = slot('expression', { functions: Location.STATS, reads: grouping });
const groupings = [keyword('BY'), repeat(named(grouping))] as const;
const stats: CommandSpec = [
  choice([repeat(named(aggregation)), optional(...groupings)], groupings),
];

const policy = slot('entity', { entity: 'policy' });
const enrich: CommandSpec = [
  repeat(policy, optional(keyword('WITH'), named(slot('column', { of: policy })))),
];

/** What is written for the slots of a spec, in a query with the cursor at `▮`. */
const referencesIn = (spec: CommandSpec, marked: string) => {
  const cursorPosition = marked.indexOf('▮');
  const query = marked.replace('▮', '');
  const before = query.slice(0, cursorPosition);
  // The command the cursor is in: the last one to start, also in a query in brackets.
  const commands = Walker.commands(Parser.parse(before).root);
  const command = commands[commands.length - 1];

  return createReferences({
    spec,
    query,
    command,
    cursorPosition,
    cursor: readCursor(before, command),
  });
};

const definedIn = (marked: string) =>
  referencesIn(stats, marked)
    .writtenFor(grouping)
    .map(({ name, expression }) => ({ name, expression }));

describe('what is written for the slot another slot points at', () => {
  it('is each value written for it, under the name given to it', () => {
    expect(definedIn('FROM a | STATS AVG(▮) BY abc = bytes, total = bytes + 1')).toEqual([
      { name: 'abc', expression: 'bytes' },
      { name: 'total', expression: 'bytes + 1' },
    ]);
  });

  it('has no name where none is given: the value is its own name', () => {
    expect(definedIn('FROM a | STATS COUNT() WHERE ▮ BY BUCKET(bytes, 10), bytes')).toEqual([
      { name: undefined, expression: 'BUCKET(bytes, 10)' },
      { name: undefined, expression: 'bytes' },
    ]);
  });

  it('says where each is written: the name, or the value that has none', () => {
    const query = 'FROM a | STATS ▮ BY abc = bytes, bytes + 1';
    const places = referencesIn(stats, query)
      .writtenFor(grouping)
      .map(({ location: { min, max } }) => query.replace('▮', '').slice(min, max + 1));

    expect(places).toEqual(['abc', 'bytes + 1']);
  });

  it('is nothing of another slot', () => {
    expect(definedIn('FROM a | STATS total = AVG(bytes) ▮ BY abc = bytes')).toEqual([
      { name: 'abc', expression: 'bytes' },
    ]);
  });

  it('is found after a bracket left open at the cursor, and after nothing written at all', () => {
    expect(definedIn('FROM a | STATS AVG(▮ BY abc = bytes')).toEqual([
      { name: 'abc', expression: 'bytes' },
    ]);
    expect(definedIn('FROM a | STATS ▮ BY abc = bytes')).toEqual([
      { name: 'abc', expression: 'bytes' },
    ]);
  });

  it('is nothing where the slot is not written, or not yet with a value', () => {
    expect(definedIn('FROM a | STATS AVG(▮)')).toEqual([]);
    expect(definedIn('FROM a | STATS AVG(bytes) BY abc = ▮')).toEqual([]);
  });

  describe('for a slot that is written once, as an entity', () => {
    it('is the value written before the cursor', () => {
      expect(referencesIn(enrich, 'FROM a | ENRICH _any:languages WITH ▮').valueOf(policy)).toBe(
        '_any:languages'
      );
    });

    it('is the last one before the cursor where it is written more than once', () => {
      expect(
        referencesIn(enrich, 'FROM a | ENRICH first WITH a, second WITH ▮, third').valueOf(policy)
      ).toBe('second');
    });

    it('is the first one after the cursor where none comes before it', () => {
      expect(referencesIn(stats, 'FROM a | STATS ▮ BY bytes, extension').valueOf(grouping)).toBe(
        'bytes'
      );
    });

    it('is found where nothing is being written at the cursor: after a value that is whole', () => {
      expect(referencesIn(enrich, 'FROM a | ENRICH languages WITH name ▮').valueOf(policy)).toBe(
        'languages'
      );
      expect(
        referencesIn(enrich, 'FROM a | ENRICH languages WITH name ▮, other').valueOf(policy)
      ).toBe('languages');
    });

    it('is nothing where it is not written', () => {
      expect(referencesIn(enrich, 'FROM a | ENRICH ▮').valueOf(policy)).toBeUndefined();
    });
  });

  it('says whether the command has nothing but what is at the cursor', () => {
    const keep: CommandSpec = [repeat(slot('column'))];
    const isEmpty = (marked: string) => referencesIn(keep, marked).isEmptyBesidesCursor();

    expect(isEmpty('FROM a | KEEP ▮')).toBe(true);
    expect(isEmpty('FROM a | KEEP by▮')).toBe(true);
    expect(isEmpty('FROM a | KEEP by▮ | LIMIT 1')).toBe(true);
    expect(isEmpty('FROM a | KEEP bytes, ▮')).toBe(false);
    expect(isEmpty('FROM a | KEEP ▮, bytes')).toBe(false);
  });

  it('has a name without the quotes it can be written in', () => {
    expect(unquoted('`my field`')).toBe('my field');
  });
});
