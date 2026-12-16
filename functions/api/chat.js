<!DOCTYPE html>
<html lang="zh-Hant">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>北爛損友聊天室</title>
  <script src="https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js"></script>
  <style>
    :root {
      --bg: #efeae2;
      --header-bg: #2c2623;
      --header-text: #f7f3ee;
      --bot-bubble: #ffffff;
      --user-bubble: #d9fdd3;
      --text-main: #1f1c1a;
      --text-muted: #7a726b;
      --accent: #3d2f24;
      --border: #dcd3c9;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans TC", sans-serif;
      background: #1c1917;
      color: var(--text-main);
      height: 100dvh;
      display: flex;
      justify-content: center;
    }
    .app {
      width: 100%;
      max-width: 540px;
      height: 100dvh;
      background: var(--bg);
      display: flex;
      flex-direction: column;
      box-shadow: 0 0 24px rgba(0,0,0,0.35);
    }
    header {
      background: var(--header-bg);
      color: var(--header-text);
      padding: 12px 14px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-shrink: 0;
    }
    .title-wrap { display: flex; flex-direction: column; min-width: 0; }
    .title { font-size: 16px; font-weight: 700; display: flex; align-items: center; gap: 6px; }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: #4ade80; display: inline-block; flex-shrink: 0; }
    .subtitle { font-size: 11px; color: #bfb5ac; margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .header-actions { display: flex; gap: 4px; flex-shrink: 0; }
    .btn-sm {
      background: rgba(255,255,255,0.12);
      color: var(--header-text);
      border: 1px solid rgba(255,255,255,0.18);
      border-radius: 8px;
      padding: 6px 7px;
      font-size: 12px;
      cursor: pointer;
    }
    .btn-sm:active { opacity: 0.75; }
    .btn-sm:disabled { opacity: 0.45; cursor: not-allowed; }

    .chat-box {
      flex: 1;
      overflow-y: auto;
      padding: 14px 12px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      background: var(--bg);
    }
    .msg-row {
      display: flex;
      flex-direction: column;
      max-width: 82%;
    }
    .msg-row.user { align-self: flex-end; align-items: flex-end; }
    .msg-row.model { align-self: flex-start; align-items: flex-start; }

    .bubble {
      padding: 9px 12px;
      border-radius: 14px;
      font-size: 15px;
      line-height: 1.45;
      word-break: break-word;
      white-space: pre-wrap;
      box-shadow: 0 1px 2px rgba(0,0,0,0.08);
    }
    .msg-row.user .bubble {
      background: var(--user-bubble);
      border-bottom-right-radius: 4px;
    }
    .msg-row.model .bubble {
      background: var(--bot-bubble);
      border-bottom-left-radius: 4px;
    }

    .quote-preview {
      font-size: 12px;
      color: var(--text-muted);
      background: rgba(0,0,0,0.05);
      border-left: 3px solid #8c7a6b;
      padding: 4px 8px;
      border-radius: 6px;
      margin-bottom: 5px;
    }

    .meme-bubble {
      margin-top: 2px;
      padding: 5px;
      background: #ffffff;
      border-radius: 14px;
      max-width: 250px;
      box-shadow: 0 2px 6px rgba(0,0,0,0.1);
      overflow: hidden;
    }
    .meme-img {
      display: block;
      width: 100%;
      height: auto;
      border-radius: 10px;
      object-fit: contain;
    }

    .msg-meta {
      display: flex;
      align-items: center;
      gap: 8px;
      margin-top: 3px;
      font-size: 11px;
      color: var(--text-muted);
    }
    .reply-link {
      background: none;
      border: none;
      color: var(--text-muted);
      font-size: 11px;
      cursor: pointer;
      text-decoration: underline;
    }

    .quick-bar {
      padding: 6px 10px;
      display: flex;
      gap: 6px;
      overflow-x: auto;
      background: #e7e0d6;
      border-top: 1px solid var(--border);
      flex-shrink: 0;
    }
    .chip {
      white-space: nowrap;
      background: #ffffff;
      border: 1px solid var(--border);
      border-radius: 999px;
      padding: 5px 10px;
      font-size: 12px;
      color: var(--text-main);
      cursor: pointer;
    }

    .replying-banner {
      display: none;
      background: #e2d9ce;
      padding: 6px 12px;
      font-size: 12px;
      color: var(--text-main);
      justify-content: space-between;
      align-items: center;
      border-top: 1px solid var(--border);
    }
    .replying-banner.active { display: flex; }

    .input-area {
      background: #f5f1eb;
      padding: 8px 10px;
      display: flex;
      gap: 8px;
      align-items: flex-end;
      border-top: 1px solid var(--border);
      flex-shrink: 0;
    }
    textarea {
      flex: 1;
      border: 1px solid var(--border);
      border-radius: 18px;
      padding: 9px 14px;
      font-size: 15px;
      font-family: inherit;
      resize: none;
      max-height: 96px;
      outline: none;
      background: #ffffff;
    }
    textarea:disabled {
      background: #ece7e0;
      color: var(--text-muted);
    }
    .send-btn {
      background: var(--accent);
      color: #ffffff;
      border: none;
      border-radius: 18px;
      padding: 9px 16px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      flex-shrink: 0;
    }
    .send-btn:disabled { opacity: 0.5; cursor: not-allowed; }
  </style>
</head>
<body>
  <div class="app" id="appRoot">
    <header>
      <div class="title-wrap">
        <div class="title"><span class="dot"></span> 北爛損友</div>
        <div class="subtitle" id="statusBar">人數讀取中...・本輪 0/10 則</div>
      </div>
      <div class="header-actions">
        <button class="btn-sm" id="shotBtn" title="將完整對話截圖存成圖片">截圖</button>
        <button class="btn-sm" id="exportBtn" title="匯出文字紀錄">匯出</button>
        <button class="btn-sm" id="clearBtn" title="清空目前畫面並開新的一輪">清空</button>
        <button class="btn-sm" id="resetMemBtn" title="忘掉過去記住的偏好與糾正">重設</button>
      </div>
    </header>

    <div class="chat-box" id="chatBox"></div>

    <div class="quick-bar">
      <button class="chip" data-text="好不想讀書喔 救命">不想讀書</button>
      <button class="chip" data-text="幫我算一下微積分跟綜所稅">問專業題</button>
      <button class="chip" data-text="你很欠揍欸">罵他測抽圖</button>
      <button class="chip" data-text="中午吃什麼好煩">吃啥糾結</button>
    </div>

    <div class="replying-banner" id="replyBanner">
      <span id="replyBannerText">回覆：</span>
      <button class="reply-link" id="cancelReplyBtn">取消</button>
    </div>

    <div class="input-area">
      <textarea id="msgInput" rows="1" placeholder="講點幹話..."></textarea>
      <button class="send-btn" id="sendBtn">送出</button>
    </div>
  </div>

  <script>
    const MEME_MAP = {
      bufang: "memes/bufang.jpg",
      dengyan: "memes/dengyan.jpg",
      damaozi: "memes/damaozi.jpg",
      sigma: "memes/sigma.webp",
    };
    const MAX_MESSAGES = 10;

    let userId = localStorage.getItem("beilan_user_id");
    if (!userId) {
      userId = "u_" + Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
      localStorage.setItem("beilan_user_id", userId);
    }

    const chatBox = document.getElementById("chatBox");
    const statusBar = document.getElementById("statusBar");
    const msgInput = document.getElementById("msgInput");
    const sendBtn = document.getElementById("sendBtn");
    const shotBtn = document.getElementById("shotBtn");
    const exportBtn = document.getElementById("exportBtn");
    const clearBtn = document.getElementById("clearBtn");
    const resetMemBtn = document.getElementById("resetMemBtn");
    const replyBanner = document.getElementById("replyBanner");
    const replyBannerText = document.getElementById("replyBannerText");
    const cancelReplyBtn = document.getElementById("cancelReplyBtn");

    let history = [];
    let userMsgCount = 0;
    let totalUsers = null;
    let quotingText = "";
    let isComposing = false;
    let isSending = false;

    function updateStatusBar() {
      const countText = totalUsers === null ? "人數讀取中..." : `累計 ${totalUsers} 人`;
      const limitReached = userMsgCount >= MAX_MESSAGES;
      statusBar.textContent = `${countText}・本輪 ${userMsgCount}/${MAX_MESSAGES} 則${limitReached ? "（已達上限）" : ""}`;
      msgInput.disabled = limitReached;
      sendBtn.disabled = limitReached || isSending;
      if (limitReached) {
        msgInput.placeholder = "這輪10則聊完了 按「清空」再開一輪";
      } else {
        msgInput.placeholder = "講點幹話...";
      }
    }

    async function fetchUserCount() {
      try {
        const res = await fetch("/api/chat", { method: "GET" });
        if (!res.ok) return;
        const data = await res.json();
        if (typeof data.userCount === "number") {
          totalUsers = data.userCount;
          updateStatusBar();
        }
      } catch (_) {
        // 讀取人數失敗不影響聊天
      }
    }

    function formatTime() {
      const d = new Date();
      return d.toTimeString().slice(0, 5);
    }

    function parseReply(raw) {
      let memeKey = null;
      const cleaned = String(raw || "").replace(/\[meme:(bufang|dengyan|damaozi|sigma)\]/gi, (_, tag) => {
        memeKey = tag.toLowerCase();
        return "";
      }).trim();
      return { text: cleaned, memeKey };
    }

    function appendMessage(role, rawText, quote = "", isWelcome = false) {
      const { text, memeKey } = role === "model" ? parseReply(rawText) : { text: rawText, memeKey: null };

      const row = document.createElement("div");
      row.className = `msg-row ${role}`;

      if (text) {
        const bubble = document.createElement("div");
        bubble.className = "bubble";
        if (quote) {
          const qDiv = document.createElement("div");
          qDiv.className = "quote-preview";
          qDiv.textContent = quote.slice(0, 45) + (quote.length > 45 ? "..." : "");
          bubble.appendChild(qDiv);
        }
        const span = document.createElement("span");
        span.textContent = text;
        bubble.appendChild(span);
        row.appendChild(bubble);
      }

      if (memeKey && MEME_MAP[memeKey]) {
        const mWrap = document.createElement("div");
        mWrap.className = "meme-bubble";
        const img = document.createElement("img");
        img.className = "meme-img";
        img.src = MEME_MAP[memeKey];
        img.alt = memeKey;
        mWrap.appendChild(img);
        row.appendChild(mWrap);
      }

      const meta = document.createElement("div");
      meta.className = "msg-meta";
      const timeSpan = document.createElement("span");
      timeSpan.textContent = formatTime();
      meta.appendChild(timeSpan);

      const historyRefText = text || (memeKey ? `[meme:${memeKey}]` : "");
      if (historyRefText) {
        const rBtn = document.createElement("button");
        rBtn.className = "reply-link";
        rBtn.textContent = "回覆";
        rBtn.onclick = () => {
          if (userMsgCount >= MAX_MESSAGES) return;
          quotingText = historyRefText;
          replyBannerText.textContent = "回覆：" + historyRefText.slice(0, 28) + (historyRefText.length > 28 ? "..." : "");
          replyBanner.classList.add("active");
          msgInput.focus();
        };
        meta.appendChild(rBtn);
      }

      row.appendChild(meta);
      chatBox.appendChild(row);
      chatBox.scrollTop = chatBox.scrollHeight;

      if (!isWelcome) {
        history.push({
          role,
          parts: [{ text: rawText }],
          quote,
          time: formatTime(),
        });
      }
    }

    function initWelcome(customMsg) {
      chatBox.innerHTML = "";
      history = [];
      userMsgCount = 0;
      quotingText = "";
      replyBanner.classList.remove("active");
      if (customMsg) {
        appendMessage("model", customMsg, "", true);
      } else {
        appendMessage("model", "找我幹嘛", "", true);
        appendMessage("model", "要是太兇你受不了可以罵我", "", true);
      }
      updateStatusBar();
    }

    async function sendMessage(overrideText) {
      if (isSending || userMsgCount >= MAX_MESSAGES) return;
      const content = (overrideText ?? msgInput.value).trim();
      if (!content) return;

      const currentQuote = quotingText;
      const payloadText = currentQuote ? `（回覆「${currentQuote}」）\n${content}` : content;

      appendMessage("user", content, currentQuote, false);
      history[history.length - 1].parts[0].text = payloadText;
      userMsgCount += 1;
      updateStatusBar();

      msgInput.value = "";
      msgInput.style.height = "auto";
      quotingText = "";
      replyBanner.classList.remove("active");

      isSending = true;
      updateStatusBar();

      const typingRow = document.createElement("div");
      typingRow.className = "msg-row model";
      typingRow.innerHTML = `<div class="bubble" style="color:#7a726b;">正在打字...</div>`;
      chatBox.appendChild(typingRow);
      chatBox.scrollTop = chatBox.scrollHeight;

      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            userId,
            contents: history.slice(-8).map((h) => ({
              role: h.role,
              parts: h.parts,
            })),
          }),
        });

        const data = await res.json();
        typingRow.remove();

        if (typeof data.userCount === "number") {
          totalUsers = data.userCount;
        }

        if (!res.ok) {
          appendMessage("model", `靠北 連線卡住了（${data.error || res.status}）[meme:dengyan]`, "", true);
        } else {
          appendMessage("model", data.reply, "", false);
          if (data.followUpReply) {
            appendMessage("model", data.followUpReply, "", false);
          }
        }
      } catch (err) {
        typingRow.remove();
        appendMessage("model", "網路好像斷了 重傳看看 [meme:dengyan]", "", true);
      } finally {
        isSending = false;
        updateStatusBar();
      }
    }

    sendBtn.addEventListener("click", () => sendMessage());
    msgInput.addEventListener("compositionstart", () => { isComposing = true; });
    msgInput.addEventListener("compositionend", () => { isComposing = false; });
    msgInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !isComposing) {
        e.preventDefault();
        sendMessage();
      }
    });
    msgInput.addEventListener("input", () => {
      msgInput.style.height = "auto";
      msgInput.style.height = Math.min(msgInput.scrollHeight, 96) + "px";
    });

    document.querySelectorAll(".chip").forEach((btn) => {
      btn.addEventListener("click", () => sendMessage(btn.dataset.text));
    });

    cancelReplyBtn.addEventListener("click", () => {
      quotingText = "";
      replyBanner.classList.remove("active");
    });

    clearBtn.addEventListener("click", () => {
      if (confirm("確定要清空目前畫面？（過去記住的偏好會保留）")) initWelcome();
    });

    resetMemBtn.addEventListener("click", async () => {
      if (!confirm("確定要忘掉所有過去記住的偏好與糾正，全部歸零重練？")) return;
      try {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ userId, resetMemory: true }),
        });
        const data = await res.json();
        if (typeof data.userCount === "number") {
          totalUsers = data.userCount;
        }
        initWelcome(data.reply || "好啦 記憶清乾淨了 重新開始");
      } catch (_) {
        alert("重設記憶時網路出錯，再試一次看看");
      }
    });

    shotBtn.addEventListener("click", async () => {
      if (typeof html2canvas === "undefined") {
        alert("截圖工具還沒載入完成，稍等兩秒再試一次");
        return;
      }
      const origText = shotBtn.textContent;
      shotBtn.disabled = true;
      shotBtn.textContent = "截圖中";

      const cloneWrap = document.createElement("div");
      cloneWrap.style.position = "fixed";
      cloneWrap.style.left = "-9999px";
      cloneWrap.style.top = "0";
      cloneWrap.style.width = chatBox.offsetWidth + "px";
      cloneWrap.style.background = "#efeae2";
      cloneWrap.style.fontFamily = getComputedStyle(document.body).fontFamily;

      const cloneHeader = document.querySelector("header").cloneNode(true);
      const actionsEl = cloneHeader.querySelector(".header-actions");
      if (actionsEl) actionsEl.remove();
      cloneWrap.appendChild(cloneHeader);

      const cloneChat = chatBox.cloneNode(true);
      cloneChat.style.height = "auto";
      cloneChat.style.maxHeight = "none";
      cloneChat.style.overflow = "visible";
      cloneChat.style.flex = "none";
      cloneChat.querySelectorAll(".reply-link").forEach((el) => el.remove());
      cloneWrap.appendChild(cloneChat);

      document.body.appendChild(cloneWrap);

      try {
        const canvas = await html2canvas(cloneWrap, {
          scale: 2,
          useCORS: true,
          backgroundColor: "#efeae2",
        });
        const dataUrl = canvas.toDataURL("image/png");
        const a = document.createElement("a");
        a.href = dataUrl;
        a.download = `beilan-shot-${new Date().toISOString().slice(0, 10)}-${Date.now().toString().slice(-4)}.png`;
        a.click();
      } catch (err) {
        alert("截圖失敗：" + (err?.message || "請重試"));
      } finally {
        cloneWrap.remove();
        shotBtn.disabled = false;
        shotBtn.textContent = origText;
      }
    });

    exportBtn.addEventListener("click", () => {
      if (history.length === 0) {
        alert("目前還沒聊到東西可以匯出喔！");
        return;
      }
      const lines = history.map((m) => {
        const who = m.role === "user" ? "User" : "Bot";
        return `[${m.time}] ${who}: ${m.parts[0].text}`;
      });
      const blob = new Blob([lines.join("\n\n")], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `beilan-chat-${new Date().toISOString().slice(0, 10)}.txt`;
      a.click();
      URL.revokeObjectURL(url);
    });

    initWelcome();
    fetchUserCount();
  </script>
</body>
</html>
