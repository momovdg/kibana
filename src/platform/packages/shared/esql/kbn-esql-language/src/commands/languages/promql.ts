/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { suggestForPromqlQuery } from '../definitions/utils/autocomplete';
import { getPreGroupedAggregationName } from '../definitions/utils/promql';
import type { LanguageDefinition } from '../spec/roles/embedded/language';

// What is typed of a name at the end of a text: a metric, a label, a function, a duration or
// a control. Names are those of columns, which can hold dots.
const WORD_TYPED = /\??[\w.:]*$/;
// A name that is still being typed where a text ends.
const ENDS_IN_NAME = /[\w.]$/;
// What a name starts with: an item that starts with anything else is written after a name.
const STARTS_A_NAME = /^[\w?]/;

/** PromQL: its own code reads the query and says what it takes at the cursor. */
export const promql: LanguageDefinition = {
  offer: ({ text, cursor, isPastText, opensBrackets, context }) => {
    const { columns, variables, supportsControls } = context ?? {};

    if (text === undefined) {
      return suggestForPromqlQuery({ columns, shouldWrap: opensBrackets });
    }

    return suggestForPromqlQuery({
      queryText: text,
      cursorRelative: cursor,
      columns,
      // What follows an aggregation that is grouped before its brackets comes in brackets.
      shouldWrap: Boolean(getPreGroupedAggregationName(text.slice(0, cursor))),
      variables,
      supportsControls,
      isTypingName: !isPastText && ENDS_IN_NAME.test(text.slice(0, cursor)),
    });
  },
  // A name takes the place of the word typed of it. A selector, a range, an operator and
  // what ends the query are written after what is there.
  replaces: ({ text }, written) =>
    STARTS_A_NAME.test(text) ? (WORD_TYPED.exec(written)?.[0].length ?? 0) : 0,
  // A metric is a column of the sources the query reads.
  isWholeName: (name, context) => context?.columns.has(name) === true,
};
