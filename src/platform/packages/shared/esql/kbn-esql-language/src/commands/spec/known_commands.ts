/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { esqlCommandRegistry } from '../registry';
import type { ICommand, ICommandMethods } from '../registry/registry';

/*
 * The commands there are, as the code that reads specs asks about them. The registry holds
 * the specs, and the specs are read by that code: the two refer to each other. Each of these
 * asks when it is called and never as the file is loaded, so that neither has to be loaded
 * before the other. This is the one file of the code that reads specs that brings in the
 * registry.
 */

/** A command by its name, with what is known of it apart from its syntax. */
export const commandNamed = (name: string): ICommand | undefined =>
  esqlCommandRegistry.getCommandByName(name);

/** What a command does by its name: its autocomplete, to hand it what it reads. */
export const methodsOf = (name: string): ICommandMethods | undefined =>
  esqlCommandRegistry.getCommandMethods(name);

/** The names of the commands that work on the rows of a query. */
export const processingCommandNames = (): string[] =>
  esqlCommandRegistry.getProcessingCommandNames();

/** The command that reads time series, as it is written. */
export const timeSeriesCommandName = (): string | undefined =>
  esqlCommandRegistry.getTimeseriesCommandNames()[0]?.toUpperCase();
