# HHWUHFController
超高频插件的uni-app示例


# 运行使用

使用uni-app开发
自定义本地基座运行

# 白屏问题解决记录
  - TabBar 图标字段之前被错误写进了 pages 页面配置
  - 正确位置应为 tabBar.list
  - 日志中的连续 Waiting to navigate 是页面切换反复触发后的表现
  - 原生插件日志正常，UHF 初始化不是问题