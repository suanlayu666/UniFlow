// pages/admin/users/index.js
Page({
  data: {
    userList: [],
    filteredUsers: [],
    searchKey: '',
    loading: false,
    loadingMore: false,
    noMore: false,
    skip: 0,
    pageSize: 20
  },

  onLoad() {
    this.loadUsers(true)
  },

  onShow() {
    this.loadUsers(true)
  },

  onSearchInput(e) {
    const searchKey = e.detail.value
    this.setData({ searchKey })
    this.filterUsers()
  },

  filterUsers() {
    const { userList, searchKey } = this.data
    if (!searchKey) {
      this.setData({ filteredUsers: userList })
      return
    }

    const key = searchKey.toLowerCase()
    const filtered = userList.filter(user => {
      const name = (user.studentName || '').toLowerCase()
      const nickName = (user.nickName || '').toLowerCase()
      const studentId = (user.studentId || '').toLowerCase()
      return name.includes(key) || nickName.includes(key) || studentId.includes(key)
    })
    this.setData({ filteredUsers: filtered })
  },

  loadUsers(refresh) {
    if (this.data.loading || this.data.loadingMore) return

    const skip = refresh ? 0 : this.data.skip
    this.setData({ [refresh ? 'loading' : 'loadingMore']: true })

    wx.cloud.callFunction({
      name: 'adminFunctions',
      data: {
        action: 'getUsers',
        params: { skip, limit: this.data.pageSize }
      },
      success: (res) => {
        if (res.result.code === 0) {
          const newUsers = res.result.data || []
          const userList = refresh ? newUsers : this.data.userList.concat(newUsers)
          this.setData({
            userList,
            filteredUsers: userList,
            skip: skip + newUsers.length,
            noMore: newUsers.length < this.data.pageSize,
            loading: false,
            loadingMore: false
          })
          if (this.data.searchKey) {
            this.filterUsers()
          }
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
      this.loadUsers(false)
    }
  },

  onPullDownRefresh() {
    this.loadUsers(true)
    wx.stopPullDownRefresh()
  }
})
