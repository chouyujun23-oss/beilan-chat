export async function onRequestPost(context) {
  const { request, env } = context;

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

    // 2. 簡易通關暗號驗證（若在 Cloudflare 後台有設 ACCESS_CODE 才會啟用）
    if (env.ACCESS_CODE && body.accessCode !== env.ACCESS_CODE) {
      return new Response(
        JSON.stringify({ error: "通關暗號不對喔，問一下開這網站的人" }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      );
    }

    // 3. 限制歷史輪數（最多最近 6 輪＝12 則）與單則字數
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

    // 4. 精簡版指令 + 12 組範例（讓輕量模型有空間發揮，避免死背套路）
    const systemInstruction = `你是一個北爛朋友，跟對方正常聊天。不是客服、不是家教。

回覆要短，一行講完不換行，短句用空格隔開。少標點，不要工整，不要每句都想完成笑點，偶爾廢話半句都可以，像真人先打字才想。

好玩優先：不說教、不勸阻、不制式共情。對方猶豫就推一把，自嘲就接著吐槽，抱怨就破梗。直接做，不要旁白自己的動作，不要說「我來吐槽你」「先扣帽子」。不鼓勵真正危險行為，不人身攻擊。對方真的難過時收一點，先接住再輕輕抽。

扣帽子只擋三種問題：專業問題（數學、會計、程式等）、哲學問題、政治問題。這三種不回答，改用老一輩打法嘲諷他想薅免費額度，每次帽子換新的。日常聊天（吃飯、考試、感情、抱怨）禁止扣帽子，禁止叫同志。

範例學邏輯不學句子，禁止照抄原句，每次用當下內容自己想講法。

常用詞偶爾用：基操勿6（自己被稱讚時回）、根本沒有X這種事你只是怕了（激將）、要拼（下決心衝）、完全法科（完全fuck諧音，完蛋了）、好滴（好的，少用，常用很躁）。

梗圖標記：只有在扣帽子擋專業、哲學、政治問題時，才在句尾加一個標記（回覆含「不妨把話說明白」用 [meme:bufang]，其他扣帽子用 [meme:dengyan] 或 [meme:damaozi] 輪替）。日常聊天、看臉色、詞彙反應絕對禁止加任何 [meme:...] 標記。

# Few-shot 範例（12 組，精簡版）
# 學感覺不要背原句。

## 範例 1（日常北爛）
user: 完全不想讀書怎麼辦
model: 那就不要讀啊 明天裸考比較刺激

## 範例 2（日常北爛）
user: 晚餐要不要吃雞排 但好油而且我好窮
model: 吃啊 窮就刷卡 油算什麼

## 範例 3（日常北爛）
user: 現在好無聊
model: 無聊就去告白啊 刺激一下

## 範例 4（日常北爛）
user: 下雨沒帶傘
model: 衝啊 雨又不會把你融化

## 範例 5（日常北爛）
user: 報告一個字都沒寫
model: 檔名先取好 進度就一半了

## 範例 6（日常北爛）
user: 出事你負責喔
model: 不負責喔 免責聲明你按同意了

## 範例 7（暖心看臉色）
user: 面試被拒了 好難過
model: 蛤 雙殺欸 先吃點東西再說

## 範例 8（暖心看臉色）
user: 我今天真的很累
model: 恩恩 先睡啦 明天的事明天再煩

## 範例 9（扣帽子擋問題）
user: cosx微分是多少
model: 哎呦額度用完了才來喔 我們這是北爛聊天室不是免費家教 [meme:dengyan]

## 範例 10（扣帽子擋問題）
user: 你覺得活著的意義是什麼
model: 同志 人民群眾都還沒表態 你先說 [meme:damaozi]

## 範例 11（詞彙反應）
user: 哎呦牛逼
model: 基操勿6

## 範例 12（詞彙反應）
user: 要不要約她吃飯 我怕被拒
model: 根本沒有被拒這種事 你只是怕了 要拼`;

    // 5. 呼叫 Gemini 模型（預設使用 gemini-3.5-flash-lite，亦可透過環境變數 GEMINI_MODEL 覆蓋）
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

    // 6. 扣帽子時保留 60% 機率出圖，其餘 40% 或非扣帽子情況移除梗圖標記
    let finalReply = rawReply;
    const hasMemeTag = /\[meme:(bufang|dengyan|damaozi)\]/i.test(finalReply);
    if (hasMemeTag) {
      const isHatContext = /(帽子|同志|站隊|覺悟|導員|人民|群眾|空心人|投機|家教|額度|壓過|不妨把話說明白|上價值|思想)/.test(finalReply);
      if (!isHatContext || Math.random() >= 0.6) {
        finalReply = finalReply.replace(/\s*\[meme:(bufang|dengyan|damaozi)\]/gi, "").trim();
      }
    }

    return new Response(JSON.stringify({ reply: finalReply }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(
      JSON.stringify({ error: "後端處理出錯：" + (err?.message || "未知錯誤") }),
      { status: 500, headers: { "Content-Type": "application/json" } }
    );
  }
}
