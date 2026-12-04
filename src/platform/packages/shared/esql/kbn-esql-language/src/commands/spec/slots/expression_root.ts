/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { Walker } from '@elastic/esql';
import type { ESQLAstAllCommands, ESQLSingleAstItem } from '@elastic/esql/types';

// Parts of the tree that are no expression: each is around the expressions it has. An order,
// as `a DESC`, is around the one it orders; an option, as `WITH …`, around what follows it.
const AROUND_EXPRESSIONS = new Set(['order', 'option']);

/**
 * The expression of the command, as parsed, that starts where a slot does: the first one from
 * there on, wherever it is in the tree of the command, and the widest that starts there. A
 * part that starts before is looked into, and so is one that is no expression. What the
 * parser makes of the text after it, as a word being typed, is not it.
 */
export const findExpressionRoot = (
  command: ESQLAstAllCommands,
  start: number | undefined
): ESQLSingleAstItem | undefined =>
  start === undefined
    ? undefined
    : // The tree is walked in the order it is written, a part before the parts it has.
      (Walker.find(
        command,
        (node) =>
          node !== command &&
          node.location !== undefined &&
          node.location.min >= start &&
          !AROUND_EXPRESSIONS.has(node.type)
      ) as ESQLSingleAstItem | undefined);
