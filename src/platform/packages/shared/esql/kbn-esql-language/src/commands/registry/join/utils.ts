/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { within, isOptionNode } from '@elastic/esql';
import type {
  ESQLAstAllCommands,
  ESQLAstJoinCommand,
  ESQLCommandOption,
  ESQLSingleAstItem,
} from '@elastic/esql/types';

import type { ICommand } from '../registry';
import type { JoinCommandPosition, JoinStaticPosition } from './types';
import { endsWithComma } from '../../definitions/utils/regex';

const REGEX =
  /^(?<type>\w+((?<after_type>\s+((?<mnemonic>(JOIN|JOI|JO|J)((?<after_mnemonic>\s+((?<index>\S+((?<after_index>\s+(?<as>(AS|A))?(?<after_as>\s+(((?<alias>\S+)?(?<after_alias>\s+)?)?))?((?<on>(ON|O))?))?))?))?))?))?))?/i;

const positions: JoinStaticPosition[] = [
  'on',
  'after_alias',
  'alias',
  'after_as',
  'as',
  'after_index',
  'index',
  'after_mnemonic',
  'mnemonic',
  'after_type',
  'type',
];

export const getFullCommandMnemonics = (
  command: ICommand
): Array<[mnemonic: string, description: string]> => {
  const types = command.metadata.types ?? [];

  if (!types.length) {
    return [[command.name, command.metadata.description]];
  }

  return types.map((type) => [
    `${type.name.toUpperCase()} ${command.name.toUpperCase()}`,
    type.description ?? command.metadata.description,
  ]);
};

/** Returns the position based on regex matching. */
export const getStaticPosition = (text: string): JoinStaticPosition => {
  const match = text.match(REGEX);

  if (!match || !match.groups) {
    return 'none';
  }

  let pos: JoinStaticPosition = 'none';

  for (const position of positions) {
    if (match.groups[position]) {
      pos = position;
      break;
    }
  }

  return pos;
};

export const getOnOption = (command: ESQLAstJoinCommand): ESQLCommandOption | undefined => {
  return command.args?.find((arg) => isOptionNode(arg) && arg.name === 'on') as
    | ESQLCommandOption
    | undefined;
};

export const getPosition = (
  text: string,
  command: ESQLAstAllCommands,
  cursorPosition: number
): JoinCommandPosition => {
  const pos = getStaticPosition(text);
  const joinCommand = command as ESQLAstJoinCommand;
  const onOption = getOnOption(joinCommand);

  if (onOption) {
    const expressions = onOption.args as ESQLSingleAstItem[];

    // No expressions yet or starting new expression after comma
    if (expressions.length === 0 || endsWithComma(text)) {
      return { pos: 'on_expression', expression: undefined, isExpressionComplete: false };
    }

    const lastExpression = expressions[expressions.length - 1];

    // Cursor within incomplete expression
    if (
      lastExpression?.incomplete &&
      lastExpression.location &&
      within(cursorPosition, lastExpression)
    ) {
      return { pos: 'on_expression', expression: lastExpression, isExpressionComplete: false };
    }

    // Cursor within any complete expression
    for (const expr of expressions) {
      if (expr.location && within(cursorPosition, expr)) {
        return { pos: 'on_expression', expression: expr, isExpressionComplete: !expr.incomplete };
      }
    }

    // Cursor after all expressions
    return {
      pos: 'on_expression',
      expression: lastExpression,
      isExpressionComplete: !lastExpression?.incomplete,
    };
  }

  return { pos };
};
