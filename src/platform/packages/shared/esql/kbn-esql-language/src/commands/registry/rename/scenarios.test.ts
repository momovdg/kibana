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

describe('RENAME in the editor', () => {
  const editor = createEditor();

  it('is written column first by choosing suggestions, the new name typed', async () => {
    const named = (await editor.choose('FROM logs | ▮', 'RENAME', 'bytes', 'AS')).replace(
      '▮',
      'size ▮'
    );

    expect(named).toBe('FROM logs | RENAME bytes AS size ▮');
    expect(await editor.choose(named, ',', 'status', 'AS')).toBe(
      'FROM logs | RENAME bytes AS size, status AS ▮'
    );
  });

  it('is written new name first by choosing suggestions', async () => {
    expect(await editor.choose('FROM logs | RENAME ▮', 'col0', 'bytes', '|')).toBe(
      'FROM logs | RENAME col0 = bytes | ▮'
    );
  });

  it('starts with a column, or with a name for one', async () => {
    expect((await editor.at('FROM logs | RENAME ▮')).labels).toEqual(['col0', ...LOGS]);
  });

  it('takes AS after a column, and = after a name that is none', async () => {
    expect((await editor.at('FROM logs | RENAME bytes ▮')).labels).toEqual(['AS']);
    expect((await editor.at('FROM logs | RENAME size ▮')).labels).toEqual(['=']);
  });

  it('lists the columns after =, and nothing where the new name is typed', async () => {
    expect((await editor.at('FROM logs | RENAME size = ▮')).labels).toEqual(LOGS);
    expect((await editor.at('FROM logs | RENAME bytes AS ▮')).labels).toEqual([]);
  });

  it('goes on after either form', async () => {
    const after = ['New line ⏎', '|', ','];

    expect((await editor.at('FROM logs | RENAME bytes AS size ▮')).labels).toEqual(after);
    expect((await editor.at('FROM logs | RENAME size = bytes ▮')).labels).toEqual(after);
  });

  it('gives the next command the new name, and not the old one', async () => {
    const { labels } = await editor.at('FROM logs | RENAME bytes AS size | SORT ▮');

    expect(labels).toContain('size');
    expect(labels).not.toContain('bytes');
  });
});
