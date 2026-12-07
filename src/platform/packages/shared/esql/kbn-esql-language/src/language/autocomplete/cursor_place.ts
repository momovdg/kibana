/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { ESQLVariableType } from '@kbn/esql-types';
import type { ESQLAstAllCommands, ESQLCommandOption } from '@elastic/esql/types';
import type { CommandStart } from '../../commands/registry/command_names';
import { ESQL_VARIABLES_PREFIX } from '../../commands/registry/constants';
import { isTimeseriesSourceCommand } from '../../commands/definitions/utils/timeseries_check';
import { endsInOpenText } from '../shared/lexer_scope';
import type { QueryAtCursor } from './query_at_cursor';

/**
 * Where the cursor is, as the editor's entry point tells places apart: each kind has its
 * own code to make suggestions, and those of all kinds are finalized alike.
 */
export type CursorPlace =
  /** In a comment: nothing is offered. */
  | { kind: 'comment' }
  /** Where a command starts: the names of the commands that can start there. */
  | {
      kind: 'commandStart';
      start: CommandStart;
      /** The commands written before the cursor: in its query, and in the header. */
      precedingCommandNames: string[];
      readsTimeSeries: boolean;
      queryContainsSubqueries: boolean;
      /** A command that cannot start there: the one whose brackets the cursor is in. */
      except?: string;
    }
  /** Right after the question marks that start the name of a control. */
  | { kind: 'control'; variableType: ESQLVariableType }
  /** Inside a command: what the command offers there. */
  | {
      kind: 'inCommand';
      command: ESQLAstAllCommands;
      option?: ESQLCommandOption;
      isCursorInSubquery: boolean;
    };

/**
 * The place of the cursor in a query. It reads the query only: what Kibana provides changes what is
 * offered at a place, not which place it is.
 */
export const locateCursor = ({
  innerText,
  astContext,
  completedHeader,
}: QueryAtCursor): CursorPlace => {
  if (astContext.type === 'comment') {
    return { kind: 'comment' };
  }

  const { commands } = astContext.astForContext;

  if (astContext.type === 'newCommand') {
    const isStartingSubquery = astContext.isCursorInSubquery && !commands.length;

    return {
      kind: 'commandStart',
      start: isStartingSubquery ? 'sourceInBrackets' : commands.length ? 'afterCommand' : 'query',
      precedingCommandNames: [...(completedHeader ?? []), ...commands].map(({ name }) => name),
      readsTimeSeries: isTimeseriesSourceCommand(commands),
      queryContainsSubqueries: astContext.queryContainsSubqueries,
    };
  }

  // ToDo: Reconsider where it belongs when this is resolved https://github.com/elastic/kibana/issues/216492
  // A question mark starts the name of a control, but not where it is a character of a text:
  // one for a value, two for a field.
  if (innerText.endsWith(ESQL_VARIABLES_PREFIX) && !endsInOpenText(innerText)) {
    return {
      kind: 'control',
      variableType: innerText.endsWith(ESQL_VARIABLES_PREFIX.repeat(2))
        ? ESQLVariableType.FIELDS
        : ESQLVariableType.VALUES,
    };
  }

  const { command, option, isCursorInSubquery } = astContext;

  return { kind: 'inCommand', command, option, isCursorInSubquery };
};
