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
import { DENSE_VECTOR_DEFAULT_SUFFIX, DENSE_VECTOR_SUFFIX_KEYWORD } from './utils';

const field = slot('column', { types: ESQL_STRING_TYPES });
const fields = listOf(slot('column', { types: ESQL_STRING_TYPES }), { unique: true });

const options = optional(
  keyword('WITH'),
  slot('map', {
    parameters: {
      inference_id: {
        type: 'string',
        description: i18n.translate(
          'esqlLanguage.commands.denseVector.autocomplete.inferenceIdDescription',
          {
            defaultMessage:
              'Inference endpoint used to generate the embeddings. For text the endpoint must be text_embedding or multimodal embedding; for image it must be multimodal embedding. Defaults to the built-in text embedding endpoint.',
          }
        ),
        valuesOf: 'inferenceEndpoint',
        valuesFor: 'text_embedding',
      },
      type: {
        type: 'string',
        description: i18n.translate(
          'esqlLanguage.commands.denseVector.autocomplete.typeDescription',
          {
            defaultMessage:
              'Input modality: "text" (default) embeds the field value as text; "image" expects a base64 data URI and requires a multimodal embedding endpoint.',
          }
        ),
        suggestedValues: ['text', 'image'],
      },
      timeout: {
        type: 'string',
        description: i18n.translate(
          'esqlLanguage.commands.denseVector.autocomplete.timeoutDescription',
          { defaultMessage: 'Maximum time to wait for each inference request (default: 30s)' }
        ),
        suggestedValues: ['30s'],
      },
    },
  })
);

/**
 * `DENSE_VECTOR field1[, ..., fieldN] [WITH { ... }]`
 * `DENSE_VECTOR target = field [WITH { ... }]`
 * `DENSE_VECTOR suffix = "<suffix>" ON field1[, ..., fieldN] [WITH { ... }]`
 */
export const denseVectorSpec: CommandSpec = [
  choice(
    [fields, options],
    // A name is that of one column: one field is given it.
    [slot('newName'), symbol('='), field, options],
    [
      word(DENSE_VECTOR_SUFFIX_KEYWORD, {
        opensClause: true,
        detail: i18n.translate(
          'esqlLanguage.commands.denseVector.autocomplete.suffixModifierDetail',
          { defaultMessage: 'Custom suffix for the generated columns (default: _dense_vector)' }
        ),
      }),
      symbol('='),
      slot('constant', { valueToFill: { value: DENSE_VECTOR_DEFAULT_SUFFIX, quoted: true } }),
      keyword('ON'),
      fields,
      options,
    ]
  ),
];
