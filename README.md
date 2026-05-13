# wechat-ai-bot

微信个人号 AI 聊天机器人。扫码登录后，好友和群聊消息由 AI 自动回复，支持 Web 控制台实时配置模型和人设。

## 功能

- 微信扫码登录，终端/网页双模式显示二维码
- 私聊自动回复，群聊 @机器人 才回复
- Web 控制台实时切换模型、修改人设，无需重启
- 每轮对话独立上下文记忆（最近 10 轮）
- 每人 5 秒限流，防止刷屏
- PM2 守护进程，异常自动重启

## 快速开始

### 1. 安装依赖

```bash
npm install
```

### 2. 配置

复制 `.env.example` 为 `.env`，填入 API Key：

```env
DEEPSEEK_API_KEY=你的API密钥
DEEPSEEK_BASE_URL=https://ark.cn-beijing.volces.com/api/v3
SYSTEM_PROMPT=你是一个友好的聊天助手。
```

支持的 API 网关：DeepSeek 官方、火山引擎方舟、其他 OpenAI 兼容接口。

### 3. 启动

```bash
npm start
```

终端会显示二维码和 Web 控制台地址。终端扫码或打开浏览器访问 `http://localhost:3001` 扫码均可。

### 4. 服务器部署

```bash
# 上传代码到服务器后
npm install --omit=dev
pm2 start src/index.ts --name wechat-bot --interpreter ./node_modules/.bin/tsx
pm2 save
```

确保防火墙开放 3001 端口，然后访问 `http://<服务器IP>:3001` 扫码。

## 项目结构

```
.
├── src/
│   ├── index.ts    # 主入口：Wechaty 登录 + HTTP 控制台 + 消息处理
│   ├── ai.ts       # AI API 调用封装
│   └── session.ts  # 对话上下文管理
├── .env            # 配置文件
├── package.json
└── tsconfig.json
```

## 技术栈

- [Wechaty](https://wechaty.js.org/) + wechaty-puppet-wechat4u — 微信接入
- OpenAI 兼容 SDK — 对接 DeepSeek / 豆包 / 任意兼容接口
- Node.js + TypeScript + tsx — 运行时
- PM2 — 进程守护

## 注意事项

- 需要较老的微信号才能使用 Web 协议，新号大概率会被限制
- 不建议使用主力微信号，有极小封号风险
- 群聊只回复 @提及的消息，不会干扰正常聊天
