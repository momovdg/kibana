/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type {
  EntityKind,
  EntitySlot,
  ListableSlot,
  ReadSlot,
  SlotNode,
  SlotOf,
  SlotRole,
} from './roles/types';

export type {
  EntityKind,
  EntitySlot,
  ColumnSlot,
  ConstantSlot,
  ExpressionSlot,
  MapSlot,
  NewNameSlot,
  SlotNode,
  SlotRole,
} from './roles/types';

/*
 * The syntax of a command as data: what comes after its name, in order, and what each part
 * means. A command adds one spec; the code that reads specs knows no command.
 */

/** The keywords a spec can have: one that is not listed is a compile error. */
export type Keyword =
  | 'AS'
  | 'ASC'
  | 'BY'
  | 'DESC'
  | 'GROUP BY'
  | 'INFO'
  | 'KEY BY'
  | 'METADATA'
  | 'LIMIT'
  | 'NULLS FIRST'
  | 'NULLS LAST'
  | 'ON'
  | 'SCORE BY'
  | 'WHERE'
  | 'WITH';

/** A word of the language, written as it is. */
export interface KeywordNode {
  kind: 'keyword';
  text: Keyword;
  /** What the editor says about it, where its name alone does not. */
  detail?: string;
}

/**
 * A word that acts as a keyword where it is written, and is no keyword of the grammar: it
 * reads it as a name.
 */
export interface WordNode {
  kind: 'word';
  /** As the editor writes it: all in capitals, or all in small letters. */
  text: Uppercase<string> | Lowercase<string>;
  /**
   * The word opens a clause that the editor writes in one go: its symbol, the text to fill in
   * that follows, and the keyword after that text where there is one. The clause comes before
   * what the command takes, and is listed so.
   */
  opensClause?: true;
  /** What the editor says about it. */
  detail?: string;
}

/** The symbols a spec can have. */
export type SymbolText = '=' | ',' | ';';

/**
 * A symbol between two things, as the `=` after a new name, or the comma between two parts
 * that are not a list, or the `;` that ends a statement before the query: each is written
 * once, in its place.
 */
export interface SymbolNode {
  kind: 'symbol';
  text: SymbolText;
}

/** What may be left out. It starts with a keyword, and is there when that keyword is written. */
export interface OptionalNode {
  kind: 'optional';
  nodes: readonly [KeywordNode | WordNode, ...SpecNode[]];
}

/** The parts of one form of a choice: at least one. */
export type Form = readonly [SpecNode, ...SpecNode[]];

/** One of several forms: whichever the text follows. */
export interface ChoiceNode {
  kind: 'choice';
  forms: readonly [Form, ...Form[]];
}

/** One or more of the same parts: separated by commas, unless it says otherwise. */
export interface RepeatNode {
  kind: 'repeat';
  nodes: readonly [SpecNode, ...SpecNode[]];
  /** Nothing is written between one and the next: they come one after the other. */
  unseparated?: true;
  /** How many of them the language takes at most; any number where it says none. */
  atMost?: number;
}

/** Parts that may each be left out, and come in any order: each is written once at most. */
export interface AnyOrderNode {
  kind: 'anyOrder';
  clauses: readonly [OptionalNode, ...OptionalNode[]];
  /** Pairs of them that are not written together: once one is, the other is not offered. */
  apart?: ReadonlyArray<readonly [OptionalNode, OptionalNode]>;
}

export type SpecNode =
  | SlotNode
  | KeywordNode
  | WordNode
  | SymbolNode
  | OptionalNode
  | ChoiceNode
  | RepeatNode
  | AnyOrderNode;

/** The syntax of a command after its name. */
export type CommandSpec = readonly SpecNode[];

// The options of each form of a slot, where a role has more than one: a form keeps what it
// asks for.
type OptionsOfEach<Slot> = Slot extends unknown ? Omit<Slot, 'kind' | 'role' | 'list'> : never;

type OptionsOf<Role extends SlotRole> = OptionsOfEach<SlotOf<Role>>;

// A role that has no options takes none: anything passed for it is a mistake. A role with an
// option that has to be given takes its options always.
export type OptionsArgument<Role extends SlotRole> = keyof OptionsOf<Role> extends never
  ? []
  : {} extends OptionsOf<Role>
    ? [options?: OptionsOf<Role>]
    : [options: OptionsOf<Role>];

// A slot is built as what its options say: one that is not said to read another part reads
// none, so it can be read; and an entity is of the kind it is given, so what points at it
// knows what it can give.
type SlotBuilt<Role extends SlotRole, Options> = Role extends 'expression'
  ? Options extends { reads: object }
    ? SlotOf<Role>
    : ReadSlot
  : Role extends 'entity'
    ? Options extends { entity: infer Kind extends EntityKind }
      ? EntitySlot<Kind>
      : never
    : SlotOf<Role>;

// An option that the role does not have is a mistake, as a typo in the name of one. The
// options are inferred as given, so one that is not known is refused here: what is built with
// it is no slot, and has no place in a spec.
type UnknownOptions<Role extends SlotRole, Given> = Given extends object
  ? Exclude<keyof Given, keyof OptionsOf<Role>>
  : never;

type Checked<Role extends SlotRole, Given, Built> =
  UnknownOptions<Role, Given> extends never
    ? Built
    : { unknownOptions: UnknownOptions<Role, Given> };

/** A slot, by what it takes: the options are the ones of that role. */
export const slot = <Role extends SlotRole, const Args extends OptionsArgument<Role>>(
  role: Role,
  ...[options]: Args
): Checked<Role, Args[0], SlotBuilt<Role, Args[0]>> =>
  // The role and its own options make the slot of that role.
  ({ kind: 'slot', role, ...options }) as Checked<Role, Args[0], SlotBuilt<Role, Args[0]>>;

/** One or more of a slot, separated by commas, with what holds for the list. */
export const listOf = <Slot extends ListableSlot>(
  node: Slot,
  options: NonNullable<Slot['list']> = {}
): Slot => ({ ...node, list: options });

export const keyword = <Text extends Keyword>(
  text: Text,
  options: Pick<KeywordNode, 'detail'> = {}
): KeywordNode & { text: Text } => ({ kind: 'keyword', text, ...options });

export const word = (
  text: WordNode['text'],
  options: Pick<WordNode, 'detail' | 'opensClause'> = {}
): WordNode => ({
  kind: 'word',
  text,
  ...options,
});

export const symbol = (text: SymbolText): SymbolNode => ({ kind: 'symbol', text });

/** A part that may be left out: a keyword, and what comes with it. */
export const optional = (...nodes: OptionalNode['nodes']): OptionalNode => ({
  kind: 'optional',
  nodes,
});

/** Parts that may each be left out, in any order: each is built with `optional`. */
export const anyOrder = (...clauses: AnyOrderNode['clauses']): AnyOrderNode => ({
  kind: 'anyOrder',
  clauses,
});

/** One of several forms, each written as a list of its parts. */
export const choice = (...forms: ChoiceNode['forms']): ChoiceNode => ({ kind: 'choice', forms });

/** One or more of the same parts, separated by commas. */
export const repeat = (...nodes: RepeatNode['nodes']): RepeatNode => ({ kind: 'repeat', nodes });

/**
 * One or more of the same parts, one after the other with nothing between them. Each starts
 * with something that is written: what may be left out would start none.
 */
export const several = (
  first: SlotNode | KeywordNode | WordNode,
  ...others: SpecNode[]
): RepeatNode => ({
  kind: 'repeat',
  nodes: [first, ...others],
  unseparated: true,
});

/** The same parts again and again, up to a number of times. */
export const atMost = (count: number, node: RepeatNode): RepeatNode => ({ ...node, atMost: count });

/** Parts in any order, of which some pairs are not written together. */
export const notTogether = (
  node: AnyOrderNode,
  ...apart: NonNullable<AnyOrderNode['apart']>
): AnyOrderNode => ({ ...node, apart: [...(node.apart ?? []), ...apart] });

/** A part that can be given a name, as `name = expression`: with the name, or without it. */
export const named = (
  node: SlotOf<'expression' | 'column' | 'constant' | 'embedded'>
): ChoiceNode => choice([slot('newName'), symbol('='), node], [node]);

/** At most one of several keywords: any of them may be written, or none. */
export const optionalOneOf = (first: KeywordNode, ...others: KeywordNode[]): ChoiceNode =>
  choice([optional(first)], ...others.map((node): Form => [optional(node)]));
