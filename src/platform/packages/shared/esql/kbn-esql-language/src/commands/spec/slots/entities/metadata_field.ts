/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { buildFieldsDefinitions } from '../../../definitions/utils/functions';
import { getAvailableMetadataFields } from '../../../registry/options/metadata';
import type { EntityKindDefinition } from './types';

/** A field that says something of a document, not of its content, as `_id` or `_index`. */
export const metadataField: EntityKindDefinition<'metadataField'> = {
  list: ({ callbacks, listed = [] }) => ({
    entities: buildFieldsDefinitions(
      getAvailableMetadataFields(callbacks?.isServerless).filter((name) => !listed.includes(name))
    ),
  }),
  exists: (name, { callbacks }) =>
    getAvailableMetadataFields(callbacks?.isServerless).includes(name),
};
