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
import type { CommandSpec, Keyword, SpecNode } from '../spec/types';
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

  it('would catch a word that is no keyword of the grammar', () => {
    expect(lexAfter('limit', 'BY')).toEqual(['BY']);
    expect(lexAfter('limit', 'BYE')).not.toEqual(['BYE']);
    expect(lexAfter('show', 'INFO')).toEqual(['INFO']);
    expect(lexAfter('show', 'INFOS')).not.toEqual(['INFOS']);
  });
});
