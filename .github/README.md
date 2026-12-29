# DSH-Codex Connect · 0.2.1-roy.20

修正将模型目录中的 Ultra / Persistent 误发给 Responses 接口的问题。旧会话或默认设置若保留了不支持的档位，请另选当前模型可用的档位。启用 UI Enhancement 时从 **设置 → 插件设置** 进入。

### 从私有 GitHub 仓库安装

适用于 DSH Desktop 0.4.0-rc.1。在 **插件 → 添加插件 → 包名或地址** 粘贴下面一行，安装后确认启用。

```text
git+https://github.com/shuoli-roy/dsh-codex-connect-roy.git#v0.2.1-roy.20
```

需在运行 DSH 的 Windows 账户下预先配置有读取权限的 Git 凭据。不要在地址中填写令牌。优先使用[对应 Release](https://github.com/shuoli-roy/dsh-codex-connect-roy/releases/tag/v0.2.1-roy.20) 中固定到完整提交号的地址。升级前请结束涉及此插件的任务并保留旧包；若 DSH 提示已安装，先在插件管理器卸载同名包再安装新版，按提示决定是否重启。

**离线备份**：登录 GitHub 后从该 Release 下载 `dsh-codex-connect-roy-0.2.1-roy.20.tgz`，核对 SHA-256 后用插件管理器安装本地文件。不要选择 GitHub 自动生成的 Source code，也不要把私有附件的临时下载链接当作永久安装地址。

```text
bb5ed8f5f9156cd4eabd1d1f99a267e4f41c3df5f403402a869bd0de5c3ff61f
```

仓库根目录是可安装的预构建插件，保留包内原有说明及署名。详见[使用说明](https://github.com/shuoli-roy/dsh-codex-connect-roy/blob/v0.2.1-roy.20/README.md)。
