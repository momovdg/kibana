/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import {
  getDateHistogramCompletionItem,
  getTimeseriesDateHistogramCompletionItem,
} from '../../../registry/complete_items';
import type { ISuggestionItem } from '../../../registry/types';
import type { OfferContext } from '../../offer/offer';

/**
 * A ready-made date histogram, for a grouping by time: the one for a time series where the
 * source is one. It aims for the number of bars the user prefers, which the editor is asked
 * for here, and for the number the editor suggests where there is none.
 */
export const buildDateHistogram = async ({
  context,
  callbacks,
}: OfferContext): Promise<ISuggestionItem> => {
  const preferred = (await callbacks?.resources?.getPreferences?.())?.histogramBarTarget;
  const bars = preferred || context?.histogramBarTarget;

  return (
    context?.isTimeseriesSource
      ? getTimeseriesDateHistogramCompletionItem
      : getDateHistogramCompletionItem
  )(bars);
};
