/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { createSpecAutocomplete } from '../../spec/spec_autocomplete';
import { mockContext } from '../../../__tests__/commands/context_fixtures';
import { mvExpandCommand } from '.';
import { expectSuggestions, getFieldNamesByType } from '../../../__tests__/commands/autocomplete';
import type { ICommandCallbacks } from '../types';

const autocomplete = createSpecAutocomplete(mvExpandCommand.spec);

const mvExpandExpectSuggestions = (
  query: string,
  expectedSuggestions: string[],
  mockCallbacks?: ICommandCallbacks,
  context = mockContext
) => {
  return expectSuggestions(
    query,
    expectedSuggestions,
    context,
    'mv_expand',
    mockCallbacks,
    autocomplete
  );
};

describe('MV_EXPAND Autocomplete', () => {
  const columnsWithSpace = getFieldNamesByType('any').map((name) => `${name} `);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('suggests columns', async () => {
    await mvExpandExpectSuggestions('from a | mv_expand ', columnsWithSpace);
  });

  it('works with field name prefixes', async () => {
    await mvExpandExpectSuggestions('from a | mv_expand key/', columnsWithSpace);
    await mvExpandExpectSuggestions('from a | mv_expand keywordField/', columnsWithSpace);
  });

  it('suggests pipe after column', async () => {
    await mvExpandExpectSuggestions('from a | mv_expand doubleField ', ['\n', '| ']);
  });
});
