// pages/checkin/stats/index.js
Page({
  data: {
    activityId: '',
    activityTitle: '',
    customFields: [],
    registrationType: 'single',
    activeTab: 'checked',
    total: 0,
    checkedInCount: 0,
    notCheckedInCount: 0,
    checkInRate: 0,
    checkedInList: [],
    notCheckedInList: [],
    loading: true
  },

  onLoad(options) {
    this.setData({ activityId: options.id || '' })
    this.loadActivityInfo(options.id)
    this.loadCheckInStats()
  },

  onShow() {
    if (this.data.activityId) {
      this.loadCheckInStats()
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
            customFields: activity.customFields || [],
            registrationType: activity.registrationType || 'single'
          })
        }
      }
    })
  },

  loadCheckInStats() {
    this.setData({ loading: true })
    wx.cloud.callFunction({
      name: 'registrationFunctions',
      data: {
        action: 'getCheckInStats',
        activityId: this.data.activityId
      },
      success: (res) => {
        if (res.result.code === 0) {
          const data = res.result.data
          const customFields = this.data.customFields
          const registrationType = this.data.registrationType

          // 处理已签到列表数据
          const checkedInList = data.checkedInList.map(item => {
            if (registrationType === 'single') {
              const customDataList = customFields.map(field => ({
                key: field.key,
                label: field.label,
                value: item.customData ? (item.customData[field.key] || '-') : '-'
              }))
              return {
                ...item,
                customDataList,
                checkInTimeStr: this.formatTime(item.checkInTime)
              }
            } else {
              return {
                ...item,
                checkInTimeStr: this.formatTime(item.checkInTime)
              }
            }
          })

          // 处理未签到列表数据
          const notCheckedInList = data.notCheckedInList.map(item => {
            if (registrationType === 'single') {
              const customDataList = customFields.map(field => ({
                key: field.key,
                label: field.label,
                value: item.customData ? (item.customData[field.key] || '-') : '-'
              }))
              return { ...item, customDataList }
            } else {
              return item
            }
          })

          const total = data.total
          const checkedInCount = data.checkedInCount
          const checkInRate = total > 0 ? Math.round((checkedInCount / total) * 100) : 0

          this.setData({
            total,
            checkedInCount,
            notCheckedInCount: data.notCheckedInCount,
            checkInRate,
            checkedInList,
            notCheckedInList,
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

  formatTime(time) {
    if (!time) return ''
    const date = time instanceof Date ? time : new Date(time)
    const m = String(date.getMonth() + 1).padStart(2, '0')
    const d = String(date.getDate()).padStart(2, '0')
    const h = String(date.getHours()).padStart(2, '0')
    const min = String(date.getMinutes()).padStart(2, '0')
    return `${m}-${d} ${h}:${min}`
  },

  onTabChange(e) {
    this.setData({ activeTab: e.currentTarget.dataset.tab })
  },

  onPullDownRefresh() {
    this.loadCheckInStats()
    wx.stopPullDownRefresh()
  },

  // 导出签到数据
  onExportTap() {
    wx.showModal({
      title: '导出签到数据',
      content: '将导出所有报名记录及签到状态为Excel文件，是否继续？',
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
