/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { walk } from '@elastic/esql';
import type { ESQLCommand } from '@elastic/esql/types';
import { matchesWildcardPattern } from '../../definitions/utils/regex';
import type { ESQLColumnData } from '../types';

export const columnsAfter = (command: ESQLCommand, previousColumns: ESQLColumnData[]) => {
  const columnsToDrop: string[] = [];

  walk(command, {
    visitColumn: (node) => {
      columnsToDrop.push(node.parts.join('.'));
    },
  });

  return previousColumns.filter((field) => {
    // if the field is not in the columnsToDrop, nor matched by a pattern among them, keep it
    return !columnsToDrop.some((column) =>
      column.includes('*') ? matchesWildcardPattern(column, field.name) : column === field.name
    );
  });
};
