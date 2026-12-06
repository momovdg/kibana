/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { OfferContext } from '../offer';
import type { EntityThatGives } from '../slot_types';
import type { ConstantSlot, EntityKind, EntitySlot } from '../types';
import { inferenceEndpoint } from './entities/inference_endpoint';
import { lookupIndex } from './entities/lookup_index';
import { policy } from './entities/policy';
import { metadataField } from './entities/metadata_field';
import { setting } from './entities/setting';
import { source } from './entities/source';
import { timeSeriesSource } from './entities/time_series_source';
import type { EntityKindDefinition } from './entities/types';

type Definitions = { [Kind in EntityKind]: EntityKindDefinition<Kind> };

// Read when asked for: the kinds are not all loaded when this file is.
const definitions = (): Definitions => ({
  policy,
  lookupIndex,
  inferenceEndpoint,
  setting,
  source,
  timeSeriesSource,
  metadataField,
});

/** What the editor knows of a kind of entity: what that kind is said to be able to give. */
export const entityOf = <Kind extends EntityKind>(kind: Kind): Definitions[Kind] =>
  definitions()[kind];

// What is written before a name is followed by a colon, as in `prefix:name`.
export const QUALIFIER_END = ':';

/**
 * The name of an entity that is written: without what can be written before a name of its
 * kind, and without the quotes it can be written in.
 */
export const nameOf = (kind: EntityKind, written: string): string =>
  written.slice(qualifierOf(kind, written).length).replace(/"/g, '');

/** What is written before the name of an entity, with the symbol that ends it; none: ''. */
export const qualifierOf = (kind: EntityKind, written: string): string => {
  const { qualifiers } = entityOf(kind);
  const end = written.indexOf(QUALIFIER_END);
  const isQualified = end > 0 && qualifiers?.names.includes(written.slice(0, end).toLowerCase());

  return isQualified ? written.slice(0, end + 1) : '';
};

type Asked = Pick<OfferContext, 'references' | 'context'>;

/** The name written for the slot of an entity, wherever it is in the command. */
export const writtenEntity = (
  slot: EntitySlot,
  { references }: Pick<Asked, 'references'>
): string | undefined => {
  const written = references.valueOf(slot);

  return written === undefined ? undefined : nameOf(slot.entity, written);
};

/**
 * What is written for a slot that others depend on, as they look it up: the name of an
 * entity, or a word that a constant is, in small letters.
 */
export const writtenKey = (
  slot: EntitySlot | ConstantSlot,
  asked: Pick<Asked, 'references'>
): Lowercase<string> | undefined => {
  const written =
    slot.role === 'entity' ? writtenEntity(slot, asked) : asked.references.valueOf(slot);

  return written?.toLowerCase() as Lowercase<string> | undefined;
};

/** The fields of the entity written for a slot. None while it is not written, or not known. */
export const fieldsOfWritten = (slot: EntityThatGives<'fields'>, asked: Asked) => {
  const name = writtenEntity(slot, asked);

  return name === undefined ? undefined : entityOf(slot.entity).fieldsOf(name, asked.context);
};
