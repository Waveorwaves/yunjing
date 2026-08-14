import { describe, expect, it } from "vitest";
import { PACKAGE_NAME } from "./index.js";

describe("@yunjing/connectors", () => {
  it("exports its package name", () => {
    expect(PACKAGE_NAME).toBe("@yunjing/connectors");
  });
});
