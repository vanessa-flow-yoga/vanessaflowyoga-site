// Stored Website stats report contract, shared by the server functions and
// the admin screen (browser-safe: no Node imports). Field list and rules:
// lib/marketing-report.mjs header and docs/admin-editor.md "Website stats".
export const MARKETING_SCHEMA_VERSION = '1.0'
export const PERIODS = [7, 28, 90]

export function validReport(value) {
  return !!value && value.schema_version === MARKETING_SCHEMA_VERSION && PERIODS.every((days) => value.periods?.[days]?.totals)
}
