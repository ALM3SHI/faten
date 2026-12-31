/**
 * A tab left open while a new version went out asks for files of the old one.
 * They may be gone from the server; the page itself is fine once read again.
 */
export const isMissingPart = (err: unknown) =>
  /ChunkLoadError|Loading (?:CSS )?chunk|Failed to load chunk|dynamically imported module|Importing a module script failed/i.test(
    err instanceof Error ? `${err.name}: ${err.message}` : String(err),
  );

const MARK = "faten-read-again";

/** Reads the page again, once in a minute: if that did not help, the error is shown. True when it is on its way. */
export function readAgain(err: unknown): boolean {
  if (typeof window === "undefined" || !isMissingPart(err) || !navigator.onLine) return false;
  try {
    if (Date.now() - Number(sessionStorage.getItem(MARK) ?? 0) < 60_000) return false;
    sessionStorage.setItem(MARK, String(Date.now()));
  } catch {
    return false; // with nowhere to leave the mark it could go round for ever
  }
  window.location.reload();
  return true;
}
