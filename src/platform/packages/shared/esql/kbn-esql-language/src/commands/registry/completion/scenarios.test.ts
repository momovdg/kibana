/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { createEditor } from '../../../__tests__/editor/editor';

describe('COMPLETION in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions', async () => {
    expect(
      await editor.choose(
        'FROM articles | ▮',
        'COMPLETION',
        'title',
        'WITH',
        'inference_id',
        'my_completion',
        '}',
        '|'
      )
    ).toBe('FROM articles | COMPLETION title WITH { "inference_id": "my_completion" } | ▮');
  });

  it('starts with a prompt to type over, a name, or a text to send as it is', async () => {
    const { labels, accept } = await editor.at('FROM articles | COMPLETION ▮');

    expect(labels.slice(0, 7)).toEqual([
      'Your prompt to the LLM.',
      'col0',
      'agent',
      'author',
      'body',
      'title',
      'url',
    ]);
    expect(accept('Your prompt to the LLM.')).toBe(
      'FROM articles | COMPLETION "▮Your prompt to the LLM."'
    );
  });

  it('needs the model after the prompt: nothing else ends it', async () => {
    expect((await editor.at('FROM articles | COMPLETION "Summarise" ▮')).labels).toEqual(['WITH']);
    expect((await editor.at('FROM articles | COMPLETION title ▮')).labels).toEqual(['WITH']);
  });

  it('opens the options, lists their keys, then the endpoints made for completion', async () => {
    expect((await editor.at('FROM articles | COMPLETION "x" WITH ▮')).labels).toEqual(['{ }']);
    expect((await editor.at('FROM articles | COMPLETION "x" WITH { ▮')).labels).toEqual([
      'inference_id',
    ]);
    expect(
      (await editor.at('FROM articles | COMPLETION "x" WITH { "inference_id": "▮')).labels
    ).toEqual(['my_completion']);
  });

  it('ends after its options', async () => {
    expect(
      (await editor.at('FROM articles | COMPLETION "x" WITH { "inference_id": "my_completion" } ▮'))
        .labels
    ).toEqual(['New line ⏎', '|']);
  });

  it('gives the next command the answer, under the name given', async () => {
    const { labels } = await editor.at(
      'FROM articles | COMPLETION answer = title WITH { "inference_id": "my_completion" } | KEEP ▮'
    );

    expect(labels).toContain('answer');
  });
  it('ends once its options are closed', async () => {
    expect(
      (await editor.at('FROM articles | COMPLETION "x" WITH { "inference_id": "my_completion" } ▮'))
        .labels
    ).toEqual(['New line ⏎', '|']);
  });
});
