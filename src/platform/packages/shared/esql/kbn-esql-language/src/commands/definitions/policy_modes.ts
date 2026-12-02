/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { i18n } from '@kbn/i18n';

/** Where an enrich takes place across clusters: written before the name of a policy, as `_any:`. */
export const ENRICH_MODES = [
  {
    name: 'any',
    description: i18n.translate('esqlLanguage.esql.definitions.ccqAnyDoc', {
      defaultMessage: 'Enrich takes place on any cluster',
    }),
  },
  {
    name: 'coordinator',
    description: i18n.translate('esqlLanguage.esql.definitions.ccqCoordinatorDoc', {
      defaultMessage: 'Enrich takes place on the coordinating cluster receiving an ES|QL',
    }),
  },
  {
    name: 'remote',
    description: i18n.translate('esqlLanguage.esql.definitions.ccqRemoteDoc', {
      defaultMessage: 'Enrich takes place on the cluster hosting the target index.',
    }),
  },
];

export const modeDescription = i18n.translate('esqlLanguage.esql.definitions.ccqMode', {
  defaultMessage: 'Cross-cluster query mode',
});
