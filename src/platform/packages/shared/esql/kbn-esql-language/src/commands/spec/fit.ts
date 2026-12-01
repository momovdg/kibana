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
import type { WrittenValue } from './reading';

/**
 * Whether a written value can be what its slot takes: a column is one the query has, and a
 * new name is one it does not have. It tells apart two forms that start the same way.
 */
export const fitsSlot =
  (context: ICommandContext | undefined) =>
  ({ slot, text }: WrittenValue): boolean => {
    switch (slot.role) {
      case 'column':
        return columnExists(text, context);
      case 'newName':
        return !columnExists(text, context);
      case 'constant':
      case 'expression':
        return true;
    }
  };
