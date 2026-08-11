// pages/org/manage/index.js
Page({
  data: {
    orgInfo: null,
    activityList: [],
    loading: true
  },

  onShow() {
    this.loadMyActivities()
  },

  loadMyActivities() {
    this.setData({ loading: true })

    wx.cloud.callFunction({
      name: 'userFunctions',
      data: { action: 'getProfile' },
      success: (res) => {
        if (res.result.code === 0) {
          const user = res.result.data
          // 设置组织信息
          if (user.orgInfo) {
            this.setData({ orgInfo: user.orgInfo })
          }
          wx.cloud.callFunction({
            name: 'activityFunctions',
            data: {
              action: 'getList',
              params: { orgId: user._id, status: 'all' }
            },
            success: (actRes) => {
              if (actRes.result.code === 0) {
                const activities = actRes.result.data || []
                this.setData({ activityList: activities })
                // 加载每个活动的报名统计
                this.loadRegCounts(activities)
              }
              this.setData({ loading: false })
            },
            fail: () => { this.setData({ loading: false }) }
          })
        } else {
          this.setData({ loading: false })
        }
      }
    })
  },

  // 加载每个活动的报名统计
  loadRegCounts(activities) {
    activities.forEach((act, index) => {
      wx.cloud.callFunction({
        name: 'registrationFunctions',
        data: { action: 'getByActivity', activityId: act._id },
        success: (res) => {
          if (res.result.code === 0) {
            const regs = res.result.data || []
            const pending = regs.filter(r => r.status === 'pending').length
            const total = regs.length
            this.setData({
              [`activityList[${index}].regTotal`]: total,
              [`activityList[${index}].regPending`]: pending
            })
          }
        }
      })
    })
  },

  onReviewTap(e) {
    wx.navigateTo({ url: '/pages/registration/manage/index?id=' + e.currentTarget.dataset.id })
  },

  onEditTap(e) {
    wx.navigateTo({ url: '/pages/activity/edit/index?id=' + e.currentTarget.dataset.id })
  },

  onCancelTap(e) {
    const id = e.currentTarget.dataset.id
    wx.showModal({
      title: '确认取消',
      content: '取消后活动将不再接受报名，确定取消吗？',
      success: (res) => {
        if (res.confirm) {
          wx.cloud.callFunction({
            name: 'activityFunctions',
            data: { action: 'cancel', id },
            success: (r) => {
              if (r.result.code === 0) {
                wx.showToast({ title: '已取消', icon: 'success' })
                this.loadMyActivities()
              } else {
                wx.showToast({ title: r.result.msg || '操作失败', icon: 'none' })
              }
            }
          })
        }
      }
    })
  },

  onDeleteTap(e) {
    const id = e.currentTarget.dataset.id
    wx.showModal({
      title: '确认删除',
      content: '删除后不可恢复，相关报名记录也会一并删除，确定吗？',
      success: (res) => {
        if (res.confirm) {
          wx.cloud.callFunction({
            name: 'activityFunctions',
            data: { action: 'remove', id },
            success: (r) => {
              if (r.result.code === 0) {
                wx.showToast({ title: '已删除', icon: 'success' })
                this.loadMyActivities()
              } else {
                wx.showToast({ title: r.result.msg || '操作失败', icon: 'none' })
              }
            }
          })
        }
      }
    })
  },

  onCardTap(e) {
    wx.navigateTo({ url: '/pages/activity/detail/index?id=' + e.currentTarget.dataset.id })
  },

  onCreateTap() {
    wx.navigateTo({ url: '/pages/activity/create/index' })
  }
})
