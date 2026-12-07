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

describe('ENRICH in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions', async () => {
    expect(
      await editor.choose(
        'FROM logs | ▮',
        'ENRICH',
        'hosts_policy',
        'ON',
        'host.name',
        'WITH',
        'os',
        ',',
        'region',
        '|'
      )
    ).toBe('FROM logs | ENRICH hosts_policy ON host.name WITH os, region | ▮');
  });

  it('offers the policies of the cluster', async () => {
    const { labels } = await editor.at('FROM logs | ENRICH ▮');

    expect(labels.slice(0, 1)).toEqual(['hosts_policy']);
  });

  it('offers what follows a policy, and no field of one that does not exist', async () => {
    expect((await editor.at('FROM logs | ENRICH hosts_policy ▮')).labels).toEqual([
      'ON',
      'WITH',
      'New line ⏎',
      '|',
    ]);
    expect((await editor.at('FROM logs | ENRICH no_such_policy ON ▮')).labels).toEqual([]);
    expect((await editor.at('FROM logs | ENRICH no_such_policy WITH ▮')).labels).toEqual([]);
  });

  it('matches on a column of the query, computed ones included', async () => {
    const { labels } = await editor.at(
      'FROM logs | EVAL host = TO_LOWER(host.name) | ENRICH hosts_policy ON ▮'
    );

    expect(labels).toEqual(expect.arrayContaining(['host', ...LOGS]));
    expect(labels).not.toContain('os');
  });

  it('adds the fields of the policy, under a new name or its own', async () => {
    expect((await editor.at('FROM logs | ENRICH hosts_policy WITH ▮')).labels).toEqual([
      'col0',
      'os',
      'region',
    ]);
    expect((await editor.at('FROM logs | ENRICH hosts_policy WITH name = ▮')).labels).toEqual([
      'os',
      'region',
    ]);
  });

  it('adds a field under its own name once, and under other names as often as asked', async () => {
    expect((await editor.at('FROM logs | ENRICH hosts_policy WITH os, ▮')).labels).toEqual([
      'col0',
      'region',
    ]);
    expect((await editor.at('FROM logs | ENRICH hosts_policy WITH ▮, os')).labels).toEqual([
      'col0',
      'region',
    ]);
    expect((await editor.at('FROM logs | ENRICH hosts_policy WITH os, name = ▮')).labels).toEqual([
      'os',
      'region',
    ]);
    expect((await editor.at('FROM logs | ENRICH hosts_policy WITH name = os, ▮')).labels).toEqual([
      'col0',
      'os',
      'region',
    ]);
    expect((await editor.at('FROM logs | ENRICH hosts_policy WITH os, region, ▮')).labels).toEqual([
      'col0',
    ]);
  });

  it('still goes on from a field that is typed in full', async () => {
    expect((await editor.at('FROM logs | ENRICH hosts_policy WITH os▮')).labels).toEqual([
      'New line ⏎',
      '|',
      ',',
    ]);
  });

  it('gives the next commands the fields it added', async () => {
    const { labels } = await editor.at(
      'FROM logs | ENRICH hosts_policy WITH os, where = region | KEEP ▮'
    );

    expect(labels).toEqual([...LOGS, 'os', 'where'].sort((a, b) => a.localeCompare(b)));
    expect(labels).not.toContain('region');
  });

  it('replaces only the word being typed', async () => {
    const { accept } = await editor.at('FROM logs | ENRICH hosts_policy WITH re▮ | LIMIT 1');

    expect(accept('region')).toBe('FROM logs | ENRICH hosts_policy WITH region▮ | LIMIT 1');
  });

  it('is offered the same in a branch', async () => {
    expect(
      (await editor.at('FROM logs | FORK (ENRICH hosts_policy WITH ▮) (LIMIT 1)')).labels
    ).toEqual((await editor.at('FROM logs | ENRICH hosts_policy WITH ▮')).labels);
  });
  it('reads a policy written with where it is to run', async () => {
    const modes = ['_any', '_coordinator', '_remote'];

    expect((await editor.at('FROM logs | ENRICH ▮')).labels).toEqual(['hosts_policy', ...modes]);
    expect((await editor.typing('FROM logs | ENRICH _▮')).shown).toEqual(modes);
    expect((await editor.typing('FROM logs | ENRICH h▮')).shown).toEqual(['hosts_policy']);
    expect(
      await editor.choose('FROM logs | ENRICH ▮', '_any', 'hosts_policy', 'ON', 'host.name', '|')
    ).toBe('FROM logs | ENRICH _any:hosts_policy ON host.name | ▮');
    expect((await editor.typing('FROM logs | ENRICH _any:ho▮')).accept('hosts_policy')).toBe(
      'FROM logs | ENRICH _any:hosts_policy ▮'
    );
    expect((await editor.at('FROM logs | ENRICH _any:hosts_policy ▮')).labels).toEqual([
      'ON',
      'WITH',
      'New line ⏎',
      '|',
    ]);
  });

  describe('where the policy is written with its mode', () => {
    it('lists the modes while the start of one is typed, and the policies after one is written', async () => {
      expect((await editor.at('FROM logs | ENRICH _a▮')).labels).toEqual([
        '_any',
        '_coordinator',
        '_remote',
      ]);
      expect((await editor.at('FROM logs | ENRICH _any:▮')).labels).toEqual(['hosts_policy']);
    });
  });
});
