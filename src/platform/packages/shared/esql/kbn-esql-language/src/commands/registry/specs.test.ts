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
import { isGivenName } from '../spec/read/named';
import { entityOf } from '../spec/roles/entity/entity';
import {
  anyOrder as buildAnyOrder,
  keyword as buildKeyword,
  optional as buildOptional,
  slot as buildSlot,
  type CommandSpec,
  type Keyword,
  type SlotNode,
  type SpecNode,
} from '../spec/types';
import { esqlCommandRegistry } from '.';

const { symbolicNames } = Parser.create('').lexer;

// The folders that are not named as their command is.
const NAMED_OTHERWISE: Record<string, string> = { timeseries: 'ts' };

const lettersOf = (name: string): string => name.replace(/[^a-z]/gi, '').toLowerCase();

/** The commands that are read from a spec: the folders of the registry that have one. */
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
      case 'anyOrder':
        return node.clauses.flatMap(({ nodes: parts }) => keywordsOf(parts));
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
      case 'anyOrder':
        return node.clauses.flatMap(({ nodes: parts }) => sequencesOf(parts));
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
 * Whether the grammar has a keyword where a spec writes it. The lexer knows some keywords only
 * further into a command, so one is read right after the name of the command, and after the
 * keywords the spec has before it, each with a value. A keyword of one command alone is named
 * after that command in the grammar, as `MMR_LIMIT`.
 */
const isKeywordOf = (commandName: string, keyword: Keyword, earlier: Keyword[]): boolean => {
  const words = keyword.split(' ');
  const places = ['', earlier.map((written) => `${written} x `).join('')];

  return places.some((before) => {
    const names = lexAfter(commandName, `${before}${keyword}`).slice(-words.length);

    return names.join(' ') === keyword || (names.length === 1 && names[0]?.endsWith(`_${keyword}`));
  });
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
        .filter(
          (keyword, position, keywords) => !isKeywordOf(name, keyword, keywords.slice(0, position))
        )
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
        // What depends on the value written for a slot.
        case 'constant':
          return [slot.valuesBy?.slot];
        case 'map':
          return [slot.parametersBy?.slot];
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

  /** Each set of keys a map can have: its own, or those of each name it depends on. */
  const keySetsOf = (slot: SlotNode) => {
    if (slot.role !== 'map') {
      return [];
    }

    return slot.parametersBy ? Object.values(slot.parametersBy.values) : [slot.parameters];
  };

  it('have a list of a map depend only on a key of that map that takes a text', () => {
    const lists = commandsWithSpec.flatMap(({ name = '', spec = [] }) =>
      slotsOf(spec)
        .flatMap(keySetsOf)
        .flatMap((keys) =>
          Object.entries(keys).flatMap(([key, parameter]) =>
            parameter.type === 'list' && 'key' in parameter.values
              ? [{ name, key, keys, by: parameter.values }]
              : []
          )
        )
    );
    const misplaced = lists
      .filter(
        ({ keys, by }) =>
          keys[by.key]?.type !== 'string' ||
          // And what holds while that key is not written is one of what it can match.
          !(by.whenNotWritten in by.matching)
      )
      .map(({ name, key }) => `${name}: ${key}`);

    expect(misplaced).toEqual([]);
    // The check has something to check.
    expect(lists.length).toBeGreaterThan(0);
  });

  it('have the keys of a map depend only on a slot of the spec, by names it can have', () => {
    const byName = commandsWithSpec.flatMap(({ name = '', spec = [] }) =>
      slotsOf(spec).flatMap((slot) =>
        slot.role === 'map' && slot.parametersBy ? [{ name, spec, by: slot.parametersBy }] : []
      )
    );
    const misplaced = byName
      .filter(({ spec, by }) => {
        const names = Object.keys(by.values);
        // A constant is one of a few words: the keys are for some of them.
        const isNoWord = (value: string) =>
          by.slot.role === 'constant' && !(value in (by.slot.words ?? {}));

        return (
          !slotsOf(spec).includes(by.slot) ||
          names.some(isNoWord) ||
          // What is written is looked up in small letters.
          names.some((value) => value !== value.toLowerCase()) ||
          // What holds while nothing is written is one of the names.
          (by.whenNotWritten !== undefined && !names.includes(by.whenNotWritten))
        );
      })
      .map(({ name }) => name);

    expect(misplaced).toEqual([]);
    // The check has something to check.
    expect(byName.length).toBeGreaterThan(0);
  });

  it('have the values of a constant depend on a name in small letters, as it is looked up', () => {
    const byName = commandsWithSpec.flatMap(({ name = '', spec = [] }) =>
      slotsOf(spec).flatMap((slot) =>
        slot.role === 'constant' && slot.valuesBy ? [{ name, by: slot.valuesBy }] : []
      )
    );
    const misplaced = byName
      .filter(({ by }) => Object.keys(by.values).some((value) => value !== value.toLowerCase()))
      .map(({ name }) => name);

    expect(misplaced).toEqual([]);
    // The check has something to check.
    expect(byName.length).toBeGreaterThan(0);
  });

  it('have a query in brackets stand only for a kind the editor proposes something after', () => {
    const misplaced = commandsWithSpec.flatMap(({ name = '', spec = [] }) =>
      slotsOf(spec)
        .filter(
          (slot) =>
            slot.role === 'subquery' &&
            slot.standsFor !== undefined &&
            !entityOf(slot.standsFor).thenOffers
        )
        .map(() => name)
    );

    expect(misplaced).toEqual([]);
  });

  it('have a word open a clause only where a symbol and a text to fill in follow it', () => {
    const misplaced = commandsWithSpec.flatMap(({ name = '', spec = [] }) =>
      sequencesOf(spec).flatMap((nodes) =>
        nodes.flatMap((node, position) => {
          const [symbol, value] = [nodes[position + 1], nodes[position + 2]];
          const hasItsShape =
            symbol?.kind === 'symbol' &&
            value?.kind === 'slot' &&
            value.role === 'constant' &&
            value.valueToFill?.quoted === true;

          return node.kind === 'word' && node.opensClause && !hasItsShape ? [name] : [];
        })
      )
    );

    expect(misplaced).toEqual([]);
  });

  it('have a constant that is one of a few words take no other value', () => {
    const confused = commandsWithSpec.flatMap(({ name = '', spec = [] }) =>
      slotsOf(spec)
        .filter(
          (slot) =>
            slot.role === 'constant' &&
            slot.words !== undefined &&
            [
              slot.suggestedValues,
              slot.valuesBy,
              slot.placeholders,
              slot.valueToFill,
              slot.pointInTime,
              slot.withUnit,
            ].some((other) => other !== undefined)
        )
        .map(() => name)
    );

    expect(confused).toEqual([]);
  });

  it('have a constant say what kind of value it is in one way', () => {
    const confused = commandsWithSpec.flatMap(({ name = '', spec = [] }) =>
      slotsOf(spec)
        .filter(
          (slot) =>
            slot.role === 'constant' &&
            // One thing to fill in: a value to type over, or what stands for one.
            ([slot.valueToFill, slot.placeholders].filter((toFill) => toFill !== undefined).length >
              1 ||
              // A point in time is no number with a unit, nor a value to type over.
              (slot.pointInTime === true &&
                (slot.withUnit === true || slot.valueToFill !== undefined)))
        )
        .map(() => name)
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

  it('have a number of times at most only for parts that come with nothing between them', () => {
    // The parts of a list with commas are not counted as they are read: a limit there holds nothing.
    const uncounted = commandsWithSpec.flatMap(({ name = '', spec = [] }) =>
      sequencesOf(spec)
        .flat()
        .filter((node) => node.kind === 'repeat' && node.atMost !== undefined && !node.unseparated)
        .map(() => name)
    );

    expect(uncounted).toEqual([]);
  });

  it('have a slot that can be a list written as one, where it is all that is repeated', () => {
    // What holds for a list, as each column being listed once, is said with the list.
    const LISTABLE = ['column', 'constant'];
    const repeated = commandsWithSpec.flatMap(({ name = '', spec = [] }) =>
      sequencesOf(spec)
        .flat()
        .filter(
          (node) =>
            node.kind === 'repeat' &&
            !node.unseparated &&
            node.nodes.length === 1 &&
            node.nodes[0].kind === 'slot' &&
            LISTABLE.includes(node.nodes[0].role)
        )
        .map(() => name)
    );

    expect(repeated).toEqual([]);
  });

  it('have parts that are not written together only among the parts of the same order', () => {
    const misplaced = commandsWithSpec.flatMap(({ name = '', spec = [] }) =>
      sequencesOf(spec)
        .flat()
        .filter(
          (node) =>
            node.kind === 'anyOrder' &&
            (node.apart ?? []).flat().some((clause) => !node.clauses.includes(clause))
        )
        .map(() => name)
    );

    expect(misplaced).toEqual([]);
  });

  it('have parts in any order that are each there once, and kept apart from another part', () => {
    const confused = commandsWithSpec.flatMap(({ name = '', spec = [] }) =>
      sequencesOf(spec)
        .flat()
        .filter(
          (node) =>
            node.kind === 'anyOrder' &&
            // Each is found by the word it starts with: two that start the same are one.
            (new Set(node.clauses.map(({ nodes: [first] }) => first.text.toUpperCase())).size !==
              node.clauses.length ||
              (node.apart ?? []).some(([one, other]) => one === other))
        )
        .map(() => name)
    );

    expect(confused).toEqual([]);
  });

  it('have a query in another language as the last part of a command, once', () => {
    const embeddedIn = (nodes: readonly SpecNode[]) =>
      slotsOf(nodes).filter(({ role }) => role === 'embedded');
    // It goes on to the end of the command: nothing is read after it, wherever it is written,
    // nor is it repeated, nor one of parts that come in any order.
    const isMisplacedIn = (nodes: readonly SpecNode[], isLast: boolean): boolean =>
      nodes.some((node, position) => {
        const isLastHere = isLast && position === nodes.length - 1;

        switch (node.kind) {
          case 'slot':
            return node.role === 'embedded' && !isLastHere;
          case 'optional':
            return isMisplacedIn(node.nodes, isLastHere);
          case 'choice':
            return node.forms.some((form) => isMisplacedIn(form, isLastHere));
          case 'repeat':
            return isMisplacedIn(node.nodes, false);
          case 'anyOrder':
            return node.clauses.some((clause) => isMisplacedIn(clause.nodes, false));
          case 'keyword':
          case 'word':
          case 'symbol':
            return false;
        }
      });
    const misplacedIn = (spec: CommandSpec) => isMisplacedIn(spec, true);
    const misplaced = commandsWithSpec.flatMap(({ name = '', spec = [] }) =>
      misplacedIn(spec) ? [name] : []
    );
    const query = buildSlot('embedded', { language: 'promql' });
    const on = buildKeyword('ON');

    expect(misplaced).toEqual([]);
    expect(commandsWithSpec.some(({ spec = [] }) => embeddedIn(spec).length > 0)).toBe(true);
    // The check itself: one inside a part that may be left out, with something after it.
    expect(misplacedIn([buildOptional(on, query, buildKeyword('BY'))])).toBe(true);
    expect(misplacedIn([buildAnyOrder(buildOptional(on, query))])).toBe(true);
    expect(misplacedIn([buildOptional(on, query)])).toBe(false);
  });

  it('have an entity change the command only to a command there is, and one that reads it', () => {
    const names = esqlCommandRegistry.getAllCommandNames();
    const wrong = commandsWithSpec.flatMap(({ name = '', spec = [] }) =>
      slotsOf(spec)
        .flatMap((slot) =>
          slot.role === 'entity' && slot.readByCommand !== undefined ? [slot.readByCommand] : []
        )
        .filter((other) => !names.includes(other.toLowerCase()) || other.toLowerCase() === name)
        .map((other) => `${name}: ${other}`)
    );

    expect(wrong).toEqual([]);
    // The check has something to check.
    expect(
      commandsWithSpec.some(({ spec = [] }) =>
        slotsOf(spec).some((slot) => slot.role === 'entity' && slot.readByCommand !== undefined)
      )
    ).toBe(true);
  });

  it('have a list that can be written as one text only where the entity is listed', () => {
    const misplaced = commandsWithSpec.flatMap(({ name = '', spec = [] }) =>
      slotsOf(spec)
        .filter(
          (slot) =>
            slot.role === 'entity' &&
            slot.inOneText === true &&
            !repeatedSlotsOf(spec).includes(slot)
        )
        .map(() => name)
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
