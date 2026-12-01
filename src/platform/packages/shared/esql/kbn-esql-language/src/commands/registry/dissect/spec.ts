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
import { optional, slot, symbol, word, type CommandSpec } from '../../spec/types';

/** `DISSECT input "pattern" [APPEND_SEPARATOR = "<separator>"]` */
export const dissectSpec: CommandSpec = [
  slot('column', { types: ESQL_STRING_TYPES }),
  slot('constant', {
    suggestedValues: ['"%{firstWord}"'],
    detail: i18n.translate('esqlLanguage.esql.autocomplete.aPatternString', {
      defaultMessage: 'A pattern string',
    }),
  }),
  optional(
    word('APPEND_SEPARATOR', {
      detail: i18n.translate('esqlLanguage.esql.definitions.appendSeparatorDoc', {
        defaultMessage:
          'The character(s) that separate the appended fields. Default to empty string ("").',
      }),
    }),
    symbol('='),
    slot('constant', { suggestedValues: ['":"', '";"'] })
  ),
];
