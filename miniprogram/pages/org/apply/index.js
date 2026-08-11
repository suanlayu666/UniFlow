// pages/org/apply/index.js
Page({
  data: {
    orgName: '',
    orgType: '',
    orgTypes: ['社团', '学生会', '班级', '其他'],
    typeIndex: 0,
    orgDesc: '',
    certificate: '',
    submitting: false
  },

  onNameInput(e) { this.setData({ orgName: e.detail.value }) },
  onDescInput(e) { this.setData({ orgDesc: e.detail.value }) },
  onTypeChange(e) {
    this.setData({
      typeIndex: e.detail.value,
      orgType: this.data.orgTypes[e.detail.value]
    })
  },

  // 上传证明材料
  onChooseCert() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      success: (res) => {
        const tempPath = res.tempFiles[0].tempFilePath
        wx.showLoading({ title: '上传中...' })
        wx.cloud.uploadFile({
          cloudPath: 'certificates/' + Date.now() + '.jpg',
          filePath: tempPath,
          success: (uploadRes) => {
            wx.hideLoading()
            this.setData({ certificate: uploadRes.fileID })
            wx.showToast({ title: '上传成功', icon: 'success' })
          },
          fail: () => {
            wx.hideLoading()
            wx.showToast({ title: '上传失败', icon: 'none' })
          }
        })
      }
    })
  },

  onSubmit() {
    const { orgName, orgTypes, typeIndex, orgDesc, certificate } = this.data

    if (!orgName.trim()) { wx.showToast({ title: '请输入组织名称', icon: 'none' }); return }
    if (!orgDesc.trim()) { wx.showToast({ title: '请输入组织简介', icon: 'none' }); return }

    this.setData({ submitting: true })

    wx.cloud.callFunction({
      name: 'adminFunctions',
      data: {
        action: 'applyOrg',
        data: {
          orgName: orgName.trim(),
          orgType: orgTypes[typeIndex],
          orgDesc: orgDesc.trim(),
          certificate
        }
      },
      success: (res) => {
        this.setData({ submitting: false })
        if (res.result.code === 0) {
          wx.showToast({ title: '申请已提交', icon: 'success' })
          setTimeout(() => {
            wx.navigateBack()
          }, 1500)
        } else {
          wx.showToast({ title: res.result.msg || '提交失败', icon: 'none' })
        }
      },
      fail: () => {
        this.setData({ submitting: false })
        wx.showToast({ title: '网络异常', icon: 'none' })
      }
    })
  }
})
