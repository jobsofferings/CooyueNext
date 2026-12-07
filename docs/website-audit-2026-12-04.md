# 官网客户旅程测试报告（2026-12-04）

## 结论

优先处理：**HTTPS 证书过期 → 多型号搜索漏召回 → 首页主视觉依赖脚本才能显示 → 自动补语言路径时丢失查询参数**。

本次仅检查并记录，没有修复、部署或修改产品数据，没有发送真实联系邮件或询盘邮件。真实助手查询会产生当前测试浏览器的匿名会话记录。

## 范围与方法

- 时间：2026-12-04，北京时间约 17:26–17:50。
- 线上目标：`https://www.cooyue.tech`，不是本地开发服务。
- 首先使用正常证书校验访问；失败后，后续页面检查才在独立测试浏览器中设置 `ignoreHTTPSErrors`。不能把后续功能通过理解为普通客户已经能正常打开网站。
- Chromium 桌面与移动视口；页面快照访问 32 次、覆盖 23 个路径，另检查 5 个文章、FAQ 和 3D 页面场景。
- 中英文网站回归 16 组通过；中英文 1440、1024、768、390、320px 布局回归 10 组通过。
- 模拟客户找产品、比较型号、进入询盘、切换语言、刷新恢复草稿；另外使用真实助手和真实产品对比接口。
- 普通联系表单提交由浏览器拦截并模拟成功/失败；助手询盘只走到补充需求表单，不创建邮件预览或执行确认发送。
- 未进行压力测试、真实 SMTP 投递验收、后台权限测试或真实 iOS/Safari 设备测试。也没有逐一核对所有产品的原厂参数。

## 已确认的功能问题

### BUG-01 / P0：HTTPS 证书过期，正常访问被拦截

**复现**：正常打开 `https://www.cooyue.tech/zh`，不忽略证书错误。

**实测**：

- Chromium：`net::ERR_CERT_DATE_INVALID`。
- curl：`SSL certificate problem: certificate has expired`。
- 当前服务端证书到期时间：`2026-11-25 08:53:47 UTC`，即北京时间 **2026-11-25 16:53:47**；测试日期已经是 2026-12-04。

**客户影响**：客户还没看到公司和产品，就遇到安全拦截。这是本次最优先的问题，不能通过关闭证书验证作为上线修复。

**建议**：续签并让公网 TLS 服务实际加载有效证书，检查证书链与自动续期；验收必须使用正常证书校验。

**证据**：`/tmp/cooyue-audit-20261204/tls-and-routing.log`、`/tmp/cooyue-audit-20261204/explore.json` 中的 `strictTLS`。

### BUG-02 / P1：同时指定两个型号时，漏掉真实存在的 MiniE

**复现**：在 `/zh/search` 输入：`请对比 MiniE 和 Mini2 V2，列出这两个型号。`

**实测**：两个独立测试会话都返回 `Mini2 V2`、`Mini2Plus V2`，没有返回 `MiniE`，并解释 MiniE 未检索到。同时：

- `/zh/products/hikmicro-minie` 正常返回 200。
- 在新会话单独搜索 `MiniE`，可以返回 HIKMICRO MiniE。

**客户影响**：客户明确点名的产品被筛掉，多出来的却是另一个型号。客户可能误以为网站没有该产品，或比较了错误的对象。

**已定位原因**：`server/src/modules/agent/intent.js:14` 只把含数字的片段识别为型号，得到 `mini2`、`v2`，遗漏纯字母的 `MiniE`；`server/src/modules/agent/search.js:38` 再使用这些片段进行硬过滤。单独的 `v2` 又使 Mini2Plus V2 进入候选。

本地直接调用现有 `hardConditions`、`eligible`，使用三个公开型号的最小数据复现：

```text
models = ["mini2", "v2"]
MiniE        -> eligible: false
Mini2 V2     -> eligible: true
Mini2Plus V2 -> eligible: true
```

**建议**：优先按已发布目录识别完整型号，支持纯字母型号；版本片段不要独立充当另一个型号；增加多型号并集及相似型号隔离测试。

**证据**：`/tmp/cooyue-audit-20261204/model-filter-reproduction.json`、`/tmp/cooyue-audit-20261204/journeys.json`、`/tmp/cooyue-audit-20261204/assistant-zh-1440.png`、`/tmp/cooyue-audit-20261204/assistant-zh-1440-exact.png`。

### BUG-03 / P1：首页主视觉首次打开消失，脚本失败后一直缺失

**复现 A（正常网络，未人为限速）**：新浏览器上下文以 390px 打开 `/zh`。

**实测**：导航后约 1.9 秒、5.2 秒时，`.main-slider` 高度均为 0，轮播容器 `display: none`。页面直接显示后面的公司介绍；约 11.2 秒采样时主视觉才出现，高度约 752.5px，导致页面内容大幅移动。这是单次冷启动采样，不代表所有用户的固定耗时。

**复现 B（明确的故障注入）**：只拦截 `owl.carousel.min.js`，其余资源正常加载；主视觉一直隐藏，日志提示首页增强加载失败。

**已定位原因**：`next/src/styles/home-plugins.css:1` 已写了未初始化轮播的显示兜底，但项目源码没有引用这个文件。`next/src/lib/plugins/home.ts:43` 等待多个插件下载后才初始化轮播；`next/src/components/layout/PagePlugins.tsx:25` 失败后只记录警告。

**客户影响**：首屏看不到主营介绍和“浏览产品”入口；慢网或脚本加载失败会直接影响产品发现。

**建议**：保证服务端输出的首屏默认可见、布局稳定，轮播仅作为渐进增强；加载必要的兜底样式，避免无关插件失败连带隐藏主视觉。

**证据**：`/tmp/cooyue-audit-20261204/journeys.json`；截图 `hero-390-normal-initial.png`、`hero-390-normal-settled.png`、`hero-1440-blocked-settled.png`，均位于 `/tmp/cooyue-audit-20261204/`。

### BUG-04 / P2：无语言前缀的链接跳转后丢失搜索词和产品信息

**复现**：发送 `Accept-Language: zh-CN,zh;q=0.9,en;q=0.8`，打开：

```text
/search?keywords=PV400             -> 307 /zh/search
/contact?product=hikmicro-minie    -> 307 /zh/contact
```

**预期**：补上 `/zh` 时仍保留原有查询参数。

**客户影响**：从无语言前缀的推广链接、旧链接进入时，搜索词或待询盘产品丢失。站内已经带 `/zh`、`/en` 的链接不受这个问题影响。

**原因**：`next/src/middleware.ts:38` 使用 `pathname` 重新构造 URL，没有携带 `request.nextUrl.search`。

**建议**：克隆原 URL 后只修改 pathname，测试中文、英文、重复参数和编码字符；不要只针对某个产品链接打补丁。

**证据**：`/tmp/cooyue-audit-20261204/tls-and-routing.log`。

### BUG-05 / P2：失效产品链接进入英文死路页

**复现**：打开 `/zh/products/not-a-real-product-audit` 或 `/zh/not-a-real-page-audit`。

**实测**：HTTP 404 正确，但页面只有英文 `This page could not be found.`，没有中文说明、网站导航、返回产品目录或联系入口。与之对照，失效的 `/zh/news/...` 有完整中文返回入口。

**客户影响**：客户打开失效产品收藏或外部链接后，无法从当前页面继续找产品或询盘。

**建议**：补齐产品级及通用 404 的本地化与恢复入口，并保留真实 HTTP 404。

**证据**：`/tmp/cooyue-audit-20261204/explore.json` 及 `1440-zh-products-not-a-real-product-audit.png`。

### BUG-06 / P3：只带地区代码的中文语言偏好被识别成英文

**复现**：带 `Accept-Language: zh-CN` 请求 `/`。

**实测**：307 到 `/en/`。带完整的 `zh-CN,zh;q=0.9` 则可跳转中文，因此不能描述成“所有中文浏览器都跳英文”。

**原因**：`next/src/middleware.ts:16` 只精确匹配 `zh`、`en`，没有进行语言地区归一化。

**建议**：支持 `zh-CN` 等地区标签到基本语言的匹配，并按语言权重处理协商。

**证据**：`/tmp/cooyue-audit-20261204/tls-and-routing.log`。

## 客户信任与内容问题

### UX-01 / P2：页面 Logo 显示 Sinace，与 Cooyue 品牌不一致

桌面和手机页头实际显示 `Sinace`，页脚也可见同名标识；正文、公司名和域名则是 Cooyue。这不是接口报错，而是客户能直接看到的品牌一致性问题。

对应资源调用：`next/src/components/layout/Header.tsx:34`、`next/src/components/layout/MobileNav.tsx:50`、`next/src/components/layout/Footer.tsx:70`。

建议统一页头、移动菜单、页脚及站点图标；这会比很多细节动效更直接地影响新客户信任。截图：`/tmp/cooyue-audit-20261204/brand-390.png`。

### SEO-01 / P2：robots.txt 和 sitemap.xml 均不可用

正常文件路径被语言中间件重定向，最终结果：

```text
/robots.txt  -> /en/robots.txt  -> 404
/sitemap.xml -> /en/sitemap.xml -> 404
```

当前源码也没有对应生成路由或根目录静态文件；`next/src/middleware.ts:45` 没有排除这两个地址。

这是抓取发现和站点配置缺口，**不等于网站因此完全无法被搜索引擎收录**。建议提供有效文件并排除语言重定向，覆盖中英文产品和采购指南。

证据：`/tmp/cooyue-audit-20261204/tls-and-routing.log`。

### 其他客户视角观察

- 中文产品页标签标题仍为 `MiniE infrared equipment - Cooyue Tech` 等英文模板，源头是 `next/src/app/[lang]/products/[id]/page.tsx:96` 的默认标题。
- Mini 系列实测对比表主要是“红外、热成像、品牌、型号、分类”，缺少足够区分产品的技术参数。这是目录数据完整性问题，不是本次认定的对比按钮故障；应优先补齐重点销售产品已核实的参数，而不是生成未经核实的数据。

## 待继续观察的稳定性风险

英文输入 `Please compare PV400 and GF77 for methane inspections.` 共观察三次：两次能返回对应产品，一次页面显示 `This search could not finish. Please retry shortly.`，该次消息请求的 HTTP 状态仍是 200。流式接口在 HTTP 200 后仍可能以业务错误结束，不能只看状态码判断搜索成功。

单独搜索 MiniE 成功后，还遇到一次刷新时 `暂时无法连接助手，请稍后重试`。另一次英文会话刷新恢复正常。

这些是**已观察到但没有定位原因的间歇性故障**，不据此认定为固定失败、数据库问题或确定的生产失败率。后续应记录失败时的 SSE 终止事件、请求关联标识、模型阶段耗时与会话恢复接口耗时。

证据：`/tmp/cooyue-audit-20261204/journeys.json`、`/tmp/cooyue-audit-20261204/confirm.json`。后者保留了英文成功请求的完整 SSE 和接口状态，用于与失败运行对照。

## 已验证通过的范围

- 中英文联系草稿跨语言、返回、刷新恢复；字数边界、提交失败保留和模拟成功清除。
- 产品详情销售入口保留型号；语言切换和模拟提交正文都包含产品信息。
- 桌面和手机产品菜单分类锚点、产品来源链接、重点产品图片、采购指南 404 返回入口。
- 中英文五档视口布局和悬停文字对比度，共 10 组通过。
- 中文真实候选选择、真实产品对比、进入询盘补充需求表单。
- 英文手机真实产品对比表没有撑宽整个页面，询盘表单可进入，成功会话可以刷新恢复。
- 成像套件与 PV400 的 3D 场景滚动到视区后均达到 `ready`；抽查的文章、FAQ 和已加载页脚图片未见损坏。

这些通过项不包含真实邮件投递；也不覆盖前述证书问题和首屏加载阶段缺陷。

## 证据与回归入口

所有原始记录及截图保存在当前机器的 `/tmp/cooyue-audit-20261204/`。该目录是临时测试产物，不随 Git 提交，应在环境清理前另行归档。

- `explore.cjs` / `explore.json`：页面巡检及正常 TLS 失败记录。
- `journeys.cjs` / `journeys.json`：首页加载采样、故障注入、真实选型和对比。
- `confirm.cjs` / `confirm.json`：英文选型复核、SSE、刷新及 3D/文章检查。
- `website-regressions.log`：现有网站回归的 16 条 PASS。
- `layout-regressions.log`：现有布局回归的 10 条 PASS。
- `model-filter-reproduction.json`：最小型号过滤复现输出。
- `tls-and-routing.log`：证书、查询参数跳转、语言协商及 SEO 文件响应。

`journeys.json` 也保留了两类早期测试脚本错误：读取流式响应正文失败、locator 不唯一。这些不是网站缺陷；后续改为等待实际页面状态，并用浏览器内 fetch clone 捕获 SSE 后重新验证。截图或记录名包含 `failure` 也不单独作为缺陷判断依据。

现有浏览器测试通过临时 preload 启用诊断 TLS 例外，并额外阻止真实邮件请求，没有改动仓库里的测试文件。证书修复后的验收必须去掉此例外，重新从客户真实访问入口测试。
