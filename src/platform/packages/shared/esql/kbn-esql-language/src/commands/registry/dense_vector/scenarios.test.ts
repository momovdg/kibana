/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { createEditor } from '../../../__tests__/editor/editor';

describe('DENSE_VECTOR in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions', async () => {
    expect(
      await editor.choose(
        'FROM articles | ▮',
        'DENSE_VECTOR',
        'title',
        ',',
        'body',
        'WITH',
        'inference_id',
        'my_embedding',
        '}',
        '|'
      )
    ).toBe('FROM articles | DENSE_VECTOR title, body WITH { "inference_id": "my_embedding" } | ▮');
  });

  it('starts in one of its three forms: fields, a name for one, or a suffix for all', async () => {
    const { labels, places } = await editor.at('FROM articles | DENSE_VECTOR ▮');

    expect(labels).toEqual([
      'suffix = "..." ON',
      'col0',
      'agent',
      'author',
      'body',
      'title',
      'url',
    ]);
    // The suffix proposed is selected first, to be typed over; Tab goes on to the fields.
    expect(places('suffix = "..." ON')).toEqual([
      'FROM articles | DENSE_VECTOR suffix = "▮_dense_vector" ON ',
      'FROM articles | DENSE_VECTOR suffix = "_dense_vector" ON ▮',
    ]);
  });

  it('embeds a field once, and offers no comma once all are listed', async () => {
    expect((await editor.at('FROM articles | DENSE_VECTOR title, ▮')).labels).toEqual([
      'agent',
      'author',
      'body',
      'url',
    ]);
    expect(
      (await editor.at('FROM articles | DENSE_VECTOR title, agent, author, body, url ▮')).labels
    ).toEqual(['WITH', 'New line ⏎', '|']);
  });

  it('puts another field before the end, after a field', async () => {
    expect((await editor.at('FROM articles | DENSE_VECTOR title ▮')).labels).toEqual([
      'WITH',
      ',',
      'New line ⏎',
      '|',
    ]);
  });

  it('lists the endpoints made for embedding, and no other', async () => {
    expect(
      (await editor.at('FROM articles | DENSE_VECTOR title WITH { "inference_id": "▮')).labels
    ).toEqual(['my_embedding']);
  });

  it('gives the next command the vectors, named after the fields', async () => {
    expect((await editor.at('FROM articles | DENSE_VECTOR title | KEEP ▮')).labels).toContain(
      'title_dense_vector'
    );
    expect((await editor.at('FROM articles | DENSE_VECTOR vec = title | KEEP ▮')).labels).toContain(
      'vec'
    );
  });
  it('goes on in each of its forms', async () => {
    const fields = ['agent', 'author', 'body', 'title', 'url'];

    expect((await editor.at('FROM articles | DENSE_VECTOR vec = ▮')).labels).toEqual(fields);
    expect((await editor.at('FROM articles | DENSE_VECTOR vec = title ▮')).labels).toEqual([
      'WITH',
      'New line ⏎',
      '|',
    ]);
    expect((await editor.at('FROM articles | DENSE_VECTOR suffix = "_v" ON ▮')).labels).toEqual(
      fields
    );
    expect(
      (await editor.at('FROM articles | DENSE_VECTOR suffix = "_v" ON title ▮')).labels
    ).toEqual(['WITH', ',', 'New line ⏎', '|']);
    expect((await editor.at('FROM articles | DENSE_VECTOR title WITH { ▮')).labels).toEqual([
      'inference_id',
      'timeout',
      'type',
    ]);
  });

  it('keeps a map open where a text in it holds a pipe or a quote', async () => {
    const keys = ['timeout', 'type'];

    expect(
      (await editor.at('FROM articles | DENSE_VECTOR title WITH { "inference_id": "a | b", ▮'))
        .labels
    ).toEqual(keys);
    expect(
      (await editor.at('FROM articles | DENSE_VECTOR title WITH { "inference_id": "a\\" b", ▮'))
        .labels
    ).toEqual(keys);
  });

  it('does not let a text that is never closed hold the commands after it, and goes on inside it', async () => {
    expect(
      (await editor.at('FROM articles | DENSE_VECTOR title WITH { "inference_id": "a▮ | LIMIT 5'))
        .labels
    ).toEqual(['my_embedding']);
  });

  it('offers the word of the suffix alone where its symbol is written after the cursor', async () => {
    const { labels } = await editor.at('FROM logs | DENSE_VECTOR ▮= "x" ON message');

    expect(labels).toContain('suffix');
    expect(labels.join(' ')).not.toContain('undefined');
  });
});
