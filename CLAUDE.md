# CLAUDE.md

## 项目类型

本项目是**微信小程序（云开发）**项目。所有开发工作必须严格遵循微信小程序开发规范。

## 硬性规则

**所有指令、代码阅读、代码修改、代码生成，必须基于微信小程序开发规则与逻辑进行。** 包括但不限于：

### 技术栈约束
- **前端 API**：必须使用微信小程序原生 API（`wx.*`），不得引入非小程序兼容的第三方库
- **云开发**：必须使用 `wx.cloud` API 进行数据库、文件存储、云函数调用
- **页面结构**：每个页面/组件必须由 `.wxml`（模板）、`.wxss`（样式）、`.js`（逻辑）、`.json`（配置）四个文件组成
- **样式**：使用小程序 WXSS，rpx 单位做响应式适配
- **Node.js**：仅限云函数中使用，遵循云函数 Node.js 运行环境

### 开发规范
- **生命周期**：遵循小程序页面/组件生命周期（`onLoad`、`onShow`、`onReady`、`onHide`、`onUnload` 等）
- **路由**：使用小程序路由 API（`wx.navigateTo`、`wx.redirectTo`、`wx.switchTab` 等），路由路径在 `app.json` 中注册
- **组件化**：自定义组件遵循小程序组件规范（`Component()`、`properties`、`methods`）
- **配置**：全局配置在 `app.json`，页面级配置在各页面 `.json` 文件

### 禁止事项
- 不得引入 DOM/BOM API（如 `document`、`window`）
- 不得使用 HTML 标签（必须使用小程序组件标签，如 `<view>`、`<text>`、`<image>` 等）
- 不得使用仅 Web 端可用的 CSS 属性或 JS 库
- 不得生成非小程序项目结构的文件

## 项目结构

```
miniprogram/          — 小程序前端代码
  app.js              — 小程序入口
  app.json            — 全局配置
  app.wxss            — 全局样式
  pages/              — 页面目录
  components/         — 自定义组件
  images/             — 图片资源
cloudfunctions/       — 云函数目录
project.config.json   — 项目配置文件
```

## 参考

- [微信小程序官方文档](https://developers.weixin.qq.com/miniprogram/dev/framework/)
- [云开发文档](https://developers.weixin.qq.com/miniprogram/dev/wxcloud/basis/getting-started.html)
