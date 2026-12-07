/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { i18n } from '@kbn/i18n';
import { settings } from '../../definitions/generated/settings';
import { choice, slot, symbol, type CommandSpec } from '../../spec/types';

const setting = slot('entity', { entity: 'setting' });

// A setting that is on or off takes one of two values.
const onOrOff = Object.fromEntries(
  settings
    .filter(({ type }) => type.includes('boolean'))
    .map(({ name }) => [name, { values: { false: '', true: '' } }])
);

/** The value of a setting: what it can be depends on the setting. */
const value = slot('constant', {
  valuesBy: {
    slot: setting,
    values: {
      ...onOrOff,
      project_routing: {
        quoted: true,
        values: {
          '_alias:_origin': i18n.translate(
            'esqlLanguage.esql.autocomplete.set.projectRouting.currentProjectDoc',
            { defaultMessage: 'Search only the current project' }
          ),
          '_alias:*': i18n.translate(
            'esqlLanguage.esql.autocomplete.set.projectRouting.allProjectsDoc',
            { defaultMessage: 'Search all projects' }
          ),
        },
      },
      unmapped_fields: {
        quoted: true,
        values: {
          DEFAULT: i18n.translate('esqlLanguage.esql.autocomplete.set.unmappedFields.failDoc', {
            defaultMessage: 'Fails the query if unmapped fields are present',
          }),
          NULLIFY: i18n.translate('esqlLanguage.esql.autocomplete.set.unmappedFields.nullifyDoc', {
            defaultMessage: 'Treats unmapped fields as null values',
          }),
          LOAD: i18n.translate('esqlLanguage.esql.autocomplete.set.unmappedFields.loadDoc', {
            defaultMessage:
              'Attempts to load the fields from the source that are explicitly mentioned in the query',
          }),
          LOAD_ALL: i18n.translate('esqlLanguage.esql.autocomplete.set.unmappedFields.loadAllDoc', {
            defaultMessage:
              'Attempts to load all the fields from the source, even if they are not mentioned in the query',
          }),
        },
      },
      approximation: {
        values: {
          false: i18n.translate(
            'esqlLanguage.esql.autocomplete.set.approximate.disallowApproximateResults',
            { defaultMessage: 'Default - do not approximate results' }
          ),
          true: i18n.translate(
            'esqlLanguage.esql.autocomplete.set.approximate.allowApproximateResults',
            { defaultMessage: 'Allow approximate results' }
          ),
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
            '0.99': {
              label: i18n.translate(
                'esqlLanguage.esql.autocomplete.set.approximate.highPrecisionLabel',
                { defaultMessage: 'High precision' }
              ),
              detail: i18n.translate(
                'esqlLanguage.esql.autocomplete.set.approximate.highPrecisionDetail',
                { defaultMessage: 'High precision (99%)' }
              ),
            },
            '0.95': {
              label: i18n.translate(
                'esqlLanguage.esql.autocomplete.set.approximate.standardPrecisionLabel',
                { defaultMessage: 'Standard' }
              ),
              detail: i18n.translate(
                'esqlLanguage.esql.autocomplete.set.approximate.standardPrecisionDetail',
                { defaultMessage: 'Standard (95%)' }
              ),
            },
            '0.9': {
              label: i18n.translate(
                'esqlLanguage.esql.autocomplete.set.approximate.exploratoryPrecisionLabel',
                { defaultMessage: 'Exploratory' }
              ),
              detail: i18n.translate(
                'esqlLanguage.esql.autocomplete.set.approximate.exploratoryPrecisionDetail',
                { defaultMessage: 'Exploratory (90%)' }
              ),
            },
          },
        },
        rows: {
          type: 'number',
          suggestedValues: {
            '100000': {
              label: i18n.translate(
                'esqlLanguage.esql.autocomplete.set.approximate.rows100KLabel',
                { defaultMessage: '100K rows' }
              ),
              detail: i18n.translate(
                'esqlLanguage.esql.autocomplete.set.approximate.rows100KDetail',
                { defaultMessage: 'Return up to 100,000 rows' }
              ),
            },
            '500000': {
              label: i18n.translate(
                'esqlLanguage.esql.autocomplete.set.approximate.rows500KLabel',
                { defaultMessage: '500K rows' }
              ),
              detail: i18n.translate(
                'esqlLanguage.esql.autocomplete.set.approximate.rows500KDetail',
                { defaultMessage: 'Return up to 500,000 rows' }
              ),
            },
            '1000000': {
              label: i18n.translate('esqlLanguage.esql.autocomplete.set.approximate.rows1MLabel', {
                defaultMessage: '1M rows',
              }),
              detail: i18n.translate(
                'esqlLanguage.esql.autocomplete.set.approximate.rows1MDetail',
                { defaultMessage: 'Return up to 1,000,000 rows' }
              ),
            },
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
