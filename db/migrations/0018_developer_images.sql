-- Developer / marketing images: allowed as a fourth image source, always with a visible credit (developer name and the
-- page the image came from) and a report-or-remove link. Developer renders are normally copyrighted: an owner decision, so
-- only images the owner supplied or approved are imported (`dpi import-images`), and each stays hidden until approved.
alter table building_images drop constraint if exists building_images_source_check;
alter table building_images add constraint building_images_source_check
  check (source in ('own', 'wikimedia', 'mapillary', 'map', 'developer'));
