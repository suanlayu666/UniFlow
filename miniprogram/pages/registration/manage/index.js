// pages/registration/manage/index.js
Page({
  data: {
    activityId: '',
    activityTitle: '',
    customFields: [],
    activeTab: 'pending',
    pendingList: [],
    approvedList: [],
    rejectedList: [],
    loading: true
  },

  onLoad(options) {
    this.setData({ activityId: options.id || '' })
    this.loadActivityInfo(options.id)
    this.loadRegistrations()
  },

  onShow() {
    if (this.data.activityId) {
      this.loadRegistrations()
    }
  },

  loadActivityInfo(id) {
    wx.cloud.callFunction({
      name: 'activityFunctions',
      data: { action: 'getDetail', id },
      success: (res) => {
        if (res.result.code === 0) {
          const activity = res.result.data
          this.setData({
            activityTitle: activity.title,
            customFields: activity.customFields || []
          })
        }
      }
    })
  },

  // 处理自定义数据显示
  processCustomData(reg) {
    const customFields = this.data.customFields

    if (reg.type === 'single' || !reg.type) {
      // 单人模式
      const customDataList = customFields.map(field => ({
        key: field.key,
        label: field.label,
        value: reg.customData ? (reg.customData[field.key] || '-') : '-'
      }))
      return { ...reg, customDataList }
    } else {
      // 多人模式
      const members = (reg.members || []).map(member => {
        const customDataList = customFields.map(field => ({
          key: field.key,
          label: field.label,
          value: member.customData ? (member.customData[field.key] || '-') : '-'
        }))
        return { ...member, customDataList }
      })
      return { ...reg, members }
    }
  },

  loadRegistrations() {
    this.setData({ loading: true })
    wx.cloud.callFunction({
      name: 'registrationFunctions',
      data: {
        action: 'getByActivity',
        activityId: this.data.activityId
      },
      success: (res) => {
        if (res.result.code === 0) {
          const regs = (res.result.data || []).map(reg => this.processCustomData(reg))

          this.setData({
            pendingList: regs.filter(r => r.status === 'pending'),
            approvedList: regs.filter(r => r.status === 'approved'),
            rejectedList: regs.filter(r => r.status === 'rejected'),
            loading: false
          })
        } else {
          this.setData({ loading: false })
          wx.showToast({ title: '加载失败', icon: 'none' })
        }
      },
      fail: () => {
        this.setData({ loading: false })
      }
    })
  },

  onTabChange(e) {
    this.setData({ activeTab: e.currentTarget.dataset.tab })
  },

  onApprove(e) {
    const id = e.currentTarget.dataset.id
    wx.showModal({
      title: '确认通过',
      content: '确定通过该报名吗？',
      success: (res) => {
        if (res.confirm) {
          this.reviewRegistration(id, 'approved')
        }
      }
    })
  },

  onReject(e) {
    const id = e.currentTarget.dataset.id
    wx.showModal({
      title: '确认拒绝',
      content: '确定要拒绝该报名吗？',
      success: (res) => {
        if (res.confirm) {
          this.reviewRegistration(id, 'rejected')
        }
      }
    })
  },

  reviewRegistration(regId, status) {
    wx.showLoading({ title: '处理中...' })
    wx.cloud.callFunction({
      name: 'registrationFunctions',
      data: {
        action: 'review',
        registrationId: regId,
        status
      },
      success: (res) => {
        wx.hideLoading()
        if (res.result.code === 0) {
          wx.showToast({ title: status === 'approved' ? '已通过' : '已拒绝', icon: status === 'approved' ? 'success' : 'none' })
          this.loadRegistrations()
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

  // 导出报名数据
  onExportTap() {
    wx.showModal({
      title: '导出报名数据',
      content: '将导出所有报名记录为Excel文件，是否继续？',
      success: (res) => {
        if (res.confirm) {
          this.doExport()
        }
      }
    })
  },

  doExport() {
    wx.showLoading({ title: '生成中...' })
    wx.cloud.callFunction({
      name: 'registrationFunctions',
      data: {
        action: 'exportData',
        activityId: this.data.activityId
      },
      success: (res) => {
        wx.hideLoading()
        if (res.result.code === 0) {
          wx.showToast({ title: '生成成功', icon: 'success' })
          // 下载并打开文件
          wx.downloadFile({
            url: res.result.url,
            success: (downloadRes) => {
              if (downloadRes.statusCode === 200) {
                wx.openDocument({
                  filePath: downloadRes.tempFilePath,
                  showMenu: true,
                  success: () => {
                    console.log('文件打开成功')
                  },
                  fail: (err) => {
                    console.error('打开文件失败', err)
                    wx.showToast({ title: '打开文件失败', icon: 'none' })
                  }
                })
              }
            },
            fail: (err) => {
              console.error('下载失败', err)
              wx.showToast({ title: '下载失败', icon: 'none' })
            }
          })
        } else {
          wx.showToast({ title: res.result.msg || '导出失败', icon: 'none' })
        }
      },
      fail: (err) => {
        wx.hideLoading()
        console.error('导出失败', err)
        wx.showToast({ title: '网络异常', icon: 'none' })
      }
    })
  }
})
