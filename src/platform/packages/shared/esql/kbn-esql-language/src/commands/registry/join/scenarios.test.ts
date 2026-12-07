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

describe('LOOKUP JOIN in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions', async () => {
    expect(
      await editor.choose('FROM logs | ▮', 'LOOKUP JOIN', 'hosts', 'ON', 'host.name', '|')
    ).toBe('FROM logs | LOOKUP JOIN hosts ON host.name | ▮');
  });

  it('has its name finished word by word', async () => {
    expect((await editor.at('FROM logs | LOOKUP J▮')).accept('JOIN')).toBe(
      'FROM logs | LOOKUP JOIN ▮'
    );
  });

  it('has the rest of its name after its first word, with or without a space', async () => {
    expect((await editor.at('FROM logs | LOOKUP ▮')).labels).toEqual(['JOIN']);
    expect((await editor.at('FROM logs | KEEP message | LOOKUP ▮')).accept('JOIN')).toBe(
      'FROM logs | KEEP message | LOOKUP JOIN ▮'
    );
    expect((await editor.at('FROM logs | LOOKUP▮')).accept('LOOKUP JOIN')).toBe(
      'FROM logs | LOOKUP JOIN ▮'
    );
  });

  it('is one of the commands that can start while its first word is typed, in a branch too', async () => {
    for (const query of ['FROM logs | LOOKUP▮', 'FROM logs | FORK (LOOKUP▮']) {
      const { labels, accept } = await editor.at(query);

      expect(labels).toEqual(expect.arrayContaining(['LOOKUP JOIN', 'WHERE', 'LIMIT']));
      expect(accept('LOOKUP JOIN')).toBe(query.replace('LOOKUP▮', 'LOOKUP JOIN ▮'));
    }
  });

  it('joins with an index made for it, and with no other', async () => {
    expect((await editor.at('FROM logs | LOOKUP JOIN ▮')).labels).toEqual(['hosts']);
  });

  it('asks for the condition after the index, typed in full or followed by a space', async () => {
    expect((await editor.at('FROM logs | LOOKUP JOIN hosts ▮')).labels).toEqual(['ON']);
    expect((await editor.at('FROM logs | LOOKUP JOIN hosts▮')).labels).toEqual(['ON']);
  });

  it('joins on the columns of both sides, the ones they share first', async () => {
    const { labels } = await editor.at('FROM logs | LOOKUP JOIN hosts ON ▮');
    const both = [...new Set([...fieldsOf('logs'), ...fieldsOf('hosts')])];

    expect(labels[0]).toBe('host.name');
    expect(labels).toEqual(expect.arrayContaining(both));
  });

  it('takes a shared column as a whole condition, and any other only once compared', async () => {
    expect((await editor.at('FROM logs | LOOKUP JOIN hosts ON host.name ▮')).labels).toEqual([
      'New line ⏎',
      '|',
      ',',
      ':',
      '!=',
      '<',
      '<=',
      '==',
      '>',
      '>=',
      'IN',
      'IS NOT NULL',
      'IS NULL',
      'LIKE',
      'NOT IN',
      'NOT LIKE',
      'NOT RLIKE',
      'RLIKE',
    ]);
    expect((await editor.at('FROM logs | LOOKUP JOIN hosts ON status ▮')).labels).not.toContain(
      '|'
    );
    expect((await editor.at('FROM logs | LOOKUP JOIN hosts ON status == ▮')).labels).toContain(
      'cores'
    );
  });

  it('does not offer to rename in a condition', async () => {
    expect((await editor.at('FROM logs | LOOKUP JOIN hosts ON host.name ▮')).labels).not.toContain(
      'AS'
    );
  });

  it('gives the next command the columns of the index too', async () => {
    expect(
      (await editor.typing('FROM logs | LOOKUP JOIN hosts ON host.name | WHERE co▮')).shown
    ).toContain('cores');
  });
  it('goes on with another condition after AND or a comma', async () => {
    const both = ['host.name', ...fieldsOf('logs').filter((name) => name !== 'host.name')];
    const columns = [...both, 'cores', 'os', 'region'].sort((a, b) =>
      a === 'host.name' ? -1 : b === 'host.name' ? 1 : a.localeCompare(b)
    );

    expect(
      (await editor.at('FROM logs | LOOKUP JOIN hosts ON host.name == os AND ▮')).ofKind('Variable')
    ).toEqual(columns);
    expect(
      (await editor.at('FROM logs | LOOKUP JOIN hosts ON host.name, ▮')).ofKind('Variable')
    ).toEqual(columns);
  });

  describe('an index that does not exist', () => {
    it('is offered to be created where the user can, by the name that is typed', async () => {
      const creating = createEditor({ canCreateLookupIndex: true });

      expect((await creating.at('FROM logs | LOOKUP JOIN ▮')).labels).toEqual([
        'Create lookup index',
        'hosts',
      ]);
      expect((await creating.at('FROM logs | LOOKUP JOIN brand_new▮')).labels).toEqual([
        'Create lookup index "brand_new"',
        'hosts',
      ]);
      expect((await creating.at('FROM logs | LOOKUP JOIN hosts▮')).labels).toEqual(['ON']);
    });

    it('is not offered where the user cannot create one', async () => {
      expect((await editor.at('FROM logs | LOOKUP JOIN brand_new▮')).labels).toEqual(['hosts']);
    });
  });
});
