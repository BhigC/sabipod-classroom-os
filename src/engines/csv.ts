/** Escapes a single CSV cell per RFC-4180 while neutralizing spreadsheet formula-injection prefixes. */
export function escapeCsvCell(value: string | number | boolean): string {
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  const safe = /^[ \t]*[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/** Formats an array of cells into a single RFC-4180 CSV row. */
export function formatCsvRow(cells: Array<string | number | boolean>): string {
  return cells.map(escapeCsvCell).join(',');
}
