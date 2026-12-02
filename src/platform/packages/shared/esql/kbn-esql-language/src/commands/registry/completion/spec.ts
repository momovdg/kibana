/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { i18n } from '@kbn/i18n';
import { ESQLVariableType } from '@kbn/esql-types';
import { keyword, named, slot, type CommandSpec } from '../../spec/types';
import { Location } from '../types';

/** `COMPLETION [column =] prompt WITH { "inference_id": "<endpoint>" }` */
export const completionSpec: CommandSpec = [
  named(
    slot('expression', {
      functions: Location.COMPLETION,
      // A parameter has no type the editor knows: it is `unknown`.
      prefers: ['text', 'keyword', 'unknown'],
      control: ESQLVariableType.VALUES,
      textToFill: 'Your prompt to the LLM.',
      single: true,
    })
  ),
  keyword('WITH', {
    detail: i18n.translate('esqlLanguage.esql.definitions.completionWithDoc', {
      defaultMessage: 'Provide additional parameters for the LLM prompt.',
    }),
  }),
  slot('map', {
    parameters: {
      inference_id: {
        type: 'string',
        description: 'Inference endpoint',
        valuesOf: 'inferenceEndpoint',
      },
    },
  }),
];
