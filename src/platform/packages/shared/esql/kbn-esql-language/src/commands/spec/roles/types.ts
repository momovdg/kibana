/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import type { ColumnSlot } from './column/type';
import type { ConstantSlot } from './constant/type';
import type { EmbeddedSlot } from './embedded/type';
import type { EntitySlot } from './entity/type';
import type { ExpressionSlot } from './expression/type';
import type { MapSlot } from './map/type';
import type { NewNameSlot } from './new_name/type';
import type { SubquerySlot } from './subquery/type';

export type { ColumnSlot } from './column/type';
export type { ConstantSlot, NamedValues, ValueToFill } from './constant/type';
export type { EmbeddedSlot, QueryLanguage } from './embedded/type';
export type {
  EntityCapabilities,
  EntityKind,
  EntitySlot,
  EntityThatGives,
  KindAsked,
  PurposedKind,
} from './entity/type';
export type { ExpressionSlot, IgnoredFunctions, ReadSlot } from './expression/type';
export type { MapParameter, MapParameters, MapSlot, NamedValue, ValuesByKey } from './map/type';
export type { NewNameSlot } from './new_name/type';
export type { SubquerySlot } from './subquery/type';

/**
 * A place in a command where the user writes something. What a slot takes is its role, and
 * each role has its own options: what the language says about it, and the closed list of what
 * the editor adds there. A new option is a change here, not a condition in the code that
 * reads specs.
 */
export type SlotNode =
  | ColumnSlot
  | SubquerySlot
  | NewNameSlot
  | ConstantSlot
  | ExpressionSlot
  | EntitySlot
  | MapSlot
  | EmbeddedSlot;

export type SlotRole = SlotNode['role'];

export type SlotOf<Role extends SlotRole> = Extract<SlotNode, { role: Role }>;

/** A slot that there can be one or more of, separated by commas. */
export type ListableSlot = Extract<SlotNode, { list?: object }>;
