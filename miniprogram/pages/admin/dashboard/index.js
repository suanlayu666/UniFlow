// pages/admin/dashboard/index.js
Page({
  data: {
    stats: { users: 0, activities: 0, registrations: 0, pendingOrg: 0 },
    orgList: [],
    loading: true
  },

  onShow() {
    this.loadStats()
    this.loadOrgApplications()
  },

  // 加载统计数据
  loadStats() {
    wx.cloud.callFunction({
      name: 'adminFunctions',
      data: { action: 'getStats' },
      success: (res) => {
        if (res.result.code === 0) {
          this.setData({ stats: res.result.data })
        }
      },
      fail: () => {}
    })
  },

  // 加载待审核组织列表
  loadOrgApplications() {
    this.setData({ loading: true })
    wx.cloud.callFunction({
      name: 'adminFunctions',
      data: { action: 'getOrgApplications', status: 'pending' },
      success: (res) => {
        if (res.result.code === 0) {
          this.setData({
            orgList: res.result.data || [],
            loading: false
          })
        } else {
          this.setData({ loading: false })
        }
      },
      fail: () => {
        this.setData({ loading: false })
      }
    })
  },

  onApprove(e) {
    const id = e.currentTarget.dataset.id
    wx.showModal({
      title: '确认通过',
      content: '确定通过该组织认证申请？',
      success: (res) => {
        if (res.confirm) {
          this.reviewOrg(id, 'approved')
        }
      }
    })
  },

  onReject(e) {
    const id = e.currentTarget.dataset.id
    wx.showModal({
      title: '确认拒绝',
      content: '确定拒绝该组织认证申请？',
      success: (res) => {
        if (res.confirm) {
          this.reviewOrg(id, 'rejected')
        }
      }
    })
  },

  reviewOrg(appId, status) {
    wx.showLoading({ title: '处理中...' })
    wx.cloud.callFunction({
      name: 'adminFunctions',
      data: {
        action: 'reviewOrg',
        applicationId: appId,
        status
      },
      success: (res) => {
        wx.hideLoading()
        if (res.result.code === 0) {
          wx.showToast({ title: status === 'approved' ? '已通过' : '已拒绝', icon: status === 'approved' ? 'success' : 'none' })
          this.loadOrgApplications()
          this.loadStats()
        } else {
          wx.showToast({ title: res.result.msg || '操作失败', icon: 'none' })
        }
      },
      fail: () => {
        wx.hideLoading()
        wx.showToast({ title: '网络异常', icon: 'none' })
      }
    })
  },

  onQuickTap(e) {
    const url = e.currentTarget.dataset.url
    wx.navigateTo({ url })
  }
})
