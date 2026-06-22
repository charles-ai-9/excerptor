# excerptor · Web Clipper

> **三种姿势，零摩擦摘录到你的 Obsidian。**  
> Chrome 扩展 + Python 后端，支持批注、标签、快捷键，直接写入每日笔记。

---

## 它能做什么

三种场景全覆盖：

| 场景 | 怎么触发 | 适合记什么 |
|------|---------|-----------|
| 💡 **灵感/想法** | `Cmd+Shift+K` 或点击扩展图标 | 脑子里冒出的想法、待办、突然想查的东西 |
| 📝 **摘句/段落** | 划选文字 → 浮动 📝 按钮 | 文章金句、技术要点、产品思路 |
| 🔤 **英语单词** | 同上，附赠词典释义 | 生词、地道表达、短语 |

共通能力：
- 💬 **批注**——写下"为什么记这个"
- 🏷️ **标签**——预设 6 类 + 自定义标签
- 🔗 **来源开关**——默认关闭，开启后用 🔗 符号记录来源 URL，不占篇幅
- ⚡ **快捷键**——`Cmd+Shift+K` 弹出面板，`Enter` 快速保存
- 📂 **直写 vault**——追加到 `Daily/YYYY-MM-DD.md` 的「🕸️ 摘录」章节

---

## 快速开始

### 1. 配置

```bash
cp config.json.example config.json
```

编辑 `config.json`，设置你的 Obsidian vault 路径：

```json
{
  "vault_path": "/Users/yourname/your-obsidian-vault",
  "daily_dir": "Daily",
  "preset_tags": ["tech", "pm", "english", "idea", "design", "growth"],
  "server_port": 8000
}
```

### 2. 加载扩展

Chrome → `chrome://extensions/` → 打开**开发者模式** → 点击**加载已解压的扩展程序** → 选择 `extension/` 目录

### 3. 启动后端

在终端中执行：

```bash
python3 server/server.py
```

保持终端开着，扩展就能正常工作。

### 4. 使用

**💡 有灵感时** — `Cmd+Shift+K` → 打字 → 选标签 → `Enter` 保存
**📝 看到好内容** — 划词 → 📝 按钮 → 批注 → ✅ 保存
**🔤 遇到生词** — 划词 → 📝 弹窗看释义 → ✅ 保存
**🖱️ 统一入口** — 选中文字 → 右键 → 📝 记录到笔记

> 💡 **来源开关**：默认不记录来源。需要时点击面板/弹窗中的「🔗 记录来源」开关，开启后会用 🔗 符号附加来源链接。

---

## 快捷键

| 操作 | Mac | Windows |
|------|-----|---------|
| 打开快速记录面板 | `Cmd+Shift+K` | `Ctrl+Shift+K` |
| 保存（任意输入框） | `Enter` / `Cmd+Enter` | `Enter` / `Ctrl+Enter` |
| 换行（仅批注输入框） | `Shift+Enter` | `Shift+Enter` |

---

## 输出位置

摘录写入 Obsidian vault 的 `Daily/YYYY-MM-DD.md`（当天日期），在 `### 🕸️ 摘录` 章节下：

```markdown
### 🕸️ 摘录

- **"Good product managers write clear PRDs; great product managers ask why."** — [🔗](https://svpg.com/...)
  🏷️ #pm #product-discovery
  💬 对写 PRD 模板有启发

- **"signing"**
  🏷️ #english
  💬 感觉这个单词很少见
```

来源开关开启时用 🔗 符号附加可点击的链接，关闭时只有摘录内容。

---

## 项目结构

```
excerptor/
├── extension/              ← Chrome 扩展
│   ├── manifest.json
│   ├── content.js          # 划词弹窗（批注/标签/词典）
│   ├── background.js       # 右键菜单 + 存储 + 转发
│   ├── popup.html / .js    # 快速记录面板（灵感模式）
│   └── icon16.png / icon48.png
├── server/                 ← Python 后端
│   └── server.py           # 写入 Obsidian daily notes
├── config.json.example     # 配置模板
├── start.sh                # 一键启动
├── .gitignore
├── LICENSE                 # MIT
├── README.md               # 本文件
└── VISION.md               # 设计理念 & 路线图
```

---

## 设计理念

详见 [VISION.md](VISION.md) —— 三层架构（浏览器扩展 → Obsidian 生态 → AI 编织）和自生长知识库的理念。

---

## License

MIT
