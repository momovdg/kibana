/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { createEditor } from '../../../__tests__/editor/editor';

const KEYS = [
  'analyzer',
  'boundary_scanner',
  'boundary_scanner_locale',
  'encoder',
  'fragment_size',
  'max_analyzed_offset',
  'no_match_size',
  'number_of_fragments',
  'order',
  'post_tags',
  'pre_tags',
];

describe('HIGHLIGHT in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions', async () => {
    expect(
      await editor.choose('FROM articles | HIGHLIGHT "elastic" ▮', 'ON', 'title', ',', 'body', '|')
    ).toBe('FROM articles | HIGHLIGHT "elastic" ON title, body | ▮');
  });

  it('starts with what it can search for; the rest of it and its end come after', async () => {
    const { labels, ofKind, accept } = await editor.at('FROM articles | HIGHLIGHT ▮');

    expect(labels.filter((label) => !ofKind('Function').includes(label))).toEqual([
      'The text to highlight',
      'prefix = "..."',
      'ON',
      'WITH',
      'New line ⏎',
      '|',
    ]);
    expect(ofKind('Function')).toEqual(['KQL', 'MATCH', 'MATCH_PHRASE', 'QSTR']);
    expect(accept('prefix = "..."')).toBe('FROM articles | HIGHLIGHT prefix = "▮highlight_"');
  });

  it('highlights in every field, or in the ones listed', async () => {
    expect((await editor.at('FROM articles | HIGHLIGHT "elastic" ON ▮')).labels).toEqual([
      'All (*)',
      'agent',
      'author',
      'body',
      'title',
      'url',
    ]);
    expect(
      (await editor.at('FROM articles | HIGHLIGHT "elastic" ON title, ▮')).labels
    ).not.toContain('All (*)');
  });

  it('puts another field before the end, after a field', async () => {
    expect((await editor.at('FROM articles | HIGHLIGHT "elastic" ON title ▮')).labels).toEqual([
      'WITH',
      ',',
      'New line ⏎',
      '|',
    ]);
  });

  it('lists the keys of its options', async () => {
    expect(
      (await editor.at('FROM articles | HIGHLIGHT "elastic" ON title WITH { ▮')).labels
    ).toEqual(KEYS);
  });
  it('goes on with the keys not written yet, and ends once its options are closed', async () => {
    const written = 'FROM articles | HIGHLIGHT "elastic" ON title WITH { "fragment_size": 100';

    expect((await editor.at(`${written}, ▮`)).labels).toEqual(
      KEYS.filter((key) => key !== 'fragment_size')
    );
    expect((await editor.at(`${written} } ▮`)).labels).toEqual(['New line ⏎', '|']);
  });

  it('takes every field at once, after which no other can be listed', async () => {
    expect((await editor.at('FROM articles | HIGHLIGHT "elastic" ON * ▮')).labels).toEqual([
      'WITH',
      'New line ⏎',
      '|',
    ]);
  });

  it('finishes a keyword that is half typed, with what it opens', async () => {
    const { shown, accept } = await editor.typing('FROM articles | HIGHLIGHT "elastic" W▮');

    expect(shown).toEqual(['WITH']);
    expect(accept('WITH')).toBe('FROM articles | HIGHLIGHT "elastic" WITH { ▮ }');
  });

  it('offers the word of a clause alone where its symbol is written after the cursor', async () => {
    const { labels, accept } = await editor.at('FROM articles | HIGHLIGHT ▮= "x"');

    expect(labels).toContain('prefix');
    expect(labels.join(' ')).not.toContain('undefined');
    expect(accept('prefix')).toBe('FROM articles | HIGHLIGHT prefix ▮= "x"');
  });

  it('takes a text after AND, OR and NOT too', async () => {
    expect((await editor.at('FROM articles | HIGHLIGHT "fox" AND ▮')).labels).toContain(
      'The text to highlight'
    );
  });
});
