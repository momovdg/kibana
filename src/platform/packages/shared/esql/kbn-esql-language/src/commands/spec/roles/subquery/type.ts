/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import type { EntityKind } from '../entity/type';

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
