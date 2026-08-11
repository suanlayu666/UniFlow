// 云函数入口文件
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const _ = db.command

exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID
  const action = event.action

  // 管理员权限校验
  const { data: users } = await db.collection('users').where({ openid }).get()
  if (users.length === 0) return { code: -1, msg: '用户不存在' }
  const user = users[0]

  switch (action) {
    case 'getStats':
      return await getStats()
    case 'getOrgApplications':
      if (user.role !== 'admin') return { code: -1, msg: '无权限' }
      return await getOrgApplications(event.status)
    case 'reviewOrg':
      if (user.role !== 'admin') return { code: -1, msg: '无权限' }
      return await reviewOrg(event.applicationId, event.status)
    case 'getActivities':
      if (user.role !== 'admin') return { code: -1, msg: '无权限' }
      return await getActivities(event.params)
    case 'cancelActivity':
      if (user.role !== 'admin') return { code: -1, msg: '无权限' }
      return await cancelActivity(event.activityId)
    case 'deleteActivity':
      if (user.role !== 'admin') return { code: -1, msg: '无权限' }
      return await deleteActivity(event.activityId)
    case 'getUsers':
      if (user.role !== 'admin') return { code: -1, msg: '无权限' }
      return await getUsers(event.params)
    case 'getDetailedStats':
      if (user.role !== 'admin') return { code: -1, msg: '无权限' }
      return await getDetailedStats()
    case 'removeOrg':
      if (user.role !== 'admin') return { code: -1, msg: '无权限' }
      return await removeOrg(event.userId)
    // 组织认证申请（普通用户调用）
    case 'applyOrg':
      return await applyOrg(openid, user, event.data)
    default:
      return { code: -1, msg: '未知操作' }
  }
}

// 获取平台统计数据
async function getStats() {
  try {
    const userCount = await db.collection('users').count()
    const activityCount = await db.collection('activities').count()
    const regCount = await db.collection('registrations').count()
    const pendingOrg = await db.collection('org_applications').where({ status: 'pending' }).count()

    return {
      code: 0,
      data: {
        users: userCount.total,
        activities: activityCount.total,
        registrations: regCount.total,
        pendingOrg: pendingOrg.total
      }
    }
  } catch (err) {
    return { code: -1, msg: '查询失败', error: err.message }
  }
}

// 获取组织认证列表（支持筛选状态，默认待审核）
async function getOrgApplications(status) {
  try {
    let query = {}
    if (status === undefined || status === null) {
      // 未传参数，默认待审核
      query = { status: 'pending' }
    } else if (status !== '') {
      // 传了具体状态
      query = { status }
    }
    // status === '' 时 query 为空，返回全部
    const { data } = await db.collection('org_applications')
      .where(query)
      .orderBy('applyTime', 'desc')
      .get()
    return { code: 0, data }
  } catch (err) {
    return { code: -1, msg: '查询失败', error: err.message }
  }
}

// 审核组织认证
async function reviewOrg(applicationId, status) {
  try {
    if (!['approved', 'rejected'].includes(status)) {
      return { code: -1, msg: '无效的审核状态' }
    }

    const { data: app } = await db.collection('org_applications').doc(applicationId).get()
    if (!app) return { code: -1, msg: '申请记录不存在' }
    if (app.status !== 'pending') return { code: -1, msg: '该记录已审核' }

    // 更新申请状态
    await db.collection('org_applications').doc(applicationId).update({
      data: { status, reviewTime: db.serverDate() }
    })

    // 通过时更新用户角色（admin 角色不被降级）
    if (status === 'approved') {
      const { data: targetUser } = await db.collection('users').doc(app.userId).get()
      const updateData = {
        orgInfo: {
          name: app.orgName,
          type: app.orgType,
          desc: app.orgDesc
        }
      }
      // admin 保持不变，其他角色升级为 org
      if (targetUser && targetUser.role !== 'admin') {
        updateData.role = 'org'
      }
      await db.collection('users').doc(app.userId).update({ data: updateData })
    }

    return { code: 0, msg: status === 'approved' ? '已通过' : '已拒绝' }
  } catch (err) {
    return { code: -1, msg: '审核失败', error: err.message }
  }
}

// 获取全平台活动列表（管理员视角，支持状态筛选）
async function getActivities(params = {}) {
  try {
    const { skip = 0, limit = 20, status } = params
    let query = {}
    if (status && status !== 'all') {
      query = { status }
    }
    const countResult = await db.collection('activities').where(query).count()
    const { data } = await db.collection('activities')
      .where(query)
      .orderBy('publishTime', 'desc')
      .skip(skip)
      .limit(limit)
      .get()
    return { code: 0, data, total: countResult.total }
  } catch (err) {
    return { code: -1, msg: '查询失败', error: err.message }
  }
}

// 管理员强制取消活动
async function cancelActivity(activityId) {
  try {
    await db.collection('activities').doc(activityId).update({
      data: { status: 'cancelled' }
    })
    return { code: 0, msg: '已取消' }
  } catch (err) {
    return { code: -1, msg: '操作失败', error: err.message }
  }
}

// 提交组织认证申请
async function applyOrg(openid, user, data) {
  try {
    if (!data.orgName || !data.orgType) {
      return { code: -1, msg: '请填写完整信息' }
    }

    // 检查是否已有待审核的申请
    const { data: existing } = await db.collection('org_applications')
      .where({ userId: user._id, status: 'pending' })
      .get()
    if (existing.length > 0) {
      return { code: -1, msg: '已有待审核的申请，请勿重复提交' }
    }

    const application = {
      userId: user._id,
      openid,
      orgName: data.orgName,
      orgType: data.orgType,
      orgDesc: data.orgDesc || '',
      certificate: data.certificate || '',
      applicantName: user.studentName || '',
      status: 'pending',
      applyTime: db.serverDate(),
      reviewTime: null
    }

    const { _id } = await db.collection('org_applications').add({ data: application })
    return { code: 0, msg: '申请已提交', data: { _id } }
  } catch (err) {
    return { code: -1, msg: '提交失败', error: err.message }
  }
}

// 管理员删除活动
async function deleteActivity(activityId) {
  try {
    await db.collection('activities').doc(activityId).remove()
    // 删除相关报名记录
    await db.collection('registrations').where({ activityId }).remove()
    return { code: 0, msg: '已删除' }
  } catch (err) {
    return { code: -1, msg: '删除失败', error: err.message }
  }
}

// 获取用户列表
async function getUsers(params = {}) {
  try {
    const { skip = 0, limit = 20 } = params
    const { total } = await db.collection('users').count()
    const { data } = await db.collection('users')
      .orderBy('registerTime', 'desc')
      .skip(skip)
      .limit(limit)
      .get()
    return { code: 0, data, total }
  } catch (err) {
    return { code: -1, msg: '查询失败', error: err.message }
  }
}

// 获取详细统计数据
async function getDetailedStats() {
  try {
    const userCount = await db.collection('users').count()
    const activityCount = await db.collection('activities').count()
    const regCount = await db.collection('registrations').count()
    const pendingOrg = await db.collection('org_applications').where({ status: 'pending' }).count()
    const totalOrg = await db.collection('org_applications').count()

    // 各状态活动数量
    const openActivities = await db.collection('activities').where({ status: 'open' }).count()
    const closedActivities = await db.collection('activities').where({ status: 'closed' }).count()
    const cancelledActivities = await db.collection('activities').where({ status: 'cancelled' }).count()

    // 各角色用户数量
    const students = await db.collection('users').where({ role: 'student' }).count()
    const orgs = await db.collection('users').where({ role: 'org' }).count()
    const admins = await db.collection('users').where({ role: 'admin' }).count()

    // 各状态报名数量
    const pendingRegs = await db.collection('registrations').where({ status: 'pending' }).count()
    const approvedRegs = await db.collection('registrations').where({ status: 'approved' }).count()
    const rejectedRegs = await db.collection('registrations').where({ status: 'rejected' }).count()

    return {
      code: 0,
      data: {
        users: { total: userCount.total, students: students.total, orgs: orgs.total, admins: admins.total },
        activities: { total: activityCount.total, open: openActivities.total, closed: closedActivities.total, cancelled: cancelledActivities.total },
        registrations: { total: regCount.total, pending: pendingRegs.total, approved: approvedRegs.total, rejected: rejectedRegs.total },
        orgApplications: { total: totalOrg.total, pending: pendingOrg.total }
      }
    }
  } catch (err) {
    return { code: -1, msg: '查询失败', error: err.message }
  }
}

// 管理员移除组织（org降级为student，admin只清除orgInfo）
async function removeOrg(userId) {
  try {
    const { data: targetUser } = await db.collection('users').doc(userId).get()
    if (!targetUser) return { code: -1, msg: '用户不存在' }
    if (!targetUser.orgInfo) return { code: -1, msg: '该用户没有组织信息' }

    const updateData = { orgInfo: _.remove() }
    // 如果是org角色，降级为student；admin保持不变
    if (targetUser.role === 'org') {
      updateData.role = 'student'
    }

    await db.collection('users').doc(userId).update({ data: updateData })

    // 同时更新该用户的组织申请记录状态为removed
    const { data: apps } = await db.collection('org_applications')
      .where({ userId: userId, status: 'approved' })
      .get()

    for (const app of apps) {
      await db.collection('org_applications').doc(app._id).update({
        data: { status: 'removed' }
      })
    }

    return { code: 0, msg: '已移除组织身份' }
  } catch (err) {
    return { code: -1, msg: '操作失败', error: err.message }
  }
}
