"use client";

import { pickFitPoints, planFit, verifyFit, DOCK_INSET, PHONE_SIDE, FIT_MAX_ZOOM, FIT_MIN_ZOOM } from "@/lib/mapFit";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import maplibregl, { type ExpressionSpecification, type FilterSpecification, type LayerSpecification, type MapLayerMouseEvent } from "maplibre-gl";
import { DEFAULT_CURRENCY, type Currency } from "@/config/currency";
import { LAUNCH_CODES } from "@/lib/communities";
import { areaAt } from "@/lib/areaHit";
import type { MasterAreaProps } from "@/lib/masterAreas";
import { day, formatPsf, formatShortPrice, pct } from "@/lib/format";
import { applyIllustratedOverrides, goToIllustratedView, illustratedCamera, showLandmarks } from "@/lib/illustratedTheme";
import {
  DEFAULT_SETTINGS, METRICS, colourise, legendItems, parseSettings, type MapBuildingProps, type MapSettings,
} from "@/lib/mapMetrics";
import { DUBAI_PITCH, LAUNCH_BOUNDS, MAP_ATTRIBUTION, webglAvailable } from "@/lib/mapStyle";
import { DEFAULT_THEME, THEMES, parseTheme, type ThemeId } from "@/lib/mapThemes";
import dynamic from "next/dynamic";
import LoadingSkyline from "./LoadingSkyline";
import { fetchCard } from "@/lib/cardClient";
import MapFilterMenu from "./MapFilterMenu";
import { MAP_COMPARE_MAX as MAX_COMPARE } from "@/lib/mapCompare";

// The card, panel, compare table and For you list load when first used, not with the map.
const ForYouPanel = dynamic(() => import("./ForYouPanel"));
const CompareTray = dynamic(() => import("./CompareTray"));
const BuildingCard = dynamic(() => import("./BuildingCard"));
const CommunityCard = dynamic(() => import("./CommunityCard"));
import { islandLabelFilters } from "@/lib/hideIslandLabels";
import { FACILITIES, facilityLabel, iconSvg, km, type FacilityId, type NearestFacility } from "@/lib/facilities";
import { useLang, useT } from "./LangProvider";
import type { T } from "@/lib/i18n";
import { tLegend } from "@/lib/i18n";
import { declutter, type Box } from "@/lib/declutter";
import MapSidebar from "./MapSidebar";
import AskMap from "./AskMap";
import { addTransitLayers, DEFAULT_OVERLAYS, setOverlayVisibility, type Overlays } from "@/lib/transitLayers";
import { burjParts, isBurjKhalifa } from "@/lib/burj";
import { addVenueLayers, setVenueVisibility, venueAt, venueCard, VENUES_URL, type Venues } from "@/lib/venueLayer";
import { filterLabel, filterParam, parseFilter } from "@/lib/mapFilter";
import { fetchRoute } from "@/lib/routeClient";
import { labelPoint, routeLines, type RouteMap } from "@/lib/routeLines";
import { minutesLabel, type RouteMode } from "@/lib/routing";
import MapControls from "./MapControls";
import MapModeSwitch, { type MapMode } from "./MapModeSwitch";
import PlaceCard, { type Place } from "./PlaceCard";
import VillaClusterCard from "./VillaClusterCard";
import { clusterAt, clusterMembers, clusterReachM, metresBetween, VILLA_MAX_FOOTPRINT_M2, VILLA_MAX_HEIGHT_M, type ClusterKind } from "@/lib/villaCluster";
import { tileHeight } from "@/lib/place";

type Props = {
  focus?: { lng: number; lat: number } | null;
  bounds?: [[number, number], [number, number]] | null;
  className?: string;
  currency?: Currency;
  /** "full": colour, scale and theme settings with the legend. "legend": the legend only (small maps). */
  controls?: "full" | "legend";
  /** The main map: a click selects the building and opens the card over the map (URL: ?building=slug). Other maps
   *  open the full building page instead. */
  cardMode?: boolean;
  /** A small map around `focus` (villa cluster page): draw the cluster's amber ring at the focus point. */
  focusDot?: boolean;
};

type Props3 = MapBuildingProps & { lng: number; lat: number; height: number };
type Feature = { type: "Feature"; geometry: GeoJSON.Geometry; properties: Props3 };
type Collection = { type: "FeatureCollection"; features: Feature[]; meta?: { periodEnd?: string | null; listed?: number | null } };

const STORE = { settings: "dpi.map.settings", theme: "dpi.map.theme", overlays: "dpi.map.overlays" };
const CAMERA_KEY = "dpi.map.camera"; // this tab only: where the map was, so Back to map returns there
const SELECTED_ATTR = "data-building-selected";
const CYAN = "#22d3ee";
const DPI_LAYERS = ["dpi-3d", "dpi-3d-approx", "dpi-columns", "dpi-columns-minor"];
/** Adaptive density: zoomed far out only buildings with this many sales (12 months) get a column, so the city stays readable. */
const BUSY_SALES = 10;
const MINOR_FROM_ZOOM = 11.8;
/** Zoom range where the zoomed-out blocks hand over to real 3D shapes. Below BLOCK_FULL_ZOOM only blocks show; from
 *  SHAPE_FULL_ZOOM up only 3D shapes. Kept below FIT_MIN_ZOOM so the Nearby zoom-out still shows shapes. */
const BLOCK_FULL_ZOOM = 11.5;
const SHAPE_FULL_ZOOM = 12.3;
const BLOCK_END_ZOOM = 12.5;
const DPI_SOURCES = ["dpi-footprints", "dpi-columns"];
const COLUMN_HALF_M = 55; // zoomed-out stand-in for each building: a 110 m square column
/** A square polygon of half-side `half` metres around a point. */
function square(lng: number, lat: number, half: number): GeoJSON.Polygon {
  const dLat = half / 111_320;
  const dLng = half / (111_320 * Math.cos((lat * Math.PI) / 180));
  return { type: "Polygon", coordinates: [[[lng - dLng, lat - dLat], [lng + dLng, lat - dLat], [lng + dLng, lat + dLat], [lng - dLng, lat + dLat], [lng - dLng, lat - dLat]]] };
}

/** Area of a lng/lat ring in square metres (flat approximation, fine for one building). */
function ringAreaM2(ring: GeoJSON.Position[]): number {
  let a = 0;
  for (let i = 0; i < ring.length - 1; i++) a += (ring[i][0] * 100_900) * (ring[i + 1][1] * 110_574) - (ring[i + 1][0] * 100_900) * (ring[i][1] * 110_574);
  return Math.abs(a) / 2;
}

/** Villa and townhouse clusters: one name per project (never per villa) and no dot; tapping the name or any villa selects the whole project. */
const VILLA_LAYERS = ["dpi-villas"];
type VillaPoint = { slug: string; name: string; kind: ClusterKind; lng: number; lat: number; plots?: number | null };
const EMPTY: GeoJSON.FeatureCollection = { type: "FeatureCollection", features: [] };

function load(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function save(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* private mode: the choice lasts for this visit only */
  }
}

/** The hover / tap card. Built with DOM nodes, never innerHTML: names are data. */
function card(p: Props3, s: MapSettings, currency: Currency, onOpen: (() => void) | null, t: T): HTMLElement {
  const el = document.createElement("div");
  el.className = "dpi-card";
  const title = document.createElement("div");
  title.className = "dpi-card-title";
  title.textContent = p.name;
  el.append(title);
  if (p.community) {
    const sub = document.createElement("div");
    sub.className = "dpi-card-sub";
    sub.textContent = p.community;
    el.append(sub);
  }
  const rows: [keyof typeof METRICS, string, string][] = [
    ["psf", t("Price per sq ft"), formatPsf(p.psf, currency)],
    ["yield", t("Gross yield (est.)"), pct(p.yield)],
    ["rent", p.rentLevel === "project" ? t("Rent (whole project)") : p.rentLevel === "estimated" ? t("Rent (estimated)") : t("Median rent"), p.rent == null ? "–" : `${formatShortPrice(p.rent, currency)}/yr`],
    ["change", t("12-month change"), pct(p.change, 1, true)],
    ["sales", t("Sales, 12 months"), String(p.sales ?? 0)],
  ];
  const dl = document.createElement("dl");
  for (const [id, label, value] of rows) {
    const row = document.createElement("div");
    if (id === s.metric) row.className = "is-metric";
    const dt = document.createElement("dt");
    dt.textContent = label;
    const dd = document.createElement("dd");
    dd.textContent = value;
    row.append(dt, dd);
    dl.append(row);
  }
  el.append(dl);
  const foot = document.createElement("div");
  foot.className = "dpi-card-foot";
  foot.textContent = p.approx ? t("Approximate position · DLD, 12 months") : t("DLD, 12 months");
  el.append(foot);
  if (onOpen) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "dpi-card-open";
    btn.textContent = t("View details");
    btn.addEventListener("click", onOpen);
    el.append(btn);
  } else {
    const hint = document.createElement("div");
    hint.className = "dpi-card-hint";
    hint.textContent = t("Click for details");
    el.append(hint);
  }
  return el;
}

/** The map page's URL for a selection, keeping the compare list. Browser only. */
function mapUrl(slug: string | null, view?: string | null): string {
  const sp = new URLSearchParams();
  if (slug) sp.set("building", slug);
  if (slug && view) sp.set("view", view);
  const cur = new URLSearchParams(window.location.search);
  const c = cur.get("compare");
  if (c) sp.set("compare", c);
  const m = cur.get("m");
  if (m) sp.set("m", m);
  const f = cur.get("f");
  if (f) sp.set("f", f);
  const q = sp.toString();
  return `/map${q ? `?${q}` : ""}`;
}

/** The map page's URL for a selected villa cluster (?villa=slug), keeping the compare list, colour layer and filter. */
function villaUrl(slug: string | null): string {
  const sp = new URLSearchParams();
  if (slug) sp.set("villa", slug);
  const cur = new URLSearchParams(window.location.search);
  for (const k of ["compare", "m", "f"]) if (cur.get(k)) sp.set(k, cur.get(k)!);
  const q = sp.toString();
  return `/map${q ? `?${q}` : ""}`;
}

/** Community view: ?v=communities, and &community=<slug> once one is picked. Everything else in the URL (colour layer, filter, compare) stays. */
function communityUrl(slug: string | null): string {
  const sp = new URLSearchParams(window.location.search);
  sp.delete("building");
  sp.delete("view");
  sp.set("v", "communities");
  if (slug) sp.set("community", slug); else sp.delete("community");
  return `/map?${sp.toString()}`;
}

function readCamera(): { c: [number, number]; z: number; p: number; b: number } | null {
  try {
    const v = JSON.parse(window.sessionStorage.getItem(CAMERA_KEY) ?? "null");
    return v && Array.isArray(v.c) && v.c.length === 2 && [v.z, v.p, v.b].every((n: unknown) => typeof n === "number") ? v : null;
  } catch {
    return null;
  }
}

/** Phone camera padding. The sheet covers the bottom of the map, the top bar (and the compare tray) the top. The ground point
 *  of the building goes about two thirds of the way down what is left, so the tower, which rises above it, stays in view. */
/** What the sheet (bottom) and the top bar / compare tray (top) cover of the map. */
function phoneCovered(map: maplibregl.Map | null, sheetPx: number, compareOpen: boolean) {
  const box = map?.getContainer().getBoundingClientRect();
  const h = box?.height ?? window.innerHeight;
  const hiddenBelow = box ? Math.max(0, window.innerHeight - box.bottom) : 0; // browser toolbar under the map
  const bottom = Math.min(Math.max(0, (sheetPx || Math.round(h * 0.34)) - hiddenBelow), h * 0.7);
  return { h, bottom, topMin: compareOpen ? 120 : 64 };
}

function phonePadding(map: maplibregl.Map | null, sheetPx: number, compareOpen: boolean) {
  const { h, bottom, topMin } = phoneCovered(map, sheetPx, compareOpen);
  const free = Math.max(80, h - bottom - topMin);
  const y = topMin + 0.68 * free; // wanted screen y of the building's ground point
  const top = Math.max(0, 2 * y - (h - bottom));
  return { left: 0, right: 0, top: Math.round(top), bottom: Math.round(bottom) };
}

/** Zoom for a selected building: the visitor's own zoom is kept. Only a view too far out to read a building is brought in. */
const keepZoom = (z: number) => Math.max(z, 14);

export default function BuildingMap({
  focus = null, bounds = null, className = "h-full w-full", currency = DEFAULT_CURRENCY, controls = "full", cardMode = false, focusDot = false,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const router = useRouter();
  const params = useSearchParams();
  // Buildings | Communities: the same map, read at a different level. The mode and the picked community live in the URL.
  const mode: MapMode = cardMode && params.get("v") === "communities" ? "communities" : "buildings";
  const communitySlug = mode === "communities" ? params.get("community") : null;
  const selected = cardMode && mode === "buildings" ? params.get("building") : null;
  const view: "card" | "panel" = params.get("view") === "panel" ? "panel" : "card";
  const villaSlug = cardMode && mode === "buildings" && !selected ? params.get("villa") : null;
  const [villas, setVillas] = useState<VillaPoint[]>([]);
  const villa = villaSlug ? villas.find((v) => v.slug === villaSlug) ?? null : null;
  const villasRef = useRef<VillaPoint[]>([]);
  villasRef.current = villas;
  // The cluster was opened by tapping a grey building inside its area (not the ring): the card then says so.
  const [viaFootprint, setViaFootprint] = useState<string | null>(null);

  // Named places (arenas, malls, hotels, parks): the main map only.
  const [venues, setVenues] = useState<Venues | null>(null);
  const venuesRef = useRef<Venues | null>(null);
  venuesRef.current = venues;
  const venuePopupRef = useRef<maplibregl.Popup | null>(null);

  const [noWebgl, setNoWebgl] = useState(false);
  const [raw, setRaw] = useState<Collection | null>(null);
  const [dataDone, setDataDone] = useState(false); // /api/buildings answered (or failed), so stop the loading skyline
  // A grey (OpenStreetMap) building the visitor clicked: not in our database, so it opens the "no data yet" card.
  const [place, setPlace] = useState<Place | null>(null);
  const [settings, setSettings] = useState<MapSettings>(DEFAULT_SETTINGS);
  const [theme, setTheme] = useState<ThemeId>(DEFAULT_THEME);
  const [overlays, setOverlays] = useState<Overlays>(DEFAULT_OVERLAYS);
  const [hidden, setHidden] = useState<number[]>([]);
  const [ready, setReady] = useState(false); // settings read from the browser
  const [styleGen, setStyleGen] = useState(0); // bumps each time a style finishes loading
  const [nearby, setNearby] = useState(false); // location mode: lines to the nearest places
  const [hiddenKinds, setHiddenKinds] = useState<FacilityId[]>([]);
  const [facilities, setFacilities] = useState<NearestFacility[]>([]);
  const [routeMode, setRouteMode] = useState<RouteMode>("drive"); // real driving (default) or walking routes
  const [routes, setRoutes] = useState<RouteMap>({});
  const [routingOn, setRoutingOn] = useState(false); // the site owner switched a routing service on (from the card data)
  // Closing the card hides it but keeps the building selected: its highlight and nearby lines stay on the map until
  // "Deselect". The sheet height (phones) tells the camera how much of the map is free above it.
  const [hiddenFor, setHiddenFor] = useState<string | null>(null);
  const cardHidden = !!selected && hiddenFor === selected;
  const [sheetH, setSheetH] = useState(0);
  const padH = cardHidden ? 140 : sheetH;
  const compareOpen = useRef(false);
  // The selected building and the places its nearby lines point at (empty when the lines are off): the camera keeps all of them in view.
  const fitPts = useRef<[number, number][]>([]);
  /** Desktop: the width the open colour legend takes from the right edge, so no place is framed behind it. */
  const legendWidth = (map: maplibregl.Map) => {
    const el = document.querySelector("[data-map-legend]");
    if (!el) return 0;
    const box = map.getContainer().getBoundingClientRect(), r = el.getBoundingClientRect();
    return r.width > 0 ? Math.max(0, Math.round(box.right - r.left) + 8) : 0;
  };
  /** Bring the building and every nearby place into the map area the sheet / side card / top bar leave free. Zooms out only
   *  when they do not fit; never zooms in. A tilted view is checked against the real projection after the move. */
  const fitNearby = (duration: number) => {
    const map = mapRef.current;
    const pts = fitPts.current;
    if (!map || pts.length < 2) return false;
    const wide = window.matchMedia("(min-width: 768px)").matches;
    const inset = wide ? { top: 8, bottom: 100, left: DOCK_INSET, right: legendWidth(map) } : (() => {
      const c = phoneCovered(map, live.current.padH, compareOpen.current);
      return { top: c.topMin, bottom: c.bottom, left: PHONE_SIDE, right: PHONE_SIDE };
    })();
    const plan = planFit(map, pts, inset, (p) => p.reduce((b, c) => b.extend(c), new maplibregl.LngLatBounds(p[0], p[0])), { maxZoom: FIT_MAX_ZOOM });
    if (!plan) return false;
    map.once("moveend", () => {
      const more = verifyFit(map, fitPts.current, inset);
      if (more < -0.02) map.easeTo({ zoom: Math.max(map.getZoom() + more - 0.1, Math.min(map.getZoom(), FIT_MIN_ZOOM)), duration: 400 });
    });
    map.easeTo({ center: plan.center, zoom: plan.zoom, duration });
    return true;
  };
  // Map search: ?f=near:metro | dev:Name | area:392 limits the map to the buildings that match.
  const filterRaw = cardMode ? params.get("f") : null;
  const [mapFilter, setMapFilter] = useState<{ key: string; label: string; slugs: string[] | null; state: "loading" | "ok" | "error" } | null>(null);
  useEffect(() => {
    const f = parseFilter(filterRaw);
    if (!f) { setMapFilter(null); return; }
    const key = filterParam(f);
    document.documentElement.setAttribute("data-map-started", ""); // a search replaces the start card
    if (f.type === "under") return; // worked out here from the loaded buildings, see the next effect
    setMapFilter({ key, label: tRef.current("Searching…"), slugs: null, state: "loading" });
    let live = true;
    fetch(`/api/map-filter?f=${encodeURIComponent(key)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("filter"))))
      .then((d: { label: string; slugs: string[] }) => { if (live) setMapFilter({ key, label: d.label, slugs: d.slugs, state: "ok" }); })
      .catch(() => { if (live) setMapFilter({ key, label: tRef.current("Search failed"), slugs: null, state: "error" }); });
    return () => { live = false; };
  }, [filterRaw]);
  useEffect(() => {
    const f = parseFilter(filterRaw);
    if (!f || f.type !== "under") return;
    const key = filterParam(f);
    if (!raw) { setMapFilter({ key, label: tRef.current("Searching…"), slugs: null, state: "loading" }); return; }
    const max = Number(f.value);
    const slugs = raw.features.filter((x) => x.properties.price != null && x.properties.price <= max).map((x) => x.properties.slug);
    setMapFilter({ key, label: filterLabel(f, tRef.current), slugs, state: "ok" });
  }, [filterRaw, raw]);
  const clearFilter = useCallback(() => {
    const sp = new URLSearchParams(window.location.search);
    sp.delete("f");
    window.history.replaceState(null, "", `/map${sp.toString() ? `?${sp}` : ""}`);
  }, []);
  const filterSlugs = mapFilter?.state === "ok" && mapFilter.slugs && mapFilter.slugs.length ? mapFilter.slugs : null;
  useEffect(() => {
    const map = mapRef.current;
    if (!cardMode || !map || !raw) { setPopular([]); return; }
    let timer: ReturnType<typeof setTimeout> | null = null;
    const only = filterSlugs ? new Set(filterSlugs) : null;
    const update = () => {
      timer = null;
      if (map.getZoom() < 12.5) { setPopular((p) => (p.length ? [] : p)); return; }
      const b = map.getBounds();
      const list = raw.features.map((f) => f.properties)
        .filter((p) => (!only || only.has(p.slug)) && p.sales > 0 && b.contains([p.lng, p.lat]))
        .sort((a, c) => c.sales - a.sales).slice(0, 5);
      setPopular((prev) => (prev.length === list.length && prev.every((p, i) => p.slug === list[i].slug) ? prev : list));
    };
    const later = () => { if (timer) clearTimeout(timer); timer = setTimeout(update, 250); };
    map.on("moveend", later);
    later();
    return () => { map.off("moveend", later); if (timer) clearTimeout(timer); };
  }, [cardMode, raw, filterSlugs, styleGen]);

  // "Popular buildings in this area": the busiest buildings inside the visible map, so the map is useful without knowing Dubai.
  const [popular, setPopular] = useState<Props3[]>([]);
  const [popularOpen, setPopularOpen] = useState(true);
  const [compare, setCompare] = useState<string[]>([]);
  const [forYou, setForYou] = useState(false);
  const [thinned, setThinned] = useState(false); // zoomed out far enough that only busy buildings are drawn

  // Everything the map event handlers need, current without re-binding them.
  const t = useT();
  const lang = useLang();
  const tRef = useRef(t);
  tRef.current = t;
  const live = useRef({ settings, currency, theme, selected, mode: "buildings" as MapMode, areas: [] as GeoJSON.Feature<GeoJSON.Geometry, MasterAreaProps>[], padH: 0, burjLoaded: false, overlays: DEFAULT_OVERLAYS as Overlays, burj: null as { slug: string } | null, lang: "en" as string, hover: null as string | null, baseKey: null as string | null, restored: false });
  live.current.settings = settings;
  live.current.currency = currency;
  live.current.theme = theme;
  live.current.selected = selected;
  live.current.mode = mode;
  live.current.lang = lang;
  live.current.padH = padH;
  compareOpen.current = compare.length > 0;

  const coloured = useMemo(() => (raw ? colourise(raw.features, settings) : null), [raw, settings]);

  // Other maps (building and community pages): a click goes to the full building page.
  const tileSourceRef = useRef<string | null>(null);
  const paintBurjRef = useRef<() => void>(() => {});
  const open = useCallback((slug: string) => router.push(`/building/${encodeURIComponent(slug)}`), [router]);

  // The main map keeps the visitor on the map. The selection lives in the URL (?building=slug, &view=panel), so a
  // shared link opens the card, and the browser Back button steps back: panel, then card, then the page before.
  const panelPushed = useRef(false);
  const select = useCallback((slug: string, keepView = false) => {
    const sp = new URLSearchParams(window.location.search);
    const had = sp.has("building");
    setHiddenFor(null);
    const v = keepView ? sp.get("view") : null;
    const url = mapUrl(slug, v);
    if (had) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
  }, []);
  const setView = useCallback((v: "card" | "panel") => {
    const slug = new URLSearchParams(window.location.search).get("building");
    if (!slug) return;
    if (v === "panel") {
      panelPushed.current = true;
      window.history.pushState(null, "", mapUrl(slug, "panel"));
    } else if (panelPushed.current) {
      panelPushed.current = false;
      window.history.back();
    } else window.history.replaceState(null, "", mapUrl(slug));
  }, []);
  const deselect = useCallback(() => {
    panelPushed.current = false;
    setHiddenFor(null);
    window.history.replaceState(null, "", mapUrl(null));
  }, []);
  const hideCard = useCallback(() => {
    const slug = new URLSearchParams(window.location.search).get("building");
    if (!slug) return;
    panelPushed.current = false;
    setHiddenFor(slug);
    window.history.replaceState(null, "", mapUrl(slug)); // back to the card view, so reopening starts at the peek
  }, []);
  // Community view: switch Buildings | Communities, and pick or clear a community. Back steps through them.
  const chooseCommunity = useCallback((slug: string | null) => {
    const had = new URLSearchParams(window.location.search).has("community");
    const url = communityUrl(slug);
    if (had || !slug) window.history.replaceState(null, "", url);
    else window.history.pushState(null, "", url);
  }, []);
  const changeMode = useCallback((next: MapMode) => {
    if (next === "communities") {
      setHiddenFor(null);
      setPlace(null);
      window.history.pushState(null, "", communityUrl(null));
      return;
    }
    const sp = new URLSearchParams(window.location.search);
    sp.delete("v");
    sp.delete("community");
    window.history.pushState(null, "", `/map${sp.toString() ? `?${sp}` : ""}`);
  }, []);
  const showCommunityBuildings = useCallback((slug: string) => {
    const sp = new URLSearchParams(window.location.search);
    sp.delete("v");
    sp.delete("community");
    sp.set("f", `master:${slug}`);
    window.history.pushState(null, "", `/map?${sp}`);
  }, []);

  // 1. Read saved choices, then create the map.
  useEffect(() => {
    if (!container.current) return;
    if (!webglAvailable()) {
      setNoWebgl(true);
      return;
    }
    const savedTheme = parseTheme(load(STORE.theme));
    // A shared link can carry the colour layer (?m=yield); it wins over the saved choice.
    const shared = cardMode ? new URLSearchParams(window.location.search).get("m") : null;
    const base = parseSettings(load(STORE.settings));
    setSettings(shared && shared in METRICS ? { ...base, metric: shared as MapSettings["metric"] } : base);
    setTheme(savedTheme);
    setReady(true);
    live.current.theme = savedTheme;
    try {
      const o = JSON.parse(load(STORE.overlays) ?? "{}");
      const ov = { metro: o.metro === true, roads: o.roads === true, landmarks: o.landmarks !== false };
      live.current.overlays = ov;
      setOverlays(ov);
    } catch { /* overlays stay off */ }

    // The Illustrated theme opens on its own tilted coast view, unless this map was given a place to show.
    const saved = cardMode && !focus && !bounds ? readCamera() : null;
    live.current.restored = !!saved;
    const illustratedStart = savedTheme === "illustrated" && !focus && !bounds && !saved;
    const map = new maplibregl.Map({
      container: container.current,
      style: THEMES[savedTheme].styleUrl,
      ...(saved
        ? { center: saved.c, zoom: saved.z, pitch: saved.p, bearing: saved.b }
        : illustratedStart
        ? illustratedCamera(container.current.clientWidth)
        : focus
          ? { center: [focus.lng, focus.lat] as [number, number], zoom: 15.5, pitch: DUBAI_PITCH }
          : { bounds: bounds ?? LAUNCH_BOUNDS, fitBoundsOptions: { padding: 24 }, pitch: DUBAI_PITCH }),
      attributionControl: false,
    });
    mapRef.current = map;
    map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: MAP_ATTRIBUTION }));
    // MapLibre opens the credits as a wide box at first. On a phone that box sits on the colour bar, so it starts as the ⓘ button
    // (the credits stay one tap away, and the page footer repeats them).
    if (container.current.clientWidth < 768) {
      const attrib = container.current.querySelector(".maplibregl-ctrl-attrib");
      attrib?.removeAttribute("open");
      attrib?.classList.remove("maplibregl-compact-show");
    }
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "bottom-right");
    map.on("style.load", () => setStyleGen((g) => g + 1));
    // Says so when the smaller buildings are left out at this zoom.
    const syncZoom = () => setThinned(map.getZoom() < MINOR_FROM_ZOOM);
    map.on("zoom", syncZoom);
    map.on("load", syncZoom);
    if (cardMode) {
      map.on("moveend", () => {
        const c = map.getCenter();
        try { window.sessionStorage.setItem(CAMERA_KEY, JSON.stringify({ c: [c.lng, c.lat], z: map.getZoom(), p: map.getPitch(), b: map.getBearing() })); } catch { /* the view is just not remembered */ }
      });
    }

    // Hover and tap. Touch screens have no hover: a tap shows the card with a "View details" button.
    const canHover = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    // The hover card must never catch the mouse: it opens near the building under the pointer, and a card that steals the
    // pointer makes the canvas see "mouse left", which closed the card and flickered the cursor. Touch cards stay tappable.
    const popup = new maplibregl.Popup({ closeButton: !canHover, closeOnClick: false, offset: 14, maxWidth: "260px", className: canHover ? "dpi-popup dpi-popup-hover" : "dpi-popup" });
    const setHover = (slug: string | null) => {
      const prev = live.current.hover;
      if (prev === slug) return;
      for (const src of DPI_SOURCES) {
        if (!map.getSource(src)) continue;
        if (prev) map.setFeatureState({ source: src, id: prev }, { hover: false });
        if (slug) map.setFeatureState({ source: src, id: slug }, { hover: true });
      }
      live.current.hover = slug;
      paintBurj();
    };
    const loadBurjParts = () => {
      const src = map.getSource("burj-parts") as maplibregl.GeoJSONSource | undefined;
      const ts = tileSourceRef.current;
      if (!src || !ts || map.getZoom() < 13 || live.current.burjLoaded) return;
      const feats = map.querySourceFeatures(ts, { sourceLayer: "building" }) as unknown as GeoJSON.Feature[];
      const parts = burjParts(feats);
      if (parts.features.length) {
        live.current.burjLoaded = true;
        src.setData({ type: "FeatureCollection", features: parts.features });
        // Stop the grey layer drawing the pieces we redraw, so the highlight covers the whole tower.
        const hideRules = parts.hide.map(([h, b]) => ["all", ["==", ["coalesce", ["get", "render_height"], 0], h], ["==", ["coalesce", ["get", "render_min_height"], 0], b]]);
        if (map.getLayer("base-3d")) map.setFilter("base-3d", (hideRules.length ? ["all", ["!", ["has", "hide_3d"]], ["!", ["any", ...hideRules]]] : ["!", ["has", "hide_3d"]]) as FilterSpecification);
      }
    };
    map.on("idle", () => { loadBurjParts(); });
    const paintBurj = () => {
      const b = live.current.burj;
      if (!b || !map.getLayer("burj-3d")) return;
      const th = THEMES[live.current.theme];
      const col = live.current.selected === b.slug ? CYAN : live.current.hover === b.slug ? th.baseHover : th.baseBuilding;
      const on = live.current.selected === b.slug || live.current.hover === b.slug;
      map.setPaintProperty("burj-3d", "fill-extrusion-color", col);
      map.setPaintProperty("burj-3d", "fill-extrusion-opacity", on ? 0.97 : 0.75);
    };
    paintBurjRef.current = paintBurj;
    const burjAt = (point: maplibregl.PointLike): Props3 | undefined => {
      const b = live.current.burj as Props3 | null;
      return b && map.getLayer("burj-3d") && map.queryRenderedFeatures(point, { layers: ["burj-3d"] }).length ? b : undefined;
    };
    const featureAt = (e: MapLayerMouseEvent) => e.features?.[0]?.properties as Props3 | undefined;
    const show = (p: Props3, withButton: boolean) => {
      const { settings: s, currency: c } = live.current;
      popup.setLngLat([p.lng, p.lat]).setDOMContent(card(p, s, c, withButton ? () => open(p.slug) : null, tRef.current)).addTo(map);
    };
    // One handler for the whole map (not one per layer). Our priced buildings sit in three overlapping layers (3D,
    // approximate, zoomed-out columns); per-layer enter/leave events fired against each other as the pointer moved,
    // which flickered the cursor and the card. Here the pointer is hit-tested once per move and the result applied once.
    // A grey vector-tile feature can be a merged block (several buildings joined into one MultiPolygon, or a long
    // complex), and lifting all of it made a whole cluster of neighbours rise at once. So only the single ring under the
    // pointer is lifted, and only when it is the size of one building. Anything bigger is left alone.
    const ringHas = (ring: number[][], x: number, y: number) => {
      let inside = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i], [xj, yj] = ring[j];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
      return inside;
    };
    const oneBuilding = (g: GeoJSON.Geometry, at: maplibregl.LngLat): GeoJSON.Polygon | null => {
      let rings: number[][][] | null = null;
      if (g.type === "Polygon") rings = g.coordinates as number[][][];
      else if (g.type === "MultiPolygon") rings = ((g.coordinates as number[][][][]).find((poly) => ringHas(poly[0], at.lng, at.lat)) ?? null);
      if (!rings || !rings[0]) return null;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const [x, y] of rings[0]) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
      if (maxX - minX > 0.0012 || maxY - minY > 0.0012) return null; // about 130 m: a block, not one building
      return { type: "Polygon", coordinates: rings };
    };
    const setBaseHover = (f: maplibregl.MapGeoJSONFeature | null, at?: maplibregl.LngLat) => {
      const src = map.getSource("base-hover") as maplibregl.GeoJSONSource | undefined;
      if (!src) return;
      const g = f && at && map.getZoom() >= 15 ? oneBuilding(f.geometry as GeoJSON.Geometry, at) : null;
      const key = f && g ? `${JSON.stringify(g.coordinates[0][0])}|${f.properties?.render_height ?? ""}` : null;
      if (key === live.current.baseKey) return;
      live.current.baseKey = key;
      src.setData(f && g
        ? { type: "FeatureCollection", features: [{ type: "Feature", geometry: g, properties: { h: Number(f.properties?.render_height ?? 4), b: Number(f.properties?.render_min_height ?? 0) } }] }
        : EMPTY);
    };
    let leaveTimer: ReturnType<typeof setTimeout> | null = null;
    let prefetchTimer: ReturnType<typeof setTimeout> | null = null;
    const clearHover = () => {
      leaveTimer = null;
      setHover(null);
      setBaseHover(null);
      map.getCanvas().style.cursor = "";
      popup.remove();
    };
    // Community view: the pointer picks areas, not buildings.
    const overArea = (e: { lngLat: maplibregl.LngLat }) => areaAt(live.current.areas, e.lngLat.lng, e.lngLat.lat);
    map.on("mousemove", (e) => {
      if (!canHover) return;
      if (live.current.mode === "communities") {
        if (live.current.hover || live.current.baseKey) clearHover();
        map.getCanvas().style.cursor = overArea(e) ? "pointer" : "";
        return;
      }
      const priced = DPI_LAYERS.filter((l) => map.getLayer(l));
      const hit = priced.length ? map.queryRenderedFeatures(e.point, { layers: priced })[0] : undefined;
      const p = (hit?.properties as Props3 | undefined) ?? burjAt(e.point);
      if (p) {
        if (leaveTimer) { clearTimeout(leaveTimer); leaveTimer = null; }
        setBaseHover(null);
        map.getCanvas().style.cursor = "pointer"; // a priced building: it opens a page
        if (live.current.hover !== p.slug) {
          setHover(p.slug);
          if (p.slug === live.current.selected) popup.remove(); else show(p, false);
          // Light preview: fetch the card's figures while the pointer rests on a building, so the click opens it at once.
          if (cardMode) { const slug = p.slug; if (prefetchTimer) clearTimeout(prefetchTimer); prefetchTimer = setTimeout(() => { fetchCard(slug, lang).catch(() => {}); }, 200); }
        }
        return;
      }
      // A named place: a pointer, and its card on click.
      if (venueAt(map, e.point)) {
        if (leaveTimer) { clearTimeout(leaveTimer); leaveTimer = null; }
        setHover(null);
        setBaseHover(null);
        popup.remove();
        map.getCanvas().style.cursor = "pointer";
        return;
      }
      // Not a priced building. The grey OpenStreetMap buildings around ours lift on hover too, so every building
      // reacts the same way, but they have no figures and no page: no card and no pointer cursor.
      const base = map.getLayer("base-hover-3d") && map.getLayer("base-3d") ? map.queryRenderedFeatures(e.point, { layers: ["base-3d"] })[0] : undefined;
      if (base) {
        if (leaveTimer) { clearTimeout(leaveTimer); leaveTimer = null; }
        setHover(null);
        popup.remove();
        map.getCanvas().style.cursor = "pointer"; // opens the "no data yet" card
        setBaseHover(base, e.lngLat);
        return;
      }
      // Empty ground: clear after a short grace, so a building edge or a one-frame miss does not flicker.
      if ((live.current.hover || live.current.baseKey) && !leaveTimer) leaveTimer = setTimeout(clearHover, 90);
    });
    map.getCanvas().addEventListener("mouseleave", () => {
      if (canHover) clearHover();
    });
    // Several buildings can sit on one spot (towers of one project that only have a shared, approximate position, or a
    // tower and its podium): the top one would win every click and the rest could never be opened. When a click lands
    // on such a stack, a short list lets the visitor pick which building they mean.
    const chooser = new maplibregl.Popup({ closeButton: true, closeOnClick: true, offset: 14, maxWidth: "260px", className: "dpi-popup" });
    const stackAt = (point: maplibregl.PointLike, top: Props3, layers: string[]): Props3[] => {
      const seen = new Map<string, Props3>();
      for (const q of map.queryRenderedFeatures(point, { layers })) {
        const pr = q.properties as Props3 | undefined;
        if (!pr || seen.has(pr.slug)) continue;
        const dx = (pr.lng - top.lng) * 100_900, dy = (pr.lat - top.lat) * 110_574; // metres, good enough at Dubai's latitude
        if (Math.hypot(dx, dy) <= 30) seen.set(pr.slug, pr);
      }
      return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    };
    const chooseFrom = (list: Props3[], pick: (p: Props3) => void) => {
      const el = document.createElement("div");
      el.className = "dpi-card";
      const title = document.createElement("div");
      title.className = "dpi-card-title";
      title.textContent = tRef.current("{n} buildings here. Choose one.").replace("{n}", String(list.length));
      el.append(title);
      const ul = document.createElement("div");
      ul.style.cssText = "margin-top:6px;display:grid;gap:2px;max-height:200px;overflow:auto";
      for (const b of list) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = b.name;
        btn.style.cssText = "text-align:start;padding:6px 8px;border-radius:6px;font-size:13px;background:var(--grid);cursor:pointer";
        btn.addEventListener("click", () => { chooser.remove(); pick(b); });
        ul.append(btn);
      }
      el.append(ul);
      chooser.setLngLat([list[0].lng, list[0].lat]).setDOMContent(el).addTo(map);
    };
    // The card of a named place (a mall, a hotel, an arena).
    const venuePopup = new maplibregl.Popup({ closeButton: true, closeOnClick: false, offset: 12, maxWidth: "240px", className: "dpi-popup" });
    venuePopupRef.current = venuePopup;
    map.on("click", (e) => {
      chooser.remove();
      venuePopup.remove();
      if (live.current.mode === "communities") {
        popup.remove();
        setPlace(null);
        const hit = overArea(e);
        if (hit) chooseCommunity(hit.properties.slug);
        else if (new URLSearchParams(window.location.search).has("community")) chooseCommunity(null);
        return;
      }
      // A villa cluster ring wins over whatever lies beneath it.
      const vl = cardMode ? VILLA_LAYERS.filter((l) => map.getLayer(l)) : [];
      const vhit = vl.length ? map.queryRenderedFeatures(e.point, { layers: vl })[0] : undefined;
      if (vhit) {
        popup.remove();
        setPlace(null);
        const at = vhit.properties as { slug: string };
        setViaFootprint(null);
        const url = villaUrl(at.slug);
        if (new URLSearchParams(window.location.search).has("villa")) window.history.replaceState(null, "", url);
        else window.history.pushState(null, "", url);
        return;
      }
      if (cardMode && new URLSearchParams(window.location.search).has("villa")) window.history.replaceState(null, "", villaUrl(null));
      const layers = DPI_LAYERS.filter((l) => map.getLayer(l));
      const f = layers.length ? map.queryRenderedFeatures(e.point, { layers })[0] : undefined;
      const p = (f?.properties as Props3 | undefined) ?? burjAt(e.point);
      if (p && layers.length) {
        const stack = stackAt(e.point, p, layers);
        if (stack.length > 1) {
          setPlace(null);
          popup.remove();
          chooseFrom(stack, (b) => {
            if (cardMode) select(b.slug, true);
            else if (canHover) open(b.slug);
            else { setHover(b.slug); show(b, true); }
          });
          return;
        }
      }
      if (!p) {
        if (!canHover) {
          setHover(null);
          popup.remove();
        }
        // A named place wins over the grey building under it, never over one of our priced buildings.
        const venue = venueAt(map, e.point);
        if (venue) {
          popup.remove();
          setPlace(null);
          setBaseHover(null);
          const asOf = venuesRef.current?.meta.asOf ?? "";
          venuePopup.setLngLat(venue.lngLat).setDOMContent(venueCard(venue.props, asOf, live.current.lang === "ar", tRef.current, asOf ? day(asOf) : "")).addTo(map);
          return;
        }
        // A grey building: no record in our database, but it still opens a card that says so.
        const base = map.getLayer("base-3d") ? map.queryRenderedFeatures(e.point, { layers: ["base-3d"] })[0] : undefined;
        // A grey building inside a villa project's area opens that project's card (the figures are for the whole project).
        const inArea = base && cardMode ? clusterAt(villasRef.current, e.lngLat.lng, e.lngLat.lat) : null;
        if (inArea) {
          popup.remove();
          setPlace(null);
          setBaseHover(null);
          setViaFootprint(inArea.slug);
          const url = villaUrl(inArea.slug);
          if (new URLSearchParams(window.location.search).has("villa")) window.history.replaceState(null, "", url);
          else window.history.pushState(null, "", url);
          return;
        }
        if (base) {
          setBaseHover(base, e.lngLat);
          setPlace({ lng: e.lngLat.lng, lat: e.lngLat.lat, height: tileHeight(base.properties?.render_height) });
          if (cardMode && new URLSearchParams(window.location.search).has("building")) {
            panelPushed.current = false;
            setHiddenFor(null);
            window.history.replaceState(null, "", mapUrl(null));
          }
        } else setPlace(null);
        return;
      }
      setPlace(null);
      if (cardMode) {
        popup.remove();
        select(p.slug, true);
      } else if (canHover) open(p.slug);
      else {
        setHover(p.slug);
        show(p, true);
      }
    });

    if (cardMode) {
      fetch("/api/villa-clusters")
        .then((r) => (r.ok ? r.json() : null))
        .then((geo: { features?: { geometry: { coordinates: [number, number] }; properties: { slug: string; name: string; kind: ClusterKind; plots?: number | null } }[] } | null) => {
          if (geo?.features?.length) setVillas(geo.features.map((f) => ({ slug: f.properties.slug, name: f.properties.name, kind: f.properties.kind, lng: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], plots: f.properties.plots })));
        })
        .catch(() => {});
      for (const l of VILLA_LAYERS) {
        map.on("mouseenter", l, () => { map.getCanvas().style.cursor = "pointer"; });
        map.on("mouseleave", l, () => { map.getCanvas().style.cursor = ""; });
      }
    }
    if (cardMode) {
      fetch(VENUES_URL)
        .then((r) => (r.ok ? r.json() : null))
        .then((geo: Venues | null) => { if (geo?.features?.length) setVenues(geo); })
        .catch(() => {});
    }
    fetch("/api/buildings")
      .then((r) => (r.ok ? r.json() : null))
      .then((geo: Collection | null) => {
        if (geo?.features?.length) setRaw(geo);
      })
      .catch(() => {})
      .finally(() => setDataDone(true));

    return () => {
      popup.remove();
      chooser.remove();
      venuePopup.remove();
      map.remove();
      mapRef.current = null;
    };
    // The map is created once per mount; focus/bounds only set the first view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 2. Theme change: swap the basemap style; step 3 then redraws our layers on it.
  const appliedTheme = useRef<ThemeId | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (appliedTheme.current === null) {
      appliedTheme.current = theme; // the style the map was created with
      return;
    }
    if (appliedTheme.current === theme) return;
    appliedTheme.current = theme;
    map.setStyle(THEMES[theme].styleUrl, { diff: false }); // full reload, so "style.load" fires and step 3 redraws
    // Choosing Illustrated on the main map also moves to its coast view; maps given a place stay where they are.
    if (theme === "illustrated" && !focus && !bounds) goToIllustratedView(map);
    // focus/bounds only set the first view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme, ready]);

  // Landmark tags for the Illustrated theme. They are page elements, so they outlive style swaps and are
  // added or removed here rather than with the map layers.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || theme !== "illustrated") return;
    return showLandmarks(map, maplibregl.Marker);
  }, [theme, ready]);

  // Name labels for every master community. Page elements (not map text), so Arabic joins up and a tap can open the community.
  const [areas, setAreas] = useState<GeoJSON.FeatureCollection | null>(null);
  useEffect(() => {
    fetch("/api/master-areas").then((r) => (r.ok ? r.json() : null)).then((g) => { if (g?.features?.length) setAreas(g); }).catch(() => {});
  }, []);
  useEffect(() => {
    live.current.areas = (areas?.features ?? []) as GeoJSON.Feature<GeoJSON.Geometry, MasterAreaProps>[];
  }, [areas]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !areas) return;
    const rtl = lang === "ar";
    const communities = mode === "communities";
    const areaPopup = new maplibregl.Popup({ closeButton: true, closeOnClick: true, offset: 10, maxWidth: "240px", className: "dpi-popup" });
    const items = areas.features.map((f) => {
      const p = f.properties as MasterAreaProps;
      const el = document.createElement("button");
      el.type = "button";
      el.className = "dpi-area-label";
      if (communities) el.classList.add("is-community");
      if (communities && p.slug === communitySlug) el.classList.add("is-selected");
      el.textContent = rtl && p.nameAr ? p.nameAr : p.name;
      el.setAttribute("aria-label", el.textContent);
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        if (communities) { chooseCommunity(p.slug); return; }
        map.fitBounds(p.bbox, { padding: { top: 90, bottom: 160, left: 40, right: 40 }, maxZoom: 15, pitch: map.getPitch(), duration: 800 });
        const tt = tRef.current;
        const box = document.createElement("div");
        box.className = "dpi-card";
        const title = document.createElement("div");
        title.className = "dpi-card-title";
        title.textContent = el.textContent;
        const sub = document.createElement("div");
        sub.className = "dpi-card-sub";
        sub.textContent = [tt("{n} buildings", { n: p.buildings }), p.official || p.launch ? tt("Official area outline") : tt("Approximate outline round its buildings")].join(" · ");
        const a = document.createElement("a");
        a.className = "link";
        a.href = `/community/${p.slug}`;
        a.textContent = tt("Open community page");
        a.style.display = "inline-block";
        a.style.marginTop = "6px";
        box.append(title, sub, a);
        areaPopup.setLngLat([p.lng, p.lat]).setDOMContent(box).addTo(map);
      });
      return { p, marker: new maplibregl.Marker({ element: el }).setLngLat([p.lng, p.lat]).addTo(map), el };
    });
    const sync = () => {
      const z = map.getZoom();
      // Community view names every community from a little further out, and keeps them while zoomed in; the picked one is always named.
      for (const { p, el } of items) el.style.display = (communities ? p.slug === communitySlug || (z >= p.labelZoom - 1 && z < 17.5) : z >= p.labelZoom && z < 15.5) ? "" : "none";
    };
    // Area names step aside for anything more important drawn over them: the docked sheet, the selected tower's tag, the nearby pins
    // and their labels, the zoom tools, and each other (the broader area, shown from further out, wins).
    const ranked = [...items].sort((a, b) => a.p.labelZoom - b.p.labelZoom);
    const hit = (a: DOMRect, b: DOMRect) => a.left < b.right + 4 && a.right > b.left - 4 && a.top < b.bottom + 4 && a.bottom > b.top - 4;
    const declutter = () => {
      const root = map.getContainer().closest("main") ?? document;
      const fixed = [...root.querySelectorAll<HTMLElement>("[role=dialog], .dpi-selected-tag, .dpi-dist, .dpi-pin, .maplibregl-ctrl-group, [data-map-legend], [data-map-legend-chip], [data-colour-bar]")]
        .map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
      const kept: DOMRect[] = [];
      for (const { p, el } of ranked) {
        if (el.style.display === "none") continue;
        el.style.visibility = "";
        const r = el.getBoundingClientRect();
        const keep = !(p.slug === communitySlug && communities) && (fixed.some((f) => hit(r, f)) || kept.some((k) => hit(r, k)));
        if (keep) el.style.visibility = "hidden"; else kept.push(r);
      }
    };
    let raf = 0;
    const later = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(declutter); };
    const sync2 = () => { sync(); later(); };
    sync2();
    map.on("zoom", sync2);
    map.on("moveend", later);
    map.on("idle", later);
    const mo = new MutationObserver(later);
    mo.observe(map.getCanvasContainer(), { childList: true });
    const t1 = setTimeout(later, 600), t2 = setTimeout(later, 2200);
    return () => { map.off("zoom", sync2); map.off("moveend", later); map.off("idle", later); mo.disconnect(); clearTimeout(t1); clearTimeout(t2); cancelAnimationFrame(raf); areaPopup.remove(); items.forEach((i) => i.marker.remove()); };
  }, [ready, areas, lang, mode, communitySlug]);

  // 3. Our layers on the current style: grey 3D city, launch outlines, coloured buildings.
  useEffect(() => {
    const map = mapRef.current;
    // No isStyleLoaded() check: it stays false while basemap tiles are still loading, which would skip our layers
    // for good. "style.load" (which bumps styleGen) already means the style can take new layers.
    if (!map || !styleGen || !map.getStyle()) return;
    const t = THEMES[live.current.theme];

    if (!map.getLayer("base-3d")) {
      // The styles ship flat building footprints; draw them extruded, in the theme's neutral colour.
      let tileSource: string | null = null;
      for (const layer of map.getStyle().layers ?? []) {
        if ("source-layer" in layer && layer["source-layer"] === "building") {
          tileSource = layer.source;
          map.setLayoutProperty(layer.id, "visibility", "none");
        }
      }
      if (tileSource) map.addLayer({
        id: "base-3d",
        type: "fill-extrusion",
        source: tileSource,
        "source-layer": "building",
        minzoom: 13,
        // Same rule as the basemap's own 3D layer: a whole-complex outline (hide_3d) is skipped, because its separate
        // parts are drawn instead. Without this the outline is drawn on top of its towers, and hovering any one of them
        // lifted the whole outline: a slab over its neighbours.
        filter: ["!", ["has", "hide_3d"]],
        paint: {
          "fill-extrusion-color": t.baseBuilding,
          "fill-extrusion-height": ["coalesce", ["get", "render_height"], 4],
          "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
          "fill-extrusion-opacity": 0.75,
        },
      });
      // Burj Khalifa: its real stepped parts (from the basemap), redrawn only while hovered or selected (see lib/burj.ts).
      if (!map.getSource("burj-parts")) { map.addSource("burj-parts", { type: "geojson", data: EMPTY }); live.current.burjLoaded = false; }
      map.addLayer({
        id: "burj-3d",
        type: "fill-extrusion",
        source: "burj-parts",
        paint: {
          "fill-extrusion-color": t.baseBuilding,
          "fill-extrusion-height": ["get", "h"],
          "fill-extrusion-base": ["get", "b"],
          "fill-extrusion-opacity": 0.75,
        },
      });
      tileSourceRef.current = tileSource;
      // The basemap labels each islet of The World with a city or country name ("Johannesburg"); hide those labels.
      for (const { id, filter } of islandLabelFilters(map.getStyle().layers as Parameters<typeof islandLabelFilters>[0])) {
        try { map.setFilter(id, filter as never); } catch { /* a style without this layer */ }
      }
      // Metro and highway overlays (off until switched on in the map settings), drawn under the buildings.
      if (tileSource) addTransitLayers(map, tileSource, "base-3d", live.current.overlays);
      // The building under the pointer, when it is one of ours-without-figures: drawn again, taller, in a highlight colour.
      if (tileSource && !map.getSource("base-hover")) {
        map.addSource("base-hover", { type: "geojson", data: EMPTY });
        map.addLayer({
          id: "base-hover-3d",
          type: "fill-extrusion",
          source: "base-hover",
          paint: {
            "fill-extrusion-color": t.baseHover,
            "fill-extrusion-height": ["+", ["*", ["get", "h"], 1.2], 25],
            "fill-extrusion-base": ["get", "b"],
            "fill-extrusion-opacity": 0.9,
            "fill-extrusion-vertical-gradient": true,
          },
        });
      }
    }

    if (!map.getSource("communities")) {
      map.addSource("communities", { type: "geojson", data: "/data/dubai_communities.geojson" });
      const isLaunch: ExpressionSpecification = ["in", ["get", "code"], ["literal", [...LAUNCH_CODES]]];
      map.addLayer({ id: "launch-communities-fill", type: "fill", source: "communities", filter: isLaunch, maxzoom: 14, paint: { "fill-color": t.outline, "fill-opacity": 0.08 } });
      map.addLayer({ id: "launch-communities-line", type: "line", source: "communities", filter: isLaunch, paint: { "line-color": t.outline, "line-width": 1.5, "line-opacity": 0.8 } });
    }

    // Every other master community: its official area when it is exactly one, else a dashed outline round its buildings.
    if (!map.getSource("master-areas")) {
      map.addSource("master-areas", { type: "geojson", data: "/api/master-areas" });
      const other: ExpressionSpecification = ["!", ["get", "launch"]];
      const approx: ExpressionSpecification = ["all", other, ["!", ["get", "official"]]];
      map.addLayer({ id: "master-areas-fill", type: "fill", source: "master-areas", filter: other, maxzoom: 14, paint: { "fill-color": t.outline, "fill-opacity": 0.05 } });
      map.addLayer({ id: "master-areas-line-official", type: "line", source: "master-areas", filter: ["all", other, ["get", "official"]], paint: { "line-color": t.outline, "line-width": 1.2, "line-opacity": 0.7 } });
      map.addLayer({ id: "master-areas-line-approx", type: "line", source: "master-areas", filter: approx, paint: { "line-color": t.outline, "line-width": 1.2, "line-opacity": 0.7, "line-dasharray": [3, 2] } });
    }

    // The community picked in the Communities view: a soft fill and a clear outline, at every zoom.
    if (!map.getSource("community-selected")) {
      map.addSource("community-selected", { type: "geojson", data: EMPTY });
      map.addLayer({ id: "community-selected-fill", type: "fill", source: "community-selected", paint: { "fill-color": "#0891b2", "fill-opacity": 0.14 } });
      map.addLayer({ id: "community-selected-line", type: "line", source: "community-selected", layout: { "line-join": "round" }, paint: { "line-color": "#0891b2", "line-width": 3, "line-opacity": 0.95 } });
    }

    if (!map.getSource("dpi-footprints")) {
      map.addSource("dpi-footprints", { type: "geojson", data: EMPTY, promoteId: "slug" });
      map.addSource("dpi-columns", { type: "geojson", data: EMPTY, promoteId: "slug" });
      const active: ExpressionSpecification = ["any", ["boolean", ["feature-state", "hover"], false], ["boolean", ["feature-state", "selected"], false]];
      // The selected building turns cyan, whatever the colour scheme, so it is the one thing that cannot be missed.
      const colour: ExpressionSpecification = ["case", ["boolean", ["feature-state", "selected"], false], CYAN, active, ["get", "_tint"], ["get", "_color"]];
      // 4 m above the grey basemap tower: closer than that, the two roofs flicker as red and grey stripes.
      // The hovered or selected building grows 20% taller (and at least 25 m) so it stands out from its neighbours.
      const height: ExpressionSpecification = ["case", active, ["+", ["*", ["get", "height"], 1.2], 25], ["+", ["get", "height"], 4]];
      const extrusion = (id: string, approx: boolean, opacity: number) => map.addLayer({
        id,
        type: "fill-extrusion",
        source: "dpi-footprints",
        minzoom: BLOCK_FULL_ZOOM,
        filter: ["==", ["get", "approx"], approx],
        paint: {
          "fill-extrusion-color": colour,
          "fill-extrusion-height": height,
          "fill-extrusion-base": 0,
          // Fade in as the columns fade out, so zooming in turns each column into its real building.
          "fill-extrusion-opacity": ["interpolate", ["linear"], ["zoom"], BLOCK_FULL_ZOOM, 0, SHAPE_FULL_ZOOM, opacity],
          "fill-extrusion-vertical-gradient": true,
        },
      });
      extrusion("dpi-3d", false, 0.95);
      extrusion("dpi-3d-approx", true, 0.6); // approximate positions: see-through, and said so on the card
      // Zoomed out, footprints are too small to see: each building is a coloured column at its position instead.
      for (const [id, minzoom] of [["dpi-columns", 0], ["dpi-columns-minor", MINOR_FROM_ZOOM]] as const) {
        map.addLayer({
          id,
          type: "fill-extrusion",
          source: "dpi-columns",
          minzoom,
          maxzoom: BLOCK_END_ZOOM,
          paint: {
            "fill-extrusion-color": colour,
            "fill-extrusion-height": height,
            "fill-extrusion-base": 0,
            "fill-extrusion-opacity": ["interpolate", ["linear"], ["zoom"], BLOCK_FULL_ZOOM, 0.95, BLOCK_END_ZOOM, 0],
            "fill-extrusion-vertical-gradient": true,
          },
        });
      }
    }

    // Glow round the selected building's footprint: a wide soft line under a crisp one.
    if (!map.getSource("dpi-selected")) {
      map.addSource("dpi-selected", { type: "geojson", data: EMPTY });
      map.addLayer({ id: "dpi-selected-glow", type: "line", source: "dpi-selected", layout: { "line-join": "round" }, paint: { "line-color": CYAN, "line-width": 9, "line-blur": 5, "line-opacity": 0.4 } });
      map.addLayer({ id: "dpi-selected-line", type: "line", source: "dpi-selected", layout: { "line-join": "round" }, paint: { "line-color": "#ecfeff", "line-width": 2.5, "line-opacity": 0.95 } });
    }

    // Villa and townhouse clusters: no dot. The project is drawn as its name (text) and, once picked, as all its villas in amber.
    // The name is also the tap target, and the invisible circle gives a finger-sized one.
    if (!map.getSource("dpi-villas")) {
      const font = (map.getStyle().layers ?? []).find((l) => l.type === "symbol" && (l as LayerSpecification & { layout?: Record<string, unknown> }).layout?.["text-font"]) as
        | (LayerSpecification & { layout?: Record<string, unknown> }) | undefined;
      const textFont = (font?.layout?.["text-font"] as string[] | undefined) ?? ["Noto Sans Regular"];
      map.addSource("dpi-villas", { type: "geojson", data: EMPTY });
      map.addLayer({ id: "dpi-villas", type: "circle", source: "dpi-villas", minzoom: 13, paint: {
        "circle-radius": 16, "circle-color": "#ffffff", "circle-opacity": 0, "circle-pitch-alignment": "viewport" } });
      // The small map on a cluster's own page has no card to open: it keeps one marker for the middle of the project.
      map.addLayer({ id: "dpi-villas-focus", type: "circle", source: "dpi-villas", filter: ["==", ["get", "slug"], ""], paint: {
        "circle-radius": 7, "circle-color": "#ffffff", "circle-stroke-color": "#d97706", "circle-stroke-width": 3, "circle-pitch-alignment": "viewport" } });
      map.addLayer({ id: "dpi-villas-label", type: "symbol", source: "dpi-villas", minzoom: 14, layout: {
        "text-field": ["get", "name"], "text-font": textFont, "text-size": ["interpolate", ["linear"], ["zoom"], 14, 11, 17, 14],
        "text-max-width": 8, "text-padding": 4, "text-allow-overlap": false, "text-pitch-alignment": "viewport" }, paint: {
        "text-color": "#92400e", "text-halo-color": "#ffffff", "text-halo-width": 1.6 } });
    }

    // Location mode: restrained straight lines to the nearest places, coloured by kind. Compared buildings get an amber outline.
    if (!map.getSource("dpi-nearby")) {
      map.addSource("dpi-nearby", { type: "geojson", data: EMPTY });
      map.addLayer({ id: "dpi-nearby-glow", type: "line", source: "dpi-nearby", layout: { "line-cap": "round" }, paint: { "line-color": ["get", "colour"], "line-width": 6, "line-blur": 3, "line-opacity": 0.22 } });
      map.addLayer({ id: "dpi-nearby-line", type: "line", source: "dpi-nearby", layout: { "line-cap": "round" }, paint: { "line-color": ["get", "colour"], "line-width": 3 } });
    }
    if (!map.getSource("dpi-compare")) {
      map.addSource("dpi-compare", { type: "geojson", data: EMPTY });
      map.addLayer({ id: "dpi-compare-line", type: "line", source: "dpi-compare", paint: { "line-color": "#fbbf24", "line-width": 3, "line-opacity": 0.95 } });
    }

    // Illustrated recolours the basemap and the grey city only; the coloured data buildings above stay as they are.
    if (live.current.theme === "illustrated") applyIllustratedOverrides(map);
  }, [styleGen]);

  // 4. Data and colours into the layers, legend filters, selection.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleGen || !coloured) return;
    const fp = map.getSource("dpi-footprints") as maplibregl.GeoJSONSource | undefined;
    const cols = map.getSource("dpi-columns") as maplibregl.GeoJSONSource | undefined;
    if (!fp || !cols) return;
    live.current.burj = (coloured.features.find((f) => isBurjKhalifa(f.properties))?.properties as { slug: string } | undefined) ?? null;
    paintBurjRef.current();
    fp.setData({
      type: "FeatureCollection",
      features: coloured.features.map((f) => (isBurjKhalifa(f.properties) ? { ...f, properties: { ...f.properties, landmark: true } } : f)),
    } as GeoJSON.FeatureCollection);
    cols.setData({
      type: "FeatureCollection",
      features: coloured.features.map((f) => ({ type: "Feature", geometry: square(f.properties.lng, f.properties.lat, COLUMN_HALF_M), properties: f.properties })),
    } as GeoJSON.FeatureCollection);
  }, [coloured, styleGen]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleGen) return;
    const notHidden: ExpressionSpecification = ["!", ["in", ["get", "_cls"], ["literal", hidden]]];
    const show: ExpressionSpecification = filterSlugs ? ["all", notHidden, ["in", ["get", "slug"], ["literal", filterSlugs]]] : notHidden;
    for (const id of DPI_LAYERS) {
      if (!map.getLayer(id)) continue;
      const base: FilterSpecification | null = id === "dpi-columns" ? [">=", ["get", "sales"], BUSY_SALES]
        : id === "dpi-columns-minor" ? ["<", ["get", "sales"], BUSY_SALES]
        : ["all", ["==", ["get", "approx"], id === "dpi-3d-approx"], ["!", ["boolean", ["get", "landmark"], false]]];
      map.setFilter(id, (base ? ["all", base, show] : show) as FilterSpecification);
      // Quiet buildings are left out when zoomed far out, but never when they are what was asked for.
      if (id === "dpi-columns-minor") map.setLayerZoomRange(id, filterSlugs ? 0 : MINOR_FROM_ZOOM, map.getLayer(id)!.maxzoom ?? 24);
    }
    // Zoom to the matches the first time a search is applied.
    if (filterSlugs && raw && lastFit.current !== mapFilter?.key) {
      lastFit.current = mapFilter?.key ?? null;
      const set = new Set(filterSlugs);
      const pts = raw.features.filter((f) => set.has(f.properties.slug));
      if (pts.length) {
        const b = new maplibregl.LngLatBounds();
        pts.forEach((f) => b.extend([f.properties.lng, f.properties.lat]));
        const wide = window.matchMedia("(min-width: 768px)").matches;
        // A typed question leaves an answer card on screen, so the matches are framed below it (above it on a phone).
        const asked = mapFilter?.key.startsWith("q:") || mapFilter?.key.startsWith("master:");
        const padding = wide ? (asked ? { top: 330, bottom: 90, left: 130, right: 80 } : 80) : { top: asked ? 190 : 110, bottom: asked ? 260 : 90, left: asked ? 70 : 30, right: 30 };
        map.fitBounds(b, { padding, maxZoom: 15, duration: 900 });
      }
    }
    if (!filterSlugs && !mapFilter) lastFit.current = null;
  }, [hidden, styleGen, filterSlugs, mapFilter?.key, raw]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleGen || !coloured) return;
    for (const src of DPI_SOURCES) {
      if (!map.getSource(src)) continue;
      map.removeFeatureState({ source: src });
      if (selected) map.setFeatureState({ source: src, id: selected }, { selected: true });
    }
    live.current.hover = null;
    paintBurjRef.current();
  }, [selected, coloured, styleGen]);

  // Villa clusters: the points, the selected one, hidden in the Communities view, and a move to the one picked from search.
  useEffect(() => {
    const map = mapRef.current;
    const src = map?.getSource("dpi-villas") as maplibregl.GeoJSONSource | undefined;
    if (!map || !styleGen || !src) return;
    const dot: VillaPoint[] = focusDot && focus ? [{ slug: "", name: "", kind: "villa", lng: focus.lng, lat: focus.lat }] : villas;
    src.setData({ type: "FeatureCollection", features: dot.map((v) => ({ type: "Feature", geometry: { type: "Point", coordinates: [v.lng, v.lat] }, properties: { slug: v.slug, name: v.name, kind: v.kind } })) });
  }, [villas, styleGen, focusDot, focus?.lng, focus?.lat]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleGen) return;
    for (const l of [...VILLA_LAYERS, "dpi-villas-label", "dpi-villas-focus"]) if (map.getLayer(l)) map.setLayoutProperty(l, "visibility", mode === "buildings" ? "visible" : "none");
  }, [villaSlug, mode, styleGen]);
  // The footprints inside the selected project's area are tinted amber, so it is clear which buildings the card is about.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleGen) return;
    const clear = () => { (map.getSource("villa-area") as maplibregl.GeoJSONSource | undefined)?.setData(EMPTY); };
    if (!villa || mode !== "buildings") { clear(); return; }
    if (!map.getSource("villa-area")) {
      map.addSource("villa-area", { type: "geojson", data: EMPTY });
      map.addLayer({ id: "villa-area-3d", type: "fill-extrusion", source: "villa-area", paint: {
        "fill-extrusion-color": "#f59e0b", "fill-extrusion-height": ["+", ["get", "h"], 0.6], "fill-extrusion-base": ["get", "b"], "fill-extrusion-opacity": 0.8 } }, map.getLayer("dpi-venues-3") ? "dpi-venues-3" : undefined);
    }
    let timer: ReturnType<typeof setTimeout> | null = null;
    const reach = clusterReachM(villa.plots, villa.kind);
    const paint = () => {
      const src = map.getSource("villa-area") as maplibregl.GeoJSONSource | undefined;
      if (!src || !tileSourceRef.current || !map.getLayer("base-3d") || map.getZoom() < 14) return;
      const seen = new Set<string>();
      const found: { lng: number; lat: number; rings: GeoJSON.Position[][]; h: number; b: number }[] = [];
      // Every footprint in the loaded tiles (not only the padded part of the view that is above the card).
      const all = map.querySourceFeatures(tileSourceRef.current ?? "", { sourceLayer: "building", filter: ["!", ["has", "hide_3d"]] });
      for (const f of all) {
        const g = f.geometry;
        // One tile feature can hold many buildings (a MultiPolygon): test each building on its own.
        const polys: GeoJSON.Position[][][] = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
        const h = Number(f.properties?.render_height ?? 4);
        if (h > VILLA_MAX_HEIGHT_M) continue; // a tower inside the area is not one of the villas
        for (const rings of polys) {
          const ring = rings[0];
          const [x, y] = ring[0];
          if (metresBetween(x, y, villa.lng, villa.lat) > reach + 60) continue;
          const key = `${x.toFixed(6)},${y.toFixed(6)}`;
          if (seen.has(key)) continue; // the same building cut by a tile edge, or listed in two tiles
          seen.add(key);
          if (ringAreaM2(ring) > VILLA_MAX_FOOTPRINT_M2) continue;
          const n = Math.max(1, ring.length - 1);
          const lng = ring.slice(0, n).reduce((a, p) => a + p[0], 0) / n, lat = ring.slice(0, n).reduce((a, p) => a + p[1], 0) / n;
          found.push({ lng, lat, rings, h, b: Number(f.properties?.render_min_height ?? 0) });
        }
      }
      // The whole project as one: every villa that belongs to it, not only the ones near the dot.
      const mine = clusterMembers(villasRef.current, villa, found);
      const features: GeoJSON.Feature[] = mine.map((m) => ({ type: "Feature", geometry: { type: "Polygon", coordinates: m.rings }, properties: { h: m.h, b: m.b } }));
      if (features.length === lastCount && map.getZoom() === lastZoom) return; // nothing new: do not redraw (setData would re-trigger idle)
      lastCount = features.length; lastZoom = map.getZoom();
      src.setData({ type: "FeatureCollection", features });
    };
    let lastCount = -1, lastZoom = -1;
    const later = () => { if (timer) clearTimeout(timer); timer = setTimeout(paint, 250); };
    map.on("moveend", later);
    map.on("idle", later); // tiles arrive after the move ends
    later();
    return () => { map.off("moveend", later); map.off("idle", later); if (timer) clearTimeout(timer); };
  }, [villa, mode, styleGen]);
  const movedToVilla = useRef<string | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !villa || !dataDone || movedToVilla.current === villa.slug) return;
    const wide = window.matchMedia("(min-width: 768px)").matches;
    // After the building selection effect has reset the padding, so this move is not cut short.
    const timer = setTimeout(() => {
      movedToVilla.current = villa.slug;
      map.easeTo({ center: [villa.lng, villa.lat], zoom: Math.max(map.getZoom(), 14.5), duration: 700, padding: wide ? { top: 0, bottom: 0, left: 0, right: 420 } : { top: 0, bottom: Math.round(window.innerHeight * 0.55), left: 0, right: 0 } });
    }, 350);
    return () => clearTimeout(timer);
  }, [villa, dataDone]);
  useEffect(() => { if (!villaSlug) movedToVilla.current = null; }, [villaSlug]);

  // Named places, drawn above the buildings. Out of the way in the Communities view and while the nearby lines are on.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleGen || !venues) return;
    const on = overlays.landmarks && mode === "buildings" && !nearby;
    addVenueLayers(map, venues, THEMES[live.current.theme].dark);
    setVenueVisibility(map, on);
    if (!on) venuePopupRef.current?.remove();
  }, [venues, overlays.landmarks, mode, nearby, styleGen]);

  // Phones: with a community card open, the left tool rail and Guide button step aside, like they do for a building.
  useEffect(() => {
    document.documentElement.toggleAttribute("data-community-selected", !!communitySlug);
    return () => document.documentElement.removeAttribute("data-community-selected");
  }, [communitySlug]);

  // Community view: buildings stay as quiet context, every community area gets a visible fill, and the picked one is outlined.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !styleGen) return;
    const communities = mode === "communities";
    const k = communities ? 0.4 : 1;
    const fade = (z0: number, o0: number, z1: number, o1: number): ExpressionSpecification => ["interpolate", ["linear"], ["zoom"], z0, o0 * k, z1, o1 * k];
    const set = (id: string, prop: string, v: unknown) => { if (map.getLayer(id)) map.setPaintProperty(id, prop, v as never); };
    set("dpi-3d", "fill-extrusion-opacity", fade(BLOCK_FULL_ZOOM, 0, SHAPE_FULL_ZOOM, 0.95));
    set("dpi-3d-approx", "fill-extrusion-opacity", fade(BLOCK_FULL_ZOOM, 0, SHAPE_FULL_ZOOM, 0.6));
    for (const id of ["dpi-columns", "dpi-columns-minor"]) set(id, "fill-extrusion-opacity", fade(BLOCK_FULL_ZOOM, 0.95, BLOCK_END_ZOOM, 0));
    set("launch-communities-fill", "fill-opacity", communities ? 0.16 : 0.08);
    set("master-areas-fill", "fill-opacity", communities ? 0.14 : 0.05);
    for (const id of ["master-areas-line-official", "master-areas-line-approx", "launch-communities-line"]) set(id, "line-width", communities ? 2 : id === "launch-communities-line" ? 1.5 : 1.2);
    const src = map.getSource("community-selected") as maplibregl.GeoJSONSource | undefined;
    const f = communities && communitySlug ? areas?.features.find((x) => (x.properties as MasterAreaProps).slug === communitySlug) : null;
    src?.setData(f ? { type: "FeatureCollection", features: [f] } : EMPTY);
  }, [mode, communitySlug, areas, styleGen]);

  // Picking a community brings it into view above the sheet (phone) or beside the card (desktop). Once per pick.
  const lastCommunity = useRef<string | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!communitySlug) { lastCommunity.current = null; return; }
    if (!map || !styleGen || !areas || lastCommunity.current === communitySlug) return;
    const f = areas.features.find((x) => (x.properties as MasterAreaProps).slug === communitySlug);
    if (!f) return;
    const wide = window.matchMedia("(min-width: 768px)").matches;
    const bbox = (f.properties as MasterAreaProps).bbox;
    const opts = {
      padding: wide ? { top: 70, bottom: 90, left: 470, right: 80 } : { top: 110, bottom: Math.round(window.innerHeight * 0.46), left: 24, right: 24 },
      maxZoom: 15.2, pitch: map.getPitch(), duration: 800,
    };
    // The map can be mid-resize when a card opens, and then cannot work out a fit: try again a moment later.
    let tries = 0, timer: ReturnType<typeof setTimeout> | null = null;
    const fit = () => {
      timer = null;
      if (map.cameraForBounds(bbox, opts)) { lastCommunity.current = communitySlug; map.fitBounds(bbox, opts); return; }
      if (++tries < 8) timer = setTimeout(fit, 150);
    };
    fit();
    return () => { if (timer) clearTimeout(timer); };
  }, [communitySlug, areas, styleGen]);

  // The selected building: glow outline, the page flag the phone layout reads, and the camera move.
  useEffect(() => {
    if (!cardMode) return;
    document.documentElement.toggleAttribute(SELECTED_ATTR, !!selected && !cardHidden);
    return () => document.documentElement.removeAttribute(SELECTED_ATTR);
  }, [cardMode, selected, cardHidden]);

  // A name tag on the selected tower, so it is obvious which building the sheet and the nearby pins belong to.
  useEffect(() => {
    const map = mapRef.current;
    if (!cardMode || !map || !styleGen || mode !== "buildings") return;
    const f = selected && raw ? raw.features.find((x) => x.properties.slug === selected) : null;
    if (!f) return;
    const lngLat: [number, number] = [f.properties.lng, f.properties.lat];
    const label = String((f.properties as { name?: string }).name ?? selected);
    // Four spots round the tower; the tag takes the first one that does not sit on a nearby pin or its label.
    const spots: { anchor: "bottom-right" | "bottom-left" | "bottom" | "top"; offset: [number, number] }[] = [
      { anchor: "bottom-right", offset: [-14, -26] }, { anchor: "bottom-left", offset: [14, -26] },
      { anchor: "bottom", offset: [0, -40] }, { anchor: "top", offset: [0, 34] },
    ];
    let marker: maplibregl.Marker | null = null;
    let at = -1;
    const put = (k: number) => {
      marker?.remove();
      const el = document.createElement("div");
      el.className = "dpi-selected-tag";
      el.setAttribute("data-selected-tag", "");
      el.textContent = label;
      marker = new maplibregl.Marker({ element: el, anchor: spots[k].anchor, offset: spots[k].offset }).setLngLat(lngLat).addTo(map);
      at = k;
    };
    const clashes = () => {
      if (!marker) return false;
      const r = marker.getElement().getBoundingClientRect();
      return [...map.getContainer().querySelectorAll<HTMLElement>(".dpi-dist, .dpi-pin")].some((e) => {
        const b = e.getBoundingClientRect();
        return b.width > 0 && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top;
      });
    };
    const settle = () => {
      if (at >= 0 && !clashes()) return;
      for (let k = 0; k < spots.length; k++) { put(k); if (!clashes()) return; }
      put(0);
    };
    put(0);
    let raf = 0;
    const later = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(settle); };
    const mo = new MutationObserver(later);
    mo.observe(map.getCanvasContainer(), { childList: true });
    map.on("moveend", later);
    map.on("idle", later);
    // The nearby labels are nudged apart a moment after they appear, so look again a few times while they settle.
    let n = 0;
    const iv = setInterval(() => { later(); if (++n > 12) clearInterval(iv); }, 700);
    return () => { map.off("moveend", later); map.off("idle", later); mo.disconnect(); clearInterval(iv); cancelAnimationFrame(raf); marker?.remove(); };
  }, [cardMode, selected, raw, styleGen, mode]);

  useEffect(() => {
    const map = mapRef.current;
    if (!cardMode || !map || !styleGen) return;
    const src = map.getSource("dpi-selected") as maplibregl.GeoJSONSource | undefined;
    const f = selected && raw ? raw.features.find((x) => x.properties.slug === selected) : null;
    if (src) src.setData(f ? { type: "FeatureCollection", features: [{ type: "Feature", geometry: f.geometry, properties: {} }] } : EMPTY);
    if (!selected) live.current.restored = false;
    // Community view: no building is selected, so only drop the building card's padding (never move or interrupt the camera).
    if (mode === "communities") {
      const pad = map.getPadding();
      if (pad.left || pad.right || pad.top || pad.bottom) map.easeTo({ padding: { left: 0, bottom: 0, top: 0, right: 0 }, duration: 0 });
      return;
    }
    const wide = window.matchMedia("(min-width: 768px)").matches;
    const padding = !f ? { left: 0, bottom: 0, top: 0, right: 0 } : wide ? { left: 420, bottom: 0, top: 0, right: 0 } : phonePadding(mapRef.current, live.current.padH, compareOpen.current);
    // Returning from the full page: the saved camera already shows the building, so do not move it again.
    if (f && live.current.restored) { live.current.restored = false; map.easeTo({ padding, duration: 0 }); return; }
    if (f) map.easeTo({ center: [f.properties.lng, f.properties.lat], zoom: keepZoom(map.getZoom()), padding, duration: 750 });
    else map.easeTo({ padding, duration: 400 });
  }, [cardMode, selected, raw, styleGen, mode]);

  // The sheet changed height (peek, expanded, hidden): keep the building centred in the map area still free above it.
  useEffect(() => {
    const map = mapRef.current;
    if (!cardMode || !map || !styleGen || !selected || window.matchMedia("(min-width: 768px)").matches) return;
    const f = raw?.features.find((x) => x.properties.slug === selected);
    if (!f || !padH) return;
    // With the nearby lines on, what matters is that all of them are in view above the sheet; otherwise keep the building there.
    if (fitPts.current.length > 1) {
      map.once("moveend", () => fitNearby(400));
      map.easeTo({ padding: phonePadding(map, padH, compareOpen.current), duration: 300 });
      return;
    }
    map.easeTo({ center: [f.properties.lng, f.properties.lat], zoom: keepZoom(map.getZoom()), padding: phonePadding(map, padH, compareOpen.current), duration: 300 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [padH]);

  // The desktop card stays attached to the selected building: on every map move its position is written to two CSS
  // variables the card reads, and a thin leader line joins the two. The card sits beside the building (never over it)
  // and is kept inside the window. Phones keep the bottom sheet.
  const leaderRef = useRef<SVGSVGElement>(null);
  useEffect(() => {
    const map = mapRef.current;
    const root = document.documentElement;
    const clear = () => { root.style.removeProperty("--card-x"); root.style.removeProperty("--card-y"); if (leaderRef.current) leaderRef.current.style.display = "none"; };
    const f = selected && raw ? raw.features.find((x) => x.properties.slug === selected)?.properties : null;
    const dockCard = nearby && facilities.length > 0;
    if (!cardMode || !map || !f || view !== "card" || cardHidden) { clear(); return; }
    const place = () => {
      if (!window.matchMedia("(min-width: 768px)").matches) { clear(); return; }
      const box = map.getContainer().getBoundingClientRect();
      const p = map.project([f.lng, f.lat]);
      // Aim at about the middle of the tower: its height in pixels at this zoom and tilt.
      const mpp = (78271.517 * Math.cos((f.lat * Math.PI) / 180)) / 2 ** map.getZoom();
      const rise = Math.min(260, ((f.height || 0) / mpp) * Math.sin((map.getPitch() * Math.PI) / 180));
      const bx = box.left + p.x, by = box.top + p.y - rise / 2;
      const W = 392, H = Math.min(500, window.innerHeight - 192), GAP = 64; // 120px kept free at the bottom for the colour switcher
      const minX = 100, maxX = window.innerWidth - W - 16;
      let x = bx - GAP - W; // to the left of the building by default
      if (x < minX) x = bx + GAP <= maxX ? bx + GAP : minX;
      // With the nearby places on, the camera frames them in the area right of the left edge: the card docks there instead of
      // following the building, so it never covers the building or the places it points at.
      if (dockCard) x = minX;
      x = Math.max(minX, Math.min(maxX, x));
      const y = Math.max(132, Math.min(window.innerHeight - H - 120, by - H / 2));
      root.style.setProperty("--card-x", `${Math.round(x)}px`);
      root.style.setProperty("--card-y", `${Math.round(y)}px`);
      const svg = leaderRef.current;
      if (svg) {
        const overlap = bx > x - 8 && bx < x + W + 8 && by > y && by < y + H;
        svg.style.display = overlap ? "none" : "block";
        const ex = bx < x ? x : x + W, ey = Math.max(y + 24, Math.min(y + H - 24, by));
        const line = svg.querySelector("line"), dot = svg.querySelector("circle");
        line?.setAttribute("x1", String(bx)); line?.setAttribute("y1", String(by)); line?.setAttribute("x2", String(ex)); line?.setAttribute("y2", String(ey));
        dot?.setAttribute("cx", String(bx)); dot?.setAttribute("cy", String(by));
      }
    };
    place();
    map.on("move", place);
    window.addEventListener("resize", place);
    return () => { map.off("move", place); window.removeEventListener("resize", place); clear(); };
  }, [cardMode, selected, raw, view, styleGen, cardHidden, nearby, facilities.length]);

  // Compare list: kept in the URL (?compare=a,b,c) so it survives a reload and can be shared.
  useEffect(() => {
    if (!cardMode) return;
    const c = (new URLSearchParams(window.location.search).get("compare") ?? "").split(",").filter(Boolean).slice(0, MAX_COMPARE);
    setCompare(c);
  }, [cardMode]);
  const writeCompare = useCallback((list: string[]) => {
    setCompare(list);
    const sp = new URLSearchParams(window.location.search);
    if (list.length) sp.set("compare", list.join(",")); else sp.delete("compare");
    const q = sp.toString();
    window.history.replaceState(null, "", `/map${q ? `?${q}` : ""}`);
  }, []);
  const toggleCompare = useCallback((slug: string) => {
    writeCompare(compare.includes(slug) ? compare.filter((x) => x !== slug) : compare.length >= MAX_COMPARE ? [...compare.slice(1), slug] : [...compare, slug]);
  }, [compare, writeCompare]);

  useEffect(() => {
    const map = mapRef.current;
    if (!cardMode || !map || !styleGen) return;
    const src = map.getSource("dpi-compare") as maplibregl.GeoJSONSource | undefined;
    if (!src) return;
    const feats = compare.map((slug) => raw?.features.find((x) => x.properties.slug === slug)).filter((x): x is Feature => !!x);
    src.setData({ type: "FeatureCollection", features: feats.map((f) => ({ type: "Feature", geometry: f.geometry, properties: {} })) });
  }, [cardMode, compare, raw, styleGen]);

  // Location mode. Leaving the building, or pressing Reset, clears the lines.
  useEffect(() => { setNearby(false); setHiddenKinds([]); setFacilities([]); setRouteMode("drive"); setRoutes({}); }, [selected]);
  // Real routes for the chosen mode. A kind with no route (or routing switched off) gets no line and no minutes.
  useEffect(() => {
    setRoutes({});
    const from = selected ? raw?.features.find((x) => x.properties.slug === selected)?.properties : null;
    if (!nearby || !routingOn || !from || !facilities.length) return;
    let live = true;
    for (const f of facilities) {
      fetchRoute(routeMode, [from.lng, from.lat], [f.lng, f.lat]).then((r) => { if (live) setRoutes((m) => ({ ...m, [f.id]: r })); });
    }
    return () => { live = false; };
  }, [nearby, routingOn, routeMode, facilities, selected, raw]);
  const wasNearby = useRef(false);
  const lastFit = useRef<string | null>(null);
  useEffect(() => {
    const map = mapRef.current;
    if (!cardMode || !map || !styleGen) return;
    const src = map.getSource("dpi-nearby") as maplibregl.GeoJSONSource | undefined;
    const from = selected ? raw?.features.find((x) => x.properties.slug === selected)?.properties : null;
    const markers: maplibregl.Marker[] = [];
    const labelItems: { marker: maplibregl.Marker; el: HTMLElement; base: [number, number]; top: boolean }[] = [];
    const pinItems: { lngLat: [number, number] }[] = [];
    let stopSpread = () => {};
    if (src) src.setData(nearby && from ? routeLines(facilities, hiddenKinds, routes) : EMPTY);
    if (nearby && from) {
      const visible = facilities.filter((f) => !hiddenKinds.includes(f.id));
      for (const f of visible) {
        const kind = FACILITIES.find((k) => k.id === f.id)!;
        // Pin at the place: icon in the kind's colour. Click it for the name.
        const pin = document.createElement("button");
        pin.type = "button";
        pin.className = "dpi-pin";
        pin.style.setProperty("--c", kind.colour);
        const r = routes[f.id];
        const tt = tRef.current;
        const kmu = (m: number) => km(m, tt("km"));
        const kindLabel = tt(facilityLabel(f.id, f.name));
        const timing = r ? tt(routeMode === "walk" ? "{time}, {d} by foot" : "{time}, {d} by road", { time: minutesLabel(r.minutes, routeMode, tt), d: kmu(r.distanceM) }) : null;
        const straight = tt("{d} straight-line", { d: `${f.approx ? "≈ " : ""}${kmu(f.distanceM)}` });
        pin.setAttribute("aria-label", `${kindLabel}: ${f.name}, ${timing ? `${timing}; ` : ""}${straight}${f.approx ? `, ${tt("approximate position")}` : ""}`);
        pin.innerHTML = iconSvg(f.id, 15);
        const tip = document.createElement("span");
        tip.className = "dpi-pin-tip";
        tip.textContent = `${f.name} · ${timing ? `${timing} · ` : ""}${straight}`;
        pin.append(tip);
        pin.addEventListener("click", (e) => { e.stopPropagation(); pin.classList.toggle("is-open"); });
        markers.push(new maplibregl.Marker({ element: pin }).setLngLat([f.lng, f.lat]).addTo(map));
        // Floating label at the pin for a kind without a route, halfway along the route otherwise: the kind and the real time.
        const lab = document.createElement("div");
        lab.className = "dpi-dist";
        lab.style.setProperty("--c", kind.colour);
        // No route (routing is off, still loading, or none was found): the label sits under the place's pin and says what is
        // known, the straight-line distance. It never shows minutes it does not have.
        lab.textContent = r ? `${kindLabel} ${timing}`
          : routingOn && routes[f.id] === null ? `${kindLabel} · ${tt("no route found")} · ${straight}`
          : `${kindLabel} · ${straight}`;
        const baseOffset: [number, number] = r ? [0, 0] : [0, 18];
        const labMarker = new maplibregl.Marker(r ? { element: lab } : { element: lab, anchor: "top", offset: baseOffset }).setLngLat(labelPoint(from, f, r)).addTo(map);
        markers.push(labMarker);
        labelItems.push({ marker: labMarker, el: lab, base: baseOffset, top: !r });
        pinItems.push({ lngLat: [f.lng, f.lat] });
      }
      // Pins and labels that fall on top of each other on a small screen are moved apart (labels only; pins stay on their place).
      const spread = () => {
        const obstacles: Box[] = pinItems.map(({ lngLat }) => { const p = map.project(lngLat); return { x: p.x - 15, y: p.y - 15, w: 30, h: 30 }; });
        // The selected tower itself (its foot and most of its height on screen), so no label sits on top of it.
        const foot = map.project([from.lng, from.lat]);
        obstacles.push({ x: foot.x - 28, y: foot.y - 130, w: 56, h: 150 });
        const boxes: Box[] = labelItems.map(({ marker, el, base, top }) => {
          const p = map.project(marker.getLngLat()); const w = el.offsetWidth, h = el.offsetHeight;
          return { x: p.x - w / 2, y: top ? p.y + base[1] : p.y - h / 2, w, h };
        });
        const dys = declutter(obstacles, boxes);
        labelItems.forEach(({ marker, base }, i) => marker.setOffset([base[0], base[1] + dys[i]]));
      };
      spread();
      map.on("moveend", spread);
      stopSpread = () => map.off("moveend", spread);
      // The building plus every place with a line. Fit when the lines first appear (once there is something to show);
      // choosing which kinds to show moves nothing.
      fitPts.current = pickFitPoints([from.lng, from.lat], visible.map((f): [number, number] => [f.lng, f.lat]));
      if (!wasNearby.current && visible.length) { fitNearby(900); wasNearby.current = true; }
    } else {
      fitPts.current = [];
      wasNearby.current = false;
    }
    return () => { stopSpread(); markers.forEach((m) => m.remove()); };
  }, [cardMode, nearby, facilities, hiddenKinds, selected, raw, styleGen, routes, routingOn, routeMode, lang]);

  // ?m= changes after the map opened (a start choice) switch the colour layer too.
  const metricParam = cardMode ? params.get("m") : null;
  useEffect(() => {
    if (!metricParam || !(metricParam in METRICS)) return;
    setSettings((cur) => {
      if (cur.metric === metricParam) return cur;
      const next = { ...cur, metric: metricParam as MapSettings["metric"] };
      save(STORE.settings, JSON.stringify(next));
      return next;
    });
    setHidden([]);
  }, [metricParam]);

  const changeSettings = (next: MapSettings) => {
    setSettings(next);
    setHidden([]);
    save(STORE.settings, JSON.stringify(next));
  };
  const changeTheme = (next: ThemeId) => {
    setTheme(next);
    save(STORE.theme, next);
  };

  const changeOverlay = (key: keyof Overlays, on: boolean) => {
    const next = { ...live.current.overlays, [key]: on };
    setOverlays(next);
    live.current.overlays = next;
    if (mapRef.current) setOverlayVisibility(mapRef.current, next);
    save(STORE.overlays, JSON.stringify(next));
  };

  if (noWebgl) {
    return (
      <div className="flex h-full items-center justify-center p-6 text-center text-[var(--muted)]">
        This browser can&apos;t draw the 3D map (WebGL is off or unsupported).
      </div>
    );
  }
  const inCommunities = mode === "communities";
  const pickedArea = inCommunities && communitySlug ? (areas?.features.find((x) => (x.properties as MasterAreaProps).slug === communitySlug)?.properties as MasterAreaProps | undefined) : undefined;
  const legend = coloured && !inCommunities ? legendItems(settings.metric, coloured.breaks, settings.palette, coloured.values, currency) : null;
  return (
    <div className="relative h-full w-full" data-map-theme={theme}>
      <div ref={container} className={className} aria-label={t("Map of Dubai buildings")} />
      {!dataDone && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <LoadingSkyline label="Loading buildings on the map" className="rounded-2xl bg-[var(--panel)]/90 px-6 py-5 shadow-lg backdrop-blur" />
        </div>
      )}
      {legend && (
        <div className={villa ? "hidden" : selected ? "contents max-sm:hidden" : "contents"}>
        <MapControls
          compact={controls === "legend"}
          pillBar={cardMode}
          settings={settings}
          theme={theme}
          currency={currency}
          legend={legend}
          hidden={hidden}
          periodEnd={raw?.meta?.periodEnd ?? null}
          listed={raw?.meta?.listed ?? null}
          onSettings={changeSettings}
          onTheme={changeTheme}
          overlays={overlays}
          onOverlay={changeOverlay}
          onToggleClass={(cls) => setHidden((h) => (h.includes(cls) ? h.filter((c) => c !== cls) : [...h, cls]))}
        />
        </div>
      )}
      {cardMode && selected && !cardHidden && (
        <svg ref={leaderRef} aria-hidden className="pointer-events-none fixed inset-0 z-[39] h-full w-full" style={{ display: "none" }}>
          <line stroke="#0891b2" strokeWidth={1.5} strokeDasharray="1 5" strokeLinecap="round" />
          <circle r={4} fill="#fff" stroke="#0891b2" strokeWidth={2} />
        </svg>
      )}
      {cardMode && selected && !cardHidden && (
        <BuildingCard
          slug={selected}
          view={view}
          currency={currency}
          features={raw?.features.map((f) => f.properties) ?? []}
          onClose={hideCard}
          onSheetHeight={setSheetH}
          onView={setView}
          onSelect={(slug) => select(slug, true)}
          nearby={nearby}
          hiddenKinds={hiddenKinds}
          onNearby={(on) => { setNearby(on); if (!on) { setHiddenKinds([]); setRouteMode("drive"); } }}
          routeMode={routeMode}
          routes={routes}
          onRouteMode={setRouteMode}
          onToggleKind={(id) => setHiddenKinds((h) => (h.includes(id) ? h.filter((x) => x !== id) : [...h, id]))}
          onFacilities={(list, routing) => { setFacilities(list); setRoutingOn(routing); }}
          compared={compare}
          onCompare={toggleCompare}
        />
      )}
      {cardMode && villa && (
        <VillaClusterCard key={villa.slug} slug={villa.slug} name={villa.name} kind={villa.kind} currency={currency} fromFootprint={viaFootprint === villa.slug} onClose={() => window.history.replaceState(null, "", villaUrl(null))} />
      )}
      {place && !selected && !villa && <PlaceCard place={place} onClose={() => setPlace(null)} />}
      {cardMode && selected && cardHidden && (
        <div role="status" className="dpi-glass dpi-enter fixed inset-x-3 bottom-[5.5rem] z-40 mx-auto flex max-w-md items-center gap-2 rounded-2xl p-2 ps-3 md:bottom-28 md:max-w-sm">
          <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full bg-cyan-400 ring-2 ring-cyan-200" />
          <span className="min-w-0 flex-1 truncate text-sm font-semibold">{raw?.features.find((x) => x.properties.slug === selected)?.properties.name ?? t("Building")}</span>
          <button type="button" onClick={() => select(selected, true)} className="shrink-0 rounded-full bg-cyan-300 px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-cyan-200">{t("Details")}</button>
          <button type="button" onClick={deselect} className="shrink-0 rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold hover:bg-white/20">{t("Deselect")}</button>
        </div>
      )}
      {cardMode && (
        <CompareTray
          slugs={compare}
          names={Object.fromEntries((raw?.features ?? []).map((f) => [f.properties.slug, f.properties.name]))}
          currency={currency}
          onRemove={(slug) => writeCompare(compare.filter((x) => x !== slug))}
          onClear={() => writeCompare([])}
          onShow={(slug) => select(slug)}
        />
      )}
      {cardMode && <MapSidebar compareCount={compare.length} />}
      {cardMode && <MapModeSwitch mode={mode} onChange={changeMode} />}
      {inCommunities && communitySlug && (
        <CommunityCard
          key={communitySlug}
          slug={communitySlug}
          name={pickedArea ? (lang === "ar" && pickedArea.nameAr ? pickedArea.nameAr : pickedArea.name) : communitySlug}
          currency={currency}
          onClose={() => chooseCommunity(null)}
          onPickBuilding={(slug) => select(slug)}
          onShowBuildings={() => showCommunityBuildings(communitySlug)}
          onSheetHeight={setSheetH}
        />
      )}
      {inCommunities && !communitySlug && dataDone && (
        <p role="status" className="pointer-events-none absolute inset-x-0 bottom-24 z-10 flex justify-center px-3 md:bottom-16">
          <span className="rounded-full bg-[var(--panel)]/95 px-3.5 py-1.5 text-center text-xs text-[var(--muted)] shadow-md backdrop-blur">{t("Tap a community name or area to see its figures.")}</span>
        </p>
      )}
      {cardMode && !inCommunities && popular.length > 0 && !selected && !villa && (
        <section aria-label={t("Popular buildings in this area")} className="absolute bottom-28 start-3 z-10 hidden w-72 rounded-2xl border border-white/70 bg-white/90 p-3 text-[#0f2742] shadow-xl backdrop-blur-xl md:block [html[data-welcome-open]_&]:hidden [html[data-sidebar-open]_&]:hidden">
          <button type="button" onClick={() => setPopularOpen((o) => !o)} aria-expanded={popularOpen} className="flex w-full items-center justify-between text-start text-[13px] font-semibold">
            {t("Popular buildings in this area")}<span aria-hidden className="text-xs">{popularOpen ? "▾" : "▸"}</span>
          </button>
          {popularOpen && (
            <ul className="mt-2 space-y-1">
              {popular.map((p) => (
                <li key={p.slug}>
                  <button type="button" onClick={() => select(p.slug)} className="flex w-full items-baseline justify-between gap-2 rounded-lg px-2 py-1.5 text-start text-[13px] hover:bg-cyan-50">
                    <span className="min-w-0 truncate font-medium">{p.name}</span>
                    <span className="shrink-0 text-xs text-[#0f2742]/65">{t("{n} sales", { n: p.sales })}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-1.5 text-[11px] text-[#0f2742]/55">{t("Ranked by sales in the last 12 months. Source: Dubai Land Department.")}</p>
        </section>
      )}
      {cardMode && !inCommunities && (
        <AskMap status={mapFilter && (
        <div role="status" className="pointer-events-auto flex max-w-full items-center gap-2 rounded-full border border-cyan-300/60 bg-slate-900/90 py-1.5 ps-4 pe-1.5 text-xs text-white shadow-lg backdrop-blur">
          <span className="min-w-0 truncate font-semibold">{mapFilter.state === "ok" ? filterLabel(parseFilter(mapFilter.key)!, t, mapFilter.label || undefined) : mapFilter.label}</span>
          {mapFilter.state === "ok" && <span className="shrink-0 text-slate-100">{filterSlugs ? t(filterSlugs.length === 1 ? "{n} building" : "{n} buildings", { n: filterSlugs.length }) : t("no buildings found")}</span>}
          <button type="button" onClick={clearFilter} className="shrink-0 rounded-full bg-white/15 px-3 py-1 font-semibold hover:bg-white/25">{t("Clear")}</button>
        </div>
        )} />
      )}
      {cardMode && !inCommunities && forYou && (
        <ForYouPanel features={raw?.features.map((f) => f.properties) ?? []} currency={currency} periodEnd={raw?.meta?.periodEnd ?? null} onPick={(slug) => select(slug)} onClose={() => setForYou(false)} />
      )}
      {cardMode && !inCommunities && thinned && !selected && !filterSlugs && (
        <p role="status" className="pointer-events-none absolute inset-x-0 bottom-[5.25rem] z-10 flex justify-center px-2 md:bottom-[4.5rem]">
          <span className="rounded-full bg-[var(--panel)]/95 px-3 py-1 text-xs text-[var(--muted)] shadow-md backdrop-blur">{t("Showing the busiest buildings (10+ sales). Zoom in to see all.")}</span>
        </p>
      )}
      {cardMode && legend && (
        <div role="group" data-colour-bar aria-label={t("Colour the map by")} className={`absolute inset-x-0 bottom-9 z-10 flex justify-center px-2 ${selected || villa ? "max-md:hidden" : ""} ${compare.length ? "md:bottom-20" : ""}`}>
          <div className="glass pointer-events-auto flex max-w-full gap-1 overflow-x-auto rounded-full p-1 text-xs">
            <button type="button" onClick={() => setForYou(true)} className="shrink-0 rounded-full bg-cyan-300 px-3 py-1.5 font-semibold text-slate-900 hover:bg-cyan-200">{t("★ For you")}</button>
            {(["psf", "yield", "sales", "change"] as const).map((id) => (
              <button key={id} type="button" aria-pressed={settings.metric === id} title={id === "change" ? t("Median price per sq ft against the 12 months before. Needs enough sales in both years.") : t(METRICS[id].title)}
                onClick={() => {
                  changeSettings({ ...settings, metric: id });
                  const sp = new URLSearchParams(window.location.search);
                  if (id === "psf") sp.delete("m"); else sp.set("m", id);
                  window.history.replaceState(null, "", `/map${sp.toString() ? `?${sp}` : ""}`);
                }}
                className={`min-h-9 shrink-0 rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition-colors ${settings.metric === id ? "bg-[var(--brand-teal)] text-white" : "text-[#0f2742] hover:bg-[rgb(15_39_66/0.08)]"}`}>
                {t(METRICS[id].label)}
              </button>
            ))}
            <MapFilterMenu />
          </div>
        </div>
      )}
    </div>
  );
}
