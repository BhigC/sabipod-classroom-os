/**
 * Triggers an offline client-side file download with a deferred ObjectURL revoke
 * so Safari and mobile WebViews never abort the download stream prematurely.
 */
export function downloadTextFile(
  content: string,
  filename: string,
  mimeType: string,
): boolean {
  if (typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return false;
  }
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  if (typeof URL.revokeObjectURL === 'function') {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return true;
}

/** Reads a browser File object as UTF-8 text with a FileReader fallback. */
export async function readFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') {
    return file.text();
  }
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
    reader.onerror = () => reject(reader.error ?? new Error('Unable to read selected file'));
    reader.readAsText(file);
  });
}
