/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { createEditor } from '../../../__tests__/editor/editor';

describe('RERANK in the editor', () => {
  const editor = createEditor();

  it('is written from its query to its end by choosing suggestions', async () => {
    expect(
      await editor.choose(
        'FROM articles | RERANK "elastic" ▮',
        'ON',
        'title',
        ',',
        'body',
        'WITH',
        'inference_id',
        'my_rerank',
        '}',
        '|'
      )
    ).toBe(
      'FROM articles | RERANK "elastic" ON title, body WITH { "inference_id": "my_rerank" } | ▮'
    );
  });

  it('starts with a query to type over, or a name for the score', async () => {
    const { labels, accept } = await editor.at('FROM articles | RERANK ▮');

    expect(labels).toEqual(['Your search query', 'col0']);
    expect(accept('Your search query')).toBe('FROM articles | RERANK "▮Your search query"');
    expect((await editor.at('FROM articles | RERANK score = ▮')).labels).toEqual([
      'Your search query',
    ]);
  });

  it('ranks on columns that hold text, or what is computed from them', async () => {
    const { labels } = await editor.at('FROM articles | RERANK "elastic" ON ▮');

    expect(labels.slice(0, 6)).toEqual(['col0', 'agent', 'author', 'body', 'title', 'url']);
    expect(labels).not.toContain('published');
  });

  it('goes on after a column: the model, another column, or the end', async () => {
    expect((await editor.at('FROM articles | RERANK "elastic" ON title ▮')).labels).toEqual([
      'WITH',
      'New line ⏎',
      '|',
      ',',
    ]);
  });

  it('lists the endpoints made for reranking, and no other', async () => {
    expect(
      (await editor.at('FROM articles | RERANK "elastic" ON title WITH { "inference_id": "▮'))
        .labels
    ).toEqual(['my_rerank']);
  });

  it('gives the next command the score', async () => {
    expect(
      (await editor.at('FROM articles | RERANK "elastic" ON title | KEEP ▮')).labels
    ).toContain('_score');
  });
});
