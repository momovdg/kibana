/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import type { ESQLCallbacks } from '@kbn/esql-types';
import type { ISuggestionItem } from '../../commands/registry/types';
import { environmentOf, type Environment } from './environment';
import { finish } from './finish';
import { offerCommandStart } from './offers/command_start';
import { offerControl } from './offers/control';
import { offerInCommand } from './offers/in_command';
import { placeOf, type Place } from './place';
import { readRequest, type AutocompleteRequest } from './request';

/** What is offered at a place, by its kind: each kind has its own code. */
const offer = async (
  place: Place,
  request: AutocompleteRequest,
  environment: Environment
): Promise<ISuggestionItem[]> => {
  switch (place.kind) {
    case 'comment':
      return [];
    case 'commandStart':
      return offerCommandStart(place, request, environment);
    case 'control':
      return offerControl(place, environment);
    case 'inCommand':
      return offerInCommand(place, request, environment);
  }
};

/**
 * The suggestions at the cursor of a query. The query is read up to the cursor; where the
 * cursor is decides which code offers; what is offered is then ordered and given the text it
 * takes the place of, alike for every place.
 */
export async function suggest(
  fullText: string,
  offset: number,
  resourceRetriever?: ESQLCallbacks
): Promise<ISuggestionItem[]> {
  const request = readRequest(fullText, offset);
  const place = placeOf(request);
  const items = await offer(place, request, environmentOf(request, resourceRetriever));

  return finish(items, place, request);
}
