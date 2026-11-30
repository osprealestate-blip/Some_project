import { describe, expect, it } from "vitest";
import { bedLabel, bedroomMix, clusterAt, clusterMembers, clusterRadiusM, clusterReachM, type ClusterRoomRow } from "./villaCluster";

const row = (rooms: number, n: number): ClusterRoomRow => ({ rooms, sale_count_12m: n, sale_median_psf_12m: null, sale_median_price_12m: null, sale_median_size_12m: null, rent_count_12m: 0, rent_median_12m: null });

describe("bedroomMix", () => {
  it("skips the all-types row and empty counts, and sorts by bedrooms", () => {
    const mix = bedroomMix([row(-1, 10), row(4, 2), row(3, 6), row(2, 0), row(0, 2)]);
    expect(mix.map((m) => [m.label, m.sales])).toEqual([["Studio", 2], ["3 bed", 6], ["4+ bed", 2]]);
  });
  it("shares add up to exactly 100", () => {
    const mix = bedroomMix([row(2, 1), row(3, 1), row(4, 1)]);
    expect(mix.reduce((s, m) => s + m.share, 0)).toBe(100);
    expect(bedroomMix([row(3, 5), row(4, 5)]).map((m) => m.share)).toEqual([50, 50]);
  });
  it("is empty with no sales", () => {
    expect(bedroomMix([row(-1, 0)])).toEqual([]);
    expect(bedroomMix([])).toEqual([]);
  });
  it("labels bedrooms", () => {
    expect([bedLabel(0), bedLabel(1), bedLabel(7)]).toEqual(["Studio", "1 bed", "4+ bed"]);
  });
});

describe("cluster area", () => {
  it("sizes the area from the plot count, within limits", () => {
    expect(clusterRadiusM(null)).toBe(150);
    expect(clusterRadiusM(10)).toBe(90);
    expect(clusterRadiusM(200)).toBe(Math.round(Math.sqrt((200 * 450) / Math.PI)));
    expect(clusterRadiusM(100000)).toBe(450);
    expect(clusterRadiusM(200, "townhouse")).toBeLessThan(clusterRadiusM(200, "villa"));
  });
  it("finds the cluster a point sits in, and none outside", () => {
    const a = { slug: "a", kind: "villa" as const, lng: 55.2, lat: 25.0, plots: 200 };
    const b = { slug: "b", kind: "villa" as const, lng: 55.2012, lat: 25.0, plots: 200 }; // ~120 m east of a
    expect(clusterAt([a, b], 55.2, 25.0)?.slug).toBe("a");
    expect(clusterAt([a, b], 55.2011, 25.0)?.slug).toBe("b"); // deeper inside b
    expect(clusterAt([a, b], 55.3, 25.0)).toBeNull();
  });
  it("reaches half as far again as the radius, never past 600 m", () => {
    expect(clusterReachM(200)).toBe(Math.round(clusterRadiusM(200) * 1.5));
    expect(clusterReachM(100000)).toBe(600);
  });
  it("selects the nearest footprints up to the plot count, and never a neighbour's", () => {
    const a = { slug: "a", kind: "villa" as const, lng: 55.2, lat: 25.0, plots: 3 };
    const b = { slug: "b", kind: "villa" as const, lng: 55.2012, lat: 25.0, plots: 3 };
    const foot = (i: number, lng: number) => ({ id: i, lng, lat: 25.0 });
    const fp = [foot(1, 55.2), foot(2, 55.2002), foot(3, 55.2003), foot(4, 55.2004), foot(5, 55.2005), foot(6, 55.2011), foot(7, 55.5)];
    const got = clusterMembers([a, b], a, fp).map((f) => f.id);
    expect(got).toEqual([1, 2, 3, 4]); // 3 plots + spare, nearest first; 6 belongs to b, 7 is outside
    expect(clusterMembers([a, b], b, fp).map((f) => f.id)).toContain(6);
    expect(clusterMembers([{ ...a, kind: "townhouse" }], { ...a, kind: "townhouse" }, fp).length).toBeGreaterThan(4); // no plot cap for blocks
  });
});
