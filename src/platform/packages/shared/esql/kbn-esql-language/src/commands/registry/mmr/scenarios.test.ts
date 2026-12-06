/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { createEditor } from '../../../__tests__/editor/editor';

describe('MMR in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions', async () => {
    expect(
      await editor.choose('FROM articles | ▮', 'MMR', 'ON', 'embedding', 'LIMIT', '10', '|')
    ).toBe('FROM articles | MMR ON embedding LIMIT 10 | ▮');
  });

  it('starts with a vector to compare with, or goes on without one', async () => {
    const { labels } = await editor.at('FROM articles | MMR ▮');

    expect(labels.slice(0, 2)).toEqual(['ON', 'query vector']);
  });

  it('diversifies on a column of vectors', async () => {
    expect((await editor.at('FROM articles | MMR ON ▮')).labels).toEqual(['embedding']);
  });

  it('needs a limit, and proposes a few', async () => {
    expect((await editor.at('FROM articles | MMR ON embedding ▮')).labels).toEqual(['LIMIT']);
    expect((await editor.at('FROM articles | MMR ON embedding LIMIT ▮')).labels).toEqual([
      '10',
      '100',
      '1000',
    ]);
  });

  it('takes its options after the limit, or ends', async () => {
    expect((await editor.at('FROM articles | MMR ON embedding LIMIT 10 ▮')).labels).toEqual([
      'WITH',
      'New line ⏎',
      '|',
    ]);
    expect((await editor.at('FROM articles | MMR ON embedding LIMIT 10 WITH { ▮')).labels).toEqual([
      'lambda',
    ]);
  });
  it('leaves the numbers of the vector it proposes to type over, in their order', async () => {
    expect((await editor.at('FROM articles | MMR ▮')).places('query vector')).toEqual([
      'FROM articles | MMR [▮0.1, 0.2]::dense_vector ',
      'FROM articles | MMR [0.1, ▮0.2]::dense_vector ',
      'FROM articles | MMR [0.1, 0.2]::dense_vector ▮',
    ]);
  });
});
