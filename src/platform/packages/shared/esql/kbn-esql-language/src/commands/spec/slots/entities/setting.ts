/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { getSettingsCompletionItems } from '../../../definitions/utils/settings';
import type { EntityKindDefinition } from './types';

/** A setting of the query: the editor knows the ones there are where the query runs. */
export const setting: EntityKindDefinition<'setting'> = {
  list: ({ callbacks }) => ({
    // Each is listed by its name: what follows it is the spec's to say.
    entities: getSettingsCompletionItems(callbacks?.isServerless).map((item) => ({
      ...item,
      text: item.label,
    })),
  }),
  names: {
    exists: (name, { callbacks }) =>
      getSettingsCompletionItems(callbacks?.isServerless).some(
        ({ label }) => label.toLowerCase() === name.toLowerCase()
      ),
  },
};
