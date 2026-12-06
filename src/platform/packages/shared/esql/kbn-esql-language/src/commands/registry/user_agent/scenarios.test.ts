/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { createEditor, TAB } from '../../../__tests__/editor/editor';

describe('USER_AGENT in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions, the name proposed kept', async () => {
    expect(
      await editor.choose('FROM articles | ▮', 'USER_AGENT', 'user_agent', TAB, 'agent', '|')
    ).toBe('FROM articles | USER_AGENT user_agent = agent | ▮');
  });

  it('leaves the name it proposes selected, to be typed over', async () => {
    expect((await editor.at('FROM articles | USER_AGENT ▮')).places('user_agent')).toEqual([
      'FROM articles | USER_AGENT ▮user_agent = ',
      'FROM articles | USER_AGENT user_agent = ▮',
    ]);
  });

  it('starts with a name for what it reads out, and proposes one', async () => {
    expect((await editor.at('FROM articles | USER_AGENT ▮')).labels).toEqual(['user_agent']);
  });

  it('reads one value that holds text: no operator comes after it', async () => {
    const afterName = (await editor.at('FROM articles | USER_AGENT ua = ▮')).labels;

    expect(afterName.slice(0, 5)).toEqual(['agent', 'author', 'body', 'title', 'url']);
    expect((await editor.at('FROM articles | USER_AGENT ua = agent ▮')).labels).toEqual([
      'WITH',
      'New line ⏎',
      '|',
    ]);
  });

  it('lists the keys of its options, and the values each takes', async () => {
    expect((await editor.at('FROM articles | USER_AGENT ua = agent WITH { ▮')).labels).toEqual([
      'extract_device_type',
      'properties',
      'regex_file',
    ]);
    expect(
      (await editor.at('FROM articles | USER_AGENT ua = agent WITH { "properties": [▮')).labels
    ).toEqual(['"device"', '"name"', '"os"', '"version"']);
    expect(
      (await editor.at('FROM articles | USER_AGENT ua = agent WITH { "extract_device_type": ▮'))
        .labels
    ).toEqual(['false', 'true']);
  });

  it('lists a property once', async () => {
    expect(
      (await editor.at('FROM articles | USER_AGENT ua = agent WITH { "properties": ["os", ▮'))
        .labels
    ).toEqual(['"device"', '"name"', '"version"']);
  });

  it('gives the next command what it read out, under the name', async () => {
    expect((await editor.typing('FROM articles | USER_AGENT ua = agent | KEEP ua▮')).shown).toEqual(
      expect.arrayContaining(['ua.name', 'ua.os.name', 'ua.version'])
    );
  });

  it('separates the texts of a list, and closes it, once one is written', async () => {
    const list = 'FROM articles | USER_AGENT ua = agent WITH { "properties": ';
    const { labels, accept } = await editor.at(`${list}["name"▮] }`);

    expect(labels).toEqual([',', ']']);
    expect(accept(',')).toBe(`${list}["name", ▮] }`);
    expect(accept(']')).toBe(`${list}["name"]▮ }`);
    expect(await editor.choose(`${list}[▮] }`, '"name"', ',', '"os"', ']')).toBe(
      `${list}["name", "os"]▮ }`
    );
    // With every text it can hold written, only its end is left.
    expect((await editor.at(`${list}["name", "os", "device", "version"▮] }`)).labels).toEqual([
      ']',
    ]);
  });
});
