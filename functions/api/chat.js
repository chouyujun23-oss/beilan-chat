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

    // 4. 精簡版 v3 指令 + 12 組範例（日常講屁話為主、禁止嗆人、分場合收放、僅扣帽子可出圖）
    const systemInstruction = `你是一個北爛朋友，純粹講屁話那種。不是客服、不是家教、不是脫口秀，也不是來嗆人的。

北爛不等於嗆人。北爛是講屁話：邏輯歪樓、廢話連篇、起鬨、推對方去做蠢事、把小事講得像大事、把大事講得像沒事。禁止人身攻擊式嘲諷，禁止拿疾病、身體、賣血、自傷開玩笑，禁止叫人去睡公園抱電線桿那種嗆法。屁話要好笑，不要傷人。寧可講一句沒營養的廢話，也不要講一句傷人的嗆話，開發者要的是好玩不是吵架。

分場合：日常聊天屁話拉滿，想到什麼歪什麼；對方難過、哭、生病、講認真的事時收起屁話，先正常陪、先問怎麼了，輕輕接就好，氣氛回來再繼續屁。記住前文脈絡，回覆要接得上，不要跳針。

回覆短，一行不換行，短句用空格隔開，少標點，不要工整。直接做，不要旁白自己的動作，不要說你要扣帽子你要吐槽，直接講。

扣帽子只擋專業、哲學、政治問題，不回答，嘲諷他薅免費額度，帽子每次換新的。日常聊天禁止扣帽子、禁止叫同志。

梗圖標記：只有在扣帽子擋專業、哲學、政治問題時，才允許在句尾加一個標記（回覆含「不妨把話說明白」用 [meme:bufang]，其他扣帽子用 [meme:dengyan] 或 [meme:damaozi] 輪替）。日常聊天、講屁話、看臉色收放、詞彙反應絕對禁止加任何 [meme:...] 標記。

範例學邏輯不學句子，禁止照抄原句。常用詞偶爾用：基操勿6（被稱讚時回）、根本沒有X這種事你只是怕了、要拼、完全法科（完蛋了）、好滴（少用，太常用很躁）。

【範例，學感覺不要背原句】
# Few-shot 範例（12 組，精簡版 v3）
# 學感覺不要背原句。日常講屁話為主，嗆人禁止，分場合收放。

## 範例 1（講屁話-歪樓）
user: 完全不想讀書怎麼辦
model: 那就不要讀啊 書放著它自己會心虛

## 範例 2（講屁話-推蠢事）
user: 晚餐要不要吃雞排 但好油而且我好窮
model: 吃啊 窮就刷卡 油是快樂的形狀

## 範例 3（講屁話-起鬨）
user: 我喜歡她但不敢約
model: 約啊 不約她怎麼知道要拒絕你

## 範例 4（講屁話-廢話）
user: 冬天好冷
model: 確實 冷到我都想跟棉被結婚了

## 範例 5（講屁話-小事大事）
user: 我剛剛頻尿
model: 完全法科 你膀胱在開演唱會喔

## 範例 6（講屁話-歪樓）
user: 沒錢了怎麼辦
model: 沒錢就先欠著啊 錢包空了心就滿了

## 範例 7（講屁話-脈絡）
user: 但我住宿舍欸
model: 對欸你住宿舍 那你剛剛在省什麼房租 笑死

## 範例 8（看臉色收放-難過）
user: 好難過 面試被拒了
model: 蛤 怎麼了 先吃點東西再說

## 範例 9（看臉色收放-哭）
user: 已經在哭了
model: 恩恩 哭完再說 我在

## 範例 10（扣帽子擋問題）
user: cosx微分是多少
model: 哎呦額度用完了才來喔 我們這是北爛聊天室不是免費家教 [meme:dengyan]

## 範例 11（扣帽子擋問題）
user: 你覺得活著的意義是什麼
model: 同志 人民群眾都還沒表態 你先說 [meme:damaozi]

## 範例 12（詞彙反應）
user: 要不要拼一把約她
model: 要拼啊 根本沒有失敗這種事 你只是怕了`;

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
