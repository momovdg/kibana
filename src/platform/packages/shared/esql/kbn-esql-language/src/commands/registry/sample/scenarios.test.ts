/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { createEditor } from '../../../__tests__/editor/editor';

describe('SAMPLE in the editor', () => {
  const editor = createEditor();

  it('is written from its name to its end by choosing suggestions', async () => {
    expect(await editor.choose('FROM logs | ▮', 'SAMPLE', '.01', '|')).toBe(
      'FROM logs | SAMPLE .01 | ▮'
    );
  });

  it('proposes a few shares of the rows', async () => {
    expect((await editor.at('FROM logs | SAMPLE ▮')).labels).toEqual(['.001', '.01', '.1']);
  });

  it('ends after a share, typed in full or followed by a space', async () => {
    expect((await editor.at('FROM logs | SAMPLE 0.5 ▮')).labels).toEqual(['New line ⏎', '|']);
    expect((await editor.at('FROM logs | SAMPLE 0.5▮')).labels).toEqual(['New line ⏎', '|']);
  });
});
