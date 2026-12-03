/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { matchesWildcardPattern } from '../../../definitions/utils/regex';
import { METADATA_FIELDS, CPS_METADATA_FIELDS } from './fields';

export { METADATA_FIELDS, CPS_METADATA_FIELDS } from './fields';

const PROJECT_TAG_PREFIX = '_project.';

export const getAvailableMetadataFields = (isServerless?: boolean): string[] =>
  isServerless ? [...METADATA_FIELDS, ...CPS_METADATA_FIELDS] : METADATA_FIELDS;

export const isValidMetadataField = (name: string, isServerless?: boolean): boolean => {
  const availableFields = getAvailableMetadataFields(isServerless);
  if (availableFields.includes(name)) {
    return true;
  }
  if (isServerless && name.startsWith(PROJECT_TAG_PREFIX)) {
    return true;
  }
  return name.includes('*') && availableFields.some((field) => matchesWildcardPattern(name, field));
};
