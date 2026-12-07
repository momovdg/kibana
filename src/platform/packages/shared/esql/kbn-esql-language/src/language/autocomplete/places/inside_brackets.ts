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
import { getCommandNameSuggestions } from '../../../commands/registry/command_names';
import { esqlCommandRegistry } from '../../../commands/registry';
import type {
  BracketsWithCommands,
  ICommandCallbacks,
  ICommandContext,
  ISuggestionItem,
} from '../../../commands/registry/types';
import {
  pipePrecedesCurrentWord,
  pipeTouchesCurrentWord,
} from '../../../commands/definitions/utils/shared';
import { readEsqlLexer } from '../../shared/lexer_scope';
import type { CursorPlace } from '../cursor_place';
import { nameBeingWritten } from './command_name';

/** The command that has the brackets, as the query hands it its own suggestions. */
export interface CommandWithBrackets {
  fullText: string;
  offset: number;
  command: ESQLAstAllCommands;
  callbacks?: ICommandCallbacks;
  context?: ICommandContext;
}

/**
 * Whether a command starts at the end of a text: after a pipe, with or without a space. Not
 * where the lexer could not read what is written: the pipe can be in a text that is still open.
 */
const startsCommand = (written: string): boolean =>
  readEsqlLexer(written).unreadOffsets.length === 0 &&
  (Boolean(pipePrecedesCurrentWord(written)) || pipeTouchesCurrentWord(written));

/**
 * Where the cursor is inside brackets of a command that hold commands going on from the
 * query: where a command starts, at their start and after a pipe, or inside the last command
 * written in them.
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

  // As in the query: the first word of a name of several words is a command that starts.
  const name = nameBeingWritten(fullText, current, offset);

  if (name) {
    return name.wholeWords === 0
      ? commandStartAfter(written.slice(0, -1))
      : { kind: 'commandName', command: current };
  }

  const at = brackets && isSubQuery(brackets) ? findAstPosition(brackets.child, offset) : undefined;

  return {
    kind: 'inCommand',
    command: current,
    option: at?.command === current ? at.option : undefined,
    isCursorInSubquery: context?.isCursorInSubquery === true,
  };
};

/**
 * What is offered at a place inside such brackets: the commands that can start there, or what
 * the command the cursor is in offers. That command reads the whole query, with what the
 * command that has the brackets was handed.
 */
export const suggestInBrackets = async (
  place: CursorPlace,
  { fullText, offset, callbacks, context }: CommandWithBrackets
): Promise<ISuggestionItem[]> => {
  if (place.kind === 'commandStart') {
    const { start, kind, ...written } = place;

    return getCommandNameSuggestions(start, {
      ...written,
      hasMinimumLicenseRequired: callbacks?.hasMinimumLicenseRequired,
      activeProduct: context?.activeProduct,
    });
  }

  if (place.kind === 'commandName') {
    return nameBeingWritten(fullText, place.command, offset)?.rest ?? [];
  }

  if (place.kind !== 'inCommand') {
    return [];
  }

  const { autocomplete } = esqlCommandRegistry.getCommandMethods(place.command.name) ?? {};

  return (await autocomplete?.(fullText, place.command, callbacks, context, offset)) ?? [];
};

/**
 * What a command is handed to ask about its brackets. The place found there is told to
 * `onPlace`: the suggestions are finalized for it, and not for the command that has the
 * brackets.
 */
export const bracketsSuggester =
  (within: () => CommandWithBrackets, onPlace?: (place: CursorPlace) => void) =>
  async (brackets: BracketsWithCommands): Promise<ISuggestionItem[]> => {
    const place = locateCursorInBrackets(brackets, within());

    onPlace?.(place);

    return suggestInBrackets(place, within());
  };
