import { describe, expect, it } from "vitest";
import { tidyName } from "./tidyName";

describe("tidyName", () => {
  it("fixes shouted names, slugs and roman numerals, and leaves proper names alone", () => {
    expect(tidyName("JOHANNESBURG")).toBe("Johannesburg");
    expect(tidyName("springs-phase-2")).toBe("Springs Phase 2");
    expect(tidyName("Wharf Ii")).toBe("Wharf II");
    expect(tidyName("DAMAC Hills")).toBe("DAMAC Hills");
    expect(tidyName("Dubai Marina")).toBe("Dubai Marina");
  });
});
