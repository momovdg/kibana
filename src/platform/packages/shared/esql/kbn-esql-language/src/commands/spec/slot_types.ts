/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type { ESQLVariableType } from '@kbn/esql-types';
import type { SupportedDataType } from '../definitions/types';
import type { PreferredExpressionType } from '../definitions/utils/autocomplete/expressions/types';
import type { ConstantPlaceholderType } from '../registry/complete_items';
import type { Location } from '../registry/types';

/*
 * The slots of a spec: the places in a command where the user writes something, by what each
 * takes.
 */

/**
 * The kinds of entity a spec can have, each with what it can be asked for once one is
 * written: its `fields` by name, what a column of the query is in a `match` with it, or its
 * `columns` to read next to those of the query.
 */
export interface EntityCapabilities {
  policy: 'fields' | 'match';
  lookupIndex: 'columns';
  /** An endpoint that runs a model: it is only named. */
  inferenceEndpoint: never;
  /** A setting of the query: it is only named. */
  setting: never;
  /** What a query reads from: an index, a view, a dataset, a named query. It is only named. */
  source: never;
  /** An index that holds time series. It is only named. */
  timeSeriesSource: never;
  /** A field that says something of a document, as `_id`. It is only named. */
  metadataField: never;
}

/** A kind that is not listed is a compile error. */
export type EntityKind = keyof EntityCapabilities;

/**
 * The kinds the editor knows by what their entities are for, as the endpoints that run a
 * model for a task: where one is named, what it is for is said with it.
 */
export type PurposedKind = 'inferenceEndpoint';

/** A kind of entity, with what its entities are for where the editor knows them by that. */
export interface KindAsked {
  kind: EntityKind;
  purpose?: string;
}

/**
 * A slot that takes an entity: something that exists where the query runs and not in the
 * query, as an enrich policy.
 */
export interface EntitySlot<Kind extends EntityKind = EntityKind> {
  kind: 'slot';
  role: 'entity';
  entity: Kind;
  /**
   * A list of them can also be written as one text in quotes, with the commas in it, as
   * `"a, b"`: they are offered inside a quote that is open too.
   */
  inOneText?: true;
}

/** The slot of an entity of a kind that can give something: another kind is a compile error. */
export type EntityThatGives<Capability extends 'fields' | 'match' | 'columns'> = EntitySlot<
  { [Kind in EntityKind]: Capability extends EntityCapabilities[Kind] ? Kind : never }[EntityKind]
>;

/** A slot that takes a column: one of the query, or a field of an entity. */
export interface ColumnSlot {
  kind: 'slot';
  role: 'column';
  /** The types a column has to have. Any type where there is none. */
  types?: readonly SupportedDataType[];
  /** The column is a field of the entity written for that slot, not a column of the query. */
  of?: EntityThatGives<'fields'>;
  /**
   * The column is matched with the entity written for that slot: the editor says with what,
   * and offers none while it does not know that entity.
   */
  matchedWith?: EntityThatGives<'match'>;
  /** One or more of them, separated by commas, and what holds for the list. Set with `listOf`. */
  list?: {
    /** A column is listed once. */
    unique?: true;
    /**
     * `*` can stand for every column: next to others in the list, or `'alone'`, where it is
     * all of the list.
     */
    wildcard?: true | 'alone';
  };
}

/** A slot that takes a name the user gives to something new. */
export interface NewNameSlot {
  kind: 'slot';
  role: 'newName';
  /**
   * The name the editor proposes, where the name says what the thing is. Without it, a name
   * is proposed only before an `=`, and it is one the editor makes up.
   */
  suggestedName?: string;
}

/**
 * A value for the user to type over. It is named by itself where it has no other name, and
 * written in quotes where it is a text.
 */
export interface ValueToFill {
  value: string;
  label?: string;
  detail?: string;
  quoted?: true;
}

/** A slot that takes a literal value, as a number. */
export interface ConstantSlot {
  kind: 'slot';
  role: 'constant';
  /**
   * The value is one of a few words, each with what the editor says about it, as a method
   * that is named. The grammar reads such a word as a name; no other value is valid, and it
   * is written in either case.
   */
  words?: Readonly<Record<Lowercase<string>, string>>;
  /**
   * The values the editor proposes depend on what is written for a slot, wherever it is
   * written: for a name listed, its values; for any other, none.
   */
  valuesBy?: {
    slot: EntitySlot;
    values: Readonly<Record<Lowercase<string>, NamedValues>>;
  };
  /** Values the editor proposes, where any value of the kind is valid. */
  suggestedValues?: readonly string[];
  /** What the editor says about the proposed values. */
  detail?: string;
  /** Ready-made values the editor proposes to fill in, by kind of value. */
  placeholders?: readonly ConstantPlaceholderType[];
  /** The kind of control the editor proposes for the value, with the ones that exist. */
  control?: ESQLVariableType;
  /**
   * A value the editor proposes to type over: any value of the kind is valid, and the one
   * proposed shows the kind, as a duration, or says what the value stands for, as
   * `"Your search query"`.
   */
  valueToFill?: ValueToFill;
  /** The value is a point in time: the editor proposes the ways it has to give one. */
  pointInTime?: true;
  /** The value is a number with a unit, as the `5m` of a duration: written so, it is whole. */
  withUnit?: true;
  /** One or more of them, separated by commas, and what holds for the list. Set with `listOf`. */
  list?: {
    /** The values the editor proposes after the first one, where they differ. */
    suggestedNextValues?: readonly string[];
  };
}

/** Values a constant can have, each with what the editor says about it. */
export interface NamedValues {
  /** They are texts: each is written in quotes. */
  quoted?: true;
  values: Readonly<Record<string, string>>;
}

export interface IgnoredFunctions {
  names: string[];
  allowedInsideFunctions?: Record<string, string[]>;
}

/**
 * A slot that takes an expression: columns, functions and operators. It ends where the spec
 * goes on: at a comma, or at a keyword or a symbol of the spec, outside its brackets.
 */
export interface ExpressionSlot {
  kind: 'slot';
  role: 'expression';
  /** Which functions an expression takes here, in the terms of the function definitions. */
  functions: Location;
  /** Where it comes more than once: a column on its own is written once. */
  unique?: true;
  /** The type the expression has to have: what follows it can come only once it has it. */
  type?: PreferredExpressionType;
  /**
   * The types the expression is most likely to have: the editor puts forward what gives one
   * of them, and holds nothing back for it. `'any'` says it can be of every type, a condition
   * among them: a comparison can go on from any value then, as from a text.
   */
  prefers?: readonly PreferredExpressionType[];
  /**
   * A value of the expression can be a control of the editor: where one is expected, the
   * editor is asked whether it can make one, and proposes it next to the ones that exist.
   * A kind of control says which one it proposes where the expression starts.
   */
  control?: true | ESQLVariableType;
  /**
   * A value that the editor proposes to type over where the expression starts, by what it
   * stands for, as `"Your prompt to the LLM."`.
   */
  valueToFill?: ValueToFill;
  /**
   * A vector that the editor proposes to fill in where the expression starts, by what it
   * stands for, as `query vector`: the value is most often written out.
   */
  vectorToFill?: string;
  /**
   * The expression is one value: a column, a literal or the call of a function. No operator
   * comes after it.
   */
  single?: true;
  /** Whether a query in brackets can stand where the expression takes a list of values. */
  subqueries?: true;
  /** Functions that are not offered, and for each the functions it is still offered inside. */
  ignoredFunctions?: IgnoredFunctions;
  /**
   * The expression computes a value. A column on its own computes nothing, so the editor does
   * not take it for a whole expression, unless it is given a name: an operator is what the
   * user is most likely to write next.
   */
  computed?: true;
  /**
   * The expression aggregates. At its top it is a call to a function, so no column is offered
   * there, and the editor proposes a control for the function. No function is called twice in
   * it, and no aggregation inside another, unless the parameter of a function asks for one.
   */
  aggregates?: {
    /** The functions it takes inside an aggregation, where the source is a time series. */
    overTimeSeries?: Location;
  };
  /**
   * A part of the command whose names the expression reads too, wherever it is written: the
   * language works that part out first. A name is the one given to it, as `name = expression`,
   * or its own text. The part reads no other in turn: an order of parts has no circle.
   */
  reads?: ReadSlot;
  /**
   * The expression joins the query with the entity written for that slot: it reads the
   * columns of that entity next to those of the query. A column both have is marked as
   * shared, and on its own it is a whole condition.
   */
  joinedWith?: EntityThatGives<'columns'>;
  /** The editor proposes a ready-made date histogram where the expression starts. */
  dateHistogram?: true;
  /**
   * Where the expression reads no column. `false`: nowhere, as nothing comes before the
   * command. `'insideCalls'`: not on its own, as the value is written out or computed, and a
   * column is read only as what a function is called with.
   */
  columns?: false | 'insideCalls';
}

/**
 * The values a list can hold where they depend on what is written for another key of the map,
 * wherever that key is written.
 */
export interface ValuesByKey {
  /** The key they depend on. */
  key: string;
  /** The values, by the pattern the value of that key matches: `*` stands for any text. */
  matching: Readonly<Record<string, readonly string[]>>;
  /** The pattern that holds while that key is not written. */
  whenNotWritten: string;
}

/** A value the editor proposes under a name of its own, as `0.99` under "High precision". */
export interface NamedValue {
  label: string;
  detail: string;
}

interface MapKey {
  /** What the editor says about the key. */
  description?: string;
}

/** A key a map can have, with what its value is. */
export type MapParameter = MapKey &
  (
    | ({
        type: 'string';
        /** Values the editor proposes, where any text is valid. */
        suggestedValues?: readonly string[];
      } & (
        | {
            /** The values are the entities of a kind: the editor proposes the ones there are. */
            valuesOf?: Exclude<EntityKind, PurposedKind>;
            valuesFor?: undefined;
          }
        | {
            valuesOf: PurposedKind;
            /** What those entities are for, in the words the editor is asked with. */
            valuesFor: string;
          }
      ))
    | {
        type: 'number';
        /**
         * Values the editor proposes, where any number is valid: as they are, or each with
         * the name the editor lists it under and what it says about it.
         */
        suggestedValues?: readonly string[] | Readonly<Record<string, NamedValue>>;
      }
    | { type: 'boolean' | 'map' }
    | {
        /** Texts between square brackets, each written once. */
        type: 'list';
        /** The texts it can hold: the same ones always, or by what another key says. */
        values: readonly string[] | ValuesByKey;
      }
  );

export type MapParameters = Readonly<Record<string, MapParameter>>;

/**
 * A slot that takes a map: keys with their values between braces, as `{ "key": "value" }`.
 * Each key is written once, in any order.
 */
export type MapSlot = {
  kind: 'slot';
  role: 'map';
} & (
  | {
      /** The keys the map can have. */
      parameters: MapParameters;
      parametersBy?: undefined;
    }
  | {
      parameters?: undefined;
      /**
       * The keys depend on what is written for a slot, wherever it is written: for a name
       * listed, its keys; for any other, none the editor knows. While nothing is written for
       * that slot, the keys of the name that holds then, where one does.
       */
      parametersBy: {
        slot: ConstantSlot | EntitySlot;
        values: Readonly<Record<Lowercase<string>, MapParameters>>;
        whenNotWritten?: Lowercase<string>;
      };
    }
);

/**
 * A slot that takes a query between brackets. What is written inside it is a query of its
 * own: either one that starts from a source, or one that goes on from the query it is in.
 */
export type SubquerySlot = {
  kind: 'slot';
  role: 'subquery';
} & (
  | {
      /**
       * The query stands where an entity of a kind does, as a source: what the editor
       * proposes to go on with after one of that kind, it proposes after the query too.
       */
      standsFor?: EntityKind;
      continues?: undefined;
    }
  | {
      standsFor?: undefined;
      /**
       * The query goes on from the one it is in: it reads from no source of its own, and is
       * made of the commands that work on rows. What is written inside it is offered here:
       * where a command starts, those commands; anywhere else, what the command the cursor
       * is in offers.
       */
      continues: {
        /** How the editor names the brackets that open one. */
        opening: { label: string; detail: string };
        /** The command that takes the query is not written inside it. */
        notInItself?: true;
      };
    }
);

/** The languages a query can be written in inside a command, besides the command's own. */
export type QueryLanguage = 'promql';

/**
 * A slot that takes a query in another language, in brackets or not: it goes on to the end
 * of the command, and the code of that language reads it and offers what it takes.
 */
export interface EmbeddedSlot {
  kind: 'slot';
  role: 'embedded';
  language: QueryLanguage;
}

/**
 * A place in a command where the user writes something. What a slot takes is its role, and
 * each role has its own options: what the language says about it, and the closed list of what
 * the editor adds there. A new option is a change here, not a condition in the code that
 * reads specs.
 */
export type SlotNode =
  | ColumnSlot
  | SubquerySlot
  | NewNameSlot
  | ConstantSlot
  | ExpressionSlot
  | EntitySlot
  | MapSlot
  | EmbeddedSlot;

export type SlotRole = SlotNode['role'];

export type SlotOf<Role extends SlotRole> = Extract<SlotNode, { role: Role }>;

/** A slot that there can be one or more of, separated by commas. */
export type ListableSlot = Extract<SlotNode, { list?: object }>;

/** An expression slot that another reads: it reads none itself. */
export type ReadSlot = ExpressionSlot & { reads?: undefined };
