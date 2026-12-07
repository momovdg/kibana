/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

/**
 * The kinds of entity a spec can have, each with what it can be asked for once one is
 * written: its `fields` by name, what a column of the query is in a `match` with it, or its
 * `columns` to read next to those of the query.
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

/** A kind that is not listed is a compile error. */
export type EntityKind = keyof EntityCapabilities;

/**
 * The kinds the editor knows by what their entities are for, as the endpoints that run a
 * model for a task: where one is named, what it is for is said with it.
 */
export type PurposedKind = 'inferenceEndpoint';

/** A kind of entity, with what its entities are for where the editor knows them by that. */
export interface KindAsked {
  kind: EntityKind;
  purpose?: string;
}

/**
 * A slot that takes an entity: something that exists where the query runs and not in the
 * query, as an enrich policy.
 */
export interface EntitySlot<Kind extends EntityKind = EntityKind> {
  kind: 'slot';
  role: 'entity';
  entity: Kind;
  /**
   * A list of them can also be written as one text in quotes, with the commas in it, as
   * `"a, b"`: they are offered inside a quote that is open too.
   */
  inOneText?: true;
  /**
   * The command that reads the entities the kind says another command reads, as the indices
   * that hold time series are read by the command for time series: choosing one, where it is all this command has,
   * writes that command in the place of this one.
   */
  readByCommand?: string;
}

/** The slot of an entity of a kind that can give something: another kind is a compile error. */
export type EntityThatGives<Capability extends 'fields' | 'match' | 'columns'> = EntitySlot<
  { [Kind in EntityKind]: Capability extends EntityCapabilities[Kind] ? Kind : never }[EntityKind]
>;
