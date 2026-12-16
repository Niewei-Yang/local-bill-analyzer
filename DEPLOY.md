# 纯前端版切换检查

Surge 与 Vercel 仅托管 static 目录，均连接同一 Neon 正式分支。下列初始化步骤只适用于首次迁移。请勿重复导入旧表。

1. 为目标 Neon 分支配置 Managed Auth。只为核验过的单一身份关联账本。使用 ledgerIdentity 生成账号别名，核对用户 ID 后关闭注册。
2. 创建独立的 ledger_api schema。仅向 Data API 暴露该 schema，禁用自动授权，配置仅受信站点可跨域。启用 Neon Auth JWT。核对 anonymous 和 authenticated 均无权访问原始表和备份。
3. 审核并执行 neon/schema.sql。用实际核验过的身份 ID 替换 neon/seed.sql 的占位符，在维护期从旧表生成一次初始快照。原表保留作回退，快照与旧版不会自动双向同步。后续写入包含压缩后的 SQLite 账本、版本号和独立的月预算。
4. 在 static/cloud.js 设置公开的 Auth、Data API HTTPS 端点。严禁放入数据库密码、连接串或管理密钥。将两个生产来源加入 Auth 和 Data API 允许名单。
5. 核对未登录及其他身份的访问限制、总笔数、总额、双端写入、版本冲突和备份恢复。实测通过后只发布 static 目录，两个入口使用同一构建。监测网络和同步状态，保留切换前部署以便回退。
