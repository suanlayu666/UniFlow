// pages/index/index.js
Page({
  data: {
    activities: [],
    loading: false,
    noMore: false,
    skip: 0,
    pageSize: 10,
    searchKey: ''
  },

  onLoad() {
    this.loadActivities(true)
  },

  onShow() {
    // 每次显示页面时刷新（可能有新发布的活动）
    if (this.data.activities.length > 0) {
      this.loadActivities(true)
    }
  },

  // 搜索输入
  onSearchInput(e) {
    this.setData({ searchKey: e.detail.value })
  },

  // 搜索确认
  onSearchConfirm() {
    this.setData({ skip: 0, noMore: false })
    this.loadActivities(true)
  },

  // 清除搜索
  onSearchClear() {
    this.setData({ searchKey: '', skip: 0, noMore: false })
    this.loadActivities(true)
  },

  // 加载活动列表
  loadActivities(refresh) {
    if (this.data.loading) return
    const skip = refresh ? 0 : this.data.skip

    this.setData({ loading: true })

    const params = { skip, limit: this.data.pageSize }
    if (this.data.searchKey) {
      params.keyword = this.data.searchKey
    }

    wx.cloud.callFunction({
      name: 'activityFunctions',
      data: {
        action: 'getList',
        params
      },
      success: (res) => {
        if (res.result.code === 0) {
          const newActivities = res.result.data || []
          this.setData({
            activities: refresh ? newActivities : this.data.activities.concat(newActivities),
            skip: skip + newActivities.length,
            noMore: newActivities.length < this.data.pageSize,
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
    this.setData({ skip: 0, noMore: false })
    this.loadActivities(true)
    wx.stopPullDownRefresh()
  },

  onReachBottom() {
    if (!this.data.noMore) {
      this.loadActivities(false)
    }
  },

  onCardTap(e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({
      url: '/pages/activity/detail/index?id=' + id
    })
  }
})
