# 《同意并继续：退订大作战》

> **一款反互联网暗黑模式（Dark Patterns）的纯前端 Meta 互动体验网页**  
> 你以为你在退订，其实你在被挽留。
>
> 🔗 **在线体验（GitHub Pages）**：https://jinjidechefeng.github.io/unsubscribe-battle/

## 项目简介

《同意并继续：退订大作战》是一次以浏览器为舞台的交互式反套路实验。玩家将先以普通用户身份尝试取消一个「连续包月自动续费」，在亲身踩中常见暗黑模式后触发第四面墙崩塌，最终亲手用内置 X 光透视器改写页面规则、切换适老纯净标准，并带走一份可分享的防坑体检单与**帮爸妈关自动扣费速查卡**。

**核心特性：**
- **纯前端 · 零后端 · 零外部 API**：所有交互记录仅写入本机 `localStorage`，不上传任何用户数据，不涉及真实账号与扣费。
- **四幕完整 Meta 叙事**：
  1. **第 1 幕 · 商业伪装与静默取证**：高拟真会员账单页、默认勾选搭售、双重否定道德绑架、假关闭按钮与循环假倒计时。
  2. **第 2 幕 · 第四面墙崩塌 & 65 岁长辈视角**：按钮逃逸触发故障破壁，CRT 终端念出你的真实操作轨迹（含切标签页与刷新记录），并切入 10 秒老花视觉模拟。
  3. **第 3 幕 · X 光透视与源码反杀**：打开内置「用户主权透视器」，显形并撕碎透明广告拦截层，改写 `evadeMouse` / `disabled` 属性，最终强制覆写 **WCAG 2.2 AA 适老纯净标准** 一步退订。
  4. **第 4 幕 · 防坑体检单 & 现实向善闭环**：原生 HTML5 Canvas 绘制高清 `750×1080` 分享海报（支持零中招隐藏完美结局）、六大暗黑模式「暗黑版 ↔ 纯净版」实时对照沙盒、四大平台（微信 / 支付宝 / iPhone / 安卓商店）一键复制发家族群的关扣费速查卡。
- **全合成音效与广泛浏览器兼容**：内置纯 Web Audio API 合成音效（零外部 MP3 依赖），构建阶段自动降级 ES2018 与平铺 `@layer`，兼容新旧桌面及移动端浏览器。

## 技术栈

- React 19 + TypeScript 5 + Vite 8 + Tailwind CSS 4
- 纯 Web Audio API 音效合成 + 原生 HTML5 Canvas 海报渲染

## 本地开发与构建

需要 Node.js `>= 20.19.0`：

```bash
npm install
npm run dev
```

生产构建与本地预览：

```bash
npm run build
npm run preview
```

## 部署到 GitHub Pages

项目已内置 `.github/workflows/deploy-pages.yml`（且 `vite.config.ts` 已配置 `base: './'`）：

1. 将本目录推送到你的 GitHub 仓库 `main` 分支；
2. 打开仓库 **Settings → Pages → Build and deployment → Source**，选择 **GitHub Actions**；
3. 推送后将自动完成类型检查、构建并上线。

## 开源协议

本项目基于 [MIT License](./LICENSE) 开源。
