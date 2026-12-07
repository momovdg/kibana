/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { SuggestionCategory } from '../../../language/autocomplete/utils/sorting/types';
import { buildKeywordItem } from './keyword';

describe('a keyword, as the editor offers it', () => {
  it('comes with the symbol that always follows it', () => {
    expect(
      buildKeywordItem({ kind: 'word', text: 'APPEND_SEPARATOR', followedBy: '=' }, 'at_start')
    ).toMatchObject({ label: 'APPEND_SEPARATOR', text: 'APPEND_SEPARATOR = ' });
  });

  it('comes with the braces of the map that always follows it', () => {
    expect(
      buildKeywordItem({ kind: 'keyword', text: 'WITH', opensMap: true }, 'at_start')
    ).toMatchObject({ text: 'WITH { $0 }', asSnippet: true });
  });

  it('comes with the text that always follows its symbol, to be typed over', () => {
    expect(
      buildKeywordItem(
        { kind: 'word', text: 'prefix', followedBy: '=', filledWith: { text: 'highlight_' } },
        'at_start'
      )
    ).toMatchObject({
      label: 'prefix = "..."',
      text: 'prefix = "${0:highlight_}"',
      asSnippet: true,
      category: SuggestionCategory.COMMAND_MODIFIER,
    });
  });

  it('comes with the keyword that closes its clause too, the cursor left after it', () => {
    expect(
      buildKeywordItem(
        {
          kind: 'word',
          text: 'suffix',
          followedBy: '=',
          filledWith: { text: '_dense_vector', closedBy: 'ON' },
        },
        'at_start'
      )
    ).toMatchObject({
      label: 'suffix = "..." ON',
      text: 'suffix = "${1:_dense_vector}" ON $0',
      asSnippet: true,
    });
  });
});
