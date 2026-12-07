/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { i18n } from '@kbn/i18n';
import type { ICommandMethods } from '../registry';
import { createSpecAutocomplete } from '../../spec/spec_autocomplete';
import { letSpec } from './spec';
import { validate } from './validate';
import type { ICommandContext } from '../types';

const letCommandMethods: ICommandMethods<ICommandContext> = {
  autocomplete: createSpecAutocomplete(letSpec),
  validate,
};

export const letCommand = {
  name: 'let',
  methods: letCommandMethods,
  metadata: {
    type: 'header' as const,
    description: i18n.translate('esqlLanguage.esql.definitions.letDoc', {
      defaultMessage: 'Binds a name to a subquery, which can then be referenced with FROM',
    }),
    declaration: `LET <name> = (<subquery>)`,
    examples: ['LET errors = (FROM logs | WHERE level == "error");'],
    hidden: process.env.NODE_ENV !== 'test',
    name: 'let',
  },
};
