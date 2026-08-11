# SCMU 校园活动小程序 — 产品设计文档

## 1. 产品概述

**产品名称**：SCMU 校园活动

**定位**：中南民族大学校园活动发现与报名平台。让社团/学生会/班级发布活动，学生浏览、报名、管理自己的活动日程。

**核心痛点**：校园活动信息分散在班长通知、辅导员消息、微信群中，学生容易遗漏感兴趣的活动，也常被动参加不感兴趣的活动。

**技术栈**：微信小程序 + 微信云开发（云函数 + 云数据库 + 云存储）

---

## 2. 用户角色

| 角色 | 权限 |
|---|---|
| 普通学生 | 浏览活动、报名、收藏、查看我的活动 |
| 组织用户 | 普通学生权限 + 发布活动 + 审核报名 |
| 平台管理员 | 组织认证审核 + 全平台活动管理 + 数据看板 |

角色升级路径：普通学生 → 申请组织认证 → 管理员审核 → 成为组织用户。

---

## 3. 页面结构

### Tab 页（4个）

| Tab | 路径 | 内容 |
|---|---|---|
| 首页 | `pages/index/index` | 双列瀑布流，按发布时间倒序 |
| 分类 | `pages/category/category` | 标签筛选 + 学院筛选，交叉过滤 |
| 我的活动 | `pages/my-events/my-events` | 已报名 / 已收藏 两个子Tab |
| 我的 | `pages/profile/profile` | 个人信息、组织管理入口、管理员入口 |

### 子页面（navigateTo 跳转）

| 页面 | 路径 |
|---|---|
| 活动详情 | `pages/activity/detail` |
| 活动发布/编辑 | `pages/activity/create` |
| 报名审核 | `pages/registration/manage` |
| 组织认证申请 | `pages/org/apply` |
| 管理员后台 | `pages/admin/dashboard` |

---

## 4. 数据库设计

### 4.1 `users` — 用户表

```
{
  _id, _openid,
  nickName, avatarUrl,
  studentName, studentId,
  college, phone,
  role: "student" | "org" | "admin",
  orgInfo: { orgName, orgType, description, approvalStatus },
  createTime
}
```

### 4.2 `activities` — 活动表

```
{
  _id,
  title,
  coverImage,
  tags: ["讲座", "必修", "创新学分", ...],   // 多标签数组
  orgId, orgName,
  college,                                   // 所属学院，空=全校
  startTime, endTime,
  location,
  regDeadline,
  maxParticipants,                            // 0=不限
  currentCount,
  viewCount, likeCount,                       // 热度字段
  description,
  status: "open" | "closed" | "cancelled",
  publishTime,
  createTime
}
```

### 4.3 `registrations` — 报名表

```
{
  _id,
  activityId, userId,
  studentName, studentId,
  college, phone,
  status: "pending" | "approved" | "rejected",
  applyTime, reviewTime,
  remark
}
```

### 4.4 `org_applications` — 组织认证申请表

```
{
  _id,
  userId,
  orgName, orgType,
  description,
  certificate,                                // 图片fileID
  status: "pending" | "approved" | "rejected",
  applyTime, reviewTime
}
```

**通知机制**：不建表。使用微信小程序订阅消息，报名时拉起授权，云函数直接调用微信 API 推送服务通知。

---

## 5. 云函数设计

| 云函数 | 职责 | 核心方法 |
|---|---|---|
| `userFunctions` | 登录/注册、个人信息CRUD、组织认证申请 | `login`, `updateProfile`, `applyOrg` |
| `activityFunctions` | 活动CRUD、列表查询（分页+筛选）、热度更新 | `create`, `getList`, `getDetail`, `manage` |
| `registrationFunctions` | 报名、审核、我的报名列表 | `apply`, `review`, `myRegistrations` |
| `adminFunctions` | 组织审核、活动管理、数据统计 | `reviewOrg`, `manageActivities`, `stats` |

**解耦原则**：每个云函数内部，`add/create` 和 `get/list` 逻辑拆分为独立函数，不挤在一起。

---

## 6. 视觉规范

| 属性 | 值 |
|---|---|
| 页面背景 | `#F7F8FA` |
| 卡片背景 | `#FFFFFF` |
| 主题色 | `#008252`（仅用于激活态、关键按钮、主标签） |
| 卡片圆角 | `12px` |
| 首页布局 | 双列瀑布流 |
| 卡片信息顺序 | 封面图 → 标题 → 时间/地点 → 标签 → 组织+热度 |

**设计原则**：大面积留白、零学习成本、所有图标配文字、无复杂装饰。

---

## 7. 开发分期

### 阶段一：项目基石
清理模板 → 配置 TabBar → 全局样式 → 用户系统 → 数据库初始化

### 阶段二：活动核心链路
活动发布 → 瀑布流首页 → 活动详情 → 报名 → 报名审核

### 阶段三：分类 + 个人中心 + 组织体系
分类筛选 → 我的活动 Tab → 我的 Tab → 组织认证 → 组织管理

### 阶段四：管理员后台 + 订阅消息 + 打磨
管理后台 → 微信订阅消息 → 热度系统 → 空状态/骨架屏/错误处理

---

## 8. 开发准则

1. **数据先行**：每个功能先插 mock 数据验证查询逻辑，再写前端渲染
2. **解耦发布逻辑**：add 和 get 拆分为独立函数
3. **逐层测试**：云函数写完后在云开发控制台直接测试，不和前端联调混在一起

---

## 9. 待确认项

- 云环境 ID 需要填入 `app.js` 的 `env` 字段
- 微信订阅消息模板 ID 需要在小程序后台申请后填入云函数
- 组织认证是否需要上传证明材料图片（当前设计预留了 `certificate` 字段）
