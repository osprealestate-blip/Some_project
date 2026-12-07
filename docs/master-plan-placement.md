# Master-plan placement (2026-12-07)

Source material: owner-supplied master plans (Dubai Hills, Arabian Ranches 3, Al Barari, JVC, JLT, Silicon Oasis) and Google
Maps screenshots and pins. Rule: a cluster is placed from a plan only where the plan can be tied to verified points. A community
point is a community point (label/anchor), never a tower pin. Placed-from-plan points are labelled approximate.

## Dubai Hills: placed (approximate, about 150 m)
The plan was fitted (rotation and scale, no stretching) to seven points already verified in the app and from OpenStreetMap:
Dubai Hills Mall, the Sidra sales centre, Golf Grove, Club Villas, Maple 1, 2 and 3 (RMS about 70 m, worst 140 m; about 4.2 m per
plan pixel). Independent check: the plan's Hills View block lands 25 m from the owner's own Google pin (not used in the fit).
Placed clusters: Sidra 1, 2, 3, Golf Place I, Fairways Vistas, Parkway Vistas
(`docs/placement/master-plan-cluster-points.csv`, loaded as `manual` cluster points, shown as approximate).
Load: `dpi load-villa-clusters docs/placement/master-plan-cluster-points.csv` (dry run), then `--apply` on the VPS. Each row repeats the
audit's plots, records and size, because the loader overwrites those; check the dry run first.

## Not tied down (left unplaced on purpose)
- Arabian Ranches 3: the plan fits the satellite shape only roughly. Google's villa pins use villa numbers and their June/Anya labels
  disagree with the plan, so residuals reach 100 to 290 px. No cluster was placed.
- Al Barari: the plan and the Google screenshot share no two checkable points. No project was placed.
- JVC, JLT, Silicon Oasis, Damac Hills, Damac Lagoons: no scale or no points on the maps. See `docs/placement/pins-needed.csv`.

## Community points
`docs/placement/community-points.csv` holds the owner's pins. The app's map labels (drawn round placed buildings) sit 0.05 to 1.6 km
from them, so no community label looks wrong. The AR pin 25.067535, 55.322156 is the Arabian Ranches 3 pin, not Arabian Ranches 1.

## Developer images (owner decision 2026-12-07)
`building_images.source = 'developer'` (migration 0018). Needs the developer's name (`author`) and the page the image came from
(`source_url`); portals stay blocked; hidden until approved. The gallery shows "Image: <developer> (marketing image...)", a source
link and "Report or remove" (mailto from `NEXT_PUBLIC_IMAGE_REPORT_EMAIL`, set on the VPS, else a note on How it works).
Developer renders are normally copyrighted; brokers reusing them does not make that safe. Only import images the owner supplied or approved.
