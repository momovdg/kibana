/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { choice, keyword, optional, repeat, slot, type CommandSpec } from '../../spec/types';

/** What comes after the sources of a query: the fields that say something of each document. */
export const metadata = optional(
  keyword('METADATA'),
  repeat(slot('entity', { entity: 'metadataField' }))
);

/**
 * `FROM source1[, ..., sourceN] [METADATA field1[, ..., fieldN]]`, a source being an index, a
 * view, a dataset, or a query in brackets.
 */
export const fromSpec: CommandSpec = [
  repeat(
    choice(
      [slot('entity', { entity: 'source' })],
      [slot('subquery', { preview: ['row', 'ts'], standsFor: 'source' })]
    )
  ),
  metadata,
];
