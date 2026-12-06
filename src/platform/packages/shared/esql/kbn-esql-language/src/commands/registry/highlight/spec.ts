/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { i18n } from '@kbn/i18n';
import { ESQL_STRING_TYPES } from '../../definitions/types';
import {
  choice,
  keyword,
  listOf,
  optional,
  slot,
  symbol,
  word,
  type CommandSpec,
} from '../../spec/types';
import { Location } from '../types';
import { HIGHLIGHT_DEFAULT_PREFIX, HIGHLIGHT_PREFIX_KEYWORD } from './utils';

const describe = (key: string, defaultMessage: string) =>
  i18n.translate(`esqlLanguage.commands.highlight.autocomplete.${key}Description`, {
    defaultMessage,
    ignoreTag: true,
  });

const prefix = optional(
  word(HIGHLIGHT_PREFIX_KEYWORD, {
    opensClause: true,
    detail: i18n.translate('esqlLanguage.commands.highlight.autocomplete.prefixModifierDetail', {
      defaultMessage: 'Custom column name prefix (default: highlight_)',
    }),
  }),
  symbol('='),
  slot('constant', { valueToFill: { value: HIGHLIGHT_DEFAULT_PREFIX, quoted: true } })
);

// The query is a text, or what a function that searches gives: a column is read only inside
// one, and the editor proposes no operator after it.
const queryExpression = slot('expression', {
  functions: Location.HIGHLIGHT_QUERY,
  prefers: ['boolean'],
  columns: 'insideCalls',
  single: true,
  valueToFill: {
    value: i18n.translate('esqlLanguage.commands.highlight.autocomplete.queryTextPlaceholder', {
      defaultMessage: 'The text to highlight',
    }),
    quoted: true,
  },
});

const rest = [
  optional(
    keyword('ON'),
    listOf(slot('column', { types: ESQL_STRING_TYPES }), { unique: true, wildcard: 'alone' })
  ),
  optional(
    keyword('WITH'),
    // The options of the highlighter of Elasticsearch.
    slot('map', {
      parameters: {
        analyzer: {
          type: 'string',
          description: describe(
            'analyzer',
            'Analyzer used to re-analyze the ON fields before highlighting'
          ),
        },
        pre_tags: {
          type: 'string',
          description: describe(
            'preTags',
            'HTML tag to insert before highlighted text (default: <em>)'
          ),
          suggestedValues: ['<em>'],
        },
        post_tags: {
          type: 'string',
          description: describe(
            'postTags',
            'HTML tag to insert after highlighted text (default: </em>)'
          ),
          suggestedValues: ['</em>'],
        },
        number_of_fragments: {
          type: 'number',
          description: describe(
            'numberOfFragments',
            'Maximum number of fragments to return (default: 5)'
          ),
          suggestedValues: ['5'],
        },
        fragment_size: {
          type: 'number',
          description: describe(
            'fragmentSize',
            'Size of each fragment in characters (default: 100)'
          ),
          suggestedValues: ['100'],
        },
        encoder: {
          type: 'string',
          description: describe(
            'encoder',
            'Encoding for highlighted text: default or html (default: default)'
          ),
          suggestedValues: ['default', 'html'],
        },
        boundary_scanner: {
          type: 'string',
          description: describe(
            'boundaryScanner',
            'How to split fragments: sentence or word (default: sentence)'
          ),
          suggestedValues: ['sentence', 'word'],
        },
        boundary_scanner_locale: {
          type: 'string',
          description: describe(
            'boundaryScannerLocale',
            'Locale for boundary scanning (default: Locale.ROOT)'
          ),
        },
        order: {
          type: 'string',
          description: describe('order', 'Order of fragments: none or score (default: none)'),
          suggestedValues: ['none', 'score'],
        },
        no_match_size: {
          type: 'number',
          description: describe(
            'noMatchSize',
            'Minimum characters to return when there is no match, extended to the next boundary (default: 0)'
          ),
          suggestedValues: ['0'],
        },
        max_analyzed_offset: {
          type: 'number',
          description: describe(
            'maxAnalyzedOffset',
            'Maximum character offset to analyze, or -1 to unset (default: -1)'
          ),
          suggestedValues: ['-1'],
        },
      },
    })
  ),
] as const;

/**
 * `HIGHLIGHT [prefix = "<prefix>"] [query] [ON field1[, ..., fieldN] | ON *] [WITH { ... }]`
 */
export const highlightSpec: CommandSpec = [prefix, choice([queryExpression, ...rest], rest)];
