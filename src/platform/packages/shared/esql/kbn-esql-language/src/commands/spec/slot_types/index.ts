/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import type { ColumnSlot } from './column';
import type { ConstantSlot } from './constant';
import type { EmbeddedSlot } from './embedded';
import type { EntitySlot } from './entity';
import type { ExpressionSlot } from './expression';
import type { MapSlot } from './map';
import type { NewNameSlot } from './new_name';
import type { SubquerySlot } from './subquery';

export type { ColumnSlot } from './column';
export type { ConstantSlot, NamedValues, ValueToFill } from './constant';
export type { EmbeddedSlot, QueryLanguage } from './embedded';
export type {
  EntityCapabilities,
  EntityKind,
  EntitySlot,
  EntityThatGives,
  KindAsked,
  PurposedKind,
} from './entity';
export type { ExpressionSlot, IgnoredFunctions, ReadSlot } from './expression';
export type { MapParameter, MapParameters, MapSlot, NamedValue, ValuesByKey } from './map';
export type { NewNameSlot } from './new_name';
export type { SubquerySlot } from './subquery';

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
