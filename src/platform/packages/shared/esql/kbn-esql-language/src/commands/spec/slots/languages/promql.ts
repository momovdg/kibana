/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { suggestForPromqlQuery } from '../../../definitions/utils/autocomplete';
import { getPreGroupedAggregationName } from '../../../definitions/utils/promql';
import type { LanguageDefinition } from './types';

/** PromQL: its own code reads the query and says what it takes at the cursor. */
export const promql: LanguageDefinition = {
  offer: ({ text, cursor, written, needsBrackets, context }) => {
    // What follows an aggregation that is grouped before its brackets comes in brackets too.
    const shouldWrap = needsBrackets || Boolean(getPreGroupedAggregationName(written));
    const { columns, variables, supportsControls } = context ?? {};

    return text === undefined
      ? suggestForPromqlQuery({ columns, shouldWrap })
      : suggestForPromqlQuery({
          queryText: text,
          cursorRelative: cursor,
          columns,
          shouldWrap,
          variables,
          supportsControls,
        });
  },
};
