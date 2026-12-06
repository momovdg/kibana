/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { createEditor } from '../../../__tests__/editor/editor';

describe('REGISTERED_DOMAIN in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions', async () => {
    expect(await editor.choose('FROM articles | ▮', 'REGISTERED_DOMAIN', 'col0', 'url', '|')).toBe(
      'FROM articles | REGISTERED_DOMAIN col0 = url | ▮'
    );
  });

  it('starts with a name, then reads a column that holds text', async () => {
    expect((await editor.at('FROM articles | REGISTERED_DOMAIN ▮')).labels).toEqual(['col0']);
    expect((await editor.at('FROM articles | REGISTERED_DOMAIN d = ▮')).labels).toEqual([
      'agent',
      'author',
      'body',
      'title',
      'url',
    ]);
  });

  it('gives the next command the parts of the domain, under the name', async () => {
    expect(
      (await editor.typing('FROM articles | REGISTERED_DOMAIN d = url | KEEP d▮')).shown
    ).toEqual(['d.domain', 'd.registered_domain', 'd.subdomain', 'd.top_level_domain']);
  });
});
