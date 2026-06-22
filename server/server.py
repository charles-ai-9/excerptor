#!/usr/bin/env python3
"""
摘录本后端服务 v2 — 写入 Obsidian Daily Notes

接收 Chrome 扩展发来的摘录，追加到 Obsidian vault 的 Daily/{date}.md。
遵循「🕸️ 摘录」章节格式，支持批注和标签。

启动方式：
    cd /path/to/MyWork
    python3 tools/word-extension/server.py

配置文件：
    tools/word-extension/config.json

📌 提示：如果从 Reasonix 内启动（sandbox 限制），会自动回退到项目内缓存路径。
       要直接写入 Obsidian vault，请在系统终端中手动运行以上命令。
"""

import json
import re
from datetime import datetime
from http.server import HTTPServer, BaseHTTPRequestHandler
from pathlib import Path


# ─── 配置 ───────────────────────────────────────────────────────────────────

CONFIG_PATH = Path(__file__).resolve().parent / "config.json"

if CONFIG_PATH.exists():
    with open(CONFIG_PATH) as f:
        _cfg = json.load(f)
else:
    _cfg = {}

VAULT_PATH = Path(_cfg.get("vault_path", str(Path(__file__).resolve().parent.parent.parent)))
DAILY_DIR = _cfg.get("daily_dir", "Daily")
FALLBACK_PATH = Path(__file__).resolve().parent.parent.parent / "_摘录缓存"
PRESET_TAGS = _cfg.get("preset_tags", ["tech", "pm", "english", "idea"])
PORT = _cfg.get("server_port", 8000)
SECTION_MARKER = "### 🕸️ 摘录"

# ─── 模板（新日记用） ──────────────────────────────────────────────────────

MARKDOWN_HEADER = """---
date: {date}
tags: [daily]
---

# 📅 {date}

---

## ✅ 今日重点

- 

---

## 📝 记录

### 工作
- 

### 学习
- 

### 🕸️ 摘录
- 

### 思考
- 

---

## 📋 待办

- [ ] 

---

## 📎 相关链接

- 
"""


def shorten_title(title: str, max_len: int = 50) -> str:
    """缩短标题，保留可读性"""
    if not title:
        return ""
    clean = title.strip().replace("|", "、").replace("\n", " ")
    if len(clean) <= max_len:
        return clean
    # 在合理位置截断（不截断单词中间）
    truncated = clean[:max_len].rstrip()
    # 去掉末尾不完整的单词
    last_space = truncated.rfind(" ")
    if last_space > max_len * 0.7:  # 如果截断点在后 30% 处
        truncated = truncated[:last_space]
    return truncated + "…"


def domain_from_url(url: str) -> str:
    """从 URL 提取域名"""
    if not url:
        return ""
    m = re.match(r'https?://([^/]+)', url)
    return m.group(1) if m else url


def format_entry(text: str, source_url: str, source_title: str,
                 comment: str = "", tags: list[str] | None = None) -> str:
    """格式化一条摘录条目"""
    clean_text = text.replace("|", "、").replace("\n", " ").strip()
    if len(clean_text) > 200:
        clean_text = clean_text[:200] + "…"

    # 来源链接用 🔗 符号表示，不占篇幅
    source_link = f" — [🔗]({source_url})" if source_url else ""

    lines = [f'- **"{clean_text}"**{source_link}']
    if tags:
        lines.append(f'  🏷️ {" ".join("#" + t for t in tags)}')
    if comment:
        lines.append(f'  💬 {comment.replace(chr(10), " ").strip()}')
    return "\n".join(lines)


def resolve_daily_path(date_str: str) -> tuple[Path, bool]:
    """返回 (可写的日记文件路径, 是否使用了回退)"""
    primary = VAULT_PATH / DAILY_DIR / f"{date_str}.md"
    try:
        primary.parent.mkdir(parents=True, exist_ok=True)
        # 测试可写性
        probe = primary.parent / ".wd_probe"
        probe.touch()
        probe.unlink()
        return primary, False
    except (OSError, PermissionError):
        fallback = FALLBACK_PATH / f"{date_str}.md"
        fallback.parent.mkdir(parents=True, exist_ok=True)
        return fallback, True


def append_to_daily(text: str, source_url: str, source_title: str,
                    comment: str = "", tags: list[str] | None = None) -> str:
    """追加一条摘录到当天的日记文件"""
    now = datetime.now()
    date_str = now.strftime("%Y-%m-%d")
    daily_path, used_fallback = resolve_daily_path(date_str)
    entry = format_entry(text, source_url, source_title, comment, tags)

    if not daily_path.exists():
        content = MARKDOWN_HEADER.format(date=date_str)
    else:
        content = daily_path.read_text(encoding="utf-8")

    marker = SECTION_MARKER
    if marker in content:
        idx = content.index(marker) + len(marker)
        rest = content[idx:]
        m = re.search(r'\n(?=#{1,6}\s)', rest)
        insert_pos = idx + m.start() if m else len(content)
        content = content[:insert_pos] + "\n" + entry + content[insert_pos:]
    else:
        todo_marker = "## 📋 待办"
        section = f"\n{marker}\n\n"
        if todo_marker in content:
            content = content.replace(todo_marker, section + entry + "\n\n" + todo_marker)
        else:
            content += section + entry + "\n"

    daily_path.write_text(content, encoding="utf-8")

    if used_fallback:
        print(f"  ⚠️ 回退到缓存路径（vault 不可写），请在系统终端运行以直写 vault")
    return str(daily_path)


# ─── HTTP 服务 ───────────────────────────────────────────────────────────────

class Handler(BaseHTTPRequestHandler):

    def do_POST(self):
        if self.path == "/api/add-word":
            try:
                length = int(self.headers.get("Content-Length", 0))
                body = json.loads(self.rfile.read(length))

                text = body.get("text", "").strip()
                source_url = body.get("source_url", "").strip()
                source_title = body.get("source_title", "").strip()
                comment = body.get("comment", "").strip()
                tags = body.get("tags", [])

                if not text:
                    self._json_response(400, {"error": "text 不能为空"})
                    return

                filepath = append_to_daily(text, source_url, source_title,
                                           comment, tags)
                print(f"✅ 已记录: {text[:40]}... → {filepath}")
                self._json_response(200, {"ok": True, "text": text, "file": str(filepath)})
            except Exception as e:
                print(f"❌ 错误: {e}")
                self._json_response(500, {"error": str(e)})
        else:
            self._json_response(404, {"error": "not found"})

    def do_GET(self):
        if self.path == "/api/health":
            self._json_response(200, {"status": "ok", "vault": str(VAULT_PATH)})
        elif self.path == "/api/config":
            self._json_response(200, {
                "vault": str(VAULT_PATH),
                "daily_dir": DAILY_DIR,
                "preset_tags": PRESET_TAGS
            })
        else:
            self._json_response(404, {"error": "not found"})

    def _json_response(self, code, data):
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, fmt, *args):
        print(f"  {args[0]}")


def main():
    print(f"📝 摘录本后端服务 v2")
    print(f"   Vault: {VAULT_PATH}")
    print(f"   日记: {DAILY_DIR}/")
    print(f"   端口: {PORT}")
    print(f"   按 Ctrl+C 停止\n")

    server = HTTPServer(("0.0.0.0", PORT), Handler)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n👋 已停止")
        server.shutdown()


if __name__ == "__main__":
    main()
