/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import { i18n } from '@kbn/i18n';
import {
  anyOrder,
  named,
  notTogether,
  optional,
  repeat,
  slot,
  symbol,
  word,
  type CommandSpec,
} from '../../spec/types';
import { PROMQL_PARAMS } from './utils';

const about = (name: string): string =>
  i18n.translate(`esqlLanguage.esql.autocomplete.promql.${name}ParamDoc`, {
    defaultMessage: PROMQL_PARAMS.find((param) => param.name === name)?.description ?? '',
  });

const duration = (value: string) =>
  slot('constant', {
    withUnit: true,
    valueToFill: {
      value,
      quoted: true,
      label: 'Insert duration',
      detail: 'Use units like s, m, h, d',
    },
  });

const pointInTime = slot('constant', { pointInTime: true });

const parameter = (name: Lowercase<string>, value: Parameters<typeof optional>[1]) =>
  optional(word(name, { detail: about(name) }), symbol('='), value);

const index = parameter(
  'index',
  repeat(slot('entity', { entity: 'timeSeriesSource', inOneText: true }))
);
const time = parameter('time', pointInTime);
const step = parameter('step', duration('5m'));
const start = parameter('start', pointInTime);
const end = parameter('end', pointInTime);
const buckets = parameter(
  'buckets',
  slot('constant', {
    valueToFill: {
      value: '100',
      label: 'Insert number of buckets',
      detail: 'Positive integer (default: 100)',
    },
  })
);
const scrapeInterval = parameter('scrape_interval', duration('1m'));

// One point in time, or a range of time with how it is cut: by a step or in buckets.
const parameters = notTogether(
  anyOrder(index, time, step, start, end, buckets, scrapeInterval),
  [step, buckets],
  [time, step],
  [time, buckets],
  [time, start],
  [time, end]
);

/** `PROMQL [parameter = value …] [name =] (query)` */
export const promqlSpec: CommandSpec = [
  parameters,
  named(slot('embedded', { language: 'promql' })),
];
