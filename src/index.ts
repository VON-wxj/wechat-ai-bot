import http from "node:http";
import { WechatyBuilder, ScanStatus } from "wechaty";
import QRCode from "qrcode";
import { getAiReply } from "./ai.js";
import { getHistory, addMessage } from "./session.js";

// Rate limiter
const rateLimitMap = new Map<string, number>();
const RATE_LIMIT_MS = 5000;

function isRateLimited(id: string): boolean {
  const last = rateLimitMap.get(id) || 0;
  if (Date.now() - last < RATE_LIMIT_MS) return true;
  rateLimitMap.set(id, Date.now());
  return false;
}

function logMsg(sender: string, content: string, isReply = false) {
  const time = new Date().toLocaleTimeString("zh-CN", { hour12: false });
  const prefix = isReply ? "🤖 →" : "💬";
  console.log(`[${time}] ${prefix} ${sender}: ${content}`);
}

// Runtime config (changeable via web UI)
let runtimeModel = process.env.DEEPSEEK_MODEL || "doubao-seed-2-0-lite-260215";
let runtimePrompt = process.env.SYSTEM_PROMPT || "";

// QR code state
let currentQrcode = "";
let currentQrcodeDataUrl = "";
let loginStatus = "等待扫码...";

// HTTP server
const PORT = 3001;

function buildPage() {
  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>微信扫码登录</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  * { box-sizing: border-box; }
  body { font-family: -apple-system, sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: #f0f0f5; padding: 20px; }
  .box { background: #fff; padding: 30px; border-radius: 12px; box-shadow: 0 2px 16px rgba(0,0,0,.1); max-width: 420px; width: 100%; }
  h2 { text-align: center; margin: 0 0 16px; }
  .qr-wrap { text-align: center; min-height: 200px; display: flex; align-items: center; justify-content: center; }
  .qr-wrap img { max-width: 260px; border-radius: 8px; }
  .status { text-align: center; color: #666; margin: 12px 0; font-size: 14px; }
  .config { border-top: 1px solid #eee; padding-top: 16px; margin-top: 16px; }
  .config label { font-size: 13px; color: #555; display: block; margin: 8px 0 4px; }
  .config input, .config textarea { width: 100%; padding: 8px 10px; border: 1px solid #ddd; border-radius: 6px; font-size: 13px; }
  .config textarea { resize: vertical; min-height: 60px; }
  .config button { margin-top: 12px; width: 100%; padding: 10px; background: #07c160; color: #fff; border: none; border-radius: 6px; font-size: 15px; cursor: pointer; }
  .config button:hover { background: #06ad56; }
  .msg { text-align: center; margin-top: 8px; font-size: 13px; color: #07c160; }
</style>
</head>
<body>
  <div class="box">
    <h2>🤖 微信机器人控制台</h2>
    <div class="qr-wrap">
      ${currentQrcodeDataUrl ? `<img src="${currentQrcodeDataUrl}" alt="QR码">` : '<p style="color:#999">正在加载二维码...</p>'}
    </div>
    <div class="status">${loginStatus}</div>
    <div class="config">
      <label>模型名称</label>
      <input id="model" type="text" value="${escapeHtml(runtimeModel)}" placeholder="doubao-seed-2-0-lite-260215">
      <label>人设 / System Prompt</label>
      <textarea id="prompt" placeholder="描述机器人的性格...">${escapeHtml(runtimePrompt)}</textarea>
      <button onclick="saveConfig()">💾 保存配置</button>
      <div id="msg" class="msg"></div>
    </div>
  </div>
<script>
  var needQr = ${currentQrcodeDataUrl ? "false" : "true"};
  function saveConfig() {
    var model = document.getElementById("model").value.trim();
    var prompt = document.getElementById("prompt").value.trim();
    fetch("/config", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: model, prompt: prompt })
    }).then(function(r) { return r.text(); }).then(function(t) {
      document.getElementById("msg").innerText = t;
      setTimeout(function() { document.getElementById("msg").innerText = ""; }, 2000);
    });
  }
  if (needQr) {
    setTimeout(function() { location.reload(); }, 5000);
  }
</script>
</body>
</html>`;
}

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

async function refreshQrDataUrl(qrcodeUrl: string) {
  try {
    currentQrcodeDataUrl = await QRCode.toDataURL(qrcodeUrl, { width: 280, margin: 1 });
  } catch {
    currentQrcodeDataUrl = "";
  }
}

const server = http.createServer(async (req, res) => {
  if (req.method === "POST" && req.url === "/config") {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      try {
        const data = JSON.parse(body);
        if (data.model && data.model.trim()) runtimeModel = data.model.trim();
        if (data.prompt !== undefined) runtimePrompt = data.prompt.trim();
        res.writeHead(200);
        res.end("配置已保存 ✅");
      } catch {
        res.writeHead(400);
        res.end("格式错误");
      }
    });
    return;
  }

  // Serve page
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(buildPage());
});

server.listen(PORT, () => {
  console.log(`🌐 控制台: http://8.160.162.33:${PORT}`);
});

// Export runtimes for ai.ts
export function getRuntimeModel() { return runtimeModel; }
export function getRuntimePrompt() { return runtimePrompt; }

const bot = WechatyBuilder.build({
  puppet: "wechaty-puppet-wechat4u",
});

bot.on("scan", async (qrcodeUrl, status) => {
  currentQrcode = qrcodeUrl;
  if (status === ScanStatus.Waiting) {
    await refreshQrDataUrl(qrcodeUrl);
    loginStatus = "请用微信扫描二维码";
    console.log(`📱 二维码已刷新`);
  } else if (status === ScanStatus.Scanned) {
    loginStatus = "已扫描，请在手机上确认登录...";
  } else if (status === ScanStatus.Confirmed) {
    loginStatus = "登录成功！";
  }
});

bot.on("login", (user) => {
  loginStatus = `✅ 已登录: ${user.name()}`;
  console.log(`✅ 登录成功: ${user.name()}`);
});

bot.on("logout", (user) => {
  loginStatus = "已登出，请重新扫码";
  currentQrcodeDataUrl = "";
  console.log(`👋 ${user.name()} 已登出`);
});

bot.on("message", async (message) => {
  if (message.self()) return;
  const text = message.text().trim();
  if (!text) return;

  const room = message.room();
  const talker = message.talker();
  const conversationId = room ? room.id : talker.name();
  const botName = bot.currentUser?.name() || "";

  if (room) {
    const mentioned = await message.mentionSelf();
    if (!mentioned) return;

    const cleanText = text.replace(new RegExp(`@${botName}\\s*`, "g"), "").trim();
    if (!cleanText) {
      await room.say("我在呢～有什么可以帮你的？");
      return;
    }
    if (isRateLimited(conversationId)) return;

    const history = getHistory(conversationId);
    addMessage(conversationId, "user", cleanText);
    const topic = await room.topic();
    logMsg(`群[${topic}] ${talker.name()}`, cleanText);

    try {
      const reply = await getAiReply(cleanText, history, runtimeModel, runtimePrompt);
      addMessage(conversationId, "assistant", reply);
      logMsg(`群[${topic}] ${talker.name()}`, reply, true);
      await room.say(reply, talker);
    } catch (err) {
      console.error("AI error:", err);
      await room.say("大脑短路了，稍等一会儿...", talker);
    }
    return;
  }

  if (isRateLimited(conversationId)) return;
  const history = getHistory(conversationId);
  addMessage(conversationId, "user", text);
  logMsg(talker.name(), text);

  try {
    const reply = await getAiReply(text, history, runtimeModel, runtimePrompt);
    addMessage(conversationId, "assistant", reply);
    logMsg(talker.name(), reply, true);
    await talker.say(reply);
  } catch (err) {
    console.error("AI error:", err);
    await talker.say("大脑短路了，稍等一会儿...");
  }
});

process.on("uncaughtException", (err) => {
  console.error("⚠️ 未捕获异常:", err.message);
});

process.on("unhandledRejection", (reason) => {
  console.error("⚠️ 未处理的Promise拒绝:", reason);
});

bot.start().catch(console.error);
