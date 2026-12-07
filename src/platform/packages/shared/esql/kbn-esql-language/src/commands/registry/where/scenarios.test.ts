/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { fieldsOf } from '../../../__tests__/editor/cluster';
import { createEditor } from '../../../__tests__/editor/editor';

const LOGS = fieldsOf('logs');

describe('WHERE in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions, the value typed', async () => {
    const compared = (await editor.choose('FROM logs | ▮', 'WHERE', 'status', '==')).replace(
      '▮',
      '200 ▮'
    );

    expect(compared).toBe('FROM logs | WHERE status == 200 ▮');
    expect(await editor.choose(compared, 'AND', 'success', '|')).toBe(
      'FROM logs | WHERE status == 200 AND success | ▮'
    );
  });

  it('starts with a column or a function, columns first', async () => {
    const { labels, ofKind } = await editor.at('FROM logs | WHERE ▮');

    expect(labels.slice(0, LOGS.length)).toEqual(LOGS);
    expect(ofKind('Function')).toEqual(expect.arrayContaining(['STARTS_WITH', 'MATCH']));
    expect(ofKind('Function')).not.toContain('AVG');
  });

  it('offers the operators the type of a column takes', async () => {
    const afterNumber = (await editor.at('FROM logs | WHERE status ▮')).labels;
    const afterText = (await editor.at('FROM logs | WHERE host.name ▮')).labels;

    const comparisons = ['!=', '<', '<=', '==', '>', '>='];
    const always = ['IN', 'IS NOT NULL', 'IS NULL'];

    expect(afterNumber).toEqual([
      '-',
      ':',
      '!=',
      '*',
      '/',
      '%',
      '+',
      '<',
      '<=',
      '==',
      '>',
      '>=',
      ...always,
      'NOT IN',
    ]);
    expect(afterText).toEqual([
      ':',
      ...comparisons,
      ...always,
      'LIKE',
      'NOT IN',
      'NOT LIKE',
      'NOT RLIKE',
      'RLIKE',
    ]);
  });

  it('offers what a number can be compared with', async () => {
    const { labels } = await editor.at('FROM logs | WHERE status == ▮');

    expect(labels.slice(0, 3)).toEqual(['bytes', 'duration', 'status']);
    expect(labels).not.toContain('message');
  });

  it('ends, or goes on, only once it is a condition', async () => {
    expect((await editor.at('FROM logs | WHERE status ▮')).labels).not.toContain('|');
    expect((await editor.at('FROM logs | WHERE status == 200 ▮')).labels).toEqual([
      'New line ⏎',
      '|',
      'AND',
      'OR',
    ]);
    expect((await editor.at('FROM logs | WHERE success ▮')).labels).toEqual([
      'New line ⏎',
      '|',
      ':',
      '!=',
      '==',
      'AND',
      'IN',
      'IS NOT NULL',
      'IS NULL',
      'NOT',
      'NOT IN',
      'OR',
    ]);
  });

  it('shows the operator that is being typed after a column', async () => {
    const { shown, accept } = await editor.typing('FROM logs | WHERE success a▮');

    expect(shown).toEqual(['AND']);
    expect(accept('AND')).toBe('FROM logs | WHERE success AND ▮');
  });

  it('reads the columns the commands before it made', async () => {
    const { shown } = await editor.typing('FROM logs | EVAL kb = bytes / 1024 | WHERE k▮');

    expect(shown[0]).toBe('kb');
  });

  it('fills the arguments of a function by their type, and goes on to the next one', async () => {
    const { labels, accept } = await editor.at('FROM logs | WHERE STARTS_WITH(▮');

    expect(labels).toEqual(expect.arrayContaining(['host.name', 'message']));
    expect(labels).not.toContain('bytes');
    expect(accept('host.name')).toBe('FROM logs | WHERE STARTS_WITH(host.name, ▮');
  });

  it('leaves the rest of the query alone', async () => {
    const { accept } = await editor.at('FROM logs | WHERE st▮ | LIMIT 10');

    expect(accept('status')).toBe('FROM logs | WHERE status ▮ | LIMIT 10');
  });

  it('shows the operator that is being typed after a number, which reads as its unit', async () => {
    const { shown, accept } = await editor.typing('FROM logs | WHERE status == 200 a▮ | LIMIT 10');

    expect(shown).toEqual(['AND']);
    expect(accept('AND')).toBe('FROM logs | WHERE status == 200 AND ▮ | LIMIT 10');
  });
  it('goes on after the operators that take more than a value', async () => {
    const list = await editor.at('FROM logs | WHERE status IN ▮');
    const pattern = await editor.at('FROM logs | WHERE message LIKE ▮');

    expect(list.labels).toEqual(['(FROM ...)', '(ROW ...)', '(TS ...)', '( ... )']);
    expect(list.accept('( ... )')).toBe('FROM logs | WHERE status IN (▮)');
    expect((await editor.at('FROM logs | WHERE status IN (▮')).ofKind('Variable')).toEqual([
      'status',
    ]);
    expect((await editor.at('FROM logs | WHERE status IS ▮')).labels).toEqual([
      'IS NOT NULL',
      'IS NULL',
    ]);
    expect((await editor.at('FROM logs | WHERE NOT ▮')).ofKind('Variable')).toEqual(['success']);
    expect(pattern.labels).toEqual(['?', '*']);
    expect(pattern.accept('*')).toBe('FROM logs | WHERE message LIKE "▮*"');
  });

  it('lists the types a value can be turned into', async () => {
    const { labels } = await editor.at('FROM logs | WHERE status::▮');

    expect(labels).toEqual(expect.arrayContaining(['boolean', 'double', 'keyword', 'long']));
    expect(labels).not.toContain('status');
  });

  it('compares a date with the time range of the dashboard', async () => {
    const { labels, ofKind } = await editor.at('FROM logs | WHERE @timestamp > ▮');

    expect(labels.slice(0, 3)).toEqual(['Choose from the time picker', '?_tend', '?_tstart']);
    expect(ofKind('Variable')).toEqual(['@timestamp']);
  });

  it('has an operator take the place of the whole word typed of it', async () => {
    expect((await editor.at('FROM logs | WHERE message LI▮')).accept('IN')).toBe(
      'FROM logs | WHERE message IN ▮'
    );
    expect((await editor.at('FROM logs | WHERE message LI▮')).accept('LIKE')).toBe(
      'FROM logs | WHERE message LIKE ▮'
    );
    expect((await editor.at('FROM logs | WHERE message IS N▮')).accept('IS NOT NULL')).toBe(
      'FROM logs | WHERE message IS NOT NULL ▮'
    );
  });

  it('asks for the unit of a number taken from a moment, or added to one', async () => {
    const units = ['d', 'h', 'm', 'mo', 'ms', 'q', 's', 'w', 'y'];

    expect((await editor.at('FROM logs | WHERE @timestamp > NOW() - 1 ▮')).labels).toEqual(units);
    expect((await editor.at('FROM logs | WHERE @timestamp + 1 ▮')).labels).toEqual(units);
    expect((await editor.typing('FROM logs | WHERE @timestamp > NOW() - 1 m▮')).shown).toEqual([
      'm',
      'mo',
      'ms',
    ]);
    expect((await editor.at('FROM logs | WHERE @timestamp > NOW() - 1 ▮')).accept('h')).toBe(
      'FROM logs | WHERE @timestamp > NOW() - 1 h ▮'
    );
    expect((await editor.at('FROM logs | WHERE status > bytes - 1 ▮')).labels).not.toContain('h');
  });
});
