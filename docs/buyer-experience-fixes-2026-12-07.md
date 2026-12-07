# 海外采购体验修复（2026-12-07）

## 变更与数据边界

1. 数据迁移 `013_buyer_catalog_cleanup.sql` 删除 `wireless-headphones` 两种语言记录；空的 Electronics 分类设为草稿，不删除其他真实产品。公开目录过滤样例的原有规则继续生效。
2. Agent 先从当前公开目录识别完整型号，再处理未收录的字母数字型号。MiniE 不再因没有数字而丢失；V2 不再单独扩展到所有 V2 产品。精确型号结果与关联组件描述分离，不能让模型改写替换用户指名的产品。

目录检索只从数据库取实际用于检索与对比的字段，不搬运图片来源记录和重复的原始规格参数；避免完整目录响应过大而挤占只读查询超时预算。价格字段不进入该查询结果。
3. 手机热成像附件是真实类别。改名为 Smartphone Thermal Cameras / 手机热成像仪，保留 `thermal-phone-modules` 路径，明确不等同于 OEM 裸机芯。
4. MiniE、Mini2 V2、Mini2Plus V2 增加 17 项厂家参数；MiniE 原生分辨率是 **96 × 96**，另外两款为 **256 × 192**，不混用增强图像分辨率。对比优先显示差异，支持仅看差异，不显示价格。
5. 首页目前只有一张主视觉，改为服务端输出的静态内容，不再依赖 Owl 初始化或动画才显示。其他首页插件不受影响。
6. 目录右侧下拉面板提供分类、品牌、原生分辨率、用途、接口筛选；可组合条件、清空条件、查看未列参数。每页 12 款，支持型号搜索和分类锚点进入。
7. 卡片展示现有产品图、固定图片区域、懒加载与加载失败回退。Mini 三款更换为各自官方型号图。历史 `source_page_fallback` 图明确标注系列参考，不冒充具体型号照片。仍无可信图片的型号显示待确认，不用无关图片填充。
8. Mini 三款提供具体型号页、英文数据表、手册、兼容性清单直达链接；同时展示历史资料中已经保存的 `source_documents`（包括 ThermTec 数据表）。尚未核实的厂家大类链接明确标为目录，不宣称是型号文档。
9. 清理公开导入产品的内部数据库描述与“Price intentionally left blank”等占位语；导入器同步修正，避免重导覆盖此次人工核实的型号。移除重复简介和把普通标签当作应用场景的回退。
10. 新增中英文 `/purchasing`，从产品、联系、FAQ 和页脚可达。解释目的地、币种/付款、样品/MOQ、运输税费、配置文件、交付/售后，以及完整 RFQ 清单。**没有擅自承诺全球可供、付款渠道、MOQ、DDP、交期或保修年限**；这些具体商业政策仍需经营方确认。
11. 普通询盘正文增加到 5000 UTF-16 字符。搜索询盘手填内容合计 5000 字符；代理体积限制 64 KiB。超限输入保留，不静默截断。
12. 产品、分类、来源路径通过独立上下文字段附在邮件中，不占用正文额度。普通联系入口记录当前标签页的最近入口，30 分钟过期，不抓取浏览历史、搜索字符串或其他页面的表单内容。邮件将上下文标注为访客提供，不能当作认证信息。
13. sitemap 不再列出耳机或 noindex Careers，增加真实公开采购说明页。

## 参数与资料来源

核验日期为 2026-12-07；型号页面与公开 PDF 由 HIKMICRO 官方网站提供：

```text
https://www.hikmicrotech.com/en/industrial-products/miniE-thermal-camera-phone-attachment/
https://www.hikmicrotech.com/en/industrial-products/mini2-v2-thermal-camera-phone-attachment/
https://www.hikmicrotech.com/en/industrial-products/mini2plus-v2-thermal-camera-phone-attachment/
```

精度保留环境温度与目标温度条件，适配器与设备兼容性仍以具体供货配置及官方兼容性清单核对。较窄视场/更长焦距的选型说明是基于已列光学参数的解释，不承诺额外检测距离或未列性能。全部链接及参数落在版本化迁移 `014_smartphone_camera_specifications.sql`，可重复执行，不重复覆盖已修正的数据。

实测厂家资源 CDN 对本站直接引用存在防盗链限制：Mini 三款官方型号图保存在 `next/public/assets/images/products/hikmicro-*.jpg`，迁移 `015_smartphone_local_images.sql` 切换本站资源并保留原始来源 URL。PDF 保留厂家原始链接，详情同时提供精确型号页的 `#Downloads` 下载区入口，避免厂家拦截直链时无路可走。

## 数据回退与验证

应用迁移前已将产品和分类完整备份到主机 `/tmp/cooyue-buyer-fixes/catalog-backup-20261207.json`（权限 0600，不入 Git）。新迁移通过隔离 PGlite 验证后，在同一事务、目录表锁下执行。数据库结果：耳机 0 条，三型号双语规格 6 条，非样例记录 816 条，公开记录内部占位文案 0 条。

针对性验证命令：

```bash
node --test server/tests/buyer-catalog.test.js server/tests/catalog-search.test.js server/tests/product-inquiry.test.js server/tests/contact-mailer.test.js
node --test next/tests/rendering-data.test.cjs next/tests/site-routing.test.cjs
cd next && npm run build
npm run test:buyer:browser
npm run test:website:browser
npm run test:routing:browser
```

浏览器测试需要设置 `PLAYWRIGHT_MODULE`、`PLAYWRIGHT_EXECUTABLE_PATH` 和可选 `COOYUE_TEST_ORIGIN`。`COOYUE_TEST_REAL_AGENT=1` 才进行真实搜索链路测试；联系与询盘发送在浏览器中拦截，禁止测试产生真实邮件。

全量历史 Agent 服务端测试有 3 项在原始 HEAD 也失败：旧测试预期默认返回 20 条（当前默认 6 条）、旧测试禁止现已实现的会话 DELETE、非标准 `thermal` 分类的 cameraOnly 断言。前端旧代理测试也仍使用禁止 DELETE 的旧预期。此次不修改这些无关功能来迎合旧测试；应与本次新增回归结果分开记录。

## 发布注意事项

既有站点 TLS 证书在 2026-11-25 08:53:47 UTC 到期。用户先前明确不要求本次处理证书，因此本次不续期、不改证书、不关闭部署脚本的 HTTPS 校验。容器成功更新与公网正常 HTTPS 验收必须区分；如果部署脚本因证书校验退出，不能把它报告为完整部署成功。
