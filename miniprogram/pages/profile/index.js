// pages/profile/index.js
Page({
  data: {
    userInfo: null,
    stats: {
      registered: 0,
      approved: 0,
      favorited: 0
    },
    loading: true
  },

  onShow() {
    this.loadProfile()
    this.loadStats()
  },

  // 加载用户信息
  loadProfile() {
    wx.cloud.callFunction({
      name: 'userFunctions',
      data: { action: 'getProfile' },
      success: (res) => {
        if (res.result.code === 0) {
          this.setData({
            userInfo: res.result.data,
            loading: false
          })
          // 存入全局
          const app = getApp()
          app.globalData.userInfo = res.result.data
        } else {
          this.setData({ loading: false })
        }
      },
      fail: () => {
        this.setData({ loading: false })
      }
    })
  },

  // 加载统计数据
  loadStats() {
    // 报名数 + 通过数
    wx.cloud.callFunction({
      name: 'registrationFunctions',
      data: { action: 'myRegistrations' },
      success: (res) => {
        if (res.result.code === 0) {
          const regs = res.result.data || []
          this.setData({
            'stats.registered': regs.length,
            'stats.approved': regs.filter(r => r.status === 'approved').length
          })
        }
      },
      fail: () => {}
    })

    // 收藏数
    wx.cloud.callFunction({
      name: 'userFunctions',
      data: { action: 'getProfile' },
      success: (res) => {
        if (res.result.code === 0) {
          const favorites = res.result.data.favorites || []
          this.setData({ 'stats.favorited': favorites.length })
        }
      },
      fail: () => {}
    })
  },

  onMenuTap(e) {
    const url = e.currentTarget.dataset.url
    if (url === '/pages/my-events/index') {
      wx.switchTab({ url })
    } else {
      wx.navigateTo({ url })
    }
  },

  // 跳转编辑资料
  onEditTap() {
    wx.navigateTo({
      url: '/pages/profile/edit/index'
    })
  }
})
