/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ESQLCallbacks } from '@kbn/esql-types';
import { isEqual, uniqWith } from 'lodash';
import type { ESQLAstAllCommands } from '@elastic/esql/types';
import { walk } from '@elastic/esql';
import type { ParameterHint } from '../../..';
import { getFunctionDefinition } from '../../commands/definitions/utils';
import { parametersFromHintsResolvers } from '../../commands/definitions/utils/autocomplete/parameters_from_hints';
import type { ICommandContext } from '../../commands/registry/types';

/**
 *  Returns the context needed by the functions used within a command.
 */
export const getFunctionsContext = async (
  command: ESQLAstAllCommands,
  callbacks?: ESQLCallbacks
): Promise<Partial<ICommandContext>> => {
  const hints: ParameterHint[] = [];
  const context: Partial<ICommandContext> = {};
  const newContext: Partial<ICommandContext> = {};

  // Gathers all hints from all functions used within the command
  walk(command, {
    visitFunction: (funcNode) => {
      const functionDefinition = getFunctionDefinition(funcNode.name);

      if (functionDefinition) {
        for (const signature of functionDefinition.signatures) {
          for (const param of signature.params) {
            if (param.hint) {
              hints.push(param.hint);
            }
          }
        }
      }
    },
  });

  // Remove duplicate hints
  const uniqueHints = uniqWith(
    hints,
    (a, b) => a.entityType === b.entityType && isEqual(a.constraints, b.constraints)
  );

  // If the hint needs new data to build the suggestions, we add that data to the context
  for (const hint of uniqueHints) {
    if (!hint.entityType) continue;
    const parameterHandler = parametersFromHintsResolvers[hint.entityType];
    if (parameterHandler?.contextResolver) {
      const resolvedContext = await parameterHandler.contextResolver(
        hint,
        context,
        callbacks ?? {}
      );
      Object.assign(newContext, resolvedContext);
    }
  }

  return newContext;
};
