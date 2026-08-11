App({
  globalData: {
    userInfo: null,
    env: 'cloud1-d2gvbbqwdf7928e6d'
  },

  onLaunch() {
    if (!wx.cloud) {
      console.error('请使用 2.2.3 或以上的基础库以使用云能力')
      return
    }
    wx.cloud.init({
      env: this.globalData.env,
      traceUser: true
    })

    // 自动登录
    this.login()
  },

  login() {
    wx.cloud.callFunction({
      name: 'userFunctions',
      data: { action: 'login' },
      success: (res) => {
        if (res.result.code === 0) {
          this.globalData.userInfo = res.result.data
          console.log('登录成功', res.result.data)
        }
      },
      fail: (err) => {
        console.error('登录失败', err)
      }
    })
  }
})
