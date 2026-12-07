/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ESQLAstAllCommands, ESQLCommandOption } from '@elastic/esql/types';
import type { CommandStart } from '../../commands/registry/command_names';
import { ESQL_VARIABLES_PREFIX } from '../../commands/registry/constants';
import { isTimeseriesSourceCommand } from '../../commands/definitions/utils/timeseries_check';
import { endsInOpenText } from '../shared/lexer_scope';
import { endsAfterUnknownWord } from '../shared/get_cursor_context';
import { nameBeingWritten } from './places/command_name';
import type { QueryAtCursor } from './query_at_cursor';

/** Where the cursor is: each kind has its own code to make suggestions. */
export type CursorPlace =
  /** In a comment: nothing is offered. */
  | { kind: 'comment' }
  /** After a word that is no command, where one would start: nothing is offered. */
  | { kind: 'unknownCommand' }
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
  /** In the name of a command that has several words, after the first: what is left of it. */
  | { kind: 'commandName'; command: ESQLAstAllCommands }
  /** Right after the question marks that start the name of a control. */
  | { kind: 'control'; marks: 1 | 2 }
  /** Inside a command: what the command offers there. */
  | {
      kind: 'inCommand';
      command: ESQLAstAllCommands;
      option?: ESQLCommandOption;
      isCursorInSubquery: boolean;
    };

/**
 * The place of a cursor in a command's name of several words: a command starts while the first
 * word is typed, and the name is finished after it. None once the name is written.
 */
export const placeInName = (
  text: string,
  command: ESQLAstAllCommands,
  offset: number,
  commandStart: () => CursorPlace
): CursorPlace | undefined => {
  const name = nameBeingWritten(text, command, offset);

  if (!name) {
    return undefined;
  }

  return name.wholeWords === 0 ? commandStart() : { kind: 'commandName', command };
};

/** The place of the cursor in a query. It reads the query only, not what Kibana provides. */
export const locateCursor = ({
  innerText,
  astContext,
  completedHeader,
}: QueryAtCursor): CursorPlace => {
  if (astContext.type === 'comment') {
    return { kind: 'comment' };
  }

  const { commands } = astContext.astForContext;
  const commandStartAfter = (before: typeof commands): CursorPlace => ({
    kind: 'commandStart',
    start:
      astContext.isCursorInSubquery && !before.length
        ? 'sourceInBrackets'
        : before.length
          ? 'afterCommand'
          : 'query',
    precedingCommandNames: [...(completedHeader ?? []), ...before].map(({ name }) => name),
    readsTimeSeries: isTimeseriesSourceCommand(before),
    queryContainsSubqueries: astContext.queryContainsSubqueries,
  });

  if (astContext.type === 'newCommand') {
    // A name typed in full is read as its command already: it is still the one that starts.
    const typedFrom = innerText.search(/\S+$/);
    const written =
      typedFrom === -1 ? commands : commands.filter(({ location }) => location.min < typedFrom);

    return endsAfterUnknownWord(innerText)
      ? { kind: 'unknownCommand' }
      : commandStartAfter(written);
  }

  // ToDo: Reconsider where it belongs when this is resolved https://github.com/elastic/kibana/issues/216492
  // A question mark starts the name of a control, but not where it is a character of a text.
  if (innerText.endsWith(ESQL_VARIABLES_PREFIX) && !endsInOpenText(innerText)) {
    return { kind: 'control', marks: innerText.endsWith(ESQL_VARIABLES_PREFIX.repeat(2)) ? 2 : 1 };
  }

  const { command, option, isCursorInSubquery } = astContext;

  return (
    placeInName(innerText, command, innerText.length, () =>
      commandStartAfter(commands.filter((written) => written.location.min < command.location.min))
    ) ?? { kind: 'inCommand', command, option, isCursorInSubquery }
  );
};
