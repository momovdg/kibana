/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { i18n } from '@kbn/i18n';
import { choice, slot, symbol, type CommandSpec } from '../../spec/types';

const setting = slot('entity', { entity: 'setting' });

const about = (key: string, defaultMessage: string) =>
  i18n.translate(`esqlLanguage.esql.autocomplete.set.${key}`, { defaultMessage });

/** A value listed under a name of its own, with what the editor says about it. */
const namedValue = (key: string, label: string, detail: string) => ({
  label: about(`approximate.${key}Label`, label),
  detail: about(`approximate.${key}Detail`, detail),
});

/** The value of a setting: what it can be depends on the setting. */
const value = slot('constant', {
  valuesBy: {
    slot: setting,
    values: {
      project_routing: {
        quoted: true,
        values: {
          '_alias:_origin': about(
            'projectRouting.currentProjectDoc',
            'Search only the current project'
          ),
          '_alias:*': about('projectRouting.allProjectsDoc', 'Search all projects'),
        },
      },
      unmapped_fields: {
        quoted: true,
        values: {
          DEFAULT: about(
            'unmappedFields.failDoc',
            'Fails the query if unmapped fields are present'
          ),
          NULLIFY: about('unmappedFields.nullifyDoc', 'Treats unmapped fields as null values'),
          LOAD: about(
            'unmappedFields.loadDoc',
            'Attempts to load the fields from the source that are explicitly mentioned in the query'
          ),
          LOAD_ALL: about(
            'unmappedFields.loadAllDoc',
            'Attempts to load all the fields from the source, even if they are not mentioned in the query'
          ),
        },
      },
      approximation: {
        values: {
          false: about(
            'approximate.disallowApproximateResults',
            'Default - do not approximate results'
          ),
          true: about('approximate.allowApproximateResults', 'Allow approximate results'),
        },
      },
    },
  },
});

/** The value of a setting that takes parameters: a map of them. */
const parameters = slot('map', {
  parametersBy: {
    slot: setting,
    values: {
      approximation: {
        confidence_level: {
          type: 'number',
          suggestedValues: {
            '0.99': namedValue('highPrecision', 'High precision', 'High precision (99%)'),
            '0.95': namedValue('standardPrecision', 'Standard', 'Standard (95%)'),
            '0.9': namedValue('exploratoryPrecision', 'Exploratory', 'Exploratory (90%)'),
          },
        },
        rows: {
          type: 'number',
          suggestedValues: {
            '100000': namedValue('rows100K', '100K rows', 'Return up to 100,000 rows'),
            '500000': namedValue('rows500K', '500K rows', 'Return up to 500,000 rows'),
            '1000000': namedValue('rows1M', '1M rows', 'Return up to 1,000,000 rows'),
          },
        },
      },
    },
  },
});

/** `SET setting = value;` */
export const setSpec: CommandSpec = [
  setting,
  symbol('='),
  choice([value], [parameters]),
  symbol(';'),
];
