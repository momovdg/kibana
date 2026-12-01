/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { SupportedDataType } from '../definitions/types';
import type { PreferredExpressionType } from '../definitions/utils/autocomplete/expressions/types';
import type { ConstantPlaceholderType } from '../registry/complete_items';
import type { Location } from '../registry/types';

/*
 * The slots of a spec: the places in a command where the user writes something, by what each
 * takes.
 */

/** What a slot can be more than one of. */
export interface Listable {
  /** One or more of them, separated by commas. Set with `listOf`. */
  list?: boolean;
}

/** A slot that takes a column of the query. */
export interface ColumnSlot extends Listable {
  kind: 'slot';
  role: 'column';
  /** In a list: a column is listed once. */
  unique?: boolean;
  /** The types a column has to have. Any type where there is none. */
  types?: readonly SupportedDataType[];
  /** In a list: `*` can stand for every column. */
  wildcard?: boolean;
}

/** A slot that takes a name the user gives to something new, written before its `=`. */
export interface NewNameSlot {
  kind: 'slot';
  role: 'newName';
}

/** A slot that takes a literal value, as a number. */
export interface ConstantSlot extends Listable {
  kind: 'slot';
  role: 'constant';
  /** Values the editor proposes, where any value of the kind is valid. */
  suggestedValues?: readonly string[];
  /** In a list: the values the editor proposes after the first one, where they differ. */
  suggestedNextValues?: readonly string[];
  /** What the editor says about the proposed values. */
  detail?: string;
  /** Ready-made values the editor proposes to fill in, by kind of value. */
  placeholders?: readonly ConstantPlaceholderType[];
  /** Whether the editor proposes a control for the value, and the ones that exist. */
  controls?: boolean;
}

export interface IgnoredFunctions {
  names: string[];
  allowedInsideFunctions?: Record<string, string[]>;
}

/**
 * A slot that takes an expression: columns, functions and operators. It goes on to the end
 * of the command, so it is the last thing of a spec.
 */
export interface ExpressionSlot extends Listable {
  kind: 'slot';
  role: 'expression';
  /** Which functions an expression takes here, in the terms of the function definitions. */
  functions: Location;
  /** In a list: a column on its own is listed once. */
  unique?: boolean;
  /** The type the expression has to have: the command can end only once it has it. */
  type?: PreferredExpressionType;
  /** Whether a query in brackets can stand where the expression takes a list of values. */
  subqueries?: boolean;
  /** In a list: each expression can be given a name, as `name = expression`. */
  named?: boolean;
  /** Functions that are not offered, and for each the functions it is still offered inside. */
  ignoredFunctions?: IgnoredFunctions;
  /** False where no column can be read: nothing comes before the command. */
  columns?: false;
  /** False where the editor does not offer operators after a value. */
  operators?: false;
}

/**
 * A place in a command where the user writes something. What a slot takes is its role, and
 * each role has its own options: what the language says about it, and the closed list of what
 * the editor adds there. A new option is a change here, not a condition in the code that
 * reads specs.
 */
export type SlotNode = ColumnSlot | NewNameSlot | ConstantSlot | ExpressionSlot;

export type SlotRole = SlotNode['role'];

export type SlotOf<Role extends SlotRole> = Extract<SlotNode, { role: Role }>;
