/**
 * The secret in a share link. The database makes it (32 random hex characters) while a note is shared and removes it when the note is
 * private again; this file only recognises one, so a page can turn away anything else without asking the database.
 */
export const SHARE_TOKEN_RE = /^[0-9a-f]{32}$/;

export const isShareToken = (value: string): boolean => SHARE_TOKEN_RE.test(value);

/** The address to give to somebody: `origin` is the site's own address (no trailing slash needed). */
export const shareUrl = (origin: string, token: string): string => `${origin.replace(/\/+$/, "")}/p/${token}`;
