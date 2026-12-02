/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { Parser } from '@elastic/esql';
import { findExpressionRoot } from './expression_root';

const rootIn = (query: string, startOf: string) => {
  const { root } = Parser.parse(query);
  const command = root.commands[root.commands.length - 1];

  return findExpressionRoot(command, query.indexOf(startOf))?.text;
};

describe('the expression of a slot, as parsed', () => {
  it('is none where the slot has no start', () => {
    const { root } = Parser.parse('FROM a | WHERE b > 1');

    expect(findExpressionRoot(root.commands[1], undefined)).toBeUndefined();
  });

  it('is the widest expression that starts where the slot does', () => {
    expect(rootIn('FROM a | WHERE b > 1 AND c', 'b >')).toBe('b>1ANDc');
    expect(rootIn('FROM a | EVAL x = b + 1', 'b +')).toBe('b+1');
  });

  it('is what an order orders, and what an option has after its keyword', () => {
    expect(rootIn('FROM a | SORT ABS(b) DESC', 'ABS')).toBe('ABS(b)');
  });

  it('is the first one from there on: not what the parser makes of a word typed after it', () => {
    // The parser reads the word as the field of an `ON` that is missing.
    expect(rootIn('FROM a | MMR [0.1, 0.2]::dense_vector O', '[0.1')).toBe(
      '[0.1,0.2]::dense_vector'
    );
  });
});
