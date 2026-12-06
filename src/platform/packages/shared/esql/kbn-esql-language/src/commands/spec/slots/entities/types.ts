/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ESQLFieldWithMetadata } from '@kbn/esql-types';
import type {
  EditorResources,
  ICommandCallbacks,
  ICommandContext,
  ISuggestionItem,
} from '../../../registry/types';
import type { EntityCapabilities, EntityKind } from '../../slot_types';

/** What a kind of entity is asked with: what the editor knows, and what is typed of a name. */
export interface EntityEnv {
  context?: ICommandContext;
  callbacks?: ICommandCallbacks;
  /** What is typed of the name at the cursor, without what can be written before a name. */
  typed?: string;
  /** The query up to the cursor: what the editor is asked about, where it is asked of a query. */
  written?: string;
}

/** What a kind of entity knows of the ones there are, as the editor keeps it for a command. */
export type Known = Partial<Omit<ICommandContext, 'columns'>>;

/** What the editor offers where an entity is expected. */
export interface EntityItems {
  /** The entities there are: each is written as a value is. */
  entities: ISuggestionItem[];
  /** What the editor can do there, as making a new one: offered as it is. */
  actions?: ISuggestionItem[];
  /**
   * The ones among them that another command reads, by the name the editor shows, with the
   * name of that command. Where one is all its command has, choosing it changes the command
   * to that one.
   */
  readByOther?: { command: string; names: string[] };
}

/** What every kind of entity says: how the editor lists the ones there are. */
interface Listed {
  /**
   * What the kind asks the editor for before a command is read: the ones there are, where
   * the query runs, and the ones for a purpose where it is asked for one. A kind that knows
   * its entities without asking has none.
   */
  load?: (
    resources: EditorResources,
    known: ICommandContext | undefined,
    purpose?: string
  ) => Promise<Known>;
  /** The entities there are, and what the editor can do where one is expected. */
  list: (env: EntityEnv) => EntityItems | Promise<EntityItems>;
  /**
   * What can be written before a name, with a colon between the two. The editor offers the
   * ones that have an item.
   */
  qualifiers?: { names: readonly string[]; items?: () => ISuggestionItem[] };
  /** What the kind knows of a name that is typed in full. */
  names?: {
    /** Whether the name is one of them: it then comes with what follows it. */
    exists: (name: string, env: EntityEnv) => boolean;
    /** What the name stands for where it is a group of them: offered in its place. */
    inside?: (name: string, env: EntityEnv) => ISuggestionItem[] | undefined;
  };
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
