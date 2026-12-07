BEGIN;

DELETE FROM products_key WHERE slug = 'wireless-headphones';
UPDATE product_categories SET visibility = 'draft'
WHERE slug = 'electronics' AND visibility <> 'draft'
  AND NOT EXISTS (SELECT 1 FROM products_key WHERE category_slug = 'electronics');

UPDATE product_categories SET
  name = CASE locale WHEN 'zh' THEN '手机热成像仪' ELSE 'Smartphone Thermal Cameras' END,
  description = CASE locale WHEN 'zh' THEN '连接兼容手机进行热成像和测温的相机附件；不是用于设备集成的裸机芯。请按型号核对手机、系统及转接头兼容性。'
    ELSE 'Thermal camera attachments for compatible smartphones, not bare OEM sensor cores. Check phone, operating system and adapter compatibility for each model.' END
WHERE slug = 'thermal-phone-modules' AND name IN ('Phone Thermal Modules', '手机热像模块');

UPDATE products_key AS product SET
  short_description = product.name || ' · ' || category.name,
  description = COALESCE(category.description, category.name) || CASE product.locale WHEN 'zh'
    THEN ' 请提供应用、数量、所需配置及目的地，我们会在报价前核对该型号的供货和适用条件。'
    ELSE ' Send your application, quantity, required configuration and destination so we can check this model before quoting.' END,
  extra = product.extra || jsonb_build_object(
    'subtitle', category.name,
    'card_description', COALESCE(category.description, category.name),
    'family_name', category.name,
    'highlights', '[]'::jsonb,
    'applications', '[]'::jsonb,
    'buyer_copy_revision', '2026-12-07'
  )
FROM product_categories AS category
WHERE product.category_slug = category.slug AND product.locale = category.locale
  AND (product.description LIKE '%source-backed infrared product catalog entry%'
    OR product.description LIKE '%此记录只保存已核实的品牌%');

COMMIT;
