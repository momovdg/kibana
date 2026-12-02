/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ESQLFieldWithMetadata } from '@kbn/esql-types';
import type { ICommandCallbacks, ICommandContext, ISuggestionItem } from '../../../registry/types';

/** What a kind of entity is asked with: what the editor knows, and what is typed of a name. */
export interface EntityEnv {
  context?: ICommandContext;
  callbacks?: ICommandCallbacks;
  /** What is typed of the name at the cursor, where the entities are listed. */
  typed?: string;
}

/** What the editor offers where an entity is expected. */
export interface EntityItems {
  /** The entities there are: each is written as a value is. */
  entities: ISuggestionItem[];
  /** What the editor can do there, as making a new one: offered as it is. */
  actions?: ISuggestionItem[];
}

/**
 * A kind of entity: something that exists where the query runs, not in the query, as a
 * policy or an index. It says how the editor lists the ones there are, and what it knows of
 * one that is written.
 */
export interface EntityKindDefinition {
  /** The entities there are, and what the editor can do where one is expected. */
  list: (env: EntityEnv) => EntityItems | Promise<EntityItems>;
  /**
   * What can be written before the name, as `_any:` before a policy: the items, and the
   * character each starts with. They are offered once that character is typed.
   */
  qualifiers?: { startsWith: string; items: () => ISuggestionItem[] };
  /**
   * The names of the fields of an entity that is written, where a slot takes one of them.
   * None where the entity is not known.
   */
  fieldsOf?: (written: string, context: ICommandContext | undefined) => string[] | undefined;
  /**
   * What the editor says of a column of the query that is matched with an entity that is
   * written. None where the entity is not known.
   */
  describeMatch?: (written: string, context: ICommandContext | undefined) => string | undefined;
  /** The columns of an entity that is written, where an expression reads them. */
  columnsOf?: (written: string, env: EntityEnv) => Promise<ESQLFieldWithMetadata[]>;
  /** What the editor says of a column that the query and the entity both have. */
  describeShared?: () => { note: string; documentation: string };
}
