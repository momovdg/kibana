/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { i18n } from '@kbn/i18n';
import { atMost, several, slot, type CommandSpec } from '../../spec/types';

/** How many branches Elasticsearch runs for one query. */
export const MAX_BRANCHES = 8;

const branch = slot('subquery', {
  continues: {
    opening: {
      label: i18n.translate('esqlLanguage.esql.suggestions.newBranchLabel', {
        defaultMessage: 'New branch',
      }),
      detail: i18n.translate('esqlLanguage.esql.suggestions.newBranchDetail', {
        defaultMessage: 'Add a new branch to the fork',
      }),
    },
    notInItself: true,
  },
});

/** `FORK (commands) (commands) …` */
export const forkSpec: CommandSpec = [atMost(MAX_BRANCHES, several(branch))];
