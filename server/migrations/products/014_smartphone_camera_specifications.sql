BEGIN;

WITH models(slug, model, resolution, netd, focal_length, fov, focus_en, focus_zh, distance, power, weight, dimensions, image, datasheet, compatibility, url, summary_en, summary_zh) AS (
  VALUES
  ('hikmicro-minie', 'MiniE', '96 × 96', '< 50 mK (@ 25 °C, F/1.0)', '1.35 mm', '50° × 50°', 'Focus free', '免调焦', '0.1 m', '310 mW', 'Approx. 20 g', '41.56 × 34.03 × 10.79 mm',
   '0ad42ab021514d35805d13e6a2cc07ef.png', '5ebb439fe3344b1999bd9d79d5879e82.pdf', '0f123007deac4a7db9f5bc8f286937d2.pdf',
   'https://www.hikmicrotech.com/en/industrial-products/miniE-thermal-camera-phone-attachment/',
   'A compact, focus-free smartphone thermal camera for initial inspection of insulation, floor heating and electrical equipment. Its native 96 × 96 detector and wide 50° × 50° view suit general checks; choose a higher-resolution model when small thermal details matter.',
   '小巧、免调焦的手机热成像仪，可辅助检查保温、地暖和电气设备。原生 96 × 96 探测器与 50° × 50° 广角适合初步排查；需要辨识细小热细节时，可选择更高分辨率型号。'),
  ('hikmicro-mini2-v2', 'Mini2 V2', '256 × 192', '< 40 mK (@ 25 °C, F/1.0)', '3.5 mm', '50° × 37.2°', 'Focus free', '免调焦', '0.2 m', '360 mW', 'Approx. 20 g', '42 × 22.5 × 11.2 mm',
   '1fcc7b1c91004b7caf59a99eb582cd10.png', 'c06fb5cc2407417b835f1f9717cf10f9.pdf', 'fabe78fe67af43f8b0c1f3b8cb59e996.pdf',
   'https://www.hikmicrotech.com/en/industrial-products/mini2-v2-thermal-camera-phone-attachment/',
   'A 256 × 192 smartphone thermal camera with a wide 50° × 37.2° field of view and focus-free operation. Compared with Mini2Plus V2, it covers more of a scene at the same distance and needs no manual focusing, making it convenient for building and equipment surveys.',
   '采用 256 × 192 探测器、50° × 37.2° 广角和免调焦设计的手机热成像仪。与 Mini2Plus V2 相比，同距离下覆盖场景更宽、无需手动对焦，便于建筑和设备巡检。'),
  ('hikmicro-mini2plus-v2', 'Mini2Plus V2', '256 × 192', '< 40 mK (@ 25 °C, F/1.0)', '6.9 mm', '25° × 18.8°', 'Manual focus', '手动调焦', '0.1 m', '360 mW', 'Approx. 24 g', '26.6 × 26.6 × 25 mm',
   'e9bed939ef954332ac3c9d2b7ced7214.png', '0c3b29f4474843948befdd8e442d6c03.pdf', 'fabe78fe67af43f8b0c1f3b8cb59e996.pdf',
   'https://www.hikmicrotech.com/en/industrial-products/mini2plus-v2-thermal-camera-phone-attachment/',
   'A 256 × 192 smartphone thermal camera with a narrower 25° × 18.8° view, manual focus and a 0.1 m minimum focus distance. Compared with Mini2 V2, its longer lens places more detector pixels on a target at the same distance, but requires focusing and covers less of the surrounding scene.',
   '采用 256 × 192 探测器、25° × 18.8° 较窄视场和手动调焦的手机热成像仪，最近对焦距离为 0.1 m。与 Mini2 V2 相比，同距离下目标占据更多探测器像素，但需要对焦、场景覆盖较小。')
), localized AS (
  SELECT models.*, product.locale,
    CASE product.locale WHEN 'zh' THEN '手机热成像仪' ELSE 'Smartphone thermal camera' END AS subtitle,
    CASE product.locale WHEN 'zh' THEN summary_zh ELSE summary_en END AS summary,
    jsonb_build_array(
      jsonb_build_object('label', CASE product.locale WHEN 'zh' THEN '原生红外分辨率' ELSE 'Native IR resolution' END, 'value', resolution),
      jsonb_build_object('label', 'NETD', 'value', netd),
      jsonb_build_object('label', CASE product.locale WHEN 'zh' THEN '帧率' ELSE 'Frame rate' END, 'value', '25 Hz'),
      jsonb_build_object('label', CASE product.locale WHEN 'zh' THEN '焦距' ELSE 'Focal length' END, 'value', focal_length),
      jsonb_build_object('label', CASE product.locale WHEN 'zh' THEN '视场角' ELSE 'Field of view' END, 'value', fov),
      jsonb_build_object('label', CASE product.locale WHEN 'zh' THEN '调焦方式' ELSE 'Focus' END, 'value', CASE product.locale WHEN 'zh' THEN focus_zh ELSE focus_en END),
      jsonb_build_object('label', CASE product.locale WHEN 'zh' THEN '最近对焦距离' ELSE 'Minimum focus distance' END, 'value', distance),
      jsonb_build_object('label', CASE product.locale WHEN 'zh' THEN '测温范围' ELSE 'Temperature range' END, 'value', '-20 to 150 °C / 100 to 400 °C'),
      jsonb_build_object('label', CASE product.locale WHEN 'zh' THEN '测温精度及条件' ELSE 'Accuracy and conditions' END, 'value', 'Max (±2 °C, ±2%); ambient 15–35 °C; object > 0 °C'),
      jsonb_build_object('label', CASE product.locale WHEN 'zh' THEN '接口与转接' ELSE 'Interface and adapters' END, 'value', 'USB-C; Lightning via included adapter (confirm supplied kit)'),
      jsonb_build_object('label', CASE product.locale WHEN 'zh' THEN '设备兼容性' ELSE 'Device compatibility' END, 'value', 'iOS 14+ / Android 7+ / Windows; check the model-specific compatibility list'),
      jsonb_build_object('label', CASE product.locale WHEN 'zh' THEN '软件' ELSE 'Software' END, 'value', 'HIKMICRO Viewer (iOS/Android); HIKMICRO Analyzer (Windows)'),
      jsonb_build_object('label', CASE product.locale WHEN 'zh' THEN '功耗' ELSE 'Power consumption' END, 'value', power),
      jsonb_build_object('label', CASE product.locale WHEN 'zh' THEN '防护等级' ELSE 'Ingress protection' END, 'value', 'IP40'),
      jsonb_build_object('label', CASE product.locale WHEN 'zh' THEN '工作温度' ELSE 'Operating temperature' END, 'value', '-10 to 50 °C'),
      jsonb_build_object('label', CASE product.locale WHEN 'zh' THEN '重量' ELSE 'Weight' END, 'value', weight),
      jsonb_build_object('label', CASE product.locale WHEN 'zh' THEN '尺寸' ELSE 'Dimensions' END, 'value', dimensions)
    ) AS metrics,
    jsonb_build_array(
      jsonb_build_object('label', CASE product.locale WHEN 'zh' THEN '型号数据表（英文）' ELSE 'Model datasheet (English)' END, 'url', 'https://webassets.hikmicrotech.com/global/asset/' || datasheet),
      jsonb_build_object('label', CASE product.locale WHEN 'zh' THEN '用户手册（英文）' ELSE 'User manual (English)' END, 'url', 'https://webassets.hikmicrotech.com/global/asset/f12c9b09afc1433186d2c8cc3092f3f9.pdf'),
      jsonb_build_object('label', CASE product.locale WHEN 'zh' THEN '设备兼容性清单（英文）' ELSE 'Device compatibility list (English)' END, 'url', 'https://webassets.hikmicrotech.com/global/asset/' || compatibility)
    ) AS documents
  FROM models JOIN products_key product USING (slug)
  WHERE product.extra->>'buyer_specs_revision' IS DISTINCT FROM '2026-12-07'
)
UPDATE products_key AS product SET
  short_description = localized.summary,
  description = localized.summary,
  images = ARRAY['https://webassets.hikmicrotech.com/global/asset/' || localized.image],
  specifications = product.specifications || jsonb_build_object(
    'source_url', localized.url, 'source_checked_at', '2026-12-07', 'metrics', localized.metrics,
    'cards', jsonb_build_array(localized.resolution, localized.fov, CASE product.locale WHEN 'zh' THEN localized.focus_zh ELSE localized.focus_en END),
    'purchase_filters', jsonb_build_object('resolution', localized.resolution, 'interfaces', jsonb_build_array('USB-C', 'Lightning (adapter)'),
      'applications', CASE product.locale WHEN 'zh' THEN '["建筑检查","电气巡检"]'::jsonb ELSE '["Building inspection","Electrical inspection"]'::jsonb END)
  ),
  extra = product.extra || jsonb_build_object(
    'buyer_specs_revision', '2026-12-07', 'subtitle', localized.subtitle, 'card_description', localized.summary,
    'family_name', CASE product.locale WHEN 'zh' THEN '手机热成像仪' ELSE 'Smartphone Thermal Cameras' END,
    'source_url', localized.url, 'source_name', 'HIKMICRO ' || localized.model, 'source_scope', 'model', 'source_checked_at', '2026-12-07',
    'metrics', localized.metrics, 'documents', localized.documents, 'cover_image', 'https://webassets.hikmicrotech.com/global/asset/' || localized.image,
    'image_confidence', 'model_verified', 'image_source', 'manufacturer',
    'highlights', jsonb_build_array(localized.resolution, localized.fov, CASE product.locale WHEN 'zh' THEN localized.focus_zh ELSE localized.focus_en END),
    'applications', CASE product.locale WHEN 'zh' THEN '["建筑保温检查","地暖检查","电气设备热检查（按工况确认）"]'::jsonb ELSE '["Building insulation checks","Floor-heating inspection","Electrical thermal checks (confirm conditions)"]'::jsonb END
  )
FROM localized WHERE product.slug = localized.slug AND product.locale = localized.locale;

COMMIT;
