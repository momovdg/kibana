/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ESQLAstAllCommands, ESQLAstItem, ESQLSingleAstItem } from '@elastic/esql/types';

// Parts of the tree that are no expression: each is around the expressions it has. An order,
// as `a DESC`, is around the one it orders; an option, as `WITH …`, around what follows it.
const AROUND_EXPRESSIONS = new Set(['order', 'option']);

/**
 * The widest expressions of a tree that start from an offset on. A part that starts before
 * is looked into, and so is one that is no expression.
 */
const startingFrom = (item: ESQLAstItem, start: number): ESQLSingleAstItem[] => {
  if (Array.isArray(item)) {
    return item.flatMap((child) => startingFrom(child, start));
  }
  if (item.location.min >= start && !AROUND_EXPRESSIONS.has(item.type)) {
    return [item];
  }

  return 'args' in item ? startingFrom(item.args, start) : [];
};

/**
 * The expression of the command, as parsed, that starts where a slot does: the first one from
 * there on, wherever it is in the tree of the command. What the parser makes of the text
 * after it, as a word being typed, is not it.
 */
export const findExpressionRoot = (
  command: ESQLAstAllCommands,
  start: number | undefined
): ESQLSingleAstItem | undefined =>
  start === undefined ? undefined : startingFrom(command.args, start).at(0);
