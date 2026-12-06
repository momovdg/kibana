/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { uniqBy } from 'lodash';
import type { ESQLAstJoinCommand, ESQLCommand } from '@elastic/esql/types';
import { getLookupJoinSource } from '../../definitions/utils/sources';
import type { ESQLColumnData } from '../types';
import type { IAdditionalFields } from '../registry';

export const columnsAfter = async (
  command: ESQLCommand,
  previousColumns: ESQLColumnData[],
  query: string,
  additionalFields: IAdditionalFields
) => {
  // The index rows are looked up in: its columns come before those of the query.
  const index = getLookupJoinSource(command as ESQLAstJoinCommand);
  const joinFields = index ? await additionalFields.lookupIndexColumns(index) : [];

  return uniqBy([...(joinFields ?? []), ...previousColumns], 'name');
};
