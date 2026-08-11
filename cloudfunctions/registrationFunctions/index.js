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
    case 'apply':
      return await apply(openid, event.data)
    case 'review':
      return await review(openid, event.registrationId, event.status)
    case 'myRegistrations':
      return await myRegistrations(openid)
    case 'getByActivity':
      return await getByActivity(openid, event.activityId)
    case 'checkMyStatus':
      return await checkMyStatus(openid, event.activityId)
    case 'exportData':
      return await exportData(openid, event.activityId)
    case 'startCheckIn':
      return await startCheckIn(openid, event.activityId)
    case 'endCheckIn':
      return await endCheckIn(openid, event.activityId)
    case 'checkIn':
      return await checkIn(openid, event.activityId, event.code)
    case 'getCheckInStats':
      return await getCheckInStats(openid, event.activityId)
    case 'resetCheckIn':
      return await resetCheckIn(openid, event.activityId)
    default:
      return { code: -1, msg: '未知操作' }
  }
}

// 提交报名
async function apply(openid, data) {
  try {
    // 查询用户信息
    const { data: users } = await db.collection('users').where({ openid }).get()
    if (users.length === 0) return { code: -1, msg: '用户不存在' }
    const user = users[0]

    // 校验必填项
    if (!data.activityId) return { code: -1, msg: '缺少活动ID' }

    // 查询活动信息
    const { data: activity } = await db.collection('activities').doc(data.activityId).get()
    if (!activity) return { code: -1, msg: '活动不存在' }
    if (activity.status !== 'open') return { code: -1, msg: '活动已关闭' }

    // 检查报名截止
    if (new Date(activity.deadline) < new Date()) {
      return { code: -1, msg: '报名已截止' }
    }

    // 检查人数上限
    if (activity.maxParticipants > 0 && activity.currentCount >= activity.maxParticipants) {
      return { code: -1, msg: '报名人数已满' }
    }

    // 获取活动的自定义字段配置
    const customFields = activity.customFields || []

    // 验证自定义字段必填项的通用函数
    function validateCustomData(customData, memberIndex) {
      for (const field of customFields) {
        if (field.required && (!customData || !customData[field.key])) {
          const prefix = memberIndex !== undefined ? `队员${memberIndex + 1}` : ''
          return { valid: false, msg: `${prefix}请填写${field.label}` }
        }
      }
      return { valid: true }
    }

    // 根据报名类型处理
    const registrationType = data.type || 'single'

    if (registrationType === 'single') {
      // 单人报名模式
      if (!data.customData || Object.keys(data.customData).length === 0) {
        return { code: -1, msg: '请填写报名信息' }
      }

      // 检查是否重复报名
      const { data: existing } = await db.collection('registrations')
        .where({ userId: user._id, activityId: data.activityId })
        .get()
      if (existing.length > 0) {
        return { code: -1, msg: '请勿重复报名' }
      }

      // 验证自定义字段必填项
      const validation = validateCustomData(data.customData)
      if (!validation.valid) {
        return { code: -1, msg: validation.msg }
      }

      // 写入报名记录
      const registration = {
        type: 'single',
        userId: user._id,
        openid,
        activityId: data.activityId,
        customData: data.customData,
        status: 'pending',
        applyTime: db.serverDate(),
        reviewTime: null
      }

      const { _id } = await db.collection('registrations').add({ data: registration })
      return { code: 0, msg: '报名成功，等待审核', data: { _id } }

    } else {
      // 多人组队报名模式
      if (!data.members || !Array.isArray(data.members) || data.members.length === 0) {
        return { code: -1, msg: '请添加队员信息' }
      }

      // 验证队伍人数
      const teamConfig = activity.teamConfig || {}
      const minMembers = teamConfig.minMembers || 2
      const maxMembers = teamConfig.maxMembers || 5

      if (data.members.length < minMembers) {
        return { code: -1, msg: `队伍最少需要${minMembers}人` }
      }
      if (data.members.length > maxMembers) {
        return { code: -1, msg: `队伍最多不超过${maxMembers}人` }
      }

      // 验证每个队员的信息
      for (let i = 0; i < data.members.length; i++) {
        const member = data.members[i]
        if (!member.customData || Object.keys(member.customData).length === 0) {
          return { code: -1, msg: `队员${i + 1}的信息不完整` }
        }

        // 验证队员自定义字段必填项
        const memberValidation = validateCustomData(member.customData, i)
        if (!memberValidation.valid) {
          return { code: -1, msg: memberValidation.msg }
        }
      }

      // 检查队长是否重复报名
      const { data: existing } = await db.collection('registrations')
        .where({ userId: user._id, activityId: data.activityId })
        .get()
      if (existing.length > 0) {
        return { code: -1, msg: '你已经报名过该活动' }
      }

      // 写入报名记录
      const registration = {
        type: 'team',
        userId: user._id,
        openid,
        activityId: data.activityId,
        teamName: data.teamName || '',
        members: data.members,
        status: 'pending',
        applyTime: db.serverDate(),
        reviewTime: null
      }

      const { _id } = await db.collection('registrations').add({ data: registration })
      return { code: 0, msg: '报名成功，等待审核', data: { _id } }
    }
  } catch (err) {
    return { code: -1, msg: '报名失败', error: err.message }
  }
}

// 审核报名（活动发布者或管理员可操作）
async function review(openid, registrationId, status) {
  try {
    if (!['approved', 'rejected'].includes(status)) {
      return { code: -1, msg: '无效的审核状态' }
    }

    if (!registrationId) {
      return { code: -1, msg: '缺少报名记录ID' }
    }

    // 查询报名记录
    let reg
    try {
      const result = await db.collection('registrations').doc(registrationId).get()
      reg = result.data
    } catch (e) {
      return { code: -1, msg: '报名记录不存在' }
    }

    if (!reg) return { code: -1, msg: '报名记录不存在' }
    if (reg.status !== 'pending') return { code: -1, msg: '该记录已审核' }

    // 验证操作者是否为活动发布者或管理员
    const { data: activity } = await db.collection('activities').doc(reg.activityId).get()
    if (!activity) return { code: -1, msg: '活动不存在' }

    const { data: users } = await db.collection('users').where({ openid }).get()
    if (users.length === 0) return { code: -1, msg: '用户不存在' }
    const user = users[0]

    if (activity.openid !== openid && user.role !== 'admin') {
      return { code: -1, msg: '无权操作' }
    }

    // 更新报名状态
    await db.collection('registrations').doc(registrationId).update({
      data: { status, reviewTime: db.serverDate() }
    })

    // 通过时更新活动已报名人数
    if (status === 'approved') {
      await db.collection('activities').doc(reg.activityId).update({
        data: { currentCount: _.inc(1) }
      })
    }

    // 发送订阅消息通知报名者
    try {
      const now = new Date()
      const timeStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      await cloud.openapi.subscribeMessage.send({
        touser: reg.openid,
        templateId: 'eELZWcf07PGpEkBi4-r_viDK_6c2Up7ibzoAhGQ1NjY',
        page: '/pages/activity/detail/index?id=' + reg.activityId,
        data: {
          thing1: { value: activity.title },
          phrase2: { value: status === 'approved' ? '已通过' : '已拒绝' },
          time3: { value: timeStr }
        }
      })
    } catch (msgErr) {
      // 发送失败不影响审核结果
      console.error('订阅消息发送失败', msgErr)
    }

    return { code: 0, msg: status === 'approved' ? '已通过' : '已拒绝' }
  } catch (err) {
    return { code: -1, msg: '审核失败', error: err.message }
  }
}

// 查询我的报名列表
async function myRegistrations(openid) {
  try {
    const { data: users } = await db.collection('users').where({ openid }).get()
    if (users.length === 0) return { code: -1, msg: '用户不存在' }
    const user = users[0]

    const { data: regs } = await db.collection('registrations')
      .where({ userId: user._id })
      .orderBy('applyTime', 'desc')
      .get()

    // 关联查询活动信息
    const activityIds = [...new Set(regs.map(r => r.activityId))]
    const activities = {}
    for (const id of activityIds) {
      try {
        const { data: act } = await db.collection('activities').doc(id).get()
        activities[id] = act
      } catch (e) {
        activities[id] = null
      }
    }

    const result = regs.map(r => ({
      ...r,
      activity: activities[r.activityId] || null
    }))

    return { code: 0, data: result }
  } catch (err) {
    return { code: -1, msg: '查询失败', error: err.message }
  }
}

// 查询某个活动的所有报名（供活动发布者审核）
async function getByActivity(openid, activityId) {
  try {
    // 验证操作者是否为活动发布者或管理员
    const { data: activity } = await db.collection('activities').doc(activityId).get()
    if (!activity) return { code: -1, msg: '活动不存在' }

    const { data: users } = await db.collection('users').where({ openid }).get()
    if (users.length === 0) return { code: -1, msg: '用户不存在' }
    const user = users[0]

    if (activity.openid !== openid && user.role !== 'admin') {
      return { code: -1, msg: '无权操作' }
    }

    const { data: regs } = await db.collection('registrations')
      .where({ activityId })
      .orderBy('applyTime', 'desc')
      .get()

    return { code: 0, data: regs }
  } catch (err) {
    return { code: -1, msg: '查询失败', error: err.message }
  }
}

// 检查当前用户对某个活动的报名状态
async function checkMyStatus(openid, activityId) {
  try {
    const { data: users } = await db.collection('users').where({ openid }).get()
    if (users.length === 0) return { code: 0, data: { status: 'none' } }
    const user = users[0]

    const { data: regs } = await db.collection('registrations')
      .where({ userId: user._id, activityId })
      .get()

    if (regs.length === 0) {
      return { code: 0, data: { status: 'none', checkedIn: false } }
    }

    return { code: 0, data: { status: regs[0].status, checkedIn: regs[0].checkedIn || false } }
  } catch (err) {
    return { code: -1, msg: '查询失败', error: err.message }
  }
}

// 导出报名数据
async function exportData(openid, activityId) {
  try {
    // 验证操作者是否为活动发布者或管理员
    const { data: activity } = await db.collection('activities').doc(activityId).get()
    if (!activity) return { code: -1, msg: '活动不存在' }

    const { data: users } = await db.collection('users').where({ openid }).get()
    if (users.length === 0) return { code: -1, msg: '用户不存在' }
    const user = users[0]

    if (activity.openid !== openid && user.role !== 'admin') {
      return { code: -1, msg: '无权操作' }
    }

    // 查询所有报名记录
    const { data: regs } = await db.collection('registrations')
      .where({ activityId })
      .orderBy('applyTime', 'asc')
      .get()

    if (regs.length === 0) {
      return { code: -1, msg: '暂无报名数据' }
    }

    // 获取自定义字段配置
    const customFields = activity.customFields || []
    const registrationType = activity.registrationType || 'single'

    // 状态映射
    const statusMap = {
      'pending': '待审核',
      'approved': '已通过',
      'rejected': '已拒绝'
    }

    // 生成CSV内容
    let csvContent = ''
    const checkInEnabled = activity.checkInEnabled || false

    if (registrationType === 'single') {
      // 单人报名模式
      // 表头：序号、报名时间、状态 + 签到状态（如有）+ 自定义字段
      const headers = ['序号', '报名时间', '状态']
      if (checkInEnabled) {
        headers.push('签到状态', '签到时间')
      }
      customFields.forEach(field => {
        headers.push(field.label)
      })
      csvContent = headers.join(',') + '\n'

      // 数据行
      regs.forEach((reg, index) => {
        const row = [
          index + 1,
          formatTime(reg.applyTime),
          statusMap[reg.status] || reg.status
        ]
        // 添加签到状态
        if (checkInEnabled) {
          row.push(reg.checkedIn ? '已签到' : '未签到')
          row.push(reg.checkedIn ? formatTime(reg.checkInTime) : '')
        }
        // 添加自定义字段值
        customFields.forEach(field => {
          const value = reg.customData ? (reg.customData[field.key] || '') : ''
          row.push(escapeCsvValue(value))
        })
        csvContent += row.join(',') + '\n'
      })
    } else {
      // 多人组队模式
      // 计算最大队员数
      const maxMembers = Math.max(...regs.map(r => r.members ? r.members.length : 0))

      // 表头：序号、报名时间、状态、队伍名称 + 签到状态（如有）+ 每个队员的自定义字段
      const headers = ['序号', '报名时间', '状态', '队伍名称']
      if (checkInEnabled) {
        headers.push('签到状态', '签到时间')
      }
      for (let i = 1; i <= maxMembers; i++) {
        customFields.forEach(field => {
          headers.push(`队员${i}-${field.label}`)
        })
      }
      csvContent = headers.join(',') + '\n'

      // 数据行
      regs.forEach((reg, index) => {
        const row = [
          index + 1,
          formatTime(reg.applyTime),
          statusMap[reg.status] || reg.status,
          escapeCsvValue(reg.teamName || '')
        ]

        // 添加签到状态
        if (checkInEnabled) {
          row.push(reg.checkedIn ? '已签到' : '未签到')
          row.push(reg.checkedIn ? formatTime(reg.checkInTime) : '')
        }

        // 添加每个队员的自定义字段值
        const members = reg.members || []
        for (let i = 0; i < maxMembers; i++) {
          const member = members[i] || {}
          customFields.forEach(field => {
            const value = member.customData ? (member.customData[field.key] || '') : ''
            row.push(escapeCsvValue(value))
          })
        }
        csvContent += row.join(',') + '\n'
      })
    }

    // 生成文件名
    const fileName = `${activity.title}_报名数据_${Date.now()}.csv`

    // 上传到云存储
    const { fileID } = await cloud.uploadFile({
      cloudPath: `exports/${fileName}`,
      fileContent: Buffer.from('﻿' + csvContent, 'utf-8')  // 添加BOM头支持中文
    })

    // 获取临时下载链接
    const { fileList } = await cloud.getTempFileURL({
      fileList: [fileID]
    })

    if (fileList.length > 0 && fileList[0].tempFileURL) {
      return { code: 0, url: fileList[0].tempFileURL, fileName }
    } else {
      return { code: -1, msg: '获取下载链接失败' }
    }
  } catch (err) {
    return { code: -1, msg: '导出失败', error: err.message }
  }
}

// 格式化时间
function formatTime(time) {
  if (!time) return ''
  const date = time instanceof Date ? time : new Date(time)
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  const h = String(date.getHours()).padStart(2, '0')
  const min = String(date.getMinutes()).padStart(2, '0')
  return `${m}-${d} ${h}:${min}`
}

// CSV值转义（处理包含逗号、引号、换行的值）
function escapeCsvValue(value) {
  if (value === null || value === undefined) return ''
  let str = String(value)
  // 如果是纯数字（如学号、手机号），前面加制表符强制Excel当文本处理
  if (/^\d+$/.test(str) && str.length > 5) {
    str = '\t' + str
  }
  // 如果包含逗号、引号、换行，用引号包裹
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return '"' + str.replace(/"/g, '""') + '"'
  }
  return str
}

// 生成6位随机口令
function generateCheckInCode() {
  return String(Math.floor(100000 + Math.random() * 900000))
}

// 开始签到（组织者调用）
async function startCheckIn(openid, activityId) {
  try {
    // 验证操作者是否为活动发布者或管理员
    const { data: activity } = await db.collection('activities').doc(activityId).get()
    if (!activity) return { code: -1, msg: '活动不存在' }

    const { data: users } = await db.collection('users').where({ openid }).get()
    if (users.length === 0) return { code: -1, msg: '用户不存在' }
    const user = users[0]

    if (activity.openid !== openid && user.role !== 'admin') {
      return { code: -1, msg: '无权操作' }
    }

    if (!activity.checkInEnabled) {
      return { code: -1, msg: '该活动未开启签到功能' }
    }

    // 生成签到口令
    const code = generateCheckInCode()

    // 更新活动记录
    await db.collection('activities').doc(activityId).update({
      data: {
        checkInCode: code,
        checkInStartTime: db.serverDate(),
        checkedInUsers: []
      }
    })

    return { code: 0, msg: '签到已开始', data: { checkInCode: code } }
  } catch (err) {
    return { code: -1, msg: '操作失败', error: err.message }
  }
}

// 结束签到
async function endCheckIn(openid, activityId) {
  try {
    // 验证操作者是否为活动发布者或管理员
    const { data: activity } = await db.collection('activities').doc(activityId).get()
    if (!activity) return { code: -1, msg: '活动不存在' }

    const { data: users } = await db.collection('users').where({ openid }).get()
    if (users.length === 0) return { code: -1, msg: '用户不存在' }
    const user = users[0]

    if (activity.openid !== openid && user.role !== 'admin') {
      return { code: -1, msg: '无权操作' }
    }

    // 清空签到口令，标记签到结束
    await db.collection('activities').doc(activityId).update({
      data: {
        checkInCode: '',
        checkInEndTime: db.serverDate()
      }
    })

    return { code: 0, msg: '签到已结束' }
  } catch (err) {
    return { code: -1, msg: '操作失败', error: err.message }
  }
}

// 参与者签到
async function checkIn(openid, activityId, code) {
  try {
    // 查询用户信息
    const { data: users } = await db.collection('users').where({ openid }).get()
    if (users.length === 0) return { code: -1, msg: '用户不存在' }
    const user = users[0]

    // 查询活动信息
    const { data: activity } = await db.collection('activities').doc(activityId).get()
    if (!activity) return { code: -1, msg: '活动不存在' }

    // 验证签到是否已开始
    if (!activity.checkInCode) {
      return { code: -1, msg: '签到尚未开始' }
    }

    // 验证口令
    if (activity.checkInCode !== code) {
      return { code: -1, msg: '口令错误' }
    }

    // 查询用户的报名记录
    let regQuery
    if (activity.registrationType === 'team') {
      // 多人模式：检查用户是否是队长
      regQuery = await db.collection('registrations')
        .where({ userId: user._id, activityId })
        .get()
    } else {
      regQuery = await db.collection('registrations')
        .where({ userId: user._id, activityId })
        .get()
    }

    if (regQuery.data.length === 0) {
      return { code: -1, msg: '你未报名该活动' }
    }

    const reg = regQuery.data[0]

    // 验证报名状态
    if (reg.status !== 'approved') {
      return { code: -1, msg: '你的报名尚未通过审核' }
    }

    // 验证是否已签到
    if (reg.checkedIn) {
      return { code: -1, msg: '你已经签到过了' }
    }

    // 更新报名记录
    await db.collection('registrations').doc(reg._id).update({
      data: {
        checkedIn: true,
        checkInTime: new Date()
      }
    })

    // 更新活动的已签到用户列表
    await db.collection('activities').doc(activityId).update({
      data: {
        checkedInUsers: _.push(user._id)
      }
    })

    return { code: 0, msg: '签到成功' }
  } catch (err) {
    return { code: -1, msg: '签到失败', error: err.message }
  }
}

// 获取签到统计
async function getCheckInStats(openid, activityId) {
  try {
    // 验证操作者是否为活动发布者或管理员
    const { data: activity } = await db.collection('activities').doc(activityId).get()
    if (!activity) return { code: -1, msg: '活动不存在' }

    const { data: users } = await db.collection('users').where({ openid }).get()
    if (users.length === 0) return { code: -1, msg: '用户不存在' }
    const user = users[0]

    if (activity.openid !== openid && user.role !== 'admin') {
      return { code: -1, msg: '无权操作' }
    }

    // 查询所有已通过的报名记录
    const { data: regs } = await db.collection('registrations')
      .where({ activityId, status: 'approved' })
      .get()

    const checkedIn = regs.filter(r => r.checkedIn)
    const notCheckedIn = regs.filter(r => !r.checkedIn)

    return {
      code: 0,
      data: {
        total: regs.length,
        checkedInCount: checkedIn.length,
        notCheckedInCount: notCheckedIn.length,
        checkedInList: checkedIn.map(r => ({
          _id: r._id,
          customData: r.customData,
          teamName: r.teamName,
          members: r.members,
          checkInTime: r.checkInTime
        })),
        notCheckedInList: notCheckedIn.map(r => ({
          _id: r._id,
          customData: r.customData,
          teamName: r.teamName,
          members: r.members
        }))
      }
    }
  } catch (err) {
    return { code: -1, msg: '查询失败', error: err.message }
  }
}

// 重置签到（重新生成口令）
async function resetCheckIn(openid, activityId) {
  try {
    // 验证操作者是否为活动发布者或管理员
    const { data: activity } = await db.collection('activities').doc(activityId).get()
    if (!activity) return { code: -1, msg: '活动不存在' }

    const { data: users } = await db.collection('users').where({ openid }).get()
    if (users.length === 0) return { code: -1, msg: '用户不存在' }
    const user = users[0]

    if (activity.openid !== openid && user.role !== 'admin') {
      return { code: -1, msg: '无权操作' }
    }

    // 生成新口令
    const code = generateCheckInCode()

    // 更新活动记录
    await db.collection('activities').doc(activityId).update({
      data: {
        checkInCode: code,
        checkInStartTime: db.serverDate(),
        checkedInUsers: []
      }
    })

    // 重置所有报名记录的签到状态
    await db.collection('registrations').where({ activityId }).update({
      data: {
        checkedIn: false,
        checkInTime: null
      }
    })

    return { code: 0, msg: '已重置', data: { checkInCode: code } }
  } catch (err) {
    return { code: -1, msg: '操作失败', error: err.message }
  }
}
