/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type {
  ESQLSourceResult,
  EsqlDataset,
  EsqlView,
  IndexAutocompleteItem,
  InferenceEndpointAutocompleteItem,
} from '@kbn/esql-types';
import type { ESQLPolicy, ICommandContext } from '../../../registry/types';

/**
 * The kinds of entity, each with what it can be asked for once one is written: its `fields`
 * by name, a `match` with a column of the query, or its `columns` next to those of the query.
 */
export interface EntityCapabilities {
  policy: 'fields' | 'match';
  lookupIndex: 'columns';
  /** An endpoint that runs a model: it is only named. */
  inferenceEndpoint: never;
  /** A setting of the query: it is only named. */
  setting: never;
  /** What a query reads from: an index, a view, a dataset, a named query. It is only named. */
  source: never;
  /** An index that holds time series. It is only named. */
  timeSeriesSource: never;
  /** A field that says something of a document, as `_id`. It is only named. */
  metadataField: never;
}

/**
 * What the editor is asked for of each kind, kept by kind for the command that is read: a kind
 * that asks for something says here what it keeps, and needs no field of the shared context.
 */
export interface KnownEntities {
  policy?: Map<string, ESQLPolicy>;
  lookupIndex?: IndexAutocompleteItem[];
  inferenceEndpoint?: InferenceEndpointAutocompleteItem[];
  source?: { sources?: ESQLSourceResult[]; views?: EsqlView[]; datasets?: EsqlDataset[] };
  /** The indices that hold time series, with every source: the browser shows them together. */
  timeSeriesSource?: { indices?: IndexAutocompleteItem[]; sources?: ESQLSourceResult[] };
}

/**
 * What is known of the query around a command, as the code that reads specs holds it: with
 * what the kinds of entity the command names were given. The rest of the package does not
 * know of that part.
 */
export type KnownOfQuery = ICommandContext & { entities?: KnownEntities };

/** A kind that is not listed is a compile error. */
export type EntityKind = keyof EntityCapabilities;

/** The kinds the editor knows by what their entities are for, as endpoints by their task. */
export type PurposedKind = 'inferenceEndpoint';

/** A kind of entity, with what its entities are for where the editor knows them by that. */
export interface KindAsked {
  kind: EntityKind;
  purpose?: string;
}

/** A slot that takes an entity: something that exists where the query runs, not in the query. */
export interface EntitySlot<Kind extends EntityKind = EntityKind> {
  kind: 'slot';
  role: 'entity';
  entity: Kind;
  /** A list of them can also be one text in quotes, as `"a, b"`: offered in an open quote too. */
  inOneText?: true;
  /**
   * The command that reads the entities the kind says another command reads. Choosing one,
   * where it is all this command has, writes that command in the place of this one.
   */
  readByCommand?: string;
}

/** The slot of an entity of a kind that can give something: another kind is a compile error. */
export type EntityThatGives<Capability extends 'fields' | 'match' | 'columns'> = EntitySlot<
  { [Kind in EntityKind]: Capability extends EntityCapabilities[Kind] ? Kind : never }[EntityKind]
>;
