// 云函数入口文件
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const _ = db.command

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID
  const action = event.action

  switch (action) {
    case 'create':
      return await create(openid, event.data)
    case 'getList':
      return await getList(event.params)
    case 'getDetail':
      return await getDetail(event.id)
    case 'incrementView':
      return await incrementView(event.id)
    case 'toggleLike':
      return await toggleLike(openid, event.id)
    case 'update':
      return await update(openid, event.id, event.data)
    case 'cancel':
      return await cancel(openid, event.id)
    case 'remove':
      return await remove(openid, event.id)
    default:
      return { code: -1, msg: '未知操作' }
  }
}

// 创建活动
async function create(openid, data) {
  try {
    // 查询当前用户是否为组织用户
    const { data: users } = await db.collection('users').where({ openid }).get()
    if (users.length === 0) return { code: -1, msg: '用户不存在' }
    const user = users[0]
    if (user.role !== 'org' && user.role !== 'admin') return { code: -1, msg: '仅认证组织可发布活动' }

    // 必填项校验
    const required = ['title', 'tags', 'startTime', 'endTime', 'location', 'deadline']
    for (const field of required) {
      if (!data[field]) return { code: -1, msg: `缺少必填项：${field}` }
    }

    const activity = {
      title: data.title,
      coverImage: data.coverImage || '',
      tags: data.tags || [],
      college: data.college || '全校',
      startTime: data.startTime,
      endTime: data.endTime,
      location: data.location,
      deadline: data.deadline,
      maxParticipants: data.maxParticipants || 0,  // 0=不限
      currentCount: 0,
      description: data.description || '',
      orgId: user._id,
      orgName: user.orgInfo ? user.orgInfo.name : '',
      publisherName: user.studentName || '',
      openid,
      viewCount: 0,
      likeCount: 0,
      status: 'open',        // open | closed | cancelled
      publishTime: db.serverDate(),
      // 报名配置
      registrationType: data.registrationType || 'single',  // single | team
      teamConfig: data.registrationType === 'team' ? {
        allowTeamName: data.teamConfig?.allowTeamName !== false,
        minMembers: data.teamConfig?.minMembers || 2,
        maxMembers: data.teamConfig?.maxMembers || 5
      } : null,
      customFields: data.customFields || [],
      // 签到配置
      checkInEnabled: data.checkInEnabled || false,
      checkInCode: '',
      checkInStartTime: null,
      checkedInUsers: []
    }

    const { _id } = await db.collection('activities').add({ data: activity })
    return { code: 0, msg: '发布成功', data: { _id } }
  } catch (err) {
    return { code: -1, msg: '发布失败', error: err.message }
  }
}

// 查询活动列表（分页 + 筛选 + 搜索）
async function getList(params = {}) {
  try {
    const { tags, college, orgId, status, keyword, skip = 0, limit = 20 } = params
    let query = {}

    // 默认只查 open 状态，'all' 查全部
    if (status && status !== 'all') {
      query.status = status
    } else if (!status) {
      query.status = 'open'
    }

    // 标签筛选
    if (tags && tags.length > 0) {
      query.tags = _.in(tags)
    }

    // 学院筛选
    if (college && college !== '全校' && college !== '') {
      query.college = college
    }

    // 按组织筛选
    if (orgId) {
      query.orgId = orgId
    }

    // 关键词搜索（标题、地点、组织名称）
    if (keyword && keyword.trim()) {
      const reg = db.RegExp({ regexp: keyword.trim(), options: 'i' })
      query = _.and([
        query,
        _.or([
          { title: reg },
          { location: reg },
          { orgName: reg }
        ])
      ])
    }

    const { total } = await db.collection('activities').where(query).count()
    const { data } = await db.collection('activities')
      .where(query)
      .orderBy('publishTime', 'desc')
      .skip(skip)
      .limit(limit)
      .get()

    return { code: 0, data, total }
  } catch (err) {
    return { code: -1, msg: '查询失败', error: err.message }
  }
}

// 获取活动详情
async function getDetail(id) {
  try {
    const { data } = await db.collection('activities').doc(id).get()
    return { code: 0, data }
  } catch (err) {
    return { code: -1, msg: '查询失败', error: err.message }
  }
}

// 浏览量 +1
async function incrementView(id) {
  try {
    await db.collection('activities').doc(id).update({
      data: { viewCount: _.inc(1) }
    })
    return { code: 0 }
  } catch (err) {
    return { code: -1, msg: '更新失败', error: err.message }
  }
}

// 收藏/取消收藏
async function toggleLike(openid, activityId) {
  try {
    const { data: users } = await db.collection('users').where({ openid }).get()
    if (users.length === 0) return { code: -1, msg: '用户不存在' }
    const user = users[0]
    const favorites = user.favorites || []
    const index = favorites.indexOf(activityId)

    if (index > -1) {
      // 取消收藏
      favorites.splice(index, 1)
      await db.collection('users').doc(user._id).update({ data: { favorites } })
      await db.collection('activities').doc(activityId).update({ data: { likeCount: _.inc(-1) } })
      return { code: 0, msg: '已取消收藏', liked: false }
    } else {
      // 收藏
      favorites.push(activityId)
      await db.collection('users').doc(user._id).update({ data: { favorites } })
      await db.collection('activities').doc(activityId).update({ data: { likeCount: _.inc(1) } })
      return { code: 0, msg: '已收藏', liked: true }
    }
  } catch (err) {
    return { code: -1, msg: '操作失败', error: err.message }
  }
}

// 更新活动（发布者或管理员可操作）
async function update(openid, activityId, data) {
  try {
    const { data: activity } = await db.collection('activities').doc(activityId).get()
    if (!activity) return { code: -1, msg: '活动不存在' }

    // 权限校验：必须是发布者或管理员
    const { data: users } = await db.collection('users').where({ openid }).get()
    if (users.length === 0) return { code: -1, msg: '用户不存在' }
    const user = users[0]
    if (activity.openid !== openid && user.role !== 'admin') {
      return { code: -1, msg: '无权操作' }
    }

    // 允许更新的字段
    const allowed = ['title', 'coverImage', 'tags', 'college', 'startTime', 'endTime', 'location', 'deadline', 'maxParticipants', 'description', 'registrationType', 'teamConfig', 'customFields', 'checkInEnabled']
    const updateData = {}
    for (const key of allowed) {
      if (data[key] !== undefined) {
        updateData[key] = data[key]
      }
    }

    await db.collection('activities').doc(activityId).update({ data: updateData })
    return { code: 0, msg: '更新成功' }
  } catch (err) {
    return { code: -1, msg: '更新失败', error: err.message }
  }
}

// 取消活动（发布者或管理员可操作）
async function cancel(openid, activityId) {
  try {
    const { data: activity } = await db.collection('activities').doc(activityId).get()
    if (!activity) return { code: -1, msg: '活动不存在' }
    if (activity.status === 'cancelled') return { code: -1, msg: '活动已取消' }

    const { data: users } = await db.collection('users').where({ openid }).get()
    if (users.length === 0) return { code: -1, msg: '用户不存在' }
    const user = users[0]
    if (activity.openid !== openid && user.role !== 'admin') {
      return { code: -1, msg: '无权操作' }
    }

    await db.collection('activities').doc(activityId).update({
      data: { status: 'cancelled' }
    })
    return { code: 0, msg: '已取消' }
  } catch (err) {
    return { code: -1, msg: '操作失败', error: err.message }
  }
}

// 删除活动（发布者或管理员可操作）
async function remove(openid, activityId) {
  try {
    const { data: activity } = await db.collection('activities').doc(activityId).get()
    if (!activity) return { code: -1, msg: '活动不存在' }

    const { data: users } = await db.collection('users').where({ openid }).get()
    if (users.length === 0) return { code: -1, msg: '用户不存在' }
    const user = users[0]
    if (activity.openid !== openid && user.role !== 'admin') {
      return { code: -1, msg: '无权操作' }
    }

    // 删除活动
    await db.collection('activities').doc(activityId).remove()
    // 删除相关报名记录
    await db.collection('registrations').where({ activityId }).remove()
    // 清理所有用户收藏中的该活动ID
    await db.collection('users').where({ favorites: activityId }).update({
      data: { favorites: _.pull(activityId) }
    })

    return { code: 0, msg: '已删除' }
  } catch (err) {
    return { code: -1, msg: '删除失败', error: err.message }
  }
}
