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

describe('STATS in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions', async () => {
    const summed = await editor.choose('FROM logs | ▮', 'STATS', 'col0', 'SUM', 'bytes');

    expect(summed).toBe('FROM logs | STATS col0 = SUM(bytes▮)');
    expect(await editor.choose(summed.replace('▮)', ') ▮'), 'BY', 'host.name', '|')).toBe(
      'FROM logs | STATS col0 = SUM(bytes) BY host.name | ▮'
    );
  });

  it('starts with BY, a name, or an aggregation: no column on its own', async () => {
    const { labels, ofKind } = await editor.at('FROM logs | STATS ▮');

    expect(labels.slice(0, 2)).toEqual(['BY', 'col0']);
    expect(ofKind('Function')).toEqual(expect.arrayContaining(['AVG', 'COUNT', 'SUM']));
    expect(labels).not.toContain('bytes');
  });

  it('aggregates the columns of the type the function takes', async () => {
    const { labels } = await editor.at('FROM logs | STATS SUM(▮');

    expect(labels).toEqual(expect.arrayContaining(['bytes', 'duration', 'status']));
    expect(labels).not.toContain('message');
  });

  it('takes no aggregation inside an aggregation', async () => {
    const { ofKind } = await editor.at('FROM logs | STATS SUM(▮');

    expect(ofKind('Function')).toContain('ABS');
    expect(ofKind('Function')).not.toContain('AVG');
  });

  it('goes on after an aggregation: a filter, the groups, another one, or the end', async () => {
    const { labels } = await editor.at('FROM logs | STATS total = SUM(bytes) ▮');

    expect(labels.slice(0, 5)).toEqual(['BY', 'WHERE', 'New line ⏎', '|', ',']);
  });

  it('shows the keyword that is being typed after an aggregation', async () => {
    const { shown, accept } = await editor.typing('FROM logs | STATS total = SUM(bytes) b▮');

    expect(shown).toEqual(['BY']);
    expect(accept('BY')).toBe('FROM logs | STATS total = SUM(bytes) BY ▮');
  });

  it('filters an aggregation by the columns of the query', async () => {
    const { labels } = await editor.at('FROM logs | STATS total = SUM(bytes) WHERE ▮ BY host.name');

    expect(labels.slice(0, LOGS.length)).toEqual(LOGS);
  });

  it('groups by a histogram, a name, a column or a function', async () => {
    const { labels, accept } = await editor.at('FROM logs | STATS total = SUM(bytes) BY ▮');

    expect(labels.slice(0, 2)).toEqual(['Add date histogram', 'col0']);
    expect(labels).toEqual(expect.arrayContaining(LOGS));
    expect(accept('Add date histogram')).toBe(
      'FROM logs | STATS total = SUM(bytes) BY BUCKET(▮, 50, ?_tstart, ?_tend)'
    );
  });

  it('aims a histogram at the number of bars the user prefers', async () => {
    const preferring = createEditor({ histogramBars: 20 });
    const { accept } = await preferring.at('FROM logs | STATS COUNT(*) BY ▮');

    expect(accept('Add date histogram')).toContain('BUCKET(▮, 20, ');
  });

  it('lets an aggregation read the name of a group written after it', async () => {
    const { labels } = await editor.at('FROM logs | STATS MAX(▮) BY size = bytes / 1024');

    expect(labels).toContain('size');
  });

  it('leaves the next command the groups and what was aggregated', async () => {
    expect(
      (await editor.at('FROM logs | STATS total = SUM(bytes), COUNT(*) BY host.name | KEEP ▮'))
        .labels
    ).toEqual(['COUNT(*)', 'host.name', 'total']);
  });

  it('aggregates over time after a source of time series', async () => {
    const { labels, ofKind } = await editor.at('TS metrics | STATS AVG(▮');

    expect(ofKind('Function')).toContain('RATE');
    expect((await editor.at('FROM logs | STATS AVG(▮')).ofKind('Function')).not.toContain('RATE');
    expect((await editor.at('TS metrics | STATS AVG(RATE(▮')).labels).toContain('requests');
    expect(labels).toContain('cpu');
  });

  it('offers each operator once after an aggregation', async () => {
    const operators = (await editor.at('FROM logs | STATS total = SUM(bytes) ▮')).ofKind(
      'Operator'
    );

    expect(operators).toEqual([...new Set(operators)]);
    expect(operators).toContain('-');
  });
  it('filters the rows of one aggregation, after which the next one or the grouping comes', async () => {
    const filtered = 'FROM logs | STATS total = SUM(bytes) WHERE status == 200';

    expect(
      (await editor.at('FROM logs | STATS total = SUM(bytes) WHERE ▮')).ofKind('Variable')
    ).toEqual(LOGS);
    expect((await editor.at(`${filtered} ▮`)).labels).toEqual([
      'BY',
      'New line ⏎',
      '|',
      ',',
      'AND',
      'OR',
    ]);
    expect((await editor.at(`${filtered}, ▮`)).labels[0]).toBe('col0');
    expect((await editor.at(`${filtered}, ▮`)).ofKind('Variable')).toEqual(['col0']);
  });

  it('groups with no aggregation at all', async () => {
    expect((await editor.at('FROM logs | STATS BY host.name ▮')).labels).toEqual([
      'New line ⏎',
      '|',
      ',',
    ]);
    expect(await editor.choose('FROM logs | STATS ▮', 'BY', 'host.name', '|', 'KEEP')).toBe(
      'FROM logs | STATS BY host.name | KEEP ▮'
    );
    expect((await editor.at('FROM logs | STATS BY host.name | KEEP ▮')).labels).toEqual([
      'host.name',
    ]);
  });

  it('takes nothing after the comma of a function that has all its arguments', async () => {
    expect((await editor.at('FROM logs | STATS COUNT(*) BY CATEGORIZE(message, ▮')).labels).toEqual(
      []
    );
  });

  it('reads a name that is no column as a new name after BY', async () => {
    expect((await editor.at('FROM logs | STATS COUNT(nope) BY nope ▮')).labels).toEqual(['=']);
  });

  it('takes an operand after an operator: no grouping and no new name', async () => {
    const { labels } = await editor.at('FROM logs | STATS SUM(status) +▮');

    expect(labels).toEqual(expect.arrayContaining(['ABS', 'SUM']));
    expect(labels).not.toContain('BY');
    expect(labels).not.toContain('col0');
  });
});
