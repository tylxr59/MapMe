/**
 * The text to show when a request fails. The server sends errors already translated, but
 * browsers report a lost connection as a `TypeError` in English, so use the fallback for that.
 */
export function requestErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && !(error instanceof TypeError) ? error.message : fallback;
}
