// 云函数入口文件
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()

// 云函数入口函数
exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID
  const action = event.action

  switch (action) {
    case 'login':
      return await login(openid)
    case 'getProfile':
      return await getProfile(openid)
    case 'updateProfile':
      return await updateProfile(openid, event.data)
    case 'updateFavorites':
      return await updateFavorites(openid, event.favorites)
    default:
      return { code: -1, msg: '未知操作' }
  }
}

// 登录：查询用户，不存在则自动注册
async function login(openid) {
  try {
    const { data } = await db.collection('users').where({ openid }).get()
    if (data.length > 0) {
      return { code: 0, msg: '登录成功', data: data[0] }
    }
    // 自动注册
    const newUser = {
      openid,
      role: 'student',        // student | org | admin
      studentName: '',
      studentId: '',
      college: '',
      phone: '',
      avatarUrl: '',
      nickName: '',
      favorites: [],           // 收藏的活动ID列表
      createdAt: db.serverDate()
    }
    const { _id } = await db.collection('users').add({ data: newUser })
    return { code: 0, msg: '注册成功', data: { _id, ...newUser } }
  } catch (err) {
    return { code: -1, msg: '登录失败', error: err.message }
  }
}

// 获取用户信息
async function getProfile(openid) {
  try {
    const { data } = await db.collection('users').where({ openid }).get()
    if (data.length > 0) {
      return { code: 0, data: data[0] }
    }
    return { code: -1, msg: '用户不存在' }
  } catch (err) {
    return { code: -1, msg: '获取失败', error: err.message }
  }
}

// 更新用户信息
async function updateProfile(openid, profileData) {
  try {
    const allowedFields = ['identity', 'studentName', 'studentId', 'college', 'phone', 'avatarUrl', 'nickName']
    const updateData = {}
    for (const key of allowedFields) {
      if (profileData[key] !== undefined) {
        updateData[key] = profileData[key]
      }
    }
    const { data } = await db.collection('users').where({ openid }).get()
    if (data.length === 0) {
      return { code: -1, msg: '用户不存在' }
    }
    await db.collection('users').doc(data[0]._id).update({ data: updateData })
    return { code: 0, msg: '更新成功' }
  } catch (err) {
    return { code: -1, msg: '更新失败', error: err.message }
  }
}

// 更新收藏列表
async function updateFavorites(openid, favorites) {
  try {
    const { data } = await db.collection('users').where({ openid }).get()
    if (data.length === 0) {
      return { code: -1, msg: '用户不存在' }
    }
    await db.collection('users').doc(data[0]._id).update({ data: { favorites } })
    return { code: 0, msg: '更新成功' }
  } catch (err) {
    return { code: -1, msg: '更新失败', error: err.message }
  }
}
