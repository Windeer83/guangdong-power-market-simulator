# 广东电力交易研究平台

以 Python 实现广东年度中长期价格系统动力学模型，以 React 网页展示价格传导、节点公式、仿真和情景对比。运行不需要 Vensim、MATLAB 或 XMind。

## 功能

- **价格传导分析（首页）**：六条业务路径展示实时节点值、同一时点的基准差值和公式依赖；点选节点查看原始公式、数值代入、参数来源、全部上下游。416 个节点均可搜索，折叠连线可展开完整路径。
- **价格分项核算**：把潜在议价目标的各项按原模型积分，列明成本、供需、风险、议价、初始值、品种偏移及合同限价共 11 项，合计严格还原综合成交价；支持导出当前时点的公式和计算依据。
- **仿真工作台**：基准、煤价上涨、供需趋紧预设；综合价格、分品种价格、待签电量曲线；逐月签约结果与完整 CSV 导出。
- **情景对比**：同时比较最多 6 个情景，保存最多 12 个自定义情景，支持载入已保存参数继续研究。
- **参数管理**：按名称、编号、业务模块筛选全部可编辑输入；查看单位、取值范围、来源；导入和导出 JSON 参数文件。
- **模型说明**：查看价格形成与签约反馈结构，查询全部 416 个变量的公式、类型和依赖关系。

界面采用深蓝导航、白色工作区和电力交易表格布局，适配桌面与手机。情景保存于当前浏览器；跨电脑使用时导出并导入参数文件。

演示入口：选择「煤价上涨」→「供电成本路径」→ 点击「煤电供电成本」。可以看到 `960 × 350 ÷ 1000 + 100 = 436`，继续追溯电源权重、传导系数、议价积分和成交加权。拖动时点到第 2 月，成本项已变化；第 2.125 月开始进入价格状态。使用步骤见 [价格传导分析](docs/TRANSMISSION.md)。

## 模型口径

模型版本为 v12，含 **416 个变量、15 个存量**。15 个存量包括 12 个履约月的累计新增合约量，以及双边、挂牌、集中竞争 3 类议价价格状态。

时间轴表示固定履约年度下的交易推进过程，默认 0–6 月，显式欧拉步长 0.125 月。12 个履约月份分别记录，年度电量没有按交易推进月重复累积。

当前使用演示参数。价格传导系数、补签与议价调整时间需用真实数据校准。原模型的历史观测值单独记录，未用于标定。模型中的代表断面检查、两个压力时段与代表交易单元可继续扩展。

方程原件在 [`models/v12.mdl`](models/v12.mdl)，独立运行的模型目录在 [`models/model.json`](models/model.json)。运行时仅读取模型目录，无外部文件路径依赖。详细说明见 [`docs/MODEL.md`](docs/MODEL.md)。

## 本地运行

需要 Python 3.13、Node.js 24。Windows 在本目录执行：

```powershell
.\start.ps1
```

脚本创建项目虚拟环境、安装锁定的依赖并构建页面。随后打开 **http://127.0.0.1:8000**。关闭终端或按 `Ctrl+C` 停止服务。

也可手动运行：

```sh
python -m venv .venv
# Windows: .venv\Scripts\activate
# Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
npm ci --prefix frontend
npm run build --prefix frontend
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

开发时先运行上述 Python 服务，再在另一个终端执行 `npm run dev --prefix frontend`。Vite 的 `/api` 请求会代理到本机 8000 端口。

## 容器和 Sealos

GitHub Actions 在每次向 `main` 推送时运行数值测试、构建单容器应用、启动容器检查首页与仿真接口，然后发布到 GitHub Container Registry：

```text
ghcr.io/windeer83/guangdong-power-market-simulator:latest
```

每次发布同时提供 `sha-<7位提交号>` 标签，便于固定版本与回滚。`v*` 标签推送还会发布对应版本标签。

```sh
docker compose up --build -d
```

Sealos 配置：容器端口 **8000**，启用公网访问，启动命令和环境变量保持空白；无需数据库与持久化磁盘。当前镜像已验证可以匿名拉取，无需镜像凭据。完整步骤见 **[Sealos 部署说明](docs/DEPLOY_SEALOS.md)**。

## 验证

```sh
pip install -r requirements-dev.txt
python -m unittest discover -s tests -v
npm run build --prefix frontend
```

自动测试覆盖方程同源性、Vensim 历史导出结果、煤价冲击时点、签约反馈、净合约与考核口径、参数有效性、并发隔离和 API/CSV。新增核算测试检查不同步长、初始价格、调整时间、交易权重和限价下，各时点的 11 项合计与实际成交价一致。Vensim 对照使用已保存的原生输出，运行测试本身不调用 Vensim。

演示参数下：

| 情景 | Python 期末价格（元/MWh） | 保存的 Vensim 期末价格（元/MWh） |
| --- | ---: | ---: |
| 基准 | 484.689774 | 484.690 |
| 第 2 月煤价增加 160 元/吨 | 507.859860 | 507.860 |
| 均价上限 430 元/MWh | 430.000000 | 430.000 |

## 项目结构

```text
backend/              Python 方程求值、积分与 HTTP 接口
frontend/src/         页面、组件、图表与界面样式
models/               模型方程和变量目录
tests/                数值对照、业务边界与接口测试
docs/                 模型、使用及 Sealos 部署说明
.github/workflows/    测试、镜像构建和发布
Dockerfile            前端构建 + Python 运行镜像
compose.yaml          本地容器启动配置
start.ps1             Windows 本地启动脚本
```

接口文档：启动服务后打开 `/docs`；健康检查：`/healthz`。
