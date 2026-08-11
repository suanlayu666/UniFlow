// pages/admin/activities/index.js
Page({
  data: {
    statusList: [
      { label: '全部', value: 'all' },
      { label: '进行中', value: 'open' },
      { label: '已结束', value: 'closed' },
      { label: '已取消', value: 'cancelled' }
    ],
    currentStatus: 'all',
    activityList: [],
    loading: false,
    loadingMore: false,
    noMore: false,
    skip: 0,
    pageSize: 20
  },

  onLoad() {
    this.loadActivities(true)
  },

  onStatusChange(e) {
    const status = e.currentTarget.dataset.status
    this.setData({ currentStatus: status, skip: 0, noMore: false })
    this.loadActivities(true)
  },

  loadActivities(refresh) {
    if (this.data.loading || this.data.loadingMore) return

    const skip = refresh ? 0 : this.data.skip
    this.setData({ [refresh ? 'loading' : 'loadingMore']: true })

    wx.cloud.callFunction({
      name: 'adminFunctions',
      data: {
        action: 'getActivities',
        params: {
          skip,
          limit: this.data.pageSize,
          status: this.data.currentStatus
        }
      },
      success: (res) => {
        if (res.result.code === 0) {
          const activities = res.result.data || []
          this.setData({
            activityList: refresh ? activities : this.data.activityList.concat(activities),
            skip: skip + activities.length,
            noMore: activities.length < this.data.pageSize,
            loading: false,
            loadingMore: false
          })
        } else {
          this.setData({ loading: false, loadingMore: false })
          wx.showToast({ title: '加载失败', icon: 'none' })
        }
      },
      fail: () => {
        this.setData({ loading: false, loadingMore: false })
        wx.showToast({ title: '网络异常', icon: 'none' })
      }
    })
  },

  onReachBottom() {
    if (!this.data.noMore) {
      this.loadActivities(false)
    }
  },

  onCardTap(e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({ url: '/pages/activity/detail/index?id=' + id })
  },

  onCancelTap(e) {
    const id = e.currentTarget.dataset.id
    wx.showModal({
      title: '确认取消',
      content: '确定要取消这个活动吗？',
      success: (res) => {
        if (res.confirm) {
          wx.cloud.callFunction({
            name: 'adminFunctions',
            data: { action: 'cancelActivity', activityId: id },
            success: (res) => {
              if (res.result.code === 0) {
                wx.showToast({ title: '已取消', icon: 'success' })
                this.loadActivities(true)
              } else {
                wx.showToast({ title: res.result.msg || '操作失败', icon: 'none' })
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
      content: '确定要删除这个活动吗？删除后不可恢复。',
      success: (res) => {
        if (res.confirm) {
          wx.cloud.callFunction({
            name: 'adminFunctions',
            data: { action: 'deleteActivity', activityId: id },
            success: (res) => {
              if (res.result.code === 0) {
                wx.showToast({ title: '已删除', icon: 'success' })
                this.loadActivities(true)
              } else {
                wx.showToast({ title: res.result.msg || '操作失败', icon: 'none' })
              }
            }
          })
        }
      }
    })
  },

  onPullDownRefresh() {
    this.loadActivities(true)
    wx.stopPullDownRefresh()
  }
})
