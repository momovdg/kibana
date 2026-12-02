/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { columnExists } from '../definitions/utils/autocomplete/helpers';
import type { ICommandContext } from '../registry/types';
import { unquoted } from './names';
import type { WrittenValue } from './reading';
import { entityOf } from './slots/entity';
import type { SlotNode } from './types';

/**
 * Whether a name is one that a slot can read: a field of the entity the slot points at, or a
 * column of the query.
 */
const exists = (
  slot: SlotNode | undefined,
  name: string,
  written: WrittenValue[],
  context: ICommandContext | undefined
): boolean => {
  if (slot?.role !== 'column' || !slot.of) {
    return columnExists(name, context);
  }

  const { entity } = slot.of;
  const referred = written.find((value) => value.slot === slot.of)?.text;
  const fields = referred ? entityOf(entity).fieldsOf?.(referred, context) : undefined;

  return fields?.includes(unquoted(name)) ?? false;
};

/**
 * Whether a written value can be what its slot takes: a column is one the slot can read, and
 * a new name is not one that what it names could read. It tells apart two forms that start
 * the same way, as `name = value` and `value`.
 */
export const fitsSlot =
  (context: ICommandContext | undefined) =>
  ({ slot, text, naming }: WrittenValue, written: WrittenValue[]): boolean => {
    switch (slot.role) {
      case 'column':
        return exists(slot, text, written, context);
      case 'newName':
        return !exists(naming, text, written, context);
      case 'constant':
      case 'expression':
      case 'entity':
        return true;
    }
  };
