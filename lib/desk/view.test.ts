import { describe, expect, it } from "vitest";
import { readViewCookie, resolveView, viewCookie } from "./view";

describe("window view", () => {
  it("lets the address win, then the visitor's cookie, then the link's default, then Country", () => {
    expect(resolveView({ url: "city", cookie: "country", link: "country" })).toBe("city");
    expect(resolveView({ url: null, cookie: "city", link: "country" })).toBe("city");
    expect(resolveView({ cookie: null, link: "city" })).toBe("city");
    expect(resolveView({})).toBe("country");
  });

  it("ignores anything but the two values", () => {
    expect(resolveView({ url: "<script>", cookie: "mars", link: "city" })).toBe("city");
  });

  it("reads and writes only its own cookie", () => {
    expect(readViewCookie("co_owner=x; co_view=city; other=1")).toBe("city");
    expect(readViewCookie("not_co_view=city")).toBeNull();
    expect(viewCookie("country")).toBe("co_view=country; Path=/; Max-Age=15552000; SameSite=Lax; Secure");
  });
});
