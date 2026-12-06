/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { i18n } from '@kbn/i18n';
import { keyword, repeat, slot, type CommandSpec } from '../../spec/types';
import { Location } from '../types';

const index = slot('entity', { entity: 'lookupIndex' });

/**
 * `LOOKUP JOIN lookup_index ON condition1[, ..., conditionN]`
 *
 * A condition reads the columns of the query and those of the index.
 */
export const joinSpec: CommandSpec = [
  index,
  keyword('ON', {
    detail: i18n.translate('esqlLanguage.esql.autocomplete.join.onKeyword', {
      defaultMessage: 'Specify JOIN field conditions',
    }),
  }),
  repeat(
    slot('expression', {
      functions: Location.JOIN,
      type: 'boolean',
      joinedWith: index,
      control: true,
      // `AS` renames; it has no place in a condition.
      ignoredFunctions: { names: ['as'] },
    })
  ),
];
