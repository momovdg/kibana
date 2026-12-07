/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the "Elastic License
 * 2.0", the "GNU Affero General Public License v3.0 only", and the "Server Side
 * Public License v 1"; you may not use this file except in compliance with, at
 * your election, the "Elastic License 2.0", the "GNU Affero General Public
 * License v3.0 only", or the "Server Side Public License, v 1".
 */
import { i18n } from '@kbn/i18n';
import type { ISuggestionItem } from './types';
import { esqlCommandRegistry } from '.';
import { buildDocumentation } from '../definitions/utils/documentation';
import { TIME_SYSTEM_PARAMS } from '../definitions/utils/literals';
import { withAutoSuggest } from '../definitions/utils/autocomplete/helpers';
import { techPreviewLabel } from '../definitions/utils/shared';
import { SuggestionCategory } from '../../language/autocomplete/utils/sorting/types';
import {
  ESQL_STRING_TYPES,
  ESQL_COMMON_NUMERIC_TYPES,
  ESQL_NAMED_PARAMS_TYPE,
} from '../definitions/types';

function buildCharCompleteItem(
  label: string,
  detail: string,
  {
    quoted,
    openSuggestions,
    category,
  }: {
    quoted: boolean;
    openSuggestions?: boolean;
    category?: SuggestionCategory;
  } = {
    quoted: false,
  }
): ISuggestionItem {
  const suggestion: ISuggestionItem = {
    label,
    text: quoted ? `"${label}"` : label,
    kind: 'Keyword',
    detail,
    ...(category && { category }),
  };
  return openSuggestions ? withAutoSuggest(suggestion) : suggestion;
}

export const pipeCompleteItem: ISuggestionItem = withAutoSuggest({
  label: '|',
  text: '|',
  kind: 'Keyword',
  detail: i18n.translate('esqlLanguage.esql.autocomplete.pipeDoc', {
    defaultMessage: 'Pipe (|)',
  }),
  category: SuggestionCategory.PIPE,
});

export const newLineCompleteItem: ISuggestionItem = withAutoSuggest({
  label: `${i18n.translate('esqlLanguage.esql.autocomplete.newLineLabel', {
    defaultMessage: 'New line',
  })} ⏎`,
  filterText: '',
  text: '\n',
  kind: 'Keyword',
  detail: '⇧↵',
  category: SuggestionCategory.NEW_LINE,
});

export const newLineAndPipeCompleteItems: ISuggestionItem[] = [
  newLineCompleteItem,
  pipeCompleteItem,
];

export const allStarConstant: ISuggestionItem = {
  label: i18n.translate('esqlLanguage.esql.autocomplete.allStarConstantDoc', {
    defaultMessage: 'All (*)',
  }),
  text: '*',
  kind: 'Constant',
  detail: i18n.translate('esqlLanguage.esql.autocomplete.allStarConstantDoc', {
    defaultMessage: 'All (*)',
  }),
  category: SuggestionCategory.CONSTANT_VALUE,
};

export function buildMapKeySuggestion(
  paramName: string,
  valueType: MapValueType = 'string',
  description?: string,
  options?: MapKeySuggestionOptions
): ISuggestionItem {
  const text = `"${paramName}": ${MAP_VALUE_SNIPPETS[valueType]}`;
  const isSnippet = text.includes('$0');

  return withAutoSuggest({
    label: paramName,
    text,
    asSnippet: isSnippet,
    kind: 'Constant',
    detail: description || paramName,
    ...(options?.filterText && { filterText: options.filterText }),
    ...(options?.replacementRangeStrategy && {
      replacementRangeStrategy: options.replacementRangeStrategy,
    }),
  });
}

export type ConstantPlaceholderType = 'value' | 'number' | 'config' | 'default';

export const PLACEHOLDER_CONFIG: Record<
  ConstantPlaceholderType,
  { snippet: string; matchTypes: readonly string[] }
> = {
  config: {
    snippet: '{ $0 }',
    matchTypes: [ESQL_NAMED_PARAMS_TYPE],
  },
  value: {
    snippet: '"${0:value}"',
    matchTypes: [...ESQL_STRING_TYPES, 'ip', 'version'],
  },
  number: {
    snippet: '${0:0}',
    matchTypes: [...ESQL_COMMON_NUMERIC_TYPES, 'unsigned_long'],
  },
  default: {
    snippet: '"${0:default}"',
    matchTypes: [],
  },
};

export const valuePlaceholderConstant: ISuggestionItem = buildAddValuePlaceholder('value');
export const defaultValuePlaceholderConstant: ISuggestionItem = buildAddValuePlaceholder('default');

export function buildAddValuePlaceholder(
  placeholderType: ConstantPlaceholderType,
  options?: MapKeySuggestionOptions
): ISuggestionItem {
  const text = PLACEHOLDER_CONFIG[placeholderType].snippet;

  return withAutoSuggest({
    label: i18n.translate(
      `esqlLanguage.esql.autocomplete.constantOnlyPlaceholder.${placeholderType}.label`,
      {
        defaultMessage: 'Insert {placeholderType} placeholder',
        values: { placeholderType },
      }
    ),
    text,
    asSnippet: true,
    kind: 'Value',
    detail: i18n.translate('esqlLanguage.esql.autocomplete.valuePlaceholderDetail', {
      defaultMessage: 'Insert a {placeholderType} to describe the condition',
      values: { placeholderType },
    }),
    category: SuggestionCategory.VALUE,
    filterText: text,
    ...(options?.replacementRangeStrategy && {
      replacementRangeStrategy: options.replacementRangeStrategy,
    }),
  });
}

/** Finds the placeholder type that matches the given ES|QL types, preferring the one matching `preferredType` when accepted */
export function findConstantPlaceholderType(
  types: readonly string[],
  preferredType?: string
): ConstantPlaceholderType | undefined {
  const placeholderTypes = Object.keys(PLACEHOLDER_CONFIG) as ConstantPlaceholderType[];

  if (preferredType) {
    const preferredPlaceholder = placeholderTypes.find((placeholderType) =>
      PLACEHOLDER_CONFIG[placeholderType].matchTypes.includes(preferredType)
    );

    if (
      preferredPlaceholder &&
      types.some((type) => PLACEHOLDER_CONFIG[preferredPlaceholder].matchTypes.includes(type))
    ) {
      return preferredPlaceholder;
    }
  }

  for (const placeholderType of placeholderTypes) {
    const { matchTypes } = PLACEHOLDER_CONFIG[placeholderType];

    if (types.some((type) => matchTypes.includes(type))) {
      return placeholderType;
    }
  }

  return undefined;
}

export function buildMapValueCompleteItem(value: string, label: string = ''): ISuggestionItem {
  const detail = i18n.translate('esqlLanguage.esql.autocomplete.mapValuePlaceholderDetail', {
    defaultMessage: 'Insert {label} as value for the map key',
    values: { label: label || value },
  });
  const asSnippet = value.includes('$0');

  return {
    label: label || value,
    text: value,
    kind: 'Constant',
    detail,
    asSnippet,
    category: SuggestionCategory.CONSTANT_VALUE,
  };
}

export const commaCompleteItem = buildCharCompleteItem(
  ',',
  i18n.translate('esqlLanguage.esql.autocomplete.commaDoc', {
    defaultMessage: 'Comma (,)',
  }),
  { quoted: false, category: SuggestionCategory.COMMA }
);
export const commaWithAutoSuggestCompleteItem = withAutoSuggest(commaCompleteItem);

export const promqlByCompleteItem: ISuggestionItem = withAutoSuggest({
  label: 'by',
  text: 'by ($0) ',
  asSnippet: true,
  kind: 'Reference',
  category: SuggestionCategory.LANGUAGE_KEYWORD,
  detail: i18n.translate('esqlLanguage.esql.autocomplete.promql.byDoc', {
    defaultMessage: 'Group by labels',
  }),
});

export const promqlLabelSelectorItem: ISuggestionItem = withAutoSuggest({
  label: i18n.translate('esqlLanguage.esql.autocomplete.promql.addLabelSelector', {
    defaultMessage: 'Add selector',
  }),
  text: '{$0}',
  asSnippet: true,
  kind: 'Reference',
  detail: i18n.translate('esqlLanguage.esql.autocomplete.promql.labelSelectorDoc', {
    defaultMessage: 'Filter by labels',
  }),
  category: SuggestionCategory.PROMQL_METRIC_QUALIFIER,
});

export const promqlRangeSelectorItem: ISuggestionItem = withAutoSuggest({
  label: i18n.translate('esqlLanguage.esql.autocomplete.promql.addRangeSelector', {
    defaultMessage: 'Add time range',
  }),
  text: '[${0:5m}]',
  asSnippet: true,
  kind: 'Reference',
  detail: i18n.translate('esqlLanguage.esql.autocomplete.promql.rangeSelectorDoc', {
    defaultMessage: 'Range selector (duration)',
  }),
  category: SuggestionCategory.PROMQL_METRIC_QUALIFIER,
});

/** A duration to type over in the brackets of a range, with the closing bracket where it is not written. */
export const buildPromqlDurationItem = (closesBracket: boolean): ISuggestionItem => ({
  label: i18n.translate('esqlLanguage.esql.autocomplete.promql.insertDuration', {
    defaultMessage: 'Insert duration',
  }),
  text: `\${0:5m}${closesBracket ? ']' : ''}`,
  asSnippet: true,
  kind: 'Value',
  detail: i18n.translate('esqlLanguage.esql.autocomplete.promql.insertDurationDoc', {
    defaultMessage: 'Use units like s, m, h, d',
  }),
  category: SuggestionCategory.VALUE,
});

export const promqlOpenParensCompleteItem: ISuggestionItem = withAutoSuggest({
  label: '()',
  text: '($0) ',
  asSnippet: true,
  kind: 'Snippet',
  detail: i18n.translate('esqlLanguage.esql.autocomplete.promql.addFunctionArguments', {
    defaultMessage: 'Add function arguments',
  }),
});

export const byCompleteItem: ISuggestionItem = withAutoSuggest({
  label: 'BY',
  text: 'BY',
  kind: 'Reference',
  detail: 'By',
  category: SuggestionCategory.LANGUAGE_KEYWORD,
});

export const whereCompleteItem: ISuggestionItem = withAutoSuggest({
  label: 'WHERE',
  text: 'WHERE',
  kind: 'Reference',
  detail: 'Where',
  category: SuggestionCategory.LANGUAGE_KEYWORD,
});

export const onCompleteItem: ISuggestionItem = withAutoSuggest({
  label: 'ON',
  text: 'ON',
  kind: 'Reference',
  detail: 'On',
  category: SuggestionCategory.LANGUAGE_KEYWORD,
});

export const withCompleteItem: ISuggestionItem = withAutoSuggest({
  label: 'WITH',
  text: 'WITH { $0 }',
  asSnippet: true,
  kind: 'Reference',
  detail: 'With',
  category: SuggestionCategory.LANGUAGE_KEYWORD,
});

export const defaultLimitValueSuggestions = ['10', '100', '1000'];

// ================================
// Map Expression Builders
// ================================

export type MapValueType = 'string' | 'number' | 'boolean' | 'map' | 'array';

export const MAP_VALUE_SNIPPETS: Record<MapValueType, string> = {
  string: '"$0"',
  number: '',
  boolean: '',
  map: '{ $0 }',
  array: '[ $0 ]',
};

export interface MapKeySuggestionOptions {
  filterText?: string;
  replacementRangeStrategy?: ISuggestionItem['replacementRangeStrategy'];
}

function buildSubqueryCompleteItem(sourceCommand: string, preview = false): ISuggestionItem {
  const commandName = sourceCommand.toUpperCase();
  const detailText = i18n.translate('esqlLanguage.esql.autocomplete.subquerySourceDoc', {
    defaultMessage: 'Adds a nested ES|QL query to your current query',
  });
  const declaration = `(${commandName} ...)`;
  const documentationDetail = preview ? `**[${techPreviewLabel}]** ${detailText}` : detailText;

  return withAutoSuggest({
    label: declaration,
    text: `(${commandName} $0)`,
    asSnippet: true,
    kind: 'Method',
    documentation: {
      value: buildDocumentation(documentationDetail, declaration),
    },
    category: SuggestionCategory.SUBQUERY,
  });
}

/**
 * A query in brackets, by each command one can start with. A command says of itself whether
 * it is still in technical preview there; where such a query is in preview whatever it
 * starts with, all of them are.
 */
export function buildSubqueryCompleteItems(options?: {
  allInPreview?: boolean;
}): ISuggestionItem[] {
  return esqlCommandRegistry
    .getAllCommands()
    .filter(({ metadata }) => metadata.subquerySource === true && metadata.hidden !== true)
    .map(({ name, metadata }) =>
      buildSubqueryCompleteItem(
        name,
        options?.allInPreview === true || metadata.previewAsSubquerySource === true
      )
    );
}

export const getNewUserDefinedColumnSuggestion = (label: string): ISuggestionItem => {
  return withAutoSuggest({
    label,
    text: label,
    kind: 'Variable',
    detail: i18n.translate('esqlLanguage.esql.autocomplete.newVarDoc', {
      defaultMessage: 'Define a new column',
    }),
    category: SuggestionCategory.USER_DEFINED_COLUMN,
  });
};

export const getNewNamedSubquerySuggestion = (label: string): ISuggestionItem => {
  return withAutoSuggest({
    label,
    text: label,
    kind: 'Variable',
    detail: i18n.translate('esqlLanguage.esql.autocomplete.newNamedSubqueryDoc', {
      defaultMessage: 'Define a new subquery',
    }),
  });
};

export const assignCompletionItem: ISuggestionItem = withAutoSuggest({
  detail: i18n.translate('esqlLanguage.esql.autocomplete.newVarDoc', {
    defaultMessage: 'Define a new column',
  }),
  label: '=',
  kind: 'Variable',
  text: '=',
  category: SuggestionCategory.USER_DEFINED_COLUMN,
});

export const asCompletionItem: ISuggestionItem = {
  detail: i18n.translate('esqlLanguage.esql.definitions.asDoc', {
    defaultMessage: 'As',
  }),
  kind: 'Reference',
  label: 'AS',
  text: 'AS',
  category: SuggestionCategory.LANGUAGE_KEYWORD,
};

export const colonCompleteItem = buildCharCompleteItem(
  ':',
  i18n.translate('esqlLanguage.esql.autocomplete.colonDoc', {
    defaultMessage: 'Colon (:)',
  }),
  { quoted: true, openSuggestions: true }
);

export const semiColonCompleteItem = buildCharCompleteItem(
  ';',
  i18n.translate('esqlLanguage.esql.autocomplete.semiColonDoc', {
    defaultMessage: 'Semi colon (;)',
  }),
  { quoted: true, openSuggestions: true }
);

/** `;` that ends a header command; the next instruction starts in the line below. */
export const headerSemiColonCompleteItem: ISuggestionItem = {
  ...semiColonCompleteItem,
  text: ';\n',
};

export const listCompleteItem: ISuggestionItem = withAutoSuggest({
  label: '( ... )',
  text: '($0)',
  asSnippet: true,
  kind: 'Operator',
  detail: i18n.translate('esqlLanguage.esql.autocomplete.listDoc', {
    defaultMessage: 'List of items ( ...)',
  }),
});

export const likePatternItems: ISuggestionItem[] = [
  {
    label: '*',
    text: '"${0:*}"',
    asSnippet: true,
    kind: 'Value',
    detail: i18n.translate('esqlLanguage.esql.autocomplete.likeAsteriskDoc', {
      defaultMessage: 'Matches any sequence of zero or more characters',
    }),
  },
  {
    label: '?',
    text: '"${0:?}"',
    asSnippet: true,
    kind: 'Value',
    detail: i18n.translate('esqlLanguage.esql.autocomplete.likeQuestionMarkDoc', {
      defaultMessage: 'Matches any single character',
    }),
  },
];

export const rlikePatternItems: ISuggestionItem[] = [
  {
    label: '.*',
    text: '"${0:.*}"',
    asSnippet: true,
    kind: 'Value',
    detail: i18n.translate('esqlLanguage.esql.autocomplete.rlikeAnyStringDoc', {
      defaultMessage: 'Matches any sequence of zero or more characters',
    }),
  },
  {
    label: '.',
    text: '"${0:.}"',
    asSnippet: true,
    kind: 'Value',
    detail: i18n.translate('esqlLanguage.esql.autocomplete.rlikeAnySingleCharDoc', {
      defaultMessage: 'Matches any single character',
    }),
  },
  {
    label: '^',
    text: '"${0:^}"',
    asSnippet: true,
    kind: 'Value',
    detail: i18n.translate('esqlLanguage.esql.autocomplete.rlikeStartAnchorDoc', {
      defaultMessage: 'Match to the start of the string',
    }),
  },
  {
    label: '$',
    text: '"${0:$}"',
    asSnippet: true,
    kind: 'Value',
    detail: i18n.translate('esqlLanguage.esql.autocomplete.rlikeEndAnchorDoc', {
      defaultMessage: 'Match to the end of the string',
    }),
  },
];

export const getCommandAutocompleteDefinitions = (commands: string[]): ISuggestionItem[] => {
  const suggestions: ISuggestionItem[] = [];

  for (const command of commands) {
    const commandDefinition = esqlCommandRegistry.getCommandByName(command);
    if (commandDefinition?.metadata?.hidden || !commandDefinition) {
      continue;
    }

    const label = commandDefinition.name.toUpperCase();
    const text = `${commandDefinition.name.toUpperCase()} `;
    const types = commandDefinition.metadata?.types ?? [
      {
        name: '',
        description: '',
      },
    ];

    for (const type of types) {
      let detail = type.description || commandDefinition.metadata.description;
      if (commandDefinition.metadata.preview) {
        detail = `**[${techPreviewLabel}]** ${detail}`;
      }
      const suggestion: ISuggestionItem = withAutoSuggest({
        label: type.name ? `${type.name.toLocaleUpperCase()} ${label}` : label,
        text: type.name ? `${type.name.toLocaleUpperCase()} ${text}` : text,
        kind: 'Method',
        documentation: {
          value: buildDocumentation(
            detail,
            commandDefinition.metadata.declaration,
            commandDefinition.metadata.examples
          ),
        },
        category: SuggestionCategory.COMMAND,
      });

      suggestions.push(suggestion);
    }
  }

  return suggestions;
};

export const getDateHistogramCompletionItem: (histogramBarTarget?: number) => ISuggestionItem = (
  histogramBarTarget: number = 50
) =>
  withAutoSuggest({
    label: i18n.translate('esqlLanguage.esql.autocomplete.addDateHistogram', {
      defaultMessage: 'Add date histogram',
    }),
    text: `BUCKET($0, ${histogramBarTarget}, ${TIME_SYSTEM_PARAMS.join(', ')})`,
    asSnippet: true,
    kind: 'Issue',
    detail: i18n.translate('esqlLanguage.esql.autocomplete.addDateHistogramDetail', {
      defaultMessage: 'Add date histogram using bucket()',
    }),
    category: SuggestionCategory.CUSTOM_ACTION,
  });

export const getTimeseriesDateHistogramCompletionItem: (
  histogramBarTarget?: number
) => ISuggestionItem = (histogramBarTarget: number = 50) =>
  withAutoSuggest({
    label: i18n.translate('esqlLanguage.esql.autocomplete.addTimeseriesDateHistogram', {
      defaultMessage: 'Add date histogram',
    }),
    text: `TBUCKET(${histogramBarTarget})`,
    kind: 'Issue',
    detail: i18n.translate('esqlLanguage.esql.autocomplete.addTimeseriesDateHistogramDetail', {
      defaultMessage: 'Add date histogram using tbucket()',
    }),
    category: SuggestionCategory.CUSTOM_ACTION,
  });

export function createResourceBrowserSuggestion(options: {
  label: string;
  description: string;
  commandId: string;
  commandArgs?: Record<string, string>;
}): ISuggestionItem {
  return withAutoSuggest({
    label: options.label,
    // Empty string: insertion is handled by the command that opens the browser overlay.
    text: '',
    kind: 'Folder',
    detail: options.description,
    command: {
      title: options.label,
      id: options.commandId,
      ...(options.commandArgs && { arguments: [options.commandArgs] }),
    },
    asSnippet: false,
    category: SuggestionCategory.CUSTOM_ACTION,
  });
}

export function createIndicesBrowserSuggestion(
  commandArgs?: Record<string, string>
): ISuggestionItem {
  return createResourceBrowserSuggestion({
    label: i18n.translate('esqlLanguage.esql.autocomplete.indicesBrowser.suggestionLabel', {
      defaultMessage: 'Browse data sources',
    }),
    description: i18n.translate(
      'esqlLanguage.esql.autocomplete.indicesBrowser.suggestionDescription',
      {
        defaultMessage: 'Open data source browser',
      }
    ),
    commandId: 'esql.indicesBrowser.open',
    commandArgs,
  });
}

export function createFieldsBrowserSuggestion(
  commandArgs?: Record<string, string>
): ISuggestionItem {
  return createResourceBrowserSuggestion({
    label: i18n.translate('esqlLanguage.esql.autocomplete.fieldsBrowser.suggestionLabel', {
      defaultMessage: 'Browse fields',
    }),
    description: i18n.translate(
      'esqlLanguage.esql.autocomplete.fieldsBrowser.suggestionDescription',
      {
        defaultMessage: 'Open fields browser',
      }
    ),
    commandId: 'esql.fieldsBrowser.open',
    commandArgs,
  });
}
