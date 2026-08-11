// pages/my-events/index.js
Page({
  data: {
    activeTab: 'registered',
    registeredList: [],
    favoritedList: [],
    loading: true
  },

  onShow() {
    this.loadData()
  },

  loadData() {
    this.setData({ loading: true })
    this.loadRegistered()
    this.loadFavorited()
  },

  // 加载已报名列表
  loadRegistered() {
    wx.cloud.callFunction({
      name: 'registrationFunctions',
      data: { action: 'myRegistrations' },
      success: (res) => {
        if (res.result.code === 0) {
          const list = (res.result.data || []).map(item => ({
            _id: item._id,
            activityId: item.activityId,
            title: item.activity ? item.activity.title : '活动已删除',
            startTime: item.activity ? item.activity.startTime : '',
            location: item.activity ? item.activity.location : '',
            orgName: item.activity ? item.activity.orgName : '',
            regStatus: item.status,
            type: item.type || 'single',
            teamName: item.teamName || '',
            members: item.members || []
          }))
          this.setData({ registeredList: list, loading: false })
        } else {
          this.setData({ loading: false })
        }
      },
      fail: () => {
        this.setData({ loading: false })
      }
    })
  },

  // 加载已收藏列表
  loadFavorited() {
    wx.cloud.callFunction({
      name: 'userFunctions',
      data: { action: 'getProfile' },
      success: (res) => {
        if (res.result.code === 0) {
          const favorites = res.result.data.favorites || []
          if (favorites.length === 0) {
            this.setData({ favoritedList: [] })
            return
          }
          // 批量获取收藏的活动详情
          const promises = favorites.map(id => {
            return wx.cloud.callFunction({
              name: 'activityFunctions',
              data: { action: 'getDetail', id }
            })
          })
          Promise.all(promises).then(results => {
            const validIds = []
            const list = results
              .map((r, i) => {
                if (r.result.code === 0 && r.result.data) {
                  validIds.push(favorites[i])
                  return r.result.data
                }
                return null
              })
              .filter(Boolean)
              .map(a => ({
                _id: a._id,
                title: a.title,
                tags: a.tags,
                startTime: a.startTime,
                location: a.location
              }))
            this.setData({ favoritedList: list })

            // 清理无效的收藏ID
            if (validIds.length !== favorites.length) {
              wx.cloud.callFunction({
                name: 'userFunctions',
                data: { action: 'updateFavorites', favorites: validIds }
              })
            }
          }).catch(() => {
            wx.showToast({ title: '加载收藏失败', icon: 'none' })
          })
        }
      },
      fail: () => {
        this.setData({ loading: false })
        wx.showToast({ title: '网络异常', icon: 'none' })
      }
    })
  },

  onTabChange(e) {
    this.setData({ activeTab: e.currentTarget.dataset.tab })
  },

  onCardTap(e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({
      url: '/pages/activity/detail/index?id=' + id
    })
  }
})
