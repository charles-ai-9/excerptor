// 预设标签（与 content.js 保持一致）
const PRESET_TAGS = ["tech", "pm", "english", "idea", "design", "growth"];
let currentTabUrl = "";
let currentTabTitle = "";

// ─── 初始化 ───────────────────────────────────────────────────────────────

document.addEventListener("DOMContentLoaded", () => {
  // 获取当前页面信息
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (tabs[0]) {
      currentTabUrl = tabs[0].url || "";
      currentTabTitle = tabs[0].title || "";
    }
  });

  // 读取来源开关偏好
  chrome.storage.local.get("recordSource", (data) => {
    const toggle = document.getElementById("sourceToggle");
    if (toggle) toggle.checked = data.recordSource === true;
  });

  // 来源开关变化时保存偏好
  document.getElementById("sourceToggle")?.addEventListener("change", (e) => {
    chrome.storage.local.set({ recordSource: e.target.checked });
  });

  // 渲染标签按钮
  const tagsContainer = document.getElementById("captureTags");
  PRESET_TAGS.forEach((tag) => {
    const btn = document.createElement("span");
    btn.className = "tag-btn";
    btn.textContent = "#" + tag;
    btn.dataset.tag = tag;
    btn.onclick = () => btn.classList.toggle("selected");
    tagsContainer.appendChild(btn);
  });
  // 自定义标签输入
  const customInput = document.createElement("input");
  customInput.className = "tag-custom";
  customInput.type = "text";
  customInput.placeholder = "+ 自定义";
  tagsContainer.appendChild(customInput);

  // 保存按钮
  document.getElementById("saveBtn").onclick = saveCapture;

  // 加载最近记录
  loadRecent();

  // Enter 保存（Shift+Enter 换行）
  document.getElementById("captureText").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      saveCapture();
    }
  });

  // 自动聚焦输入框
  setTimeout(() => document.getElementById("captureText").focus(), 100);
});

// ─── 保存 ─────────────────────────────────────────────────────────────────

async function saveCapture() {
  const text = document.getElementById("captureText").value.trim();
  if (!text) {
    showFeedback("请写点什么", "#e74c3c");
    return;
  }

  const comment = document.getElementById("captureComment").value.trim();

  // 收集标签
  const selectedTags = [];
  document.querySelectorAll(".tag-btn.selected").forEach((btn) => {
    selectedTags.push(btn.dataset.tag);
  });
  const customTag = document.querySelector(".tag-custom")?.value?.trim() || "";
  if (customTag) selectedTags.push(customTag);

  // 显示保存中
  showFeedback("⏳ 保存中…", "#888");

  try {
    const recordSource = document.getElementById("sourceToggle")?.checked === true;
    const msg = {
      action: "saveWord",
      text: text,
      comment: comment,
      tags: selectedTags
    };
    if (recordSource) {
      msg.source_url = currentTabUrl;
      msg.source_title = currentTabTitle;
    }
    const res = await chrome.runtime.sendMessage(msg);

    if (res && res.ok) {
      showFeedback("✅ 已记录", "#27ae60");
      // 清空输入
      document.getElementById("captureText").value = "";
      document.getElementById("captureComment").value = "";
      // 取消所有标签选择
      document.querySelectorAll(".tag-btn.selected").forEach((btn) => {
        btn.classList.remove("selected");
      });
      // 刷新最近记录
      loadRecent();
      // 重新聚焦
      setTimeout(() => document.getElementById("captureText").focus(), 200);
    } else {
      showFeedback("❌ " + (res?.error || "保存失败"), "#e74c3c");
    }
  } catch (e) {
    showFeedback("❌ 保存失败，请确认服务已启动", "#e74c3c");
  }
}

function showFeedback(msg, color) {
  const el = document.getElementById("saveFeedback");
  el.textContent = msg;
  el.style.color = color;
}

// ─── 加载最近记录 ─────────────────────────────────────────────────────────

function loadRecent() {
  chrome.storage.local.get("recentWords", (data) => {
    const list = document.getElementById("recentList");
    const words = data.recentWords || [];

    if (words.length === 0) {
      list.innerHTML = '<div class="empty">暂无记录</div>';
      return;
    }

    list.innerHTML = words.slice(-20).reverse().map((w) => {
      let html = '<div class="item">';
      html += `<div class="txt">${escapeHtml(w.text)}</div>`;
      if (w.tags && w.tags.length > 0) {
        html += `<div class="meta">${w.tags.map((t) => `<span class="tag-badge">#${escapeHtml(t)}</span>`).join("")}</div>`;
      }
      if (w.comment) {
        html += `<div class="meta">💬 ${escapeHtml(w.comment)}</div>`;
      }
      html += `<div class="meta">${escapeHtml(w.time || "")}</div>`;
      html += "</div>";
      return html;
    }).join("");
  });
}

function escapeHtml(text) {
  const d = document.createElement("div");
  d.textContent = text;
  return d.innerHTML;
}
