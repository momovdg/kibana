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
import { keyword, optional, slot, symbol, type CommandSpec } from '../../spec/types';
import { Location } from '../types';

/**
 * `USER_AGENT prefix = expression [WITH { "regex_file": <file>, "extract_device_type":
 * <boolean>, "properties": [<property>, ...] }]`
 */
export const userAgentSpec: CommandSpec = [
  slot('newName', { suggestedName: 'user_agent' }),
  symbol('='),
  slot('expression', { functions: Location.EVAL, prefers: ESQL_STRING_TYPES, single: true }),
  optional(
    keyword('WITH'),
    slot('map', {
      parameters: {
        regex_file: {
          type: 'string',
          description: i18n.translate(
            'esqlLanguage.commands.userAgent.autocomplete.regexFileDescription',
            { defaultMessage: 'Parser configuration file name' }
          ),
          suggestedValues: ['_default_'],
        },
        extract_device_type: {
          type: 'boolean',
          description: i18n.translate(
            'esqlLanguage.commands.userAgent.autocomplete.extractDeviceTypeDescription',
            { defaultMessage: 'Extract device type (Desktop, Phone, Tablet)' }
          ),
        },
        properties: {
          type: 'list',
          description: i18n.translate(
            'esqlLanguage.commands.userAgent.autocomplete.propertiesDescription',
            { defaultMessage: 'List of properties to extract' }
          ),
          values: ['name', 'version', 'os', 'device'],
        },
      },
    })
  ),
];
