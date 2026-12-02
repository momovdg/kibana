/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { i18n } from '@kbn/i18n';
import { Commands } from '../../definitions/keywords';
import { ESQL_STRING_TYPES } from '../../definitions/types';
import { getCommandOutput } from '../../definitions/utils/columns';
import { keyword, optional, slot, symbol, type CommandSpec } from '../../spec/types';
import { Location } from '../types';
import { IP_LOCATION_DEFAULT_OUTPUT_VARIANT } from './utils';

// What the command gives, as the definitions generated from Elasticsearch say it: by the
// database it reads, the properties there are.
const { vary_by: databaseKey = 'database_file', variants = {} } =
  getCommandOutput(Commands.IP_LOCATION) ?? {};

const propertiesByDatabase = Object.fromEntries(
  Object.entries(variants).map(([database, properties]) => [database, Object.keys(properties)])
);

/**
 * `IP_LOCATION prefix = expression [WITH { "database_file": <file>, "properties":
 * [<property>, ...], "first_only": <boolean> }]`
 */
export const ipLocationSpec: CommandSpec = [
  slot('newName'),
  symbol('='),
  slot('expression', {
    functions: Location.EVAL,
    prefers: ['ip', ...ESQL_STRING_TYPES],
    single: true,
  }),
  optional(
    keyword('WITH'),
    slot('map', {
      parameters: {
        database_file: {
          type: 'string',
          description: i18n.translate(
            'esqlLanguage.commands.ipLocation.autocomplete.databaseFileDescription',
            { defaultMessage: 'IP location database file name' }
          ),
        },
        properties: {
          type: 'list',
          description: i18n.translate(
            'esqlLanguage.commands.ipLocation.autocomplete.propertiesDescription',
            { defaultMessage: 'List of properties to extract' }
          ),
          values: {
            key: databaseKey,
            matching: propertiesByDatabase,
            // The database that is read where none is named.
            whenNotWritten: IP_LOCATION_DEFAULT_OUTPUT_VARIANT,
          },
        },
        first_only: {
          type: 'boolean',
          description: i18n.translate(
            'esqlLanguage.commands.ipLocation.autocomplete.firstOnlyDescription',
            { defaultMessage: 'Use only the first value from multi-value IP input' }
          ),
        },
      },
    })
  ),
];
