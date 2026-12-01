/**
 * The browser's IANA time zone (e.g. "Africa/Casablanca", "America/New_York").
 *
 * The backend validates this with Python's zoneinfo and uses it to decide what
 * "today" is for the user. The frontend never computes days remaining itself.
 *
 * Returns null when the browser can't provide a usable IANA name, in which case
 * the backend keeps its default (UTC) and the user can choose one in Settings.
 */
const IANA_PATTERN = /^[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+){0,2}$/;
const MAX_LENGTH = 64; // matches ProfileUpdate.timezone max_length in the backend

export function getBrowserTimeZone(): string | null {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!zone || zone === "Etc/Unknown" || zone.length > MAX_LENGTH || !IANA_PATTERN.test(zone)) {
      return null;
    }
    return zone;
  } catch {
    return null;
  }
}

/** All IANA zones the browser knows, for the Settings picker. */
export function listTimeZones(): string[] {
  try {
    const zones = Intl.supportedValuesOf("timeZone");
    return zones.includes("UTC") ? zones : ["UTC", ...zones];
  } catch {
    return ["UTC"];
  }
}
