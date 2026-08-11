// pages/profile/edit/index.js
const colleges = ['计算机科学学院', '数学与统计学学院', '电子信息工程学院', '法学院', '经济学院', '管理学院', '文学与新闻传播学院', '外国语学院', '美术学院', '音乐舞蹈学院', '民族学与社会学学院', '马克思主义学院', '化学与材料科学学院', '生物医学工程学院', '药学院', '体育学院']

Page({
  data: {
    colleges,
    collegeIndex: 0,
    identity: 'student',
    studentName: '',
    studentId: '',
    college: '',
    phone: '',
    nickName: '',
    submitting: false
  },

  onLoad() {
    this.loadProfile()
  },

  loadProfile() {
    wx.cloud.callFunction({
      name: 'userFunctions',
      data: { action: 'getProfile' },
      success: (res) => {
        if (res.result.code === 0) {
          const user = res.result.data
          const collegeIndex = colleges.indexOf(user.college)
          this.setData({
            identity: user.identity || 'student',
            studentName: user.studentName || '',
            studentId: user.studentId || '',
            college: user.college || '',
            phone: user.phone || '',
            nickName: user.nickName || '',
            collegeIndex: collegeIndex > -1 ? collegeIndex : 0
          })
        }
      }
    })
  },

  onIdentityChange(e) {
    this.setData({ identity: e.currentTarget.dataset.identity })
  },

  onNameInput(e) { this.setData({ studentName: e.detail.value }) },
  onIdInput(e) { this.setData({ studentId: e.detail.value }) },
  onPhoneInput(e) { this.setData({ phone: e.detail.value }) },
  onNickInput(e) { this.setData({ nickName: e.detail.value }) },

  onCollegeChange(e) {
    this.setData({
      collegeIndex: e.detail.value,
      college: colleges[e.detail.value]
    })
  },

  onSubmit() {
    const { identity, studentName, studentId, college, phone, nickName } = this.data

    if (!studentName.trim()) { wx.showToast({ title: '请输入姓名', icon: 'none' }); return }
    if (!studentId.trim()) { wx.showToast({ title: identity === 'teacher' ? '请输入工号' : '请输入学号', icon: 'none' }); return }
    if (!college) { wx.showToast({ title: '请选择学院', icon: 'none' }); return }
    if (!phone.trim()) { wx.showToast({ title: '请输入手机号', icon: 'none' }); return }

    this.setData({ submitting: true })

    wx.cloud.callFunction({
      name: 'userFunctions',
      data: {
        action: 'updateProfile',
        data: {
          identity,
          studentName: studentName.trim(),
          studentId: studentId.trim(),
          college,
          phone: phone.trim(),
          nickName: nickName.trim() || studentName.trim()
        }
      },
      success: (res) => {
        this.setData({ submitting: false })
        if (res.result.code === 0) {
          wx.showToast({ title: '保存成功', icon: 'success' })
          setTimeout(() => {
            wx.navigateBack()
          }, 1500)
        } else {
          wx.showToast({ title: res.result.msg || '保存失败', icon: 'none' })
        }
      },
      fail: () => {
        this.setData({ submitting: false })
        wx.showToast({ title: '网络异常', icon: 'none' })
      }
    })
  }
})
