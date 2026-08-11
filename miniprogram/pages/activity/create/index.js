// pages/activity/create/index.js
const allTags = ['讲座', '科技', '学术', '文艺', '体育', '公益', '竞赛', '社团', '创新学分', '必修']
const colleges = ['全校', '计算机科学学院', '法学院', '经济学院', '外国语学院', '文学与新闻传播学院', '数学与统计学学院', '电子信息工程学院', '化学与材料科学学院']

const fieldTypes = [
  { label: '文本', value: 'text', typeIndex: 0 },
  { label: '数字', value: 'number', typeIndex: 1 },
  { label: '多行文本', value: 'textarea', typeIndex: 2 },
  { label: '单选', value: 'radio', typeIndex: 3 },
  { label: '多选', value: 'checkbox', typeIndex: 4 }
]

Page({
  data: {
    allTags,
    colleges,
    fieldTypes,
    title: '',
    coverImage: '',
    selectedTags: [],
    selectedTagsMap: {},
    collegeIndex: 0,
    startDate: '',
    endDate: '',
    startTime: '14:00',
    endTime: '17:00',
    location: '',
    deadlineDate: '',
    deadlineTime: '18:00',
    maxParticipants: '0',
    description: '',
    submitting: false,
    // 报名配置
    registrationType: 'single',
    teamConfig: {
      allowTeamName: true,
      minMembers: 2,
      maxMembers: 5
    },
    customFields: [],
    // 签到配置
    checkInEnabled: false
  },

  onLoad() {
    // 设置默认日期
    const today = new Date()
    const tomorrow = new Date(today.getTime() + 86400000)
    const nextWeek = new Date(today.getTime() + 7 * 86400000)
    this.setData({
      startDate: this.formatDate(tomorrow),
      endDate: this.formatDate(tomorrow),
      deadlineDate: this.formatDate(today)
    })
  },

  formatDate(d) {
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    return `${y}-${m}-${day}`
  },

  onTitleInput(e) { this.setData({ title: e.detail.value }) },
  onLocationInput(e) { this.setData({ location: e.detail.value }) },
  onMaxInput(e) { this.setData({ maxParticipants: e.detail.value }) },
  onDescInput(e) { this.setData({ description: e.detail.value }) },

  onTagTap(e) {
    const tag = e.currentTarget.dataset.tag
    let selectedTags = this.data.selectedTags.slice()
    const idx = selectedTags.indexOf(tag)
    if (idx > -1) {
      selectedTags.splice(idx, 1)
    } else {
      selectedTags.push(tag)
    }
    const selectedTagsMap = {}
    selectedTags.forEach(t => { selectedTagsMap[t] = true })
    this.setData({ selectedTags, selectedTagsMap })
  },

  onCollegeChange(e) {
    this.setData({ collegeIndex: e.detail.value })
  },
  onStartDateChange(e) { this.setData({ startDate: e.detail.value }) },
  onEndDateChange(e) { this.setData({ endDate: e.detail.value }) },
  onStartTimeChange(e) { this.setData({ startTime: e.detail.value }) },
  onEndTimeChange(e) { this.setData({ endTime: e.detail.value }) },
  onDeadlineDateChange(e) { this.setData({ deadlineDate: e.detail.value }) },
  onDeadlineTimeChange(e) { this.setData({ deadlineTime: e.detail.value }) },

  // 上传封面图
  onChooseCover() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      success: (res) => {
        const tempPath = res.tempFiles[0].tempFilePath
        wx.showLoading({ title: '上传中...' })
        wx.cloud.uploadFile({
          cloudPath: 'covers/' + Date.now() + '.jpg',
          filePath: tempPath,
          success: (uploadRes) => {
            wx.hideLoading()
            this.setData({ coverImage: uploadRes.fileID })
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
    const { title, selectedTags, startDate, endDate, startTime, endTime, location, deadlineDate, deadlineTime, maxParticipants, description, coverImage, registrationType, teamConfig, customFields } = this.data

    // 校验
    if (!title.trim()) { wx.showToast({ title: '请输入活动名称', icon: 'none' }); return }
    if (selectedTags.length === 0) { wx.showToast({ title: '请选择标签', icon: 'none' }); return }
    if (!startDate || !endDate) { wx.showToast({ title: '请选择活动时间', icon: 'none' }); return }
    if (!location.trim()) { wx.showToast({ title: '请输入活动地点', icon: 'none' }); return }
    if (!deadlineDate) { wx.showToast({ title: '请选择报名截止时间', icon: 'none' }); return }
    if (!description.trim()) { wx.showToast({ title: '请输入活动详情', icon: 'none' }); return }

    // 验证队伍人数配置
    if (registrationType === 'team') {
      const min = parseInt(teamConfig.minMembers)
      const max = parseInt(teamConfig.maxMembers)
      if (!min || min < 2) { wx.showToast({ title: '最少人数不能小于2', icon: 'none' }); return }
      if (!max || max < min) { wx.showToast({ title: '最多人数不能小于最少人数', icon: 'none' }); return }
    }

    // 验证自定义字段
    for (let i = 0; i < customFields.length; i++) {
      const field = customFields[i]
      if (!field.label.trim()) {
        wx.showToast({ title: `请填写字段${i + 1}的名称`, icon: 'none' })
        return
      }
      if ((field.type === 'radio' || field.type === 'checkbox') && !field.optionsStr) {
        wx.showToast({ title: `请填写字段${i + 1}的选项`, icon: 'none' })
        return
      }
    }

    const college = this.data.colleges[this.data.collegeIndex]

    // 处理自定义字段
    const processedFields = customFields.map(field => {
      const result = {
        label: field.label.trim(),
        key: 'field_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5),
        type: field.type,
        required: field.required
      }
      if (field.type === 'radio' || field.type === 'checkbox') {
        result.options = field.optionsStr.split(',').map(s => s.trim()).filter(s => s)
      }
      return result
    })

    this.setData({ submitting: true })

    wx.cloud.callFunction({
      name: 'activityFunctions',
      data: {
        action: 'create',
        data: {
          title: title.trim(),
          coverImage,
          tags: selectedTags,
          college,
          startTime: startDate + ' ' + startTime,
          endTime: endDate + ' ' + endTime,
          location: location.trim(),
          deadline: deadlineDate + ' ' + deadlineTime,
          maxParticipants: parseInt(maxParticipants) || 0,
          description: description.trim(),
          registrationType,
          teamConfig: registrationType === 'team' ? teamConfig : null,
          customFields: processedFields,
          checkInEnabled: this.data.checkInEnabled
        }
      },
      success: (res) => {
        this.setData({ submitting: false })
        if (res.result.code === 0) {
          wx.showToast({ title: '发布成功', icon: 'success' })
          setTimeout(() => {
            wx.navigateBack()
          }, 1500)
        } else {
          wx.showToast({ title: res.result.msg || '发布失败', icon: 'none' })
        }
      },
      fail: () => {
        this.setData({ submitting: false })
        wx.showToast({ title: '网络异常', icon: 'none' })
      }
    })
  },

  // 报名方式切换
  onTypeChange(e) {
    this.setData({ registrationType: e.currentTarget.dataset.type })
  },

  // 队伍配置
  onMinMembersInput(e) {
    const val = e.detail.value
    this.setData({ 'teamConfig.minMembers': val === '' ? '' : parseInt(val) || '' })
  },

  onMaxMembersInput(e) {
    const val = e.detail.value
    this.setData({ 'teamConfig.maxMembers': val === '' ? '' : parseInt(val) || '' })
  },

  onToggleTeamName() {
    this.setData({ 'teamConfig.allowTeamName': !this.data.teamConfig.allowTeamName })
  },

  // 自定义字段
  onAddField() {
    const customFields = this.data.customFields.slice()
    customFields.push({
      label: '',
      type: 'text',
      typeIndex: 0,
      required: false,
      optionsStr: ''
    })
    this.setData({ customFields })
  },

  onDeleteField(e) {
    const index = e.currentTarget.dataset.index
    const customFields = this.data.customFields.slice()
    customFields.splice(index, 1)
    this.setData({ customFields })
  },

  onFieldInput(e) {
    const index = e.currentTarget.dataset.index
    const field = e.currentTarget.dataset.field
    const value = e.detail.value
    this.setData({ [`customFields[${index}].${field}`]: value })
  },

  onFieldTypeChange(e) {
    const index = e.currentTarget.dataset.index
    const typeIndex = parseInt(e.detail.value)
    this.setData({
      [`customFields[${index}].typeIndex`]: typeIndex,
      [`customFields[${index}].type`]: fieldTypes[typeIndex].value
    })
  },

  onFieldOptionsInput(e) {
    const index = e.currentTarget.dataset.index
    this.setData({ [`customFields[${index}].optionsStr`]: e.detail.value })
  },

  onToggleFieldRequired(e) {
    const index = e.currentTarget.dataset.index
    this.setData({ [`customFields[${index}].required`]: !this.data.customFields[index].required })
  },

  // 签到开关
  onToggleCheckIn() {
    this.setData({ checkInEnabled: !this.data.checkInEnabled })
  }
})
