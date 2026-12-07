/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { isSubQuery, Walker } from '@elastic/esql';
import type { ESQLAstAllCommands } from '@elastic/esql/types';
import { findAstPosition } from '../../../commands/definitions/utils/ast';
import type { BracketsWithCommands, ICommandContext } from '../../../commands/registry/types';
import { startsCommand } from '../../shared/get_cursor_context';
import { placeInName, type CursorPlace } from '../cursor_place';

/** The command that has the brackets, with what it was handed of the query around it. */
export interface CommandWithBrackets {
  fullText: string;
  offset: number;
  command: ESQLAstAllCommands;
  context?: ICommandContext;
}

/**
 * Where the cursor is inside brackets of a command that hold commands going on from the
 * query: where a command starts, at their start and after a pipe, or inside the last command
 * written in them. The places are the query's own: what is offered at each is too.
 */
export const locateCursorInBrackets = (
  { start, notInItself }: BracketsWithCommands,
  { fullText, offset, command, context }: CommandWithBrackets
): CursorPlace => {
  const brackets = Walker.find(command, (node) => isSubQuery(node) && node.location.min === start);
  const written = brackets && isSubQuery(brackets) ? brackets.child.commands : [];
  const current = written[written.length - 1];

  const commandStartAfter = (before: ESQLAstAllCommands[]): CursorPlace => ({
    kind: 'commandStart',
    start: 'afterCommand',
    precedingCommandNames: [
      ...(context?.precedingCommandNames ?? []),
      ...before.map(({ name }) => name),
    ],
    readsTimeSeries: context?.isTimeseriesSource === true,
    queryContainsSubqueries: false,
    except: notInItself ? command.name : undefined,
  });

  if (!current || startsCommand(fullText.substring(0, offset))) {
    return commandStartAfter(written);
  }

  const at = brackets && isSubQuery(brackets) ? findAstPosition(brackets.child, offset) : undefined;

  return (
    placeInName(fullText, current, offset, () => commandStartAfter(written.slice(0, -1))) ?? {
      kind: 'inCommand',
      command: current,
      option: at?.command === current ? at.option : undefined,
      isCursorInSubquery: context?.isCursorInSubquery === true,
    }
  );
};
