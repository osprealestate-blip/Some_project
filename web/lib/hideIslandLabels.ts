/** The basemap (OpenFreeMap, from OpenStreetMap) names every islet of The World islands off Dubai after a city or country
 *  ("Johannesburg", "Europe", ...). Those names look like data errors on a Dubai map, and none of them is a place anyone
 *  looks up here, so the island name labels inside this box are switched off. Palm Jumeirah and other island labels stay.
 *  Our own data never carries these names; this is only the basemap's label layer. */
export const WORLD_ISLANDS_POLYGON: GeoJSON.Polygon = {
  type: "Polygon",
  coordinates: [[[55.13, 25.19], [55.21, 25.19], [55.21, 25.27], [55.13, 25.27], [55.13, 25.19]]],
};

type LayerLike = { id: string; type: string; "source-layer"?: string; filter?: unknown };

/** Filters to set on the basemap's place-label layers so island names inside The World islands are not drawn.
 *  Returns one entry per place label layer: its id and the old filter combined with the exclusion. */
export function islandLabelFilters(layers: LayerLike[]): { id: string; filter: unknown[] }[] {
  const hide = ["all", ["==", ["get", "class"], "island"], ["within", WORLD_ISLANDS_POLYGON]];
  return layers
    .filter((l) => l.type === "symbol" && l["source-layer"] === "place")
    .map((l) => ({ id: l.id, filter: l.filter ? ["all", l.filter, ["!", hide]] : ["!", hide] }));
}
