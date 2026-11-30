# 队友全死自动播放雨爱

[Owlbear Rodeo 安装清单](https://yyzz97.github.io/rain-last-stand-owlbear/manifest.json)

先决条件：Full Suite。打开控制面板时会检查当前客户端里的 Full Suite 是否响应。旧版本使用怪物图鉴的状态响应。

独立的 Owlbear Rodeo 2 扩展，与 `obr-suite` 先攻列表及其气泡生命值元数据联动。它只统计当前在线 PLAYER 拥有、处于 CHARACTER 图层且加入先攻列表的图像角色；GM/房主、NPC、未加入先攻的角色均排除。战斗开始后，至少两名玩家角色参加，且恰好一名角色血量大于 0、其他角色血量为 0 时，各客户端循环播放随附的 `雨爱.mp3`。血量未知时不触发。

左上管理导航栏的扩展入口打开控制面板，不注册右侧工具栏工具。面板的播放开关和音量是每位用户本地设置。扩展需在 GM 和玩家客户端都启用；GM 汇总先攻/血量状态并同步给房间，所有客户端本地播放。Owlbear 浏览器可能要求用户允许扩展的 autoplay 权限。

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

自动化测试覆盖判定边界、清单结构、模拟双客户端起停和本机静音，但未连接真实 Owlbear 房间或 obr-suite 实机验收。
