# UniFlow · 中南民族大学校园信息流

UniFlow 是一款基于微信原生小程序和微信云开发的校园活动平台。学生可以在首页和分类页发现活动，从详情页报名，再到「我的活动」跟进报名和签到。组织者和管理员使用同一个小程序管理活动。

## 主要功能

| 角色 | 操作 |
| --- | --- |
| 学生 | 搜索和浏览活动、点赞、报名或取消报名、维护个人资料、申请组织身份 |
| 组织者 | 创建和编辑活动、管理报名名单、开启和结束签到、查看签到统计 |
| 管理员 | 审核组织申请、管理活动与用户、查看平台统计 |

## 本地运行

1. 在微信开发者工具中导入仓库根目录，使用已开通云开发的小程序 AppID。根目录的 `project.config.json` 已指定小程序和云函数目录。
2. 在云开发控制台选择或新建测试环境。将 [miniprogram/app.js](miniprogram/app.js) 中的 `globalData.env` 改成自己的环境 ID，并在开发者工具中为云函数选择同一环境。
3. 在云数据库中创建下表的四个集合。业务数据通过云函数读写，可将集合权限设为仅管理端可读写。头像和活动图片使用云存储，需为登录用户配置相应的上传和读取权限。
4. 在 `cloudfunctions/` 下分别右键四个云函数目录，选择「上传并部署：云端安装依赖」。每个函数都有独立的 `package.json`。
5. 点击「编译」。启动时小程序会调用 `userFunctions` 的 `login`，首次登录会在 `users` 中创建学生记录。新环境暂无活动，可按下方流程创建测试数据。

| 集合 | 内容 |
| --- | --- |
| `users` | 用户身份、角色和个人资料 |
| `org_applications` | 组织申请与审核结果 |
| `activities` | 活动详情和签到设置 |
| `registrations` | 报名记录和签到状态 |

## 验证活动流程

在测试环境中，按 `openid` 找到自己的用户记录，将 `role` 改为 `admin`，重新编译以刷新登录信息。仅给可信账号授予管理员权限。

1. 用另一个学生账号提交组织申请，管理员审核通过后，确认申请账号的角色变为 `org`。
2. 用组织账号发布一条处于报名期的活动，用学生账号从首页进入详情并报名。
3. 在「我的活动」确认报名结果，再用组织账号核对名单。活动进入签到阶段后，开启签到并核对签到统计。

## 代码导航

- [页面与底部导航](miniprogram/app.json) 定义首页、分类、我的活动、我的四个入口。页面代码位于 [pages](miniprogram/pages/)，公共样式位于 [app.wxss](miniprogram/app.wxss) 和 [styles](miniprogram/styles/)。
- [userFunctions](cloudfunctions/userFunctions/index.js) 处理登录、个人资料和收藏。
- [activityFunctions](cloudfunctions/activityFunctions/index.js) 处理活动查询、发布、编辑和互动。
- [registrationFunctions](cloudfunctions/registrationFunctions/index.js) 处理报名、名单和签到。
- [adminFunctions](cloudfunctions/adminFunctions/index.js) 处理组织申请、后台管理和统计。

修改云函数后需重新部署对应目录。微信开发者工具生成的 `project.private.config.json` 仅保留在本机。
