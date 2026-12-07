/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { uniqBy } from 'lodash';
import type { ICommandCallbacks, ICommandContext } from '../../../registry/types';
import type { KindAsked, SlotNode } from '../types';
import type { CommandSpec, SpecNode } from '../../types';
import { entityOf } from './entity';
import { kindsOf } from '..';

const slotsOf = (nodes: readonly SpecNode[]): SlotNode[] =>
  nodes.flatMap((node) => {
    switch (node.kind) {
      case 'slot':
        return [node];
      case 'optional':
      case 'repeat':
        return slotsOf(node.nodes);
      case 'choice':
        return node.forms.flatMap(slotsOf);
      case 'anyOrder':
        return slotsOf(node.clauses);
      case 'keyword':
      case 'word':
      case 'symbol':
        return [];
    }
  });

// The kinds of a spec do not change: they are found once.
const kindsBySpec = new WeakMap<CommandSpec, KindAsked[]>();

/** The kinds of entity a spec names, each once for what it is asked for. */
export const kindsIn = (spec: CommandSpec): KindAsked[] => {
  const found =
    kindsBySpec.get(spec) ??
    uniqBy(slotsOf(spec).flatMap(kindsOf), ({ kind, purpose = '' }) => `${kind} ${purpose}`);

  kindsBySpec.set(spec, found);

  return found;
};

/** The context of a command, with what the kinds of entity its spec names ask the editor for. */
export const loadEntities = async (
  spec: CommandSpec,
  callbacks: ICommandCallbacks | undefined,
  context: ICommandContext | undefined
): Promise<ICommandContext | undefined> => {
  const { resources } = callbacks ?? {};
  const kinds = resources ? kindsIn(spec) : [];

  if (!resources || !kinds.length) {
    return context;
  }

  const known = await Promise.all(
    kinds.map(({ kind, purpose }) => entityOf(kind).load?.(resources, context, purpose))
  );

  return Object.assign({ columns: new Map() }, context, ...known);
};
