// pages/activity/detail/index.js
Page({
  data: {
    activity: null,
    isLiked: false,
    regStatus: 'none',  // none | pending | approved | rejected
    loading: true,
    // 签到相关
    isPublisher: false,
    checkInCode: '',
    checkInEnded: false,
    checkedInCount: 0,
    totalApproved: 0,
    hasCheckedIn: false,
    showCheckInModal: false,
    inputCode: ''
  },

  onLoad(options) {
    const id = options.id
    if (!id) {
      wx.showToast({ title: '参数错误', icon: 'none' })
      return
    }
    this.activityId = id
    this.loadDetail(id)
    this.checkLikeStatus(id)
    this.checkRegStatus(id)
  },

  onShow() {
    // 从报名页返回时刷新报名状态
    if (this.activityId) {
      this.checkRegStatus(this.activityId)
    }
  },

  // 加载活动详情
  loadDetail(id) {
    wx.cloud.callFunction({
      name: 'activityFunctions',
      data: { action: 'getDetail', id },
      success: (res) => {
        if (res.result.code === 0) {
          const activity = res.result.data
          // 生成自定义字段文本
          let customFieldsText = ''
          if (activity.customFields && activity.customFields.length > 0) {
            customFieldsText = activity.customFields.map(f => f.label).join('、')
          }

          // 检查当前用户是否为发布者
          const app = getApp()
          const userInfo = app.globalData.userInfo
          const isPublisher = userInfo && (activity.openid === userInfo.openid || userInfo.role === 'admin')

          this.setData({
            activity,
            customFieldsText,
            loading: false,
            isPublisher,
            checkInCode: activity.checkInCode || '',
            checkInEnded: !activity.checkInCode && activity.checkInEndTime ? true : false
          })

          // 如果是发布者且签到进行中或已结束，加载签到统计
          if (isPublisher && (activity.checkInCode || activity.checkInEndTime)) {
            this.loadCheckInStats()
          }

          // 浏览量 +1
          wx.cloud.callFunction({
            name: 'activityFunctions',
            data: { action: 'incrementView', id }
          })
        } else {
          this.setData({ loading: false })
          wx.showToast({ title: '活动不存在', icon: 'none' })
        }
      },
      fail: () => {
        this.setData({ loading: false })
        wx.showToast({ title: '加载失败', icon: 'none' })
      }
    })
  },

  // 检查收藏状态
  checkLikeStatus(activityId) {
    wx.cloud.callFunction({
      name: 'userFunctions',
      data: { action: 'getProfile' },
      success: (res) => {
        if (res.result.code === 0) {
          const user = res.result.data
          const favorites = user.favorites || []
          this.setData({ isLiked: favorites.indexOf(activityId) > -1 })
        }
      },
      fail: () => {}
    })
  },

  // 检查报名状态
  checkRegStatus(activityId) {
    wx.cloud.callFunction({
      name: 'registrationFunctions',
      data: { action: 'checkMyStatus', activityId },
      success: (res) => {
        if (res.result.code === 0) {
          this.setData({
            regStatus: res.result.data.status,
            hasCheckedIn: res.result.data.checkedIn || false
          })
        }
      },
      fail: () => {}
    })
  },

  // 收藏/取消收藏
  onLikeTap() {
    wx.cloud.callFunction({
      name: 'activityFunctions',
      data: { action: 'toggleLike', id: this.activityId },
      success: (res) => {
        if (res.result.code === 0) {
          const liked = res.result.liked
          this.setData({
            isLiked: liked,
            'activity.likeCount': liked
              ? this.data.activity.likeCount + 1
              : this.data.activity.likeCount - 1
          })
          wx.showToast({ title: liked ? '已收藏' : '已取消', icon: 'none' })
        }
      }
    })
  },

  // 点击报名
  onRegTap() {
    // 检查活动状态
    const activity = this.data.activity
    if (activity.status !== 'open') {
      wx.showToast({ title: '活动已关闭', icon: 'none' })
      return
    }
    if (new Date(activity.deadline) < new Date()) {
      wx.showToast({ title: '报名已截止', icon: 'none' })
      return
    }
    if (activity.maxParticipants > 0 && activity.currentCount >= activity.maxParticipants) {
      wx.showToast({ title: '报名人数已满', icon: 'none' })
      return
    }

    // 跳转报名表单
    wx.navigateTo({
      url: '/pages/activity/apply/index?id=' + this.activityId
    })
  },

  onShareTap() {
    wx.showToast({ title: '分享功能开发中', icon: 'none' })
  },

  // 加载签到统计
  loadCheckInStats() {
    wx.cloud.callFunction({
      name: 'registrationFunctions',
      data: {
        action: 'getCheckInStats',
        activityId: this.activityId
      },
      success: (res) => {
        if (res.result.code === 0) {
          this.setData({
            checkedInCount: res.result.data.checkedInCount,
            totalApproved: res.result.data.total
          })
        }
      }
    })
  },

  // 开始签到
  onStartCheckIn() {
    wx.showModal({
      title: '开始签到',
      content: '确定要开始签到吗？将生成6位签到口令。',
      success: (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '生成中...' })
          wx.cloud.callFunction({
            name: 'registrationFunctions',
            data: {
              action: 'startCheckIn',
              activityId: this.activityId
            },
            success: (res) => {
              wx.hideLoading()
              if (res.result.code === 0) {
                this.setData({
                  checkInCode: res.result.data.checkInCode,
                  checkInEnded: false,
                  checkedInCount: 0
                })
                wx.showToast({ title: '签到已开始', icon: 'success' })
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

  // 结束签到
  onEndCheckIn() {
    wx.showModal({
      title: '结束签到',
      content: '确定要结束签到吗？结束后参与者将无法继续签到。',
      success: (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '处理中...' })
          wx.cloud.callFunction({
            name: 'registrationFunctions',
            data: {
              action: 'endCheckIn',
              activityId: this.activityId
            },
            success: (res) => {
              wx.hideLoading()
              if (res.result.code === 0) {
                this.setData({
                  checkInCode: '',
                  checkInEnded: true
                })
                wx.showToast({ title: '签到已结束', icon: 'success' })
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

  // 重新生成口令
  onResetCheckIn() {
    wx.showModal({
      title: '重新生成',
      content: '确定要重新生成签到口令吗？之前的签到记录将被重置。',
      success: (res) => {
        if (res.confirm) {
          wx.showLoading({ title: '生成中...' })
          wx.cloud.callFunction({
            name: 'registrationFunctions',
            data: {
              action: 'resetCheckIn',
              activityId: this.activityId
            },
            success: (res) => {
              wx.hideLoading()
              if (res.result.code === 0) {
                this.setData({
                  checkInCode: res.result.data.checkInCode,
                  checkedInCount: 0
                })
                wx.showToast({ title: '已重新生成', icon: 'success' })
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

  // 查看签到明细
  onViewCheckInDetail() {
    wx.navigateTo({
      url: '/pages/checkin/stats/index?id=' + this.activityId
    })
  },

  // 参与者签到
  onCheckInTap() {
    this.setData({ showCheckInModal: true, inputCode: '' })
  },

  onCloseCheckInModal() {
    this.setData({ showCheckInModal: false })
  },

  onCodeInput(e) {
    this.setData({ inputCode: e.detail.value })
  },

  onConfirmCheckIn() {
    const { inputCode } = this.data
    if (!inputCode || inputCode.length !== 6) {
      wx.showToast({ title: '请输入6位口令', icon: 'none' })
      return
    }

    wx.showLoading({ title: '签到中...' })
    wx.cloud.callFunction({
      name: 'registrationFunctions',
      data: {
        action: 'checkIn',
        activityId: this.activityId,
        code: inputCode
      },
      success: (res) => {
        wx.hideLoading()
        if (res.result.code === 0) {
          this.setData({
            hasCheckedIn: true,
            showCheckInModal: false
          })
          wx.showToast({ title: '签到成功', icon: 'success' })
        } else {
          wx.showToast({ title: res.result.msg || '签到失败', icon: 'none' })
        }
      },
      fail: () => {
        wx.hideLoading()
        wx.showToast({ title: '网络异常', icon: 'none' })
      }
    })
  }
})
