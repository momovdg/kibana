/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { ESQL_STRING_TYPES } from '../../definitions/types';
import { slot, symbol, type CommandSpec } from '../../spec/types';

/** `REGISTERED_DOMAIN prefix = expression` */
export const registeredDomainSpec: CommandSpec = [
  slot('newName'),
  symbol('='),
  slot('column', { types: ESQL_STRING_TYPES }),
];
