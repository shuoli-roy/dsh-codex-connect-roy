# DSH-Codex Connect — 0.3.0

作者：shuoli-roy · 仓库：https://github.com/shuoli-roy/dsh-codex-connect · 许可证：Apache-2.0

DSH-Codex Connect 是独立维护的本地插件，通过 ChatGPT OAuth 提供 OpenAI Codex 模型连接，并可选 OpenAI API 模式。它是修改分支，并非 DSH 或 OpenAI 官方组件。可见名称为 **DSH-Codex Connect**，包名为 `dsh-codex-connect`。

## 安装

1. 打开左侧 **Plugins → Add plugin**。
2. 推荐安装固定到完整 40 位提交的 Git 地址：
   `git+https://github.com/shuoli-roy/dsh-codex-connect.git#<完整40位提交>`
   仓库各 Release 页面会提供带实际完整提交 SHA 的地址。
3. 也可从 **Releases** 下载 `.tgz`，通过同一入口安装。Git 安装的副本可在插件页一键更新；`.tgz` 和 Release 副本需要手动更新。

移除旧的 `dsh-codex-connect-roy`（0.2.1-roy.21）之前，请先结束活动请求和任务，并备份 DSH profile。不要同时启用新旧两个包：它们都会注册 `openai-codex` provider。已有登录数据和 API 密钥会保留在凭据记录中；为兼容旧数据，持久化凭据键可能仍是 `dsh-codex-connect-roy/...`。已有配置因此不会自动丢失，但不应视为有保证的一键迁移：引用旧模块名的 profile 覆盖项可能需要调整。本版本不会改写或删除旧登录数据。

## 设置与连接

在左侧打开 **Plugins → DSH-Codex Connect**。插件页包含更新面板和连接编辑页；不再使用原来的“设置 → 插件设置”入口，全局“设置 → 模型”也不再有重复的 Connect 编辑入口。

- **账户与额度（Account & quota）**：在 **ChatGPT 订阅** 与 **OpenAI API** 之间切换，查看账户与额度，并保存 API 密钥。网络与能力设置作用于 ChatGPT，不作用于 API 连接。
- **模型（Models）**：使用 **获取模型（Fetch models）**，勾选所需模型并显式保存。仅获取不会启用所有发现的模型，也不会更改默认模型。两种模式都只显示所选模型支持的推理档位，最高为 Max（模型声明支持时包括 Off）；不提供 Ultra 或 Persistent。若旧会话仍显示不支持的档位，请在该会话中重新选择推理强度；只点击已选模型不会清除旧值。
- 连接模式会保留；首次使用时默认 ChatGPT，直到你显式切换。切换不会退出登录、吊销密钥或改变运行中的调用；请先结束活动工作。API 模型会带有 API 标记，内部使用 `api.` 前缀，避免订阅选择在无提示的情况下授权付费 API 调用。可移植历史会在下一次请求时发送到所选服务；项目访问权限、支持的参数、上下文限制和计费仍然适用。
- **API 密钥**：只在掩码的“账户”输入框中输入。密钥单独保存在 DSH 本地凭据服务中，不在 Connect 配置或共享环境变量引用里，也不应粘贴到聊天。保存密钥不会更改默认模型。API 模式下不显示用量、余额或剩余额度条；API 用量与 ChatGPT 分开计费。移除密钥需要确认，且不会在 OpenAI 侧吊销该密钥。

## 更新

插件页会读取本仓库的 GitHub 标签，显示当前版本和最新发布；点击 **重新检查** 刷新。存在较新发布且 DSH 确认当前副本来自预期 Git 仓库时，会出现 **更新到 vX** 按钮。DSH 原生插件管理器会短暂停用插件、移除旧副本、安装固定到该提交的 Git 源，并在安装失败时恢复旧版本。某些情况需要重启 DSH；请按页面提示操作，并等待活动任务结束。

检查结果会缓存约一小时。网络或 GitHub API 速率限制导致失败时，页面会给出提示，并保留 Release 下载入口；检查失败并不代表已安装版本最新。`.tgz` 和 Release 副本请从 **Releases** 下载新包，并通过 DSH 插件管理器替换。不要手改 profile、删除已安装模块，也不要为了升级而退出登录。

## 安全与数据说明

- 仅使用可信的 DSH 安装、账户和本地计算机。DSH 默认的本地凭据文件不是加密保险库；请防止以你的系统用户身份运行的其他程序和代理读取它。不要把密钥粘贴到聊天或日志。
- 密钥管理需要已登录的所有者浏览器、仅回环监听器，以及 DSH 当前的服务准入与记录接口。普通状态和模型列表响应从不包含密钥。**显示完整密钥** 是 API 模式下的显式只读操作；请手动隐藏或等待 30 秒，并在显示期间避免共享屏幕。
- 模型目录刷新失败时会保留上次成功的目录作为缓存，不会标成最新；账号权限、灰度发布和额度由上游控制。发布说明或测试中出现的模型名，不代表该账户一定可用。
- 停用本插件会移除 `openai-codex` provider，但不会删除凭据、生成的图片或会话历史。现有账户、额度、Fast Mode、代理、搜索、图片和原生上下文管理功能仍按各自显式设置保留。

## 署名

上游：Frank Song 的 dsh-codex-connect 与 Yan-Zero 的 Yan-Zero/dsh-codex；贡献者署名保留。OAuth 登录与刷新代码来自 earendil-works/pi（@earendil-works/pi-ai 0.84.4，MIT）。更新状态分类与版本比较思路改编自 DS Harness Remote 0.7.0（MIT，Copyright (c) liguobao）。许可证为 Apache-2.0，LICENSE 与 NOTICE 保留。作者：shuoli-roy。
