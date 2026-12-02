/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ICommandContext, ISuggestionItem } from '../../../registry/types';

/**
 * A kind of entity: something that exists where the query runs, not in the query, as a
 * policy or an index. It says how the editor lists the ones there are, and what it knows of
 * one that is written.
 */
export interface EntityKindDefinition {
  /** The entities there are, as the editor offers them. */
  list: (context: ICommandContext | undefined) => ISuggestionItem[];
  /** What the editor offers where there is none, as a way to make one. */
  whenNone?: () => ISuggestionItem;
  /**
   * What can be written before the name, as `_any:` before a policy: the items, and the
   * character each starts with. They are offered once that character is typed.
   */
  qualifiers?: { startsWith: string; items: () => ISuggestionItem[] };
  /** The fields of an entity that is written. None where the entity is not known. */
  fieldsOf: (written: string, context: ICommandContext | undefined) => string[] | undefined;
  /**
   * What the editor says of a column of the query that is matched with an entity that is
   * written. None where the entity is not known.
   */
  describeMatch: (written: string, context: ICommandContext | undefined) => string | undefined;
}
