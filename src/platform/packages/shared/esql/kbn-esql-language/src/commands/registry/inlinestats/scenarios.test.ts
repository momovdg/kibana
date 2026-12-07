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

describe('INLINE STATS in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions', async () => {
    const summed = await editor.choose('FROM logs | ▮', 'INLINE STATS', 'col0', 'SUM', 'bytes');

    expect(summed).toBe('FROM logs | INLINE STATS col0 = SUM(bytes▮)');
    expect(await editor.choose(summed.replace('▮)', ') ▮'), 'BY', 'host.name', '|')).toBe(
      'FROM logs | INLINE STATS col0 = SUM(bytes) BY host.name | ▮'
    );
  });

  it('has its name finished word by word', async () => {
    const { labels, accept } = await editor.at('FROM logs | INLINE ▮');

    expect(labels).toEqual(['STATS']);
    expect(accept('STATS')).toBe('FROM logs | INLINE STATS ▮');
    expect((await editor.at('FROM logs | INLINE S▮')).accept('STATS')).toBe(
      'FROM logs | INLINE STATS ▮'
    );
  });

  it('starts with an aggregation: it has to have one before its groups', async () => {
    const { labels, ofKind } = await editor.at('FROM logs | INLINE STATS ▮');

    expect(labels[0]).toBe('col0');
    expect(labels).not.toContain('BY');
    expect(ofKind('Function')).toContain('AVG');
  });

  it('lists the functions that aggregate before the ones that do not, as STATS does', async () => {
    const { labels } = await editor.at('FROM logs | INLINE STATS ▮');

    expect(labels.indexOf('COUNT')).toBeLessThan(labels.indexOf('ABS'));
    expect(labels.filter((label) => label !== 'BY')).toEqual(
      (await editor.at('FROM logs | STATS ▮')).labels.filter((label) => label !== 'BY')
    );
  });

  it('goes on after an aggregation as STATS does', async () => {
    expect((await editor.at('FROM logs | INLINE STATS total = SUM(bytes) ▮')).labels).toEqual(
      (await editor.at('FROM logs | STATS total = SUM(bytes) ▮')).labels
    );
    expect((await editor.at('FROM logs | INLINE STATS total = SUM(bytes) BY ▮')).labels).toEqual(
      (await editor.at('FROM logs | STATS total = SUM(bytes) BY ▮')).labels
    );
  });

  it('adds what it aggregated to the columns of the query', async () => {
    expect(
      (await editor.at('FROM logs | INLINE STATS total = SUM(bytes) BY host.name | KEEP ▮')).labels
    ).toEqual(['host.name', 'total', ...fieldsOf('logs').filter((name) => name !== 'host.name')]);
  });
});
