/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

/** A slot that takes a name the user gives to something new. */
export interface NewNameSlot {
  kind: 'slot';
  role: 'newName';
  /**
   * The name the editor proposes, where the name says what the thing is. Without it, a name
   * is proposed only before an `=`, and it is one the editor makes up.
   */
  suggestedName?: string;
}
