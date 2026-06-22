// 右键菜单 + 中转存储 + 转发到后端
chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: "lookupWord",
    title: "📝 记录到笔记",
    contexts: ["selection"]
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "lookupWord" && info.selectionText) {
    chrome.tabs.sendMessage(tab.id, { action: "lookupWord", word: info.selectionText.trim() });
  }
});

// 接收 content.js 发来的保存请求
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === "saveWord") {
    saveWord(msg).then(sendResponse);
    return true;
  }
});

async function saveWord({ text, source_url, source_title, comment, tags }) {
  const time = new Date().toLocaleString("zh-CN");
  const record = { text, source_url, source_title, comment, tags, time };

  // 1. 保存到本地存储（popup 展示用）
  try {
    const stored = await chrome.storage.local.get("recentWords");
    const words = stored.recentWords || [];
    words.push(record);
    while (words.length > 100) words.shift();
    await chrome.storage.local.set({ recentWords: words });
  } catch (e) {
    console.error("本地存储失败:", e);
  }

  // 2. 转发到后端服务（写入 Obsidian daily notes）
  try {
    const res = await fetch("http://localhost:8000/api/add-word", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, source_url, source_title, comment, tags })
    });
    return await res.json();
  } catch (e) {
    console.error("保存失败，请确认服务已启动: python3 tools/word-extension/server.py", e);
    return { error: e.message, localSaved: true };
  }
}
