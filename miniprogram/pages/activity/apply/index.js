// pages/activity/apply/index.js
Page({
  data: {
    activityId: '',
    activityTitle: '',
    registrationType: 'single',
    teamConfig: null,
    customFields: [],
    loading: true,
    // 多人模式数据
    teamName: '',
    members: [],
    submitting: false
  },

  onLoad(options) {
    this.setData({ activityId: options.id || '' })
    this.loadActivityInfo(options.id)
  },

  // 加载活动信息
  loadActivityInfo(id) {
    wx.cloud.callFunction({
      name: 'activityFunctions',
      data: { action: 'getDetail', id },
      success: (res) => {
        if (res.result.code === 0) {
          const activity = res.result.data
          const registrationType = activity.registrationType || 'single'
          const teamConfig = activity.teamConfig || { allowTeamName: true, minMembers: 2, maxMembers: 5 }

          // 处理自定义字段，添加value属性
          const customFields = (activity.customFields || []).map(field => ({
            ...field,
            value: '',
            optionIndex: 0
          }))

          // 如果是多人模式，初始化队员数组
          let members = []
          if (registrationType === 'team') {
            const minMembers = teamConfig.minMembers || 2
            for (let i = 0; i < minMembers; i++) {
              members.push(this.createEmptyMember())
            }
          }

          this.setData({
            activityTitle: activity.title,
            registrationType,
            teamConfig,
            customFields,
            members,
            loading: false
          })
        } else {
          this.setData({ loading: false })
          wx.showToast({ title: '活动信息加载失败', icon: 'none' })
        }
      }
    })
  },

  // 创建空队员数据
  createEmptyMember() {
    return {
      customData: {}
    }
  },

  // 自定义字段输入（单人模式）
  onCustomInput(e) {
    const key = e.currentTarget.dataset.key
    const value = e.detail.value
    const customFields = this.data.customFields.map(field => {
      if (field.key === key) {
        return { ...field, value }
      }
      return field
    })
    this.setData({ customFields })
  },

  onCustomRadioChange(e) {
    const key = e.currentTarget.dataset.key
    const index = parseInt(e.detail.value)
    const customFields = this.data.customFields.map(field => {
      if (field.key === key) {
        return { ...field, value: field.options[index], optionIndex: index }
      }
      return field
    })
    this.setData({ customFields })
  },

  onCustomCheckboxTap(e) {
    const key = e.currentTarget.dataset.key
    const option = e.currentTarget.dataset.option
    const customFields = this.data.customFields.map(field => {
      if (field.key === key) {
        let value = field.value ? field.value.split(',') : []
        const idx = value.indexOf(option)
        if (idx > -1) {
          value.splice(idx, 1)
        } else {
          value.push(option)
        }
        return { ...field, value: value.join(',') }
      }
      return field
    })
    this.setData({ customFields })
  },

  // 多人模式输入
  onTeamNameInput(e) { this.setData({ teamName: e.detail.value }) },

  onIncreaseMembers() {
    const { members, teamConfig } = this.data
    if (members.length >= teamConfig.maxMembers) {
      wx.showToast({ title: `最多${teamConfig.maxMembers}人`, icon: 'none' })
      return
    }
    const newMembers = members.slice()
    newMembers.push(this.createEmptyMember())
    this.setData({ members: newMembers })
  },

  onDecreaseMembers() {
    const { members, teamConfig } = this.data
    if (members.length <= teamConfig.minMembers) {
      wx.showToast({ title: `最少${teamConfig.minMembers}人`, icon: 'none' })
      return
    }
    const newMembers = members.slice()
    newMembers.pop()
    this.setData({ members: newMembers })
  },

  onRemoveMember(e) {
    const index = e.currentTarget.dataset.index
    const { members, teamConfig } = this.data
    if (members.length <= teamConfig.minMembers) {
      wx.showToast({ title: `最少${teamConfig.minMembers}人`, icon: 'none' })
      return
    }
    const newMembers = members.slice()
    newMembers.splice(index, 1)
    this.setData({ members: newMembers })
  },

  onMemberCustomInput(e) {
    const memberIndex = e.currentTarget.dataset.memberIndex
    const key = e.currentTarget.dataset.key
    const value = e.detail.value
    this.setData({ [`members[${memberIndex}].customData.${key}`]: value })
  },

  onMemberCustomRadioChange(e) {
    const memberIndex = e.currentTarget.dataset.memberIndex
    const key = e.currentTarget.dataset.key
    const index = parseInt(e.detail.value)
    const field = this.data.customFields.find(f => f.key === key)
    if (field) {
      this.setData({ [`members[${memberIndex}].customData.${key}`]: field.options[index] })
    }
  },

  onMemberCustomCheckboxTap(e) {
    const memberIndex = e.currentTarget.dataset.memberIndex
    const key = e.currentTarget.dataset.key
    const option = e.currentTarget.dataset.option
    const member = this.data.members[memberIndex]
    let value = member.customData[key] ? member.customData[key].split(',') : []
    const idx = value.indexOf(option)
    if (idx > -1) {
      value.splice(idx, 1)
    } else {
      value.push(option)
    }
    this.setData({ [`members[${memberIndex}].customData.${key}`]: value.join(',') })
  },

  onSubmit() {
    // 先拉起订阅授权，再提交报名
    wx.requestSubscribeMessage({
      tmplIds: ['eELZWcf07PGpEkBi4-r_viDK_6c2Up7ibzoAhGQ1NjY'],
      success: () => {
        this.submitRegistration()
      },
      fail: () => {
        // 用户拒绝授权也允许报名
        this.submitRegistration()
      }
    })
  },

  // 提交报名
  submitRegistration() {
    const { activityId, registrationType } = this.data

    if (registrationType === 'single') {
      this.submitSingleRegistration()
    } else {
      this.submitTeamRegistration()
    }
  },

  // 单人报名提交
  submitSingleRegistration() {
    const { activityId, customFields } = this.data

    // 验证自定义字段必填项
    for (const field of customFields) {
      if (field.required && !field.value) {
        wx.showToast({ title: `请填写${field.label}`, icon: 'none' })
        return
      }
    }

    // 构建自定义数据
    const customData = {}
    customFields.forEach(field => {
      customData[field.key] = field.value
    })

    this.setData({ submitting: true })

    wx.cloud.callFunction({
      name: 'registrationFunctions',
      data: {
        action: 'apply',
        data: {
          type: 'single',
          activityId,
          customData
        }
      },
      success: (res) => {
        this.setData({ submitting: false })
        if (res.result.code === 0) {
          wx.showToast({ title: '报名成功', icon: 'success' })
          setTimeout(() => {
            wx.navigateBack()
          }, 1500)
        } else {
          wx.showToast({ title: res.result.msg || '报名失败', icon: 'none' })
        }
      },
      fail: () => {
        this.setData({ submitting: false })
        wx.showToast({ title: '网络异常', icon: 'none' })
      }
    })
  },

  // 多人报名提交
  submitTeamRegistration() {
    const { teamName, members, activityId, customFields } = this.data

    // 验证每个队员信息
    for (let i = 0; i < members.length; i++) {
      const member = members[i]

      // 验证队员自定义字段必填项
      for (const field of customFields) {
        if (field.required && !member.customData[field.key]) {
          wx.showToast({ title: `队员${i + 1}未填写${field.label}`, icon: 'none' })
          return
        }
      }
    }

    // 构建队员数据
    const processedMembers = members.map(member => ({
      customData: member.customData
    }))

    this.setData({ submitting: true })

    wx.cloud.callFunction({
      name: 'registrationFunctions',
      data: {
        action: 'apply',
        data: {
          type: 'team',
          activityId,
          teamName: teamName.trim(),
          members: processedMembers
        }
      },
      success: (res) => {
        this.setData({ submitting: false })
        if (res.result.code === 0) {
          wx.showToast({ title: '报名成功', icon: 'success' })
          setTimeout(() => {
            wx.navigateBack()
          }, 1500)
        } else {
          wx.showToast({ title: res.result.msg || '报名失败', icon: 'none' })
        }
      },
      fail: () => {
        this.setData({ submitting: false })
        wx.showToast({ title: '网络异常', icon: 'none' })
      }
    })
  }
})
