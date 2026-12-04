# 官网询盘与导航回归

## 行为约定

- 联系表单草稿仅存于当前标签页的 `sessionStorage`，中英文共用；普通询盘与各产品询盘分开保存。提交失败保留，提交成功清除。不会把客户新输入的姓名、邮箱或留言写入网址。
- 产品详情页两个销售入口均携带 `product` 参数。联系页从公开产品记录解析型号，展示产品链接、预填型号；发送时独立附上型号，即使客户把留言改成“请报价”也不会丢失产品上下文。
- 留言显示当前长度与可用上限。产品询盘预留型号前缀占用的长度，使提交正文不超过服务端的 1000 字符上限。超限输入和粘贴均保留，显示提醒并禁用发送，不静默截断。
- 产品目录保留所有公开分类的锚点；父分类展示子分类入口，空分类说明暂无公开产品，不使用其他分类产品填充。
- 详情页显示记录中的来源名称和 HTTP(S) 来源链接；来源是目录原有资料，不代表已核实全部原厂规格或授权关系。
- 首页重点产品与详情共用产品图片；无图时显示明确占位，不再使用办公人物照。
- 失效文章继续返回 HTTP 404，并按当前语言提供采购指南和首页入口。

## 图片来源

- 成像套件与 PV400 使用产品目录已有图片。
- `next/public/assets/images/products/boson.png` 为 Boson 产品记录缺图时使用的型号专用图，下载于 2026-12-04。
- 原厂页面：`https://oem.flir.com/products/boson/`
- 图片地址：`https://oem.flir.com/globalassets/imported-assets/image/boson-family---product-image-prc-refl-600px.png`

## 验证

在 `next` 目录运行：

```bash
npm run test:rendering
npm run test:website:browser
npm run test:layout:browser
```

浏览器测试默认连接 `http://127.0.0.1:3011`，可用 `COOYUE_TEST_ORIGIN` 切换环境。需要预先安装 Playwright 与 Chromium，也可通过 `PLAYWRIGHT_MODULE` 和 `PLAYWRIGHT_EXECUTABLE_PATH` 指定现有安装。

新增测试覆盖中英文、1440px 桌面和 390px 窄屏，检查两次语言切换与浏览器返回、刷新恢复草稿、长度边界及粘贴、失败保留和成功清除、型号实际提交、所有菜单分类、来源链接、实物图与 404 返回入口。测试拦截联系提交，不发送真实邮件。
