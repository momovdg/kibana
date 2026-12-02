/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { isOptionNode } from '@elastic/esql';
import type { ESQLAstJoinCommand, ESQLCommandOption } from '@elastic/esql/types';
import type { ICommand } from '../registry';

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

export const getOnOption = (command: ESQLAstJoinCommand): ESQLCommandOption | undefined => {
  return command.args?.find((arg) => isOptionNode(arg) && arg.name === 'on') as
    | ESQLCommandOption
    | undefined;
};
