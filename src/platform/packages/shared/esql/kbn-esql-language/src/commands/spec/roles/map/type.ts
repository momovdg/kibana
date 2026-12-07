/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import type { ConstantSlot } from '../constant/type';
import type { EntityKind, EntitySlot, PurposedKind } from '../entity/type';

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
