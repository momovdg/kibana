/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ESQLAstAllCommands, ESQLAstItem, ESQLSingleAstItem } from '@elastic/esql/types';

/**
 * The widest expressions of a tree that start from an offset on. A part that starts before is
 * looked into, and so is an order, as `a DESC`: in the tree it is a part of its own, around
 * the expression it orders.
 */
const startingFrom = (item: ESQLAstItem, start: number): ESQLSingleAstItem[] => {
  if (Array.isArray(item)) {
    return item.flatMap((child) => startingFrom(child, start));
  }
  if (item.location.min >= start && item.type !== 'order') {
    return [item];
  }

  return 'args' in item ? startingFrom(item.args, start) : [];
};

/**
 * The expression of the command, as parsed, that starts where a slot does: the last one from
 * there on, wherever it is in the tree of the command.
 */
export const findExpressionRoot = (
  command: ESQLAstAllCommands,
  start: number | undefined
): ESQLSingleAstItem | undefined =>
  start === undefined ? undefined : startingFrom(command.args, start).at(-1);
