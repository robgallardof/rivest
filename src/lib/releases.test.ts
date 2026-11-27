import { expect, test } from "vitest";
import { newerStableVersion } from "./releases";

test("compares numeric versions and rejects prerelease or unrelated tags", () => {
  expect(newerStableVersion("v1.10.0", "1.9.8")).toBe("1.10.0");
  expect(newerStableVersion("v1.9.8", "1.9.8")).toBeNull();
  expect(newerStableVersion("v0.99.9", "1.0.0")).toBeNull();
  expect(newerStableVersion("v2.0.0-rc.1", "1.0.0")).toBeNull();
  expect(newerStableVersion("malformed", "1.0.0")).toBeNull();
});
