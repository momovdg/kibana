/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { promql } from '../../languages/promql';
import type { LanguageDefinition } from '../language';
import type { QueryLanguage } from '../slot_types';

// Read when asked for: the languages are not all loaded when this file is.
const languages = (): Record<QueryLanguage, LanguageDefinition> => ({ promql });

/** A language a query can be written in, by its name: the one place that knows where each is. */
export const languageOf = (language: QueryLanguage): LanguageDefinition => languages()[language];
