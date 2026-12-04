/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { OfferContext } from './offer';
import type { WrittenValue } from './reading';
import { isKnownColumn } from './slots/column';

type Asked = Pick<OfferContext, 'references' | 'context'>;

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
        return isKnownColumn(slot, text, asked);
      case 'newName':
        return !isKnownColumn(naming, text, asked);
      case 'constant':
      case 'expression':
      case 'entity':
      case 'map':
      case 'subquery':
      case 'embedded':
        return true;
    }
  };
