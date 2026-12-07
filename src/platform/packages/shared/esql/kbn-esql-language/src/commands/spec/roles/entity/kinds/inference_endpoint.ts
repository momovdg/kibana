/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { uniqBy } from 'lodash';
import { createInferenceEndpointToCompletionItem } from '../../../../definitions/utils/autocomplete/helpers';
import type { EntityKindDefinition } from './types';

/** An endpoint that runs a model, by task: those a function of the command asked for stay. */
export const inferenceEndpoint: EntityKindDefinition<'inferenceEndpoint'> = {
  load: async ({ getInferenceEndpoints }, known, task) => {
    if (!getInferenceEndpoints || task === undefined) {
      return {};
    }

    const { inferenceEndpoints = [] } = (await getInferenceEndpoints(task)) ?? {};

    return {
      inferenceEndpoint: uniqBy(
        [...(known?.inferenceEndpoints ?? []), ...inferenceEndpoints],
        'inference_id'
      ),
    };
  },
  list: ({ context }) => ({
    // Where the editor is not asked, the ones a function of the command asked for are there.
    entities: (context?.entities?.inferenceEndpoint ?? context?.inferenceEndpoints ?? []).map(
      createInferenceEndpointToCompletionItem
    ),
  }),
};
