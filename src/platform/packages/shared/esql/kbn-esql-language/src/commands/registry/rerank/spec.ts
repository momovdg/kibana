/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { keyword, named, optional, repeat, slot, type CommandSpec } from '../../spec/types';
import { Location } from '../types';

/**
 * `RERANK [column =] query ON field1[, ..., fieldN] [WITH { "inference_id": "<endpoint>" }]`
 */
export const rerankSpec: CommandSpec = [
  named(slot('constant', { valueToFill: { value: 'Your search query', quoted: true } })),
  keyword('ON'),
  repeat(named(slot('expression', { functions: Location.RERANK, prefers: ['text', 'keyword'] }))),
  optional(
    keyword('WITH'),
    slot('map', {
      parameters: {
        inference_id: {
          type: 'string',
          description: 'Inference endpoint',
          valuesOf: 'inferenceEndpoint',
          valuesFor: 'rerank',
        },
      },
    })
  ),
];
