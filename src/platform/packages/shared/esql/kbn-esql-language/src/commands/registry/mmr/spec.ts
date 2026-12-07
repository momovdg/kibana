/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { i18n } from '@kbn/i18n';
import { choice, keyword, optional, slot, type CommandSpec } from '../../spec/types';
import { Location } from '../types';

const queryVector = slot('expression', {
  functions: Location.MMR,
  prefers: ['dense_vector'],
  columns: 'insideCalls',
  single: true,
  // The query vector is most often written out.
  valueToFill: { label: 'query vector', snippet: '[${1:0.1}, ${2:0.2}]::dense_vector' },
});

const diversified = [
  keyword('ON'),
  slot('column', { types: ['dense_vector'] }),
  keyword('LIMIT'),
  slot('constant', {
    suggestedValues: ['10', '100', '1000'],
    detail: i18n.translate('esqlLanguage.commands.mmr.autocomplete.limitValueSuggestion', {
      defaultMessage: 'Suggested limit',
    }),
  }),
  optional(
    keyword('WITH'),
    slot('map', {
      parameters: {
        lambda: {
          type: 'number',
          description: i18n.translate('esqlLanguage.commands.mmr.autocomplete.lambdaDescription', {
            defaultMessage: 'MMR lambda value',
          }),
          suggestedValues: ['0.5'],
        },
      },
    })
  ),
] as const;

/** `MMR [query_vector] ON field LIMIT max_number_of_rows [WITH { "lambda": <number> }]` */
export const mmrSpec: CommandSpec = [choice([queryVector, ...diversified], diversified)];
