#!/bin/bash
# excerptor — 一键启动后端服务
# 使用方法：./start.sh

cd "$(dirname "$0")"
echo "📝 excerptor 后端服务"
echo "   先将 config.json.example 复制为 config.json 并填入你的 vault 路径"
echo "   按 Ctrl+C 停止"
echo ""

python3 server/server.py
