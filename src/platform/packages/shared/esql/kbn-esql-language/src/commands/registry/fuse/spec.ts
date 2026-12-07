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
  anyOrder,
  choice,
  keyword,
  listOf,
  optional,
  slot,
  type CommandSpec,
} from '../../spec/types';

const method = slot('constant', {
  words: {
    linear: i18n.translate('esqlLanguage.esql.autocomplete.fuse.linear', {
      defaultMessage: 'Linear combination of scores',
    }),
    rrf: i18n.translate('esqlLanguage.esql.autocomplete.fuse.rrf', {
      defaultMessage: 'Reciprocal rank fusion',
    }),
  },
});

const weights = { type: 'map' } as const;

// The options of each method. `rrf` is the method where none is written.
const rrfOptions = { rank_constant: { type: 'number', suggestedValues: ['60'] }, weights } as const;
const linearOptions = {
  normalizer: { type: 'string', suggestedValues: ['none', 'minmax'] },
  weights,
} as const;

const configuration = anyOrder(
  optional(
    keyword('SCORE BY', {
      detail: i18n.translate('esqlLanguage.esql.autocomplete.fuse.scoreBy', {
        defaultMessage:
          'Defaults to _score. Designates which column to use to retrieve the relevance scores of the input',
      }),
    }),
    slot('column', { types: ['double'] })
  ),
  optional(
    keyword('KEY BY', {
      detail: i18n.translate('esqlLanguage.esql.autocomplete.fuse.keyBy', {
        defaultMessage: 'Defaults to _id, _index. Rows with matching key_columns values are merged',
      }),
    }),
    listOf(slot('column', { types: ESQL_STRING_TYPES }), { unique: true })
  ),
  optional(
    keyword('GROUP BY', {
      detail: i18n.translate('esqlLanguage.esql.autocomplete.fuse.groupBy', {
        defaultMessage: 'Defaults to _fork. Designates which column represents the result set',
      }),
    }),
    slot('column', { types: ESQL_STRING_TYPES })
  )
);

// The options come last: the parser reads nothing of the command after their map. Where it
// comes to read them in any place, they are one more of the parts in any order.
const options = optional(
  keyword('WITH'),
  slot('map', {
    parametersBy: {
      slot: method,
      values: { rrf: rrfOptions, linear: linearOptions },
      whenNotWritten: 'rrf',
    },
  })
);

/**
 * `FUSE [method] [SCORE BY score] [KEY BY key1[, ..., keyN]] [GROUP BY group] [WITH { ... }]`:
 * the columns it reads in any order, then its options.
 */
export const fuseSpec: CommandSpec = [
  choice([method, configuration, options], [configuration, options]),
];
