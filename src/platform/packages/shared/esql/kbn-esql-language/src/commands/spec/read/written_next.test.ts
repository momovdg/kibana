/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { isWrittenNext } from './written_next';

const at = (marked: string) => {
  const cursorPosition = marked.indexOf('^');

  return { query: marked.replace('^', ''), cursorPosition };
};

describe('what is written next after the cursor', () => {
  it('is what comes right after it, whatever space is between', () => {
    expect(isWrittenNext(';', at('SET a = 1^;'))).toBe(true);
    expect(isWrittenNext(';', at('SET a = 1^  ;'))).toBe(true);
    expect(isWrittenNext(';', at('SET a = 1^ FROM b'))).toBe(false);
  });

  it('comes after what is left of the word the cursor is in', () => {
    expect(isWrittenNext('=', at('SET approx^imation = true'))).toBe(true);
    expect(isWrittenNext('=', at('SET approx^imation true'))).toBe(false);
  });

  it('is nothing where nothing is asked for', () => {
    expect(isWrittenNext(undefined, at('SET a^ = 1'))).toBe(false);
  });
});
