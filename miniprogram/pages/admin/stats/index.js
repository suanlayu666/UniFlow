// pages/admin/stats/index.js
Page({
  data: {
    stats: {
      users: { total: 0, students: 0, orgs: 0, admins: 0 },
      activities: { total: 0, open: 0, closed: 0, cancelled: 0 },
      registrations: { total: 0, pending: 0, approved: 0, rejected: 0 },
      orgApplications: { total: 0, pending: 0 }
    },
    loading: true
  },

  onLoad() {
    this.loadStats()
  },

  onShow() {
    this.loadStats()
  },

  loadStats() {
    this.setData({ loading: true })

    wx.cloud.callFunction({
      name: 'adminFunctions',
      data: { action: 'getDetailedStats' },
      success: (res) => {
        if (res.result.code === 0) {
          this.setData({
            stats: res.result.data,
            loading: false
          })
        } else {
          this.setData({ loading: false })
          wx.showToast({ title: '加载失败', icon: 'none' })
        }
      },
      fail: () => {
        this.setData({ loading: false })
        wx.showToast({ title: '网络异常', icon: 'none' })
      }
    })
  },

  onPullDownRefresh() {
    this.loadStats()
    wx.stopPullDownRefresh()
  }
})
