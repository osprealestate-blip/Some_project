import { describe, expect, it } from "vitest";
import { islandLabelFilters, WORLD_ISLANDS_POLYGON } from "./hideIslandLabels";

describe("islandLabelFilters", () => {
  const layers = [
    { id: "label_other", type: "symbol", "source-layer": "place", filter: ["==", ["get", "class"], "island"] },
    { id: "label_city", type: "symbol", "source-layer": "place" },
    { id: "poi_r1", type: "symbol", "source-layer": "poi", filter: ["has", "rank"] },
    { id: "water", type: "fill", "source-layer": "water" },
  ];
  it("changes only place label layers and keeps their old filter", () => {
    const r = islandLabelFilters(layers);
    expect(r.map((x) => x.id)).toEqual(["label_other", "label_city"]);
    expect(r[0].filter[0]).toBe("all");
    expect(r[0].filter[1]).toEqual(layers[0].filter);
  });
  it("excludes island names inside The World box, and nothing else", () => {
    const [, second] = islandLabelFilters(layers);
    expect(second.filter[0]).toBe("!");
    expect(JSON.stringify(second.filter)).toContain('"island"');
    expect(JSON.stringify(second.filter)).toContain('"within"');
  });
  it("the box covers The World islands but not Palm Jumeirah", () => {
    const ring = WORLD_ISLANDS_POLYGON.coordinates[0];
    const lngs = ring.map((p) => p[0]), lats = ring.map((p) => p[1]);
    const inside = (lng: number, lat: number) => lng >= Math.min(...lngs) && lng <= Math.max(...lngs) && lat >= Math.min(...lats) && lat <= Math.max(...lats);
    expect(inside(55.17, 25.23)).toBe(true);
    expect(inside(55.139, 25.112)).toBe(false); // Palm Jumeirah
  });
});
