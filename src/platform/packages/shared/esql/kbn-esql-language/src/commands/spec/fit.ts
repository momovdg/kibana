/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { columnExists } from '../definitions/utils/autocomplete/helpers';
import type { OfferContext } from './offer';
import type { WrittenValue } from './reading';
import { unquoted } from './references';
import { fieldsOfWritten } from './slots/entity';
import type { SlotNode } from './types';

type Asked = Pick<OfferContext, 'references' | 'context'>;

/**
 * Whether a name is one that a slot can read: a field of the entity the slot points at, or a
 * column of the query.
 */
const exists = (slot: SlotNode | undefined, name: string, asked: Asked): boolean =>
  slot?.role === 'column' && slot.of
    ? (fieldsOfWritten(slot.of, asked)?.includes(unquoted(name)) ?? false)
    : columnExists(name, asked.context);

/**
 * Whether a written value can be what its slot takes: a column is one the slot can read, and
 * a new name is not one that what it names could read. It tells apart two forms that start
 * the same way, as `name = value` and `value`.
 */
export const fitsSlot =
  (asked: Asked) =>
  ({ slot, text, naming }: WrittenValue): boolean => {
    switch (slot.role) {
      case 'column':
        return exists(slot, text, asked);
      case 'newName':
        return !exists(naming, text, asked);
      case 'constant':
      case 'expression':
      case 'entity':
      case 'map':
      case 'subquery':
        return true;
    }
  };
