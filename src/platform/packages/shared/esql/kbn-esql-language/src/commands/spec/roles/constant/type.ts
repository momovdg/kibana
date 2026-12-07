/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import type { ESQLVariableType } from '@kbn/esql-types';
import type { ConstantPlaceholderType } from '../../../registry/complete_items';
import type { EntitySlot } from '../entity/type';

/**
 * A value for the user to type over. Either one value, named by itself where it has no other
 * name and written in quotes where it is a text; or a ready-made text with places of its own
 * to fill in, one after the other, as a vector `[${1:0.1}, ${2:0.2}]::dense_vector`, which is
 * named by what it stands for.
 */
export type ValueToFill = { label?: string; detail?: string } & (
  | { value: string; quoted?: true; snippet?: undefined }
  | { snippet: string; label: string; value?: undefined; quoted?: undefined }
);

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
