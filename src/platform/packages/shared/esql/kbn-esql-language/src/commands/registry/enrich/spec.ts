/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { keyword, named, optional, repeat, slot, type CommandSpec } from '../../spec/types';

const policy = slot('entity', { entity: 'policy' });

/**
 * `ENRICH [_mode:]policy [ON match_field] [WITH [new_name1 = ]field1, [new_name2 = ]field2, ...]`
 *
 * The match field is a column of the query; the fields after `WITH` are the policy's.
 */
export const enrichSpec: CommandSpec = [
  policy,
  optional(keyword('ON'), slot('column', { matchedWith: policy })),
  optional(keyword('WITH'), repeat(named(slot('column', { of: policy })))),
];
