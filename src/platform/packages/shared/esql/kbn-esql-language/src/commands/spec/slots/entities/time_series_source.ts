/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { specialIndicesToSuggestions } from '../../../definitions/utils/sources';
import { getRecommendedQueriesSuggestions } from '../../../registry/options/recommended_queries';
import type { ICommandContext } from '../../../registry/types';
import { browseSources } from './source';
import type { EntityKindDefinition } from './types';

const NO_EXTENSIONS = { recommendedFields: [], recommendedQueries: [] };

const namesOf = (context: ICommandContext | undefined): string[] =>
  (context?.timeSeriesSources ?? []).flatMap(({ name, aliases = [] }) => [name, ...aliases]);

/** An index that holds time series: by its name, or by one of its other names. */
export const timeSeriesSource: EntityKindDefinition<'timeSeriesSource'> = {
  list: async (env) => {
    const { context, listed = [] } = env;

    return {
      entities: specialIndicesToSuggestions(context?.timeSeriesSources ?? [])
        .filter(({ label }) => !listed.includes(label))
        // Each is listed by its name: how it is spaced is not said here.
        .map((item) => ({ ...item, text: item.label, asSnippet: false })),
      actions: await browseSources(env),
    };
  },
  exists: (name, { context }) => namesOf(context).includes(name),
  thenOffers: ({ context }) =>
    getRecommendedQueriesSuggestions(context?.editorExtensions ?? NO_EXTENSIONS),
};
