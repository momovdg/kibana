/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import type { ESQLVariableType } from '@kbn/esql-types';
import type { PreferredExpressionType } from '../../definitions/utils/autocomplete/expressions/types';
import type { Location } from '../../registry/types';
import type { ValueToFill } from './constant';
import type { EntityThatGives } from './entity';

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

/** An expression slot that another reads: it reads none itself. */
export type ReadSlot = ExpressionSlot & { reads?: undefined };
