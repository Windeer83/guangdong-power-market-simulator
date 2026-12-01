# 在 Sealos 创建应用

## 当前在线应用

访问：**[广东电力市场仿真平台](https://power-market-wswdriet.sealosgzg.site/#transmission)**。

2026-12-01 已部署至 Sealos 广州区域，应用名称为 `power-market-kbynnedk`，运行镜像为 `ghcr.io/windeer83/guangdong-power-market-simulator:sha-7a67781`。配置为 1 个实例、0.5 核 CPU、512 MiB 内存，无数据库和持久化磁盘。

部署验证：实例 Ready 1/1，首页和 `/healthz` 返回 HTTP 200；公网页面已检查单击公式、双击依赖展开、情景切换、导出和手机布局。

可在 [Sealos 广州控制台](https://gzg.sealos.run/) 的应用管理中查看实例、日志与用量。GitHub 发布镜像后，在此应用中修改镜像版本并部署即可更新，保持原访问地址。

可复用模板位于 [`.sealos/template.yaml`](../.sealos/template.yaml)，包含 Deployment、Service、HTTPS Ingress 和控制台应用入口。模板固定使用本次已验证的镜像版本，通过 [Sealos 官方部署工具](https://github.com/labring/sealos-skills/tree/main/plugins/sealos/skills/use-sealos) 的 `deploy <template.yaml> --dry-run` 校验后，再移除 `--dry-run` 创建应用。模板为每个新实例生成独立名称和域名；更新当前应用时使用控制台的镜像更新操作。

## 1. 确认 GitHub 镜像已发布

打开仓库的 [Actions](https://github.com/Windeer83/guangdong-power-market-simulator/actions)，确认最新的 **Test and publish container** 为绿色。流水线已包含 Python 数值测试、因素图范围与展开测试、镜像构建、实际容器启动和仿真接口检查。

镜像地址：

```text
ghcr.io/windeer83/guangdong-power-market-simulator:latest
```

## 2. 镜像访问

本项目的 `latest` 镜像已于 2026-12-01 通过匿名拉取验证，可直接进入下一步，无需镜像凭据。每次发布的固定版本标签为 `sha-<7位提交号>`，可在 Actions 运行结果中查看。以下可见性设置供将来新建容器包或排查未授权错误时使用。

GitHub 的代码仓库可见性和容器包可见性分别管理。GHCR 第一次发布的包默认可能为 Private；代码公开后仍需确认包设置。

打开 [容器包设置](https://github.com/users/Windeer83/packages/container/guangdong-power-market-simulator/settings)，在 **Danger Zone → Change package visibility** 中将此包设为 **Public**。这是一次性操作，后续同名镜像版本沿用该设置。

设置后 Sealos 可匿名拉取，无需填写 GitHub 密码或令牌。如选择保留私有镜像，使用具备 `read:packages` 权限的 GitHub Personal Access Token（classic）作为镜像仓库凭据。

官方说明：[GitHub Container Registry](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)、[包的可见性](https://docs.github.com/en/packages/learn-github-packages/configuring-a-packages-access-control-and-visibility)。

## 3. 创建 Sealos 应用

进入 Sealos 的“应用管理 / App Launchpad / App Deploy”，创建新应用。可按下表起步，再根据实际访问量调整资源。

| 配置项 | 填写值 |
| --- | --- |
| 应用名称 | `power-market-simulator` |
| 镜像 | `ghcr.io/windeer83/guangdong-power-market-simulator:latest` |
| 实例数 | 1 |
| CPU | 0.5 核 |
| 内存 | 512 MiB |
| 容器端口 | **8000** |
| 公网访问 | 开启 |
| 启动命令 / 参数 | 留空，使用镜像默认命令 |
| 环境变量 | 无需添加 |
| 持久化存储 | 无需添加 |
| 健康检查（如可配置） | HTTP GET `/healthz`，端口 8000 |

如果所在区域提供 GitHub/GHCR 镜像加速，按 Sealos 控制台的实际提示使用；保留镜像仓库路径和版本标签。加速地址取自控制台，不使用未经核实的第三方镜像域名。

部署后打开 Sealos 分配的公网域名，确认首页为一张价格影响因素图，期末基准潜在议价价格为 **484.20 元/MWh**。点击“煤价上涨”后自动计算，期末潜在议价价格应为 **507.38 元/MWh**。单击节点可原地查看公式，双击展开依赖。

官方流程：[Sealos 创建单容器应用](https://sealos.io/docs/guides/app-deploy/first-deploy/)。本项目使用上表的 8000 端口。

## 4. 更新与回滚

1. 修改代码、参数默认值或模型后，提交并推送至 GitHub 的 `main`。
2. 等 Actions 通过，查看流水线摘要中的 `sha-xxxxxxx` 镜像标签。
3. 在 Sealos 修改镜像为该标签并重新部署。使用固定提交标签便于确认实际运行版本。
4. 回滚时填入上一版本的 `sha-xxxxxxx` 标签并部署。

情景数据保存在浏览器的当前站点存储中。更换部署域名或电脑前，在参数管理中导出 JSON；新站点导入后即可重新计算。

## 常见问题

- **ImagePullBackOff / 未授权**：检查镜像地址、标签和 GHCR 包的 Public 设置。
- **容器运行但网页打不开**：检查映射的容器端口是否为 8000，以及公网访问是否已开启。
- **参数修改后曲线未变**：点击“运行仿真”，页面只将成功运行的结果用于显示、保存和结果导出。
- **运行提示参数无效**：按错误消息调整对应参数；例如均价上限低于下限或断面潮流超过限额时，模型会返回具体说明。
