// 划词 → 浮动按钮 → 弹窗（含批注/标签）→ 确认后保存到 Obsidian
let btn = null;
let lastLookupResult = null;  // { text, phonetic, meaning }
const PRESET_TAGS = ["tech", "pm", "english", "idea", "design", "growth"];

// ---------- 样式注入 ----------
const STYLE_ID = "wd-style";
if (!document.getElementById(STYLE_ID)) {
  const s = document.createElement("style");
  s.id = STYLE_ID;
  s.textContent = `
    .wd-meaning { margin: 4px 0; }
    .wd-meaning i { color: #888; font-size: 12px; }
    .wd-example { color: #999; font-size: 12px; margin-left: 8px; border-left: 2px solid #ddd; padding-left: 6px; margin-top: 2px; }
    .wd-comment-input { width: 100%; min-height: 48px; border: 1px solid #ddd; border-radius: 6px; padding: 8px; font-size: 13px; resize: vertical; box-sizing: border-box; }
    .wd-comment-input:focus { outline: none; border-color: #3498db; }
    .wd-tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    .wd-tag-btn { display: inline-block; padding: 4px 12px; border-radius: 14px; font-size: 12px; border: 1px solid #ddd; background: #f5f5f5; color: #666; cursor: pointer; user-select: none; }
    .wd-tag-btn.selected { background: #3498db; color: #fff; border-color: #3498db; }
    .wd-tag-custom { border: 1px solid #ddd; border-radius: 14px; padding: 4px 12px; font-size: 12px; width: 100px; }
    .wd-tag-custom:focus { outline: none; border-color: #3498db; }
    .wd-section-label { font-size: 12px; color: #888; margin-top: 10px; margin-bottom: 4px; }
    .wd-toggle-row { display: flex; align-items: center; gap: 6px; margin-top: 8px; font-size: 12px; color: #888; cursor: pointer; user-select: none; }
    .wd-toggle-row input { display: none; }
    .wd-toggle-track { width: 30px; height: 16px; background: #ddd; border-radius: 8px; position: relative; transition: background .2s; flex-shrink: 0; }
    .wd-toggle-track::after { content: ""; position: absolute; top: 2px; left: 2px; width: 12px; height: 12px; background: #fff; border-radius: 50%; transition: left .2s; }
    .wd-toggle-row input:checked + .wd-toggle-track { background: #3498db; }
    .wd-toggle-row input:checked + .wd-toggle-track::after { left: 16px; }
  `;
  document.head.appendChild(s);
}

// ---------- 划词事件 ----------
document.addEventListener("mouseup", (e) => {
  const targetEl = e.target.nodeType === 3 ? e.target.parentElement : e.target;
  if (targetEl && targetEl.closest && (targetEl.closest(".wd-btn") || targetEl.closest(".word-popup"))) return;

  const sel = window.getSelection();
  const text = sel.toString().trim();

  if (btn) { btn.remove(); btn = null; }
  // 只处理 1-500 字符的文本
  if (!text || text.length > 500) return;

  btn = document.createElement("div");
  btn.className = "wd-btn";
  btn.textContent = "\u{1F4DD}";
  btn.title = "记录到笔记";
  btn.style.cssText = [
    "position: fixed; z-index: 99999; cursor: pointer;",
    "background: #3498db; color: #fff;",
    "width: 34px; height: 34px; border-radius: 50%;",
    "display: flex; align-items: center; justify-content: center;",
    "font-size: 17px; box-shadow: 0 2px 8px rgba(0,0,0,.25);",
    "left: " + (e.clientX + 12) + "px; top: " + (e.clientY - 12) + "px;",
  ].join(" ");
  btn.onclick = (ev) => { ev.stopPropagation(); lookupChain(text); btn.remove(); btn = null; };
  document.body.appendChild(btn);
});

document.addEventListener("mousedown", (e) => {
  if (btn && e.target !== btn && !btn.contains(e.target)) { btn.remove(); btn = null; }
});

// ---------- 右键菜单消息 ----------
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.action === "lookupWord" && msg.word) {
    lookupChain(msg.word);
  }
});

// ---------- 查词 API 链（英语辅助，失败不影响记录） ----------
const APIS = [
  {
    name: "FreeDictionary",
    url: function(w) { return "https://api.dictionaryapi.dev/api/v2/entries/en/" + encodeURIComponent(w); },
    parse: async function(data) {
      var meanings = data[0]?.meanings || [];
      var html = "";
      var phonetic = data[0]?.phonetic || "";
      var meaningText = "";
      for (var i = 0; i < Math.min(3, meanings.length); i++) {
        var m = meanings[i];
        var def = m.definitions?.[0];
        if (def) {
          html += "<div class=\"wd-meaning\"><i>" + m.partOfSpeech + "</i> " + def.definition + "</div>";
          if (def.example) html += "<div class=\"wd-example\">→ " + def.example + "</div>";
          meaningText += (meaningText ? "; " : "") + (m.partOfSpeech ? m.partOfSpeech + " " : "") + def.definition;
        }
      }
      return { html: html, phonetic: phonetic, meaning: meaningText };
    }
  },
  {
    name: "Wiktionary",
    url: function(w) { return "https://en.wiktionary.org/api/rest_v1/page/definition/" + encodeURIComponent(w); },
    parse: async function(data) {
      var en = data?.en || [];
      var html = "";
      var meaningText = "";
      for (var i = 0; i < Math.min(3, en.length); i++) {
        var p = en[i];
        if (p.partOfSpeech) html += "<i>" + p.partOfSpeech + "</i> ";
        var def = p.definitions?.[0];
        if (def?.definition) {
          var cleanDef = def.definition.replace(/<[^>]+>/g, "");
          html += "<div class=\"wd-meaning\">" + cleanDef + "</div>";
          meaningText += (meaningText ? "; " : "") + (p.partOfSpeech ? p.partOfSpeech + " " : "") + cleanDef;
        }
      }
      return { html: html, phonetic: "", meaning: meaningText };
    }
  }
];

async function lookupChain(text) {
  lastLookupResult = { text: text, phonetic: "", meaning: "" };
  // 读取来源开关偏好
  var pref = await chrome.storage.local.get("recordSource");
  var recordSource = pref.recordSource === true;
  var popup = createPopup(text, "⏳ 查词中...", recordSource);

  // 尝试查词，失败也不影响记录
  for (var i = 0; i < APIS.length; i++) {
    try {
      var controller = new AbortController();
      var timer = setTimeout(function() { controller.abort(); }, 5000);
      var res = await fetch(APIS[i].url(text), { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) continue;
      var data = await res.json();
      var result = await APIS[i].parse(data);
      if (result.html) {
        lastLookupResult = {
          text: text,
          phonetic: result.phonetic || "",
          meaning: result.meaning || ""
        };
        popup.querySelector(".wd-body").innerHTML = result.html;
        if (result.phonetic) {
          var phEl = document.createElement("div");
          phEl.style.cssText = "font-size:13px;color:#888;margin-top:4px;";
          phEl.textContent = result.phonetic;
          popup.querySelector(".wd-body").appendChild(phEl);
        }
        return;
      }
    } catch (e) {
      console.log(APIS[i].name + " failed: " + e.message);
    }
  }
  // 查词失败或非英语内容 → 隐藏释义区域
  popup.querySelector(".wd-body").style.display = "none";
}

// ---------- 弹窗 ----------
function createPopup(text, bodyHtml, recordSource) {
  var overlay = document.createElement("div");
  overlay.innerHTML = [
    '<div class="word-popup">',
    '  <div class="wd-header">',
    '    <strong class="wd-word">' + escapeHtml(text) + '</strong>',
    '    <span class="wd-close">✕</span>',
    '  </div>',
    '  <div class="wd-body">' + bodyHtml + '</div>',
    '  <div class="wd-section-label">💬 批注（可选）</div>',
    '  <textarea class="wd-comment-input" placeholder="为什么记这个？"></textarea>',
    '  <div class="wd-section-label">🏷️ 标签</div>',
    '  <div class="wd-tags" id="wd-tags"></div>',
    '  <label class="wd-toggle-row">',
    '    <input type="checkbox" id="wd-source-toggle">',
    '    <span class="wd-toggle-track"></span>',
    '    <span>🔗 记录来源</span>',
    '  </label>',
    '  <button class="wd-save">✅ 确认记录</button>',
    '</div>'
  ].join("\n");

  overlay.style.cssText = "position:fixed;z-index:99999;inset:0;background:rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center;";

  var popupEl = overlay.querySelector(".word-popup");
  popupEl.style.cssText = "background:#fff;border-radius:10px;padding:20px 24px;max-width:420px;width:90%;box-shadow:0 8px 30px rgba(0,0,0,.2);font-family:-apple-system,sans-serif;";
  overlay.querySelector(".wd-header").style.cssText = "display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;";
  overlay.querySelector(".wd-word").style.cssText = "font-size:18px;color:#2c3e50;word-break:break-word;";
  overlay.querySelector(".wd-close").style.cssText = "cursor:pointer;color:#999;font-size:18px;padding:4px;";
  overlay.querySelector(".wd-body").style.cssText = "font-size:14px;line-height:1.6;color:#555;min-height:20px;margin-bottom:4px;";
  overlay.querySelector(".wd-save").style.cssText = "margin-top:14px;padding:8px 20px;width:100%;border:none;border-radius:6px;background:#27ae60;color:#fff;font-size:14px;cursor:pointer;";

  // 渲染标签按钮
  var tagsContainer = overlay.querySelector("#wd-tags");
  PRESET_TAGS.forEach(function(tag) {
    var tagBtn = document.createElement("span");
    tagBtn.className = "wd-tag-btn";
    tagBtn.textContent = "#" + tag;
    tagBtn.dataset.tag = tag;
    tagBtn.onclick = function() { this.classList.toggle("selected"); };
    tagsContainer.appendChild(tagBtn);
  });
  // 自定义标签输入
  var customInput = document.createElement("input");
  customInput.className = "wd-tag-custom";
  customInput.type = "text";
  customInput.placeholder = "+ 自定义";
  tagsContainer.appendChild(customInput);

  // 事件
  overlay.querySelector(".wd-close").onclick = function() { overlay.remove(); };

  // 设置来源开关初始状态
  var sourceToggle = overlay.querySelector("#wd-source-toggle");
  if (sourceToggle) sourceToggle.checked = recordSource === true;

  overlay.querySelector(".wd-save").onclick = function() {
    saveWord(overlay);
  };
  overlay.onclick = function(e) { if (e.target === overlay) overlay.remove(); };

  // Enter 保存（焦点不在 textarea 时直接保存；在 textarea 时 Cmd+Enter 保存）
  overlay.addEventListener("keydown", function(e) {
    var tag = e.target?.tagName?.toLowerCase();
    if (e.key === "Enter" && !e.shiftKey) {
      if (tag !== "textarea" || e.metaKey || e.ctrlKey) {
        e.preventDefault();
        saveWord(overlay);
      }
    }
  });

  document.body.appendChild(overlay);
  return overlay;
}

// ---------- 保存 ----------
async function saveWord(overlay) {
  var data = lastLookupResult || {};
  var text = data.text || "";

  // 读取批注
  var comment = overlay.querySelector(".wd-comment-input")?.value?.trim() || "";

  // 读取标签
  var selectedTags = [];
  overlay.querySelectorAll(".wd-tag-btn.selected").forEach(function(btn) {
    selectedTags.push(btn.dataset.tag);
  });
  var customTag = overlay.querySelector(".wd-tag-custom")?.value?.trim() || "";
  if (customTag) selectedTags.push(customTag);

  // 读取来源开关
  var recordSource = overlay.querySelector("#wd-source-toggle")?.checked === true;

  function close() { try { overlay.remove(); } catch(_) {} }

  try {
    var msg = {
      action: "saveWord",
      text: text,
      comment: comment,
      tags: selectedTags
    };
    // 来源开关开启时才记录来源
    if (recordSource) {
      msg.source_url = window.location.href;
      msg.source_title = document.title;
    }
    var resp = await chrome.runtime.sendMessage(msg);
    if (resp && resp.ok) {
      close();
      showToast("✅ 已记录");
    } else {
      showToast("❌ " + (resp?.error || "保存失败，请确认服务已启动"));
    }
  } catch (e) {
    showToast("❌ 保存失败: " + e.message);
  }
}

function showToast(msg) {
  var t = document.createElement("div");
  t.textContent = msg;
  t.style.cssText = "position:fixed;bottom:80px;left:50%;transform:translateX(-50%);z-index:99999;background:#333;color:#fff;padding:10px 20px;border-radius:8px;font-size:14px;box-shadow:0 2px 8px rgba(0,0,0,.3);";
  document.body.appendChild(t);
  setTimeout(function() { t.remove(); }, 1800);
}

function escapeHtml(text) {
  var d = document.createElement("div");
  d.textContent = text;
  return d.innerHTML;
}
