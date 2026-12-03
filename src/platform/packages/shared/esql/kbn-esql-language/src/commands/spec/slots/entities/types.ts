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
import type { EntityCapabilities, EntityKind } from '../../slot_types';

/** What a kind of entity is asked with: what the editor knows, and what is typed of a name. */
export interface EntityEnv {
  context?: ICommandContext;
  callbacks?: ICommandCallbacks;
  /** What is typed of the name at the cursor, without what can be written before a name. */
  typed?: string;
  /** Where one comes more than once: the ones written before the cursor. */
  listed?: string[];
  /** No other one is written in the command. */
  isOnly?: boolean;
  /** Where the command is written: the text up to the cursor, and where the command starts. */
  written?: { textBeforeCursor: string; commandStart: number };
}

/** What the editor offers where an entity is expected. */
export interface EntityItems {
  /** The entities there are: each is written as a value is. */
  entities: ISuggestionItem[];
  /** What the editor can do there, as making a new one: offered as it is. */
  actions?: ISuggestionItem[];
}

/** What every kind of entity says: how the editor lists the ones there are. */
interface Listed {
  /** The entities there are, and what the editor can do where one is expected. */
  list: (env: EntityEnv) => EntityItems | Promise<EntityItems>;
  /**
   * What can be written before a name, with a colon between the two, as `_any:` before a
   * policy. The editor offers the ones that have an item.
   */
  qualifiers?: { names: readonly string[]; items?: () => ISuggestionItem[] };
  /**
   * Whether a name is one of them. Where the kind can tell, a name typed in full comes with
   * what follows it.
   */
  exists?: (name: string, env: EntityEnv) => boolean;
  /** What a name stands for where it is a group of them: offered once the name is typed. */
  inside?: (name: string, env: EntityEnv) => ISuggestionItem[] | undefined;
  /** What the editor proposes to go on with once one is written, at the end of the command. */
  thenOffers?: (env: EntityEnv) => Promise<ISuggestionItem[]>;
}

/** What a kind can say of an entity that is written, by what it can be asked for. */
interface Capabilities {
  /** Its fields are names the editor knows: a slot can take one of them. */
  fields: {
    /** The names of its fields. None where the entity is not a known one. */
    fieldsOf: (name: string, context: ICommandContext | undefined) => string[] | undefined;
  };
  /** A column of the query is matched with it. */
  match: {
    /** What the editor says of such a column. None where the entity is not a known one. */
    describeMatch: (name: string, context: ICommandContext | undefined) => string | undefined;
  };
  /** Its columns can be read next to those of the query. */
  columns: {
    /** Its columns, asked for where the query runs. */
    columnsOf: (name: string, env: EntityEnv) => Promise<ESQLFieldWithMetadata[]>;
    /** How the editor marks a column that the query has too. */
    shared: () => Pick<ISuggestionItem, 'category' | 'documentation'> & { note: string };
  };
}

type UnionToIntersection<Union> = (Union extends unknown ? (given: Union) => void : never) extends (
  given: infer Intersection
) => void
  ? Intersection
  : never;

/**
 * A kind of entity: something that exists where the query runs, not in the query, as a
 * policy or an index. It says how the editor lists the ones there are, and what it knows of
 * one that is written: exactly what that kind is said to be able to give.
 */
export type EntityKindDefinition<Kind extends EntityKind = EntityKind> = Listed &
  UnionToIntersection<Capabilities[EntityCapabilities[Kind]]>;
