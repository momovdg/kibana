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
import type { MapParameter, MapParameters } from '../spec/roles/map/type';
import type { CommandSpec, EntityKind, SlotNode, SpecNode } from '../spec/types';
import { esqlCommandRegistry } from '.';

// The folders that are not named as their command is.
const NAMED_OTHERWISE: Record<string, string> = { timeseries: 'ts' };

// The commands that are not written as they are named.
const WRITTEN_AS: Record<string, string> = { join: 'LOOKUP JOIN' };

const lettersOf = (name: string): string => name.replace(/[^a-z]/gi, '').toLowerCase();

const commandsWithSpec = readdirSync(__dirname)
  .filter((folder) => existsSync(join(__dirname, folder, 'spec.ts')))
  .map((folder) => {
    const exported: Record<string, unknown> = jest.requireActual(`./${folder}/spec`);
    const spec = Object.entries(exported).find(([name]) => name.endsWith('Spec'))?.[1];
    const name = esqlCommandRegistry
      .getAllCommandNames()
      .find(
        (commandName) => lettersOf(commandName) === lettersOf(NAMED_OTHERWISE[folder] ?? folder)
      );

    return { folder, name: name ?? folder, spec: (spec ?? []) as CommandSpec };
  });

// A name of each kind of entity, as one is written.
const SETTING = 'unmapped_fields';
const ENTITY: Record<EntityKind, string> = {
  policy: 'a_policy',
  lookupIndex: 'an_index',
  inferenceEndpoint: 'an_endpoint',
  setting: SETTING,
  source: 'an_index',
  timeSeriesSource: 'an_index',
  metadataField: '_id',
};

// How a value of each type a key of a map takes is written.
const VALUE: Record<MapParameter['type'], string> = {
  string: '"x"',
  number: '1',
  boolean: 'true',
  map: '{}',
  list: '["x"]',
};

const first = <Value>(record: Readonly<Record<string, Value>>): [string, Value] =>
  Object.entries(record)[0];

const textOfMap = (slot: Extract<SlotNode, { role: 'map' }>): string => {
  const parameters: MapParameters = slot.parameters ?? slot.parametersBy.values[SETTING] ?? {};
  const [key, parameter] = first(parameters) ?? ['key', { type: 'string' }];

  return `{ "${key}": ${VALUE[parameter.type]} }`;
};

const textOfConstant = (slot: Extract<SlotNode, { role: 'constant' }>): string => {
  const { words, valuesBy, suggestedValues, valueToFill } = slot;
  const named = valuesBy?.values[SETTING];

  if (words) {
    return first(words)[0];
  }
  if (named) {
    const [value] = first(named.values);

    return named.quoted ? `"${value}"` : value;
  }
  if (valueToFill?.value !== undefined) {
    return valueToFill.quoted ? `"${valueToFill.value}"` : valueToFill.value;
  }

  return suggestedValues?.[0] ?? '1';
};

const textOfExpression = (slot: Extract<SlotNode, { role: 'expression' }>): string => {
  if (slot.type === 'boolean') {
    return 'a == 1';
  }
  if (slot.aggregates !== undefined) {
    return 'COUNT(a)';
  }

  return slot.columns === false || slot.columns === 'insideCalls' ? '"x"' : 'a';
};

/** Something a slot takes, as it is written: one of them, and two where it takes a list. */
const textsOfSlot = (slot: SlotNode): string[] => {
  const one = ((): string => {
    switch (slot.role) {
      case 'column':
        return 'a';
      case 'newName':
        return 'n';
      case 'entity':
        return ENTITY[slot.entity];
      case 'constant':
        return textOfConstant(slot);
      case 'expression':
        return textOfExpression(slot);
      case 'map':
        return textOfMap(slot);
      case 'subquery':
        return slot.continues ? '(LIMIT 1)' : '(FROM an_index)';
      case 'embedded':
        return 'rate(a[5m])';
    }
  })();

  return 'list' in slot && slot.list ? [one, `${one}, ${one}`] : [one];
};

/**
 * Ways to write a list of parts: the shortest, and for each part every other way to write it,
 * with the shortest of the others around it.
 */
const waysToWrite = (nodes: readonly SpecNode[]): string[] => {
  const ways = nodes.map(waysToWriteNode);
  const shortest = ways.map(([way]) => way);
  const sentences = ways.flatMap((waysOfOne, position) =>
    waysOfOne.map((way) =>
      [...shortest.slice(0, position), way, ...shortest.slice(position + 1)]
        .filter((part) => part !== '')
        .join(' ')
    )
  );

  return [...new Set(sentences.length > 0 ? sentences : [''])];
};

const waysToWriteNode = (node: SpecNode): string[] => {
  switch (node.kind) {
    case 'keyword':
    case 'word':
    case 'symbol':
      return [node.text];
    case 'slot':
      return textsOfSlot(node);
    case 'optional':
      return ['', ...waysToWrite(node.nodes)];
    case 'choice':
      return [...new Set(node.forms.flatMap(waysToWrite))];
    case 'repeat': {
      const ways = waysToWrite(node.nodes);
      const between = node.unseparated ? ' ' : ', ';

      return [...ways, `${ways[0]}${between}${ways[ways.length - 1]}`];
    }
    case 'anyOrder': {
      const clauses = node.clauses.map(({ nodes }) => waysToWrite(nodes));
      const together = (node.apart ?? []).length === 0 ? clauses.map(([way]) => way) : [];

      return [
        '',
        ...clauses.flat(),
        // All of them, in the order of the spec and in the other one.
        ...(together.length > 1 ? [together.join(' '), [...together].reverse().join(' ')] : []),
      ];
    }
  }
};

const queryWith = (name: string, sentence: string): string => {
  const type = esqlCommandRegistry.getCommandByName(name)?.metadata.type;
  const command = `${WRITTEN_AS[name] ?? name.toUpperCase()} ${sentence}`.trim();

  if (type === 'header') {
    return `${command} FROM an_index`;
  }

  return type === 'source' ? command : `FROM an_index | ${command}`;
};

/**
 * A spec says what can be written after the name of a command. What it says is written out
 * here, in every way it lets a part be written, and read by the parser: a spec that lets
 * something be written that the language does not take fails here.
 */
describe('what the specs of the commands let be written', () => {
  const sentences = commandsWithSpec.flatMap(({ name, spec }) =>
    waysToWrite(spec).map((sentence) => queryWith(name, sentence))
  );

  it.each(sentences)('is read by the parser: %s', (query) => {
    const { errors } = Parser.parse(query);

    expect(errors.map(({ message }) => message)).toEqual([]);
  });
});
