# ThermTec 产品导入记录

## 2026-09-23 执行结果

- 来源入口：`https://www.thermeyetec.com/product/`。按型号拆分、保留 Pro / LRF / 2.0 等不同版本，覆盖 25 个产品及软件分组。
- 快照共 99 个条目：93 款热成像设备、4 款附件、2 个配套应用；包含 Vidar 319 / 319L / 325 / 325L 等官网仍提供下载的旧型号，不代表承诺当前有售。
- 新增 198 条中英文产品记录、198 条 SEO 记录、99 个 SEO key，以及中英文各一个软件分类。未填写无官方依据的价格或库存。
- 产品表从 638 条增至 836 条。公共目录排除原有样例后为每种语言 409 款；原有 638 条产品数据逐字段比对未变。
- `knowledge.product_vectors` 为每种语言 409 条，共 818 条；`agent.search_vectors` 为每种语言 415 条，共 830 条，包含每种语言的 6 篇新闻。
- Agent 使用项目现有 `doubao-embedding-vision-251215`、2048 维配置；全部当前内容的 hash、版本、维度和向量有效性核验通过，没有待更新项。没有另建一套不被项目使用的向量库。
- 原有已审核气体成像知识库的 6 份文档、12 个片段保持不变。户外产品仅进入公开产品检索，未被伪装成气体适用性审核证据。

## 来源与质量边界

- `server/data/thermtec/catalog.json` 是入库快照，逐条保存官网页面、规格参数、分类、别名、资料差异和采集日期。
- `server/data/thermtec/documents.json` 记录 53 份官方 PDF 下载地址的相对路径。每条硬件记录保存所用 PDF 的 SHA-256；两款应用引用官网页面。
- 原始 PDF 和文本/表格抽取保存在被 Git 忽略的 `logs/thermtec-import/raw/`。官方 HTML 的普通直接请求受到 403 限制，因此同时使用公开可读取的官方产品页面和官方 PDF 校对，不绕过验证码。
- 已确认并验证 26 个型号的官方图片 URL，全部返回 200 和图片类型；其余 73 个条目保持空图片，由前台显示“暂无产品图”。没有用相似型号图片冒充，也没有生成产品图片。
- 9 个条目包含官方资料冲突说明。无法确定的测距、尺寸等字段留空；能辨别表格/概述冲突的字段明确记录取值依据。价格、库存、特定应用适用性均不作承诺。
- 中文内容采用中文类别、规格标签及简述；原始参数和来源说明同时保留，不将机器补写的营销描述当作官网事实。

## 重复执行

在项目根目录执行：

```bash
node server/scripts/sync-thermtec-products.js preview
node server/scripts/sync-thermtec-products.js import --apply
node server/scripts/sync-thermtec-products.js index --apply
node server/scripts/sync-thermtec-products.js verify
cd server && npm run test:thermtec
```

读取 `server/.env` 配置，不在命令行暴露凭据。`preview` 不连接数据库；写操作必须显式传入 `--apply`。

导入前分批读取并备份产品、分类、两种向量表、已审核知识文档/片段及 SEO 表。备份目录权限为 0700，文件为 0600。产品库和 SEO 库分别使用事务及导入任务锁；若第二个数据库写入失败，产品事务可能已经提交，修正后重新执行即可继续。

以 slug + locale 去重，通过导入标记防止覆盖非本次管理的产品，通过内容 hash 跳过未变化项。更新已有本次管理产品时保留价格、货币、发布状态、排序及其他额外字段；不删除旧产品。修改受管理产品内容时也需更新快照，否则后续快照变化可能覆盖相关字段。

向量更新先更新现有目录稀疏索引，再调用项目现有 Agent 增量索引工具；失败后重新运行 `index --apply` 会继续缺失批次。`verify` 检查两种语言的公开产品、SEO 数量和全量当前索引，不仅检查本次新增项。

`server/scripts/build-thermtec-catalog.py` 可基于原始抽取缓存重建此次人工核对的快照。它不是持续监控官网变化的通用爬虫；后续官网新增型号，需要重新采集、核对并更新快照再执行导入。

## 备份与验证

- 成功备份：`logs/thermtec-import/backup-2026-09-23T09-56-43-955Z/`，包含各表 JSON 和 `import-result.json`。更早的未完成备份没有成功结果文件，不作为恢复依据。
- 索引及核验：`logs/thermtec-import/index.log`、`logs/thermtec-import/verify.log`。
- 数据完整性与真实语义检索：`logs/thermtec-import/search-verification.json`。中英文实测 Wild 650DL Pro、Vidar 319、Ventus 650L 均命中且排第一，使用混合检索，无降级。
- 图片验证：`logs/thermtec-import/images-verification.json`；专项与搜索回归测试：`logs/thermtec-import/tests.log`。
- 专项、目录检索、知识库及询盘回归共 39 项测试通过。运行中的 `/api/knowledge/search` 对中英文 ThermTec 查询均返回 99 款，模式为 `sparse-vector-hybrid`；结果存于 `logs/thermtec-import/api-verification.json`。
- 已用运行中的服务确认产品列表能返回 99 款 ThermTec，双语产品详情 HTTP 200、实际内容含对应型号，SEO API 能返回新增记录。
- 最后逐字段确认 198 条新增产品与快照一致，并确认原有分类、SEO key、SEO 记录均保持不变。

若需恢复，先停止本次导入任务，按成功备份中的 slug + locale 与导入标记核对受影响记录，再有选择地恢复并更新索引。不要用整表覆盖方式抹去备份后产生的其他业务变更。

## 已存在的前台限制

产品数据缓存正常约 300 秒重新验证。本次仅修改数据库及维护脚本，没有重建、重启或部署应用，也没有覆盖工作区内原有的 Agent 改动。

验证中发现现有 SEO 接口与前台契约不一致：`server/src/modules/seo/routes.js` 的 `by-path` 响应未包含 `visibility`，但 `next/src/lib/seo-api.ts` 的 `extractSeoMeta` 仅接受 `visibility === 'published'`。因此 SEO 数据已入库、API 可读取，但运行中的详情页仍使用默认标题。这是既有应用问题，本次未擅自修改或部署应用代码。
