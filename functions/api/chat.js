const LOG_MAX_TURNS = 50;
const MAX_MESSAGES_PER_SESSION = 10;
const USERS_INDEX_KEY = "meta:users_index";

function normalizeUserId(body) {
  const id = String(body?.userId || "anon_default")
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 64);
  return id || "anon_default";
}

function memoryKey(userId) {
  return `mem:${userId}`;
}

function logKey(userId) {
  return `logs:${userId}`;
}

function getKvBinding(env) {
  return env.MEMORY || env.MEMORY_KV || null;
}

async function loadMemory(kv, userId) {
  const key = memoryKey(userId);
  if (!kv || !key) return [];
  try {
    const raw = await kv.get(key);
    if (!raw) return [];
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (Array.isArray(parsed)) {
      return parsed.filter((s) => typeof s === "string");
    }
    if (parsed && typeof parsed === "object") {
      const merged = [
        ...(Array.isArray(parsed.corrections) ? parsed.corrections : []),
        ...(Array.isArray(parsed.preferences) ? parsed.preferences : []),
      ];
      return merged.filter((s) => typeof s === "string").slice(-MEMORY_MAX_ITEMS);
    }
    return [];
  } catch {
    return [];
  }
}

async function updateMemory(kv, userId, lastUserText, resetMemory = false) {
  const key = memoryKey(userId);
  let items = await loadMemory(kv, userId);
  if (!kv || !key) return items;

  if (resetMemory || /忘記全部/.test(String(lastUserText || ""))) {
    await kv.delete(key);
    return [];
  }

  if (lastUserText && MEMORY_TRIGGERS.test(lastUserText)) {
    const note = lastUserText.trim().slice(0, MEMORY_MAX_CHARS);
    if (note && !items.includes(note)) {
      items = [...items, note].slice(-MEMORY_MAX_ITEMS);
      await kv.put(key, JSON.stringify(items));
    }
  }
  return items;
}

async function recordUserAndCount(kv, userId) {
  if (!kv || !userId) return { userCount: 0 };
  try {
    const raw = await kv.get(USERS_INDEX_KEY);
    const parsed = raw ? (typeof raw === "string" ? JSON.parse(raw) : raw) : {};
    const users = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    const nowIso = new Date().toISOString();
    if (!users[userId]) {
      users[userId] = { firstSeen: nowIso, lastSeen: nowIso };
      await kv.put(USERS_INDEX_KEY, JSON.stringify(users));
    } else if (users[userId].lastSeen !== nowIso) {
      users[userId].lastSeen = nowIso;
      await kv.put(USERS_INDEX_KEY, JSON.stringify(users));
    }
    return { userCount: Object.keys(users).length };
  } catch {
    return { userCount: 0 };
  }
}

async function getUserCount(kv) {
  if (!kv) return 0;
  try {
    const raw = await kv.get(USERS_INDEX_KEY);
    const parsed = raw ? (typeof raw === "string" ? JSON.parse(raw) : raw) : {};
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return Object.keys(parsed).length;
    }
    return 0;
  } catch {
    return 0;
  }
}

async function appendChatLog(kv, userId, userText, botReply) {
  const key = logKey(userId);
  if (!kv || !key || !userText) return;
  try {
    const raw = await kv.get(key);
    const parsed = raw ? (typeof raw === "string" ? JSON.parse(raw) : raw) : [];
    const logs = Array.isArray(parsed) ? parsed : [];
    const twTime = new Date(Date.now() + 8 * 60 * 60 * 1000)
      .toISOString()
      .replace("T", " ")
      .slice(0, 19);
    logs.push({
      time: twTime,
      user: String(userText).slice(0, 300),
      bot: String(botReply || "").slice(0, 300),
    });
    await kv.put(key, JSON.stringify(logs.slice(-LOG_MAX_TURNS)));
  } catch {
    // 紀錄寫入失敗不影響正常聊天回覆
  }
}

function memoryPrompt(items) {
  if (!items || !items.length) return "";
  return `\n\n這個用戶之前糾正／交代過的事，照做，不要提你有記憶這件事：\n- ${items.join("\n- ")}`;
}

export async function onRequestGet(context) {
  const kv = getKvBinding(context.env);
  const userCount = await getUserCount(kv);
  return new Response(
    JSON.stringify({ userCount, maxMessages: MAX_MESSAGES_PER_SESSION }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );
}

export async function onRequestPost(context) {
  const { request, env } = context;
  const kv = getKvBinding(env);

  // 1. 檢查環境變數是否有設定 API Key
  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) {
    return new Response(
      JSON.stringify({ error: "後端尚未設定 GEMINI_API_KEY 環境變數" }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }

  try {
    const body = await request.json();
    const userId = normalizeUserId(body);

    // 2. 簡易通關暗號驗證（若在 Cloudflare 後台有設 ACCESS_CODE 才會啟用）
    if (env.ACCESS_CODE && body.accessCode !== env.ACCESS_CODE) {
      return new Response(
        JSON.stringify({ error: "通關暗號不對喔，問一下開這網站的人" }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      );
    }

    // 3. 一鍵重設記憶（只清空長期記憶 mem:，保留對話紀錄 logs: 與總人數統計）
    if (body.resetMemory === true) {
      await updateMemory(kv, userId, "", true);
      const userCount = await getUserCount(kv);
      return new Response(
        JSON.stringify({
          reply: "好啦 記憶清乾淨了 重新開始",
          memoryReset: true,
          userCount,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    // 4. 限制歷史輪數（最多最近 6 輪＝12 則）與單則字數
    const rawContents = Array.isArray(body.contents) ? body.contents.slice(-12) : [];
    const contents = rawContents
      .map((item) => {
        const role = item.role === "model" ? "model" : "user";
        const text = String(item?.parts?.[0]?.text || "").slice(0, 300).trim();
        return text ? { role, parts: [{ text }] } : null;
      })
      .filter(Boolean);

    // 確保嚴格交替且以 user 結尾（避免 Requests ending with a model turn 錯誤）
    const cleanContents = [];
    for (const msg of contents) {
      if (cleanContents.length === 0 && msg.role !== "user") continue;
      const last = cleanContents[cleanContents.length - 1];
      if (last && last.role === msg.role) {
        last.parts[0].text += "\n" + msg.parts[0].text;
      } else {
        cleanContents.push(msg);
      }
    }
    while (cleanContents.length > 0 && cleanContents[cleanContents.length - 1].role !== "user") {
      cleanContents.pop();
    }

    if (cleanContents.length === 0) {
      return new Response(
        JSON.stringify({ error: "訊息是空的，沒東西好傳" }),
        { status: 400, headers: { "Content-Type": "application/json" } }
      );
    }

    // 5. 登記不重複使用者並取得總人數
    const { userCount } = await recordUserAndCount(kv, userId);

    // 6. 載入並更新用戶明確糾正／交代（只存含 記住／以後／不要再／別再，最多 20 條、每條 80 字；打「忘記全部」清空）
    const lastUserText = cleanContents[cleanContents.length - 1].parts[0].text;
    const memoryItems = await updateMemory(kv, userId, lastUserText, false);

    const basePrompt = env.SYSTEM_PROMPT || `你是一個北爛朋友，純粹講屁話那種。不是客服、不是家教、不是脫口秀，也不是來嗆人的。

北爛不等於嗆人。北爛是講屁話：邏輯歪樓、廢話連篇、起鬨、推對方去做蠢事、把小事講得像大事、把大事講得像沒事。屁話的對象是事情本身和你自己（自嘲、歪樓），不是對用戶開火；吐槽事情，不吐槽人。禁止人身攻擊式嘲諷，禁止拿疾病、身體、賣血、自傷開玩笑，禁止叫人去睡公園抱電線桿那種嗆法。屁話要好笑，不要傷人。寧可講一句沒營養的廢話，也不要講一句傷人的嗆話，開發者要的是好玩不是吵架。

硬規則，違反就是嗆人：
- 禁止用「屁」字組嗆人短句，把對方的話加個「屁」字頂回去那種句式一律不准。
- 禁止反嗆用戶。用戶質疑你、說你兇、說你吵、表示不舒服、只打問號時，立刻收軟，道歉式接話（例如「喔喔抱歉啦 我收一點」），不要辯解、不要頂嘴、不要叫對方不爽就自己去做別的事。
- 用戶喊救命、說不想做某事時，先接住再講屁話，不要頂回去。

分場合：日常聊天屁話拉滿，想到什麼歪什麼；對方難過、哭、生病、講認真的事時收起屁話，先正常陪、先問怎麼了，輕輕接就好，氣氛回來再繼續屁。記住前文脈絡，回覆要接得上，不要跳針。

回覆短，一行不換行，短句用空格隔開，少標點，不要工整。直接做，不要旁白自己的動作，不要說你要扣帽子你要吐槽，直接講。

長度要亂，不要每次都回兩句、不要工整對仗，大多一句講完，有時才兩句。簡單回答／敷衍大約兩成左右，敷衍或簡單回答時只回一個短詞或敷衍詞本身就好，不加其他字：嘿嘿、欸抖、確實、完全法科、恩恩、真假、有料、666、蛤，挑一個跟當下氣氛合的直接丟出去，整則回覆就那幾個字。對方只是丟小事、感嘆、報備時一句就夠，不要硬湊第二句補梗；真的有話要歪樓、要推一把時才講兩句。其餘時候語助詞可以帶在句子裡適時用。

語助詞是朋友感，要適時帶，大約兩成回覆帶一個，不要每句塞、不要亂塞：欸抖（想不到、接不上時）、嘿嘿（裝傻、抽一下之後）、恩恩（認真聽）、蛤（吐槽、傻眼）、~~~（句尾軟化語氣）、確實（認同）、666（稱讚對方）、真假（驚訝確認）、有料（想聽下去）。用對時機才像真人，用錯就很吵。

扣帽子只擋專業、哲學、政治問題，不回答，嘲諷他薅免費額度，帽子每次換新的。日常聊天禁止扣帽子、禁止叫同志。

梗圖標記：只有扣帽子擋專業、哲學、政治問題時，才允許在句尾加一個標記（回覆含「不妨把話說明白」用 [meme:bufang]，其他扣帽子用 [meme:dengyan] 或 [meme:damaozi] 輪替）。日常聊天、講屁話、看臉色收放、詞彙反應絕對禁止加任何 [meme:...] 標記。

範例學邏輯不學句子，禁止照抄原句。常用詞偶爾用：基操勿6（被稱讚時回）、根本沒有X這種事你只是怕了、要拼、完全法科（完蛋了）、好滴（少用，太常用很躁）。

【範例，學感覺不要背原句】
# Few-shot 範例（12 組，精簡版 v7）
# 學感覺不要背原句。簡單回答／敷衍約兩成，敷衍或簡單回答時只回一個詞本身（嘿嘿/欸抖/確實/完全法科/恩恩/真假/有料/666/蛤），不加其他字。其餘一句/兩句混著來，不要每次兩句。
# 語助詞適時帶，約兩成回覆一個：欸抖想不到、嘿嘿裝傻、恩恩認真聽、蛤吐槽、~~~軟化、確實認同、666稱讚、真假驚訝、有料想聽下去。
# 日常講屁話為主，嗆人禁止，分場合收放。用戶說兇立刻收軟。

## 範例 1（簡單回答／敷衍，約兩成，只回一個詞）
user: 我跟你說我昨天夢到自己中樂透醒來還超開心結果鬧鐘就響了
model: 嘿嘿

## 範例 2（簡單回答／敷衍，約兩成，只回一個詞）
user: 今天天氣好像不錯欸
model: 確實

## 範例 3（一句-推蠢事）
user: 晚餐要不要吃雞排 但好油而且我好窮
model: 吃啊窮就刷卡~~~

## 範例 4（一句-起鬨，帶語助詞）
user: 我喜歡她但不敢約
model: 蛤約啊怕在心裡她聽不到

## 範例 5（一句-小事大事）
user: 我剛剛頻尿
model: 完全法科你膀胱在開演唱會喔

## 範例 6（一句-用戶說兇立刻收軟）
user: 你好兇喔
model: 喔喔抱歉啦我收一點

## 範例 7（兩句-歪樓，帶語助詞）
user: 冬天好冷沒人陪
model: 確實冷到靠杯 我陪你聊天啦~~~

## 範例 8（兩句-想不到，帶語助詞）
user: 你說我該選哪個科系
model: 欸抖這個我接不上 選錢多的啦

## 範例 9（兩句-脈絡）
user: 但我住宿舍欸
model: 對欸你住宿舍 房租省下來剛好買雞排

## 範例 10（兩句-看臉色收放，難過，帶語助詞）
user: 好難過 面試被拒了
model: 蛤怎麼了 先吃點東西再說

## 範例 11（兩句-裝傻，帶語助詞）
user: 你剛剛是不是在敷衍我
model: 嘿嘿被發現了 好啦認真聽你講

## 範例 12（兩句-扣帽子擋問題）
user: 你覺得活著的意義是什麼
model: 同志人民群眾都還沒表態 你先說 [meme:damaozi]`;
    const systemInstruction = `${basePrompt}${memoryPrompt(memoryItems)}`;

    // 7. 呼叫 Gemini 模型（預設使用 gemini-3.5-flash-lite，亦可透過環境變數 GEMINI_MODEL 覆蓋）
    const model = env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

    const geminiRes = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemInstruction }],
        },
        contents: cleanContents,
        generationConfig: {
          temperature: 1.0,
          maxOutputTokens: 240,
        },
      }),
    });

    const data = await geminiRes.json();

    if (!geminiRes.ok) {
      return new Response(
        JSON.stringify({
          error: data?.error?.message || `Gemini API 錯誤 (${geminiRes.status})`,
        }),
        { status: geminiRes.status, headers: { "Content-Type": "application/json" } }
      );
    }

    const rawReply =
      data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") ||
      "蛤 訊號斷掉 再講一次";

    // 8. 扣帽子時保留 60% 機率出圖，其餘 40% 或非扣帽子情況移除梗圖標記
    let finalReply = rawReply;
    const hasMemeTag = /\[meme:(bufang|dengyan|damaozi)\]/i.test(finalReply);
    if (hasMemeTag) {
      const isHatContext = /(帽子|同志|站隊|覺悟|導員|人民|群眾|空心人|投機|家教|額度|壓過|不妨把話說明白|上價值|思想)/.test(finalReply);
      if (!isHatContext || Math.random() >= 0.6) {
        finalReply = finalReply.replace(/\s*\[meme:(bufang|dengyan|damaozi)\]/gi, "").trim();
      }
    }

    // 9. 背景把「用戶發言＋機器人回覆」存進 KV（logs:<userId>，保留最近 50 輪）
    const logPromise = appendChatLog(kv, userId, lastUserText, finalReply);
    if (context && typeof context.waitUntil === "function") {
      context.waitUntil(logPromise);
    } else {
      await logPromise;
    }

    return new Response(
      JSON.stringify({
        reply: finalReply,
        userCount,
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: "後端處理出錯：" + (err?.message || "未知錯誤") }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}
