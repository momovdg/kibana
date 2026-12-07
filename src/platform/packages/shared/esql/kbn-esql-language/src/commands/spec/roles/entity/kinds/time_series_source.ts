/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { specialIndicesToSuggestions } from '../../../../definitions/utils/sources';
import { getRecommendedQueriesSuggestions } from '../../../../registry/options/recommended_queries';
import type { ICommandContext } from '../../../../registry/types';
import { browseSources, onLineOfItsOwn, recommendedFor } from './source';
import type { EntityKindDefinition } from './types';

const namesOf = (context: ICommandContext | undefined): string[] =>
  (context?.entities?.timeSeriesSource?.indices ?? []).flatMap(({ name, aliases = [] }) => [
    name,
    ...aliases,
  ]);

/** An index that holds time series: by its name, or by one of its other names. */
export const timeSeriesSource: EntityKindDefinition<'timeSeriesSource'> = {
  // The browser of sources shows every source next to them.
  load: async ({ getTimeseriesIndices, getSources }) => {
    const [timeSeries, sources] = await Promise.all([getTimeseriesIndices?.(), getSources?.()]);

    return {
      timeSeriesSource: {
        ...(getTimeseriesIndices && { indices: timeSeries?.indices ?? [] }),
        ...(getSources && { sources: sources ?? [] }),
      },
    };
  },
  list: async (env) => ({
    // Each is listed by its name: what comes after a name is not said here.
    entities: specialIndicesToSuggestions(
      env.context?.entities?.timeSeriesSource?.indices ?? []
    ).map((item) => ({
      ...item,
      text: item.label,
      asSnippet: false,
    })),
    actions: await browseSources(env),
  }),
  names: { exists: (name, { context }) => namesOf(context).includes(name) },
  thenOffers: async (env) =>
    onLineOfItsOwn(await getRecommendedQueriesSuggestions(await recommendedFor(env))),
};
