// pages/category/index.js
const allTags = ['全部', '科技', '学术', '文艺', '体育', '讲座', '竞赛', '公益', '社团', '创新学分', '必修']
const colleges = ['全部学院', '计算机科学学院', '法学院', '经济学院', '外国语学院', '文学与新闻传播学院', '数学与统计学学院', '电子信息工程学院', '化学与材料科学学院']

Page({
  data: {
    allTags: allTags,
    colleges: colleges,
    selectedTags: ['全部'],
    selectedTagsMap: { '全部': true },
    collegeIndex: 0,
    filteredActivities: [],
    loading: false
  },

  onLoad() {
    this.loadActivities()
  },

  onShow() {
    if (this.data.filteredActivities.length === 0) {
      this.loadActivities()
    }
  },

  onTagTap(e) {
    const tag = e.currentTarget.dataset.tag
    let selectedTags = this.data.selectedTags.slice()

    if (tag === '全部') {
      selectedTags = ['全部']
    } else {
      selectedTags = selectedTags.filter(t => t !== '全部')
      const idx = selectedTags.indexOf(tag)
      if (idx > -1) {
        selectedTags.splice(idx, 1)
      } else {
        selectedTags.push(tag)
      }
      if (selectedTags.length === 0) {
        selectedTags = ['全部']
      }
    }

    const selectedTagsMap = {}
    selectedTags.forEach(t => { selectedTagsMap[t] = true })
    this.setData({ selectedTags, selectedTagsMap })
    this.loadActivities()
  },

  onCollegeChange(e) {
    this.setData({ collegeIndex: parseInt(e.detail.value) })
    this.loadActivities()
  },

  loadActivities() {
    this.setData({ loading: true })

    const { selectedTagsMap, collegeIndex } = this.data
    const college = colleges[collegeIndex]
    const isAllTags = !!selectedTagsMap['全部']

    const params = {}
    if (!isAllTags) {
      params.tags = this.data.selectedTags
    }
    if (college !== '全部学院') {
      params.college = college
    }

    wx.cloud.callFunction({
      name: 'activityFunctions',
      data: { action: 'getList', params },
      success: (res) => {
        if (res.result.code === 0) {
          this.setData({
            filteredActivities: res.result.data || [],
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

  onCardTap(e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({
      url: '/pages/activity/detail/index?id=' + id
    })
  },

  onPullDownRefresh() {
    this.loadActivities()
    wx.stopPullDownRefresh()
  }
})
