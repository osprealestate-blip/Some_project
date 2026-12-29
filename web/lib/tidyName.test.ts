import { describe, expect, it } from "vitest";
import { tidyName } from "./tidyName";

describe("tidyName", () => {
  it("fixes shouted names, slugs and roman numerals, and leaves proper names alone", () => {
    expect(tidyName("JOHANNESBURG")).toBe("Johannesburg");
    expect(tidyName("springs-phase-2")).toBe("Springs Phase 2");
    expect(tidyName("Wharf Ii")).toBe("Wharf II");
    expect(tidyName("Tfg")).toBe("TFG");
    expect(tidyName("Tfg One")).toBe("TFG One");
    expect(tidyName("Sky Gardens")).toBe("Sky Gardens");
    expect(tidyName("St Regis")).toBe("St Regis");
    expect(tidyName("DAMAC Hills")).toBe("DAMAC Hills");
    expect(tidyName("Dubai Marina")).toBe("Dubai Marina");
  });
  it("keeps acronyms and initials in shouted names", () => {
    expect(tidyName("DAMAC")).toBe("DAMAC");
    expect(tidyName("L.L.C")).toBe("L.L.C");
    expect(tidyName("NAVITAS (E)")).toBe("Navitas (E)");
  });
});
