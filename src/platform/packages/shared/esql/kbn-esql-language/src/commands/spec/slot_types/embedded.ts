/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

/** The languages a query can be written in inside a command, besides the command's own. */
export type QueryLanguage = 'promql';

/**
 * A slot that takes a query in another language, in brackets or not: it goes on to the end
 * of the command, and the code of that language reads it and offers what it takes.
 */
export interface EmbeddedSlot {
  kind: 'slot';
  role: 'embedded';
  language: QueryLanguage;
}
