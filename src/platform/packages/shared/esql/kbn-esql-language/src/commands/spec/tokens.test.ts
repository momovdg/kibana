/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { lex } from './tokens';

const namesIn = (text: string): string[] =>
  lex(text)
    .tokens.filter(({ isName }) => isName)
    .map(({ text: name }) => name.trim());

describe('lex', () => {
  it('reads the words of a text as names', () => {
    expect(namesIn('PROMQL index=metrics cpu')).toEqual(['index', 'metrics', 'cpu']);
  });

  it('does not read an operator or a brace as a name, though a command reads its text as names', () => {
    expect(namesIn('PROMQL cpu + requests')).toEqual(['cpu', 'requests']);
    expect(namesIn('PROMQL cpu - requests / {')).toEqual(['cpu', 'requests']);
  });

  it('reads a `*` as a pattern, unless it follows a name and a space', () => {
    expect(namesIn('FROM *')).toContain('*');
    expect(namesIn('FROM logs, *')).toContain('*');
    expect(namesIn('PROMQL cpu *')).toEqual(['cpu']);
  });
});
