// The view through the office windows, Country (the Hudson Valley forest, the default) or City (Manhattan above a
// park). The visitor's own choice lives in one first-party cookie the browser writes, so choosing never touches
// the server. A ?view= in the address wins for that load, then the cookie, then a personal link's default.
export type View = "country" | "city";
export const VIEW_COOKIE = "co_view";
const SIX_MONTHS = 60 * 60 * 24 * 180;

export const asView = (v: unknown): View | null => (v === "city" || v === "country" ? v : null);

export function resolveView(from: { url?: string | null; cookie?: string | null; link?: string | null }): View {
  return asView(from.url) ?? asView(from.cookie) ?? asView(from.link) ?? "country";
}

export function readViewCookie(cookie: string): View | null {
  const m = cookie.match(new RegExp(`(?:^|;\\s*)${VIEW_COOKIE}=([^;]*)`));
  return asView(m?.[1]);
}

export const viewCookie = (v: View) => `${VIEW_COOKIE}=${v}; Path=/; Max-Age=${SIX_MONTHS}; SameSite=Lax; Secure`;

export const VIEW_ALT: Record<View, string> = {
  country:
    "Alex Ellery's corner office. A walnut desk with a monitor, keyboard and mouse, a desk calendar, a letter tray and a coffee cup, with floor-to-ceiling windows onto an autumn Hudson Valley forest",
  city: "Alex Ellery's corner office. A walnut desk with a monitor, keyboard and mouse, a desk calendar, a letter tray and a coffee cup, with floor-to-ceiling windows onto a Manhattan skyline above autumn park trees",
};
