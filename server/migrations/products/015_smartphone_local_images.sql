BEGIN;

UPDATE products_key SET
  images = ARRAY['/assets/images/products/' || slug || '.jpg'],
  extra = extra || jsonb_build_object(
    'cover_image', '/assets/images/products/' || slug || '.jpg',
    'image_original_urls', to_jsonb(images),
    'image_source', 'manufacturer-local-copy',
    'image_checked_at', '2026-12-07'
  )
WHERE slug IN ('hikmicro-minie', 'hikmicro-mini2-v2', 'hikmicro-mini2plus-v2')
  AND extra->>'buyer_specs_revision' = '2026-12-07'
  AND extra->>'image_source' IS DISTINCT FROM 'manufacturer-local-copy';

COMMIT;
