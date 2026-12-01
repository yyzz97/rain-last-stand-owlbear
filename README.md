# 队友全死自动播放雨爱

[Owlbear Rodeo 安装清单](https://yyzz97.github.io/rain-last-stand-owlbear/manifest-v0.1.1.json)

先决条件：Full Suite。打开控制面板时会检查当前客户端里的 Full Suite 是否响应。旧版本使用怪物图鉴的状态响应。

独立的 Owlbear Rodeo 2 扩展，与 `obr-suite` 先攻列表及其气泡生命值元数据联动。只统计非 GM 拥有、处于 CHARACTER 图层且加入先攻列表的图像角色（角色离线仍计入）；GM/房主、NPC、未加入先攻的角色均排除。战斗中，多名玩家角色恰好一名存活时播放《雨爱》；仅一名玩家角色时，该角色低于半血也播放《雨爱》。所有玩家角色血量均为 0 时播放《关羽之歌》，两首音乐互斥。HP 未知时不满足对应规则。GM 可分别启用/停用两条自动规则，并使用两条互斥的强制播放滑动开关；强制播放仍受战斗阶段限制。两首音频均随扩展提供并循环播放。

左上管理导航栏的扩展入口打开控制面板，不注册右侧工具栏工具。播放开关和音量是每位用户本地设置。GM 面板显示等待状态、两条自动播放规则和两条互斥的强制播放滑动开关；玩家端不会显示 GM 状态或管理开关。扩展需在 GM 和玩家客户端都启用；GM 汇总先攻/血量状态并同步曲目，所有客户端本地播放。Owlbear 浏览器可能要求用户允许扩展的 autoplay 权限。

## 开发与验证

需要 Node.js 20.19+ 或 22.12+。

```sh
npm install
npm test
npm run check
npm run build
npm run dev
```

`npm run dev` 后，将 Vite 地址的 `/manifest.json` 添加到 Owlbear。`npm run build` 输出到 `dist/`；将该目录作为静态站点托管。可用 `HOSTED_BASE_URL` 指定部署目录 URL（需以 `/` 结尾），例如 PowerShell `$env:HOSTED_BASE_URL='https://example.github.io/project/'`。

自动化测试覆盖离线角色纳入、GM 角色排除、单角色半血阈值、全员倒地及未知 HP 边界、强制开关互斥、战斗阶段约束、双端曲目同步与玩家端隐藏等待状态；尚未连接真实 Owlbear 房间实机验收。
