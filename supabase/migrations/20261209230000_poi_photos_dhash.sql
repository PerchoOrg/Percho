-- A photo's picture fingerprint (phase858): a 64-bit difference hash of the
-- image, as 16 hex characters. Two photos within a few bits of each other
-- are the same picture — another copy, re-encoded or slightly cropped —
-- whatever their bytes. Owner 2026-12-09: 「指纹是可以真正去掉相同的照片」.
-- Written by the `fingerprint` step (scripts/admin/dhash.py on the Mac).

alter table public.poi_photos add column if not exists dhash text
  check (dhash is null or dhash ~ '^[0-9a-f]{16}$');

comment on column public.poi_photos.dhash is
  '64-bit dHash of the picture, hex. Same picture within ~8 bits (phase858).';
