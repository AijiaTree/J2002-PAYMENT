# 供应商付款看板

上传“供应商结算与支付台账”（xlsx）后，自动分析付款进度、账龄、资金计划和供应商付款情况的静态网页。

## 使用方法

1. 打开网站，点“选择台账文件”，或把 xlsx 直接拖到页面上。
2. 左侧导航切换各个页面：总览、待跟进付款、付款明细、账龄与资金计划、供应商汇总、供应商付款分析、合同类型与账期、计算口径。
3. 每天更新台账后重新上传即可；最近一次上传会保存在本浏览器，下次打开自动载入。

## 数据安全

- 台账只在使用者自己的浏览器里解析，不会上传到任何服务器，也不会写入这个仓库。
- 仓库里不放任何台账数据；`.gitignore` 已排除 `*.xlsx`、`*.xls`、`*.csv` 和 `data.json`，防止误提交。
- 想清除本机保存的数据：在“计算口径”页点“清除本浏览器保存的台账”。

## 台账格式要求

- 表头需要包含 `Name of Subcontractor/Supplier`，页面会在前 25 行里自动找到表头所在行，列的顺序可以变。
- 用到的列（按英文表头关键词识别）：Scope of Works、SAP CONTRACT TYPE、Contract/LPO Ref、Payment Type、Contract/LPO Amount、Cost code、IPC NO、Received Invoice Date、Payment Terms、Payment Due Date、Expected Fund Plan Month、发票号、JSD Current、JSD STATUS、JFK Current、JFK STATUS、Cheque No.、Cheque Amount、Cheque Date、Remark。
- 读到 `TOTAL 合计` 这一行就停止。

## 部署（GitHub Pages）

仓库 Settings → Pages → Build and deployment：Source 选 **Deploy from a branch**，Branch 选 `main`、目录 `/ (root)`，保存。一两分钟后页面顶部会显示网址。

## 技术说明

- 纯静态页面，就一个 `index.html`，不需要构建，也没有后端。
- xlsx 用 [SheetJS](https://sheetjs.com/) 0.18.5 在浏览器里解析（从 cdnjs 加载）。
