# 供应商付款看板

上传“供应商结算与支付台账”（xlsx）后，自动分析付款进度、账龄、资金计划和供应商付款情况的静态网页。

## 使用方法

1. 打开网站，点“选择台账文件”，或把 xlsx 直接拖到页面上。
2. 左侧导航切换各个页面：总览、待跟进付款、付款明细、账龄与资金计划、供应商汇总、供应商付款分析、合同类型与账期、战争索赔依据、计算口径。
3. 每天更新台账后重新上传即可；最近一次上传会保存在本浏览器，下次打开自动载入。

## 战争索赔依据

- 以“收到发票日”所在月份作为索赔月；原采购价取基准期 2026-01-01 至 2026-03-31 的市场价（页面内“基准价格库”，含来源；空白项需补该期间报价）。
- 材料分项：点“下载材料分项模板”（每期付款一行，已带合同号、期数、发票号和付款包路径），按结算文件夹里该期付款包的 Att.2 结算清单填写每种材料的本期数量、单价，合计应等于 JSD 金额，再“上传材料分项表”。系统按“合同号 + 期数”对回台账；没有分项的付款按一行列出，可在表中直接补数量。
- 点“导出当月索赔依据”生成 Excel：明细表（公司 A–X 格式 + 发票追溯列）、汇总、发票追溯清单、基准价格库、附件索引。
- 线上代码只内置公开市场价。项目合同价（供应商 LPO / 报价）点“导入基准价格库”上传本机的「基准价格库」Excel 载入：基准期内的价格参与自动匹配并优先于市场价，期外价格只作参考。
- “供应商名对照”：台账供应商名和结算文件夹名写法不同时在此对应（可导入两列 Excel），导出的付款包路径按文件夹写法。
- 基准库修改、分项表和勾选结果只保存在本浏览器。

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
