// Stored Google search report and monthly history contracts, shared by the
// server functions and the admin screen (browser-safe: no Node imports).
// Field lists: lib/search-report.mjs and lib/stats-history.mjs headers.
import {PERIODS} from './marketing-contract.mjs'

export const SEARCH_SCHEMA_VERSION = '1.0'
export const HISTORY_SCHEMA_VERSION = '1.0'

// The searches Vanessa most wants to be found for, from the 30 December 2026
// audit (vanessa-flow-yoga/seo/docs/google-audit-2026-12-30.md).
export const TARGET_SEARCHES = [
  'yoga clitheroe', 'pilates clitheroe', 'hot yoga clitheroe', 'barre clitheroe', 'beginners yoga clitheroe',
  'pregnancy yoga clitheroe', 'yin yoga clitheroe', 'yoga ribble valley', 'yoga whalley',
]

export function validSearch(value) {
  return !!value && value.schema_version === SEARCH_SCHEMA_VERSION && PERIODS.every((days) => value.periods?.[days]?.totals)
}
export function validHistory(value) {
  return !!value && value.schema_version === HISTORY_SCHEMA_VERSION && Array.isArray(value.months)
}
