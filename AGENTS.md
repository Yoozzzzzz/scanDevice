# AGENTS.md

本文件面向在本仓库中工作的智能编码代理。项目是一个 uni-app 应用，核心场景是 Android 端扫码、UHF/RFID 原生插件接入、设备验收与维护。

## 1. 项目结构与模块组织

### 根目录
- `App.vue`：应用级生命周期、Android 原生插件初始化、UHF 上下电。
- `main.js`：uni-app 入口，兼容 Vue 2 / Vue 3 条件编译。
- `pages.json`：页面注册、tabBar 配置、全局导航样式。
- `manifest.json`：uni-app / app-plus 配置、Android 权限、原生插件声明。
- `uni.scss`：全局样式变量和通用样式补充。
- `index.html`：H5 入口模板。

### 源码目录
- `pages/`：页面源码。
  - 当前页面均为 `*.vue`，首页为 `pages/index/index.vue`。
  - 业务页包括：`accept`、`bind`、`device`、`maintenance`、`mine`、`set`、`help`、`login`。
- `api/`：接口层。
  - `api/index.js`：统一请求封装、token 注入、401 处理。
  - `api/urlList.js`：按业务导出接口函数。
- `utils/`：工具与平台适配。
  - `eventManager.js`：扫码 / UHF / Android 广播单例管理。
  - `navigation.js`：导航防重入包装。
  - `w_md5.js`：MD5 工具。
  - `gcanvas/`：历史 GCanvas 适配层，首页已不再依赖；除非明确在处理旧模块，否则不要继续扩散使用。

### 资源与原生插件
- `static/`：静态资源。
  - `static/sftlogo.png`
  - `static/audio/`
  - `static/tabbar/`
- `nativeplugins/HL-HHWUHFController/`：Android 原生插件。
  - `package.json`：插件元数据。
  - `android/mylibrary-release.aar`：AAR 包。

### 构建输出与非源码文件
- `unpackage/`：uni-app 构建产物。不要手改，除非明确在排查编译输出。
- `result.json`、`resutl-0.json`、`inventory_options_api.nvue`：历史文件 / 辅助文件，修改前先确认是否仍在使用。

### 测试文件现状
- 当前仓库没有标准测试目录，也没有 `tests/`、`__tests__/`、`vitest`、`jest`、`cypress` 等配置。
- 当前验证方式以手动运行、真机 / 基座联调、控制台日志检查为主。

### 规则文件现状
- 仓库中未发现以下额外规则文件：
  - `.cursorrules`
  - `.cursor/rules/`
  - `.github/copilot-instructions.md`
  - `CLAUDE.md`

## 2. 构建 / lint / 测试命令

### 依赖管理
- 仓库当前没有 `package.json`，不要假设存在 `npm install`、`pnpm install`、`npm test`、`npm run lint`。
- 这是一个以 HBuilderX 为主的 uni-app 工程，运行和打包通常通过 HBuilderX 完成。

### 本地运行
- 在 HBuilderX 中打开项目。
- 常用运行目标：
  - 运行到 Android App 基座
  - 运行到 H5
- 若任务依赖扫码、UHF、广播接收器、`plus.android` 或原生插件，只能在 `APP-PLUS` Android 环境验证，H5 不具备等价能力。

### 打包
- Android 打包配置位于 `manifest.json > app-plus > distribute > android`。
- 原生插件 `HL-HHWUHFController` 已在 `manifest.json` 中声明，修改插件调用时要同步关注 Android 真机行为。

### lint / format
- 当前仓库未配置 ESLint、Prettier 或 Stylelint。
- 不要凭空新增 lint 工具链，除非用户明确要求。
- 代码风格以“保持现有文件风格一致”为准。

### 测试
- 当前没有自动化测试命令。
- 因此也不存在“运行单个测试”的现成命令。
- 如果后续新增测试，优先在新增的测试框架下补充这一节，不要在本文件里伪造命令。

### 当前推荐验证方式
- 页面改动：至少检查对应页面能否正常进入、返回、切 tab。
- 接口改动：检查 `api/index.js` 的 token、401、错误提示是否符合原有行为。
- Android 原生能力改动：在 Android 基座或正式包里验证以下至少一项：
  - 扫码是否正常触发
  - UHF 上电 / 下电是否正常
  - 广播接收器是否只注册一次
  - 控制台是否出现 `plus.android`、重复导航或广播注册异常

## 3. 代码风格与协作规则

### 总体原则
- 优先延续现有实现，不做大规模重构。
- 变更要小而准，优先修具体问题，再考虑抽象。
- 当前 worktree 可能是脏的；不要回退他人修改。

### imports
- 使用相对路径 imports，例如 `../../api/urlList.js`、`../../utils/eventManager.js`。
- 同类 import 按来源分组：
  - `vue`
  - `@dcloudio/uni-app`
  - 本地模块
- 保持现有文件风格：很多文件使用多行 import 块，不要强行改成另一种格式。

### 模块与导出
- `api/urlList.js` 使用具名导出。
- 工具模块按现状处理：
  - 单例或主要工具可用默认导出，如 `eventManager.js`
  - 小型辅助函数可用具名导出，如 `navigation.js`

### 类型与数据约定
- 当前项目是纯 JavaScript，没有 TypeScript。
- 不要引入 TS、JSDoc 类型系统或复杂 schema，除非用户明确要求。
- 响应式数据以 `ref` / `reactive` 为主；对象结构通常直接内联定义。

### 命名
- 现有代码混用驼峰、全大写局部变量和业务缩写，新增代码优先采用 lowerCamelCase。
- API 方法命名保持业务含义，例如：`getDeviceList`、`getDeviceByRfid`、`batchUpdateDeviceStatus`。
- 页面内状态变量应直观表达用途，例如 `isLoggedIn`、`serialNumberSearch`、`currentMode`。
- 除非在兼容旧代码，避免再新增 `DEVICECODE` 这种全大写局部变量。

### 格式化
- 保持现有文件缩进和换行风格；仓库中普遍使用 tab 缩进。
- 不要为了“格式统一”做无关改动。
- 样式区通常写在单文件组件内；遵循页面已有写法，`<style scoped>` 与普通 `<style>` 不要随意切换。

### 条件编译与平台边界
- 涉及原生能力时，优先使用 `#ifdef APP-PLUS` / `#ifndef APP-PLUS` 做边界保护。
- 所有 `plus`、`plus.android`、`runtimeMainActivity()`、`requireNativePlugin()` 调用都必须先确认运行环境可用。
- H5 输入框兼容性：不要给 `input` / `textarea` 设置 `box-sizing: border-box`，尤其是全局样式中。

### 错误处理
- 接口、导航、原生插件调用都要有失败分支。
- 当前项目常用模式：
  - `try/catch`
  - `uni.showToast({ icon: 'none' | 'error' })`
  - `console.error(...)`
- 对 Android 广播注册、反注册、UHF 初始化这类动作，要做幂等保护，避免重复注册和未初始化调用。
- 对跳转要做防重入，优先复用 `utils/navigation.js`，不要在页面里重复发明一套节流。

### 页面与导航
- tabBar 页面只能用 `switchTab` 打开：
  - `/pages/index/index`
  - `/pages/device/device`
  - `/pages/accept/accept`
  - `/pages/mine/mine`
- 非 tabBar 页面使用 `navigateTo`。
- 新增跳转逻辑时，优先使用 `safeSwitchTab` / `safeNavigateTo`。

### API 层约束
- 所有业务接口优先收敛到 `api/urlList.js`，不要在页面里散落重复请求封装。
- 除非是第三方临时地址或特殊场景，页面不要直接写裸 `uni.request`。
- `api/index.js` 已承担 token 注入和 401 处理；修改时注意不要破坏统一行为。

### 原生插件协作规则
- `HL-HHWUHFController` 仅支持 Android。
- 与插件相关的代码主要集中在 `App.vue`、`utils/eventManager.js` 和若干设备页面。
- 修改插件调用前，先确认：
  - 是否会影响 `onLaunch` / `onShow` / `onHide` 生命周期
  - 是否需要避免重复注册广播
  - 是否需要在非 Android 环境提前返回

### 资源与生成物
- 不要编辑 `unpackage/` 下的产物文件。
- 静态资源放在 `static/`，新增资源保持按用途分目录。

### 提交前自检
- 检查是否误改生成物或无关文件。
- 检查页面跳转是否符合 tabBar 规则。
- 检查原生调用是否加了平台保护。
- 说明未验证项，尤其是无法在当前环境完成的 Android 真机验证。
