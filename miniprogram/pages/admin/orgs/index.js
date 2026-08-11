// pages/admin/orgs/index.js
Page({
  data: {
    statusList: [
      { label: '待审核', value: 'pending' },
      { label: '已通过', value: 'approved' },
      { label: '已拒绝', value: 'rejected' },
      { label: '已移除', value: 'removed' },
      { label: '全部', value: '' }
    ],
    currentStatus: 'pending',
    orgList: [],
    loading: false
  },

  onLoad() {
    this.loadOrgs()
  },

  onShow() {
    this.loadOrgs()
  },

  onStatusChange(e) {
    const status = e.currentTarget.dataset.status
    this.setData({ currentStatus: status })
    this.loadOrgs()
  },

  loadOrgs() {
    if (this.data.loading) return
    this.setData({ loading: true })

    wx.cloud.callFunction({
      name: 'adminFunctions',
      data: {
        action: 'getOrgApplications',
        status: this.data.currentStatus
      },
      success: (res) => {
        if (res.result.code === 0) {
          this.setData({
            orgList: res.result.data || [],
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

  reviewOrg(id, status) {
    wx.showLoading({ title: '处理中...' })
    wx.cloud.callFunction({
      name: 'adminFunctions',
      data: { action: 'reviewOrg', applicationId: id, status },
      success: (res) => {
        wx.hideLoading()
        if (res.result.code === 0) {
          wx.showToast({ title: res.result.msg, icon: 'success' })
          this.loadOrgs()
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

  onRemoveOrg(e) {
    const userId = e.currentTarget.dataset.userid
    wx.showModal({
      title: '确认移除',
      content: '确定要移除该组织身份吗？该用户将变回普通学生。',
      success: (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '处理中...' })
          wx.cloud.callFunction({
            name: 'adminFunctions',
            data: { action: 'removeOrg', userId },
            success: (res) => {
              wx.hideLoading()
              if (res.result.code === 0) {
                wx.showToast({ title: '已移除', icon: 'success' })
                this.loadOrgs()
              } else {
                wx.showToast({ title: res.result.msg || '操作失败', icon: 'none' })
              }
            },
            fail: () => {
              wx.hideLoading()
              wx.showToast({ title: '网络异常', icon: 'none' })
            }
          })
        }
      }
    })
  },

  onPullDownRefresh() {
    this.loadOrgs()
    wx.stopPullDownRefresh()
  }
})
