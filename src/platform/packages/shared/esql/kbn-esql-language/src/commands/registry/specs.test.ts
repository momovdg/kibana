/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { Parser } from '@elastic/esql';
import { existsSync, readdirSync } from 'fs';
import { join } from 'path';
import { isVisibleToken, readEsqlLexer } from '../../language/shared/lexer_scope';
import { isGivenName } from '../spec/named';
import type { CommandSpec, Keyword, SlotNode, SpecNode } from '../spec/types';
import { esqlCommandRegistry } from '.';

const { symbolicNames } = Parser.create('').lexer;

const lettersOf = (name: string): string => name.replace(/[^a-z]/gi, '').toLowerCase();

/** The commands that are read from a spec: the folders of the registry that have one. */
const commandsWithSpec = readdirSync(__dirname)
  .filter((folder) => existsSync(join(__dirname, folder, 'spec.ts')))
  .map((folder) => {
    const exported: Record<string, unknown> = jest.requireActual(`./${folder}/spec`);
    const spec = Object.entries(exported).find(([name]) => name.endsWith('Spec'))?.[1];
    const name = esqlCommandRegistry
      .getAllCommandNames()
      .find((commandName) => lettersOf(commandName) === lettersOf(folder));

    return { folder, name, spec: spec as CommandSpec | undefined };
  });

const keywordsOf = (nodes: readonly SpecNode[]): Keyword[] =>
  nodes.flatMap((node) => {
    switch (node.kind) {
      case 'keyword':
        return [node.text];
      case 'optional':
      case 'repeat':
        return keywordsOf(node.nodes);
      case 'choice':
        return node.forms.flatMap(keywordsOf);
      case 'slot':
      case 'symbol':
      // A word is no keyword of the grammar: there is nothing to compare it with.
      case 'word':
        return [];
    }
  });

/** Every list of parts in a spec: the spec itself, and what its nodes hold. */
const sequencesOf = (nodes: readonly SpecNode[]): Array<readonly SpecNode[]> => [
  nodes,
  ...nodes.flatMap((node) => {
    switch (node.kind) {
      case 'optional':
      case 'repeat':
        return sequencesOf(node.nodes);
      case 'choice':
        return node.forms.flatMap(sequencesOf);
      case 'slot':
      case 'keyword':
      case 'word':
      case 'symbol':
        return [];
    }
  }),
];

const slotsOf = (spec: CommandSpec): SlotNode[] =>
  sequencesOf(spec).flatMap((nodes) =>
    nodes.flatMap((node) => (node.kind === 'slot' ? [node] : []))
  );

/** The slots that can be given a name: each comes right after a new name and its symbol. */
const namedSlotsOf = (spec: CommandSpec): SpecNode[] =>
  sequencesOf(spec).flatMap((nodes) =>
    nodes.filter((node, position) => node.kind === 'slot' && isGivenName(nodes, position))
  );

/** The slots that come more than once: the parts of what is repeated. */
const repeatedSlotsOf = (nodes: readonly SpecNode[]): SlotNode[] =>
  sequencesOf(nodes).flatMap((sequence) =>
    sequence.flatMap((node) => (node.kind === 'repeat' ? slotsOf(node.nodes) : []))
  );

/**
 * How the lexer reads a word written after the name of a command: the names of the tokens it
 * makes of it. A keyword of the grammar is one token, named as the keyword.
 */
const lexAfter = (commandName: string, word: string): Array<string | null> => {
  const isSource = esqlCommandRegistry.getCommandByName(commandName)?.metadata.type === 'source';
  const before = `${isSource ? '' : 'FROM a | '}${commandName.toUpperCase()} `;
  const { tokens } = readEsqlLexer(`${before}${word}`);

  return tokens
    .filter(isVisibleToken)
    .filter(({ start }) => start >= before.length)
    .map(({ type }) => symbolicNames[type]);
};

/**
 * A spec restates a part of the grammar. Where the two can be compared, they are: a spec that
 * drifts from the grammar fails here, not in the editor.
 */
describe('the specs of the commands', () => {
  it('are found, each with its command', () => {
    expect(commandsWithSpec.length).toBeGreaterThan(10);
    expect(commandsWithSpec.filter(({ name, spec }) => !name || !spec)).toEqual([]);
  });

  it('have only keywords that the grammar has, where they are written', () => {
    const unknown = commandsWithSpec.flatMap(({ name = '', spec = [] }) =>
      keywordsOf(spec)
        .filter((keyword) => lexAfter(name, keyword).join(' ') !== keyword)
        .map((keyword) => `${name}: ${keyword}`)
    );

    expect(unknown).toEqual([]);
  });

  it('have a part read by another only where that part is in the spec and can be given a name', () => {
    const misplaced = commandsWithSpec.flatMap(({ name = '', spec = [] }) =>
      slotsOf(spec)
        .flatMap((slot) => (slot.role === 'expression' && slot.reads ? [slot.reads] : []))
        .filter((read) => !namedSlotsOf(spec).includes(read))
        .map(() => name)
    );
    const readers = commandsWithSpec.filter(({ spec = [] }) =>
      slotsOf(spec).some((slot) => slot.role === 'expression' && slot.reads)
    );

    expect(misplaced).toEqual([]);
    // The check has something to check.
    expect(readers.length).toBeGreaterThan(0);
  });

  it('have a slot that points at an entity only where the slot of that entity is in the spec', () => {
    const pointedAt = (slot: SlotNode): Array<SlotNode | undefined> => {
      switch (slot.role) {
        case 'column':
          return [slot.of, slot.matchedWith];
        case 'expression':
          return [slot.joinedWith, slot.reads];
        default:
          return [];
      }
    };
    const misplaced = commandsWithSpec.flatMap(({ name = '', spec = [] }) =>
      slotsOf(spec)
        .flatMap(pointedAt)
        .filter((entity): entity is NonNullable<typeof entity> => entity !== undefined)
        .filter((entity) => !slotsOf(spec).includes(entity))
        .map(() => name)
    );

    expect(misplaced).toEqual([]);
  });

  it('have a slot that points at one other slot at most, with no option that it then ignores', () => {
    const confused = commandsWithSpec.flatMap(({ name = '', spec = [] }) =>
      slotsOf(spec).flatMap((slot) => {
        if (slot.role === 'expression') {
          return slot.reads && slot.joinedWith ? [`${name}: reads and joinedWith`] : [];
        }
        if (slot.role !== 'column' || !slot.of) {
          return [];
        }

        // The fields of an entity are not columns of the query: what holds for those does not.
        return [
          ...(slot.matchedWith ? [`${name}: of and matchedWith`] : []),
          ...(slot.types ? [`${name}: of and types`] : []),
          ...(slot.list ? [`${name}: of in a list`] : []),
        ];
      })
    );

    expect(confused).toEqual([]);
  });

  it('have an option that holds for a part with a name, or one that is repeated, only there', () => {
    const misplaced = commandsWithSpec.flatMap(({ name = '', spec = [] }) =>
      slotsOf(spec).flatMap((slot) => {
        if (slot.role !== 'expression') {
          return [];
        }

        return [
          ...(slot.computed && !namedSlotsOf(spec).includes(slot) ? [`${name}: computed`] : []),
          ...(slot.unique && !repeatedSlotsOf(spec).includes(slot) ? [`${name}: unique`] : []),
        ];
      })
    );

    expect(misplaced).toEqual([]);
  });

  it('would catch a word that is no keyword of the grammar', () => {
    expect(lexAfter('limit', 'BY')).toEqual(['BY']);
    expect(lexAfter('limit', 'BYE')).not.toEqual(['BYE']);
    expect(lexAfter('show', 'INFO')).toEqual(['INFO']);
    expect(lexAfter('show', 'INFOS')).not.toEqual(['INFOS']);
  });
});
