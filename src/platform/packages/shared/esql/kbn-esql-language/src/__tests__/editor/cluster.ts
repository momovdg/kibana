/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */

import type {
  ESQLControlVariable,
  EsqlDataset,
  EsqlFieldType,
  EsqlView,
  RecommendedField,
  RecommendedQuery,
} from '@kbn/esql-types';
import type { LicenseType } from '@kbn/licensing-types';
import type { PricingProduct } from '@kbn/core-pricing-common/src/types';

/** The fields of an index, each with its type. */
export type Mapping = Record<string, EsqlFieldType>;

export interface Index {
  mapping: Mapping;
  /** What kind of index it is: one that holds time series, or one a query can be joined with. */
  mode?: 'time_series' | 'lookup';
  aliases?: string[];
  hidden?: true;
}

export interface Policy {
  /** The indices the policy is defined on, the field it matches, and the fields it adds. */
  indices: string[];
  match: string;
  adds: string[];
}

/**
 * All that is outside the editor: what Elasticsearch holds and what Kibana knows of the user.
 * It is the only thing a scenario fakes. What the editor is asked is answered from it, as the
 * services would answer: the columns of a query are those of the indices it reads.
 */
export interface Cluster {
  indices: Record<string, Index>;
  policies: Record<string, Policy>;
  /** The inference endpoints, by the task each is for. */
  inferenceEndpoints: Record<string, string[]>;
  license: LicenseType;
  product?: PricingProduct;
  isServerless?: true;
  /** The controls of the dashboard the editor is in; none where it is in no dashboard. */
  controls?: ESQLControlVariable[];
  /** The queries Kibana recommends for a source. */
  recommendedQueries?: Record<string, RecommendedQuery[]>;
  /** The integrations, each a source that stands for the data streams it holds. */
  integrations?: Record<string, { title?: string; dataStreams: string[] }>;
  /** The views a query can read from, each with the query it stands for. */
  views?: EsqlView[];
  /** The datasets a query can read from. */
  datasets?: EsqlDataset[];
  /** Whether the editor opens a browser of data sources and fields: it does not where this is not set. */
  resourceBrowser?: true;
  /** Whether the user can make a lookup index of a name: none can where this is not set. */
  canCreateLookupIndex?: true;
  /** The fields Kibana recommends, each for the indices it names a pattern of. */
  recommendedFields?: RecommendedField[];
  /** How many bars the user wants a histogram to have. */
  histogramBars?: number;
}

export const cluster: Cluster = {
  indices: {
    logs: {
      mapping: {
        '@timestamp': 'date',
        message: 'text',
        'host.name': 'keyword',
        'client.ip': 'ip',
        status: 'integer',
        bytes: 'long',
        duration: 'double',
        success: 'boolean',
      },
      aliases: ['all_logs'],
    },
    'logs-archive': {
      mapping: { '@timestamp': 'date', message: 'text', archived_by: 'keyword' },
    },
    articles: {
      mapping: {
        title: 'text',
        body: 'text',
        author: 'keyword',
        url: 'keyword',
        agent: 'keyword',
        published: 'date',
        embedding: 'dense_vector',
      },
    },
    '.internal': { mapping: { secret: 'keyword' }, hidden: true },
    metrics: {
      mode: 'time_series',
      mapping: {
        '@timestamp': 'date',
        'host.name': 'keyword',
        cpu: 'double',
        requests: 'counter_long',
      },
    },
    hosts: {
      mode: 'lookup',
      mapping: { 'host.name': 'keyword', os: 'keyword', region: 'keyword', cores: 'integer' },
    },
    hosts_source: {
      mapping: { 'host.name': 'keyword', os: 'keyword', region: 'keyword' },
    },
  },
  policies: {
    hosts_policy: { indices: ['hosts_source'], match: 'host.name', adds: ['os', 'region'] },
  },
  inferenceEndpoints: {
    completion: ['my_completion'],
    rerank: ['my_rerank'],
    text_embedding: ['my_embedding'],
  },
  license: 'enterprise',
};

/** The names of the fields of an index of the cluster, in the order the editor lists them. */
export const fieldsOf = (index: keyof typeof cluster.indices): string[] =>
  Object.keys(cluster.indices[index].mapping).sort((a, b) => a.localeCompare(b));
