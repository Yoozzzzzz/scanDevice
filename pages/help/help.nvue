<template>
	<scroll-view class="container" scroll-y="true">
		<view class="hero">
			<text class="hero-title">自救器管理系统使用说明</text>
			<text class="hero-subtitle">帮助验收、绑定、维护自救器设备的一站式业务助手</text>
		</view>

		<view class="card" v-for="section in sections" :key="section.title">
			<text class="card-title">{{ section.title }}</text>

			<view v-if="section.intro" class="card-intro">
				<text class="paragraph">{{ section.intro }}</text>
			</view>

			<view v-if="section.items" class="card-list">
				<view class="list-item" v-for="(item, index) in section.items" :key="index">
					<view class="list-marker"></view>
					<text class="list-text">{{ item }}</text>
				</view>
			</view>

			<view v-if="section.steps" class="steps">
				<view class="step-item" v-for="(step, idx) in section.steps" :key="step.title">
					<view class="step-index">
						<text class="step-text">{{ idx + 1 }}</text>
					</view>
					<view class="step-content">
						<text class="step-title">{{ step.title }}</text>
						<text class="step-desc">{{ step.desc }}</text>
					</view>
				</view>
			</view>

			<view v-if="section.tips" class="tips">
				<text class="tips-title">操作提示</text>
				<text class="tips-text" v-for="(tip, idx) in section.tips" :key="idx">{{ tip }}</text>
			</view>
		</view>

		<view class="card">
			<text class="card-title">常见问题</text>
			<view class="faq-item" v-for="item in faqList" :key="item.question">
				<text class="faq-question">{{ item.question }}</text>
				<text class="faq-answer">{{ item.answer }}</text>
			</view>
		</view>

		<view class="card">
			<text class="card-title">注意事项与支持</text>
			<view class="card-list">
				<view class="list-item" v-for="(tip, idx) in supportTips" :key="idx">
					<view class="list-marker"></view>
					<text class="list-text">{{ tip }}</text>
				</view>
			</view>
			<view class="support-box">
				<text class="support-title">系统信息</text>
				<text class="support-line">软件版本：v1.0（示例）</text>
				<text class="support-line">适用平台：Android 手持终端（内置二维码/超高频模块）</text>
				<text class="support-line">接口服务：通过“系统设置”配置服务器地址</text>
			</view>
		</view>
	</scroll-view>
</template>

<script setup>
	import {
		ref
	} from 'vue'

	const sections = ref([{
			title: '系统概览',
			items: [
				'项目名称：自救器管理系统，覆盖设备入库、维护、绑定、查询等核心业务。',
				'核心能力：二维码扫码与超高频 RFID 感应、设备资料查询、维护计划提醒、状态批量更新。',
				'典型角色：仓储验收员、维护员、系统管理员，需持具备 UHF 功能的手持终端。',
				// '数据来源：通过后台接口获取设备及人员信息，所有请求依赖在“系统设置”中配置的服务器地址。'
			]
		},
		// {
		// 	title: '快速上手步骤',
		// 	steps: [{
		// 			title: '准备硬件与网络',
		// 			desc: '确保手持终端联网正常，系统会在 App 启动时初始化 UHF 控制器与扫码事件管理器。'
		// 		},
		// 		{
		// 			title: '配置服务器地址',
		// 			desc: '进入“系统设置”页面填写接口域名（示例：http://服务器地址/api/v1），保存后自动写入本地存储。'
		// 		},
		// 		{
		// 			title: '完成账号登录',
		// 			desc: '在“我的”页面填写账号、密码（必填），可选填登录人和手机号。认证通过后会缓存 token、姓名等信息。'
		// 		},
		// 		{
		// 			title: '选择业务入口',
		// 			desc: '从首页进入“查询设备”“验收设备”“维护设备”等模块，根据场景执行扫码、绑定或状态维护。'
		// 		}
		// 	],
		// 	tips: [
		// 		'首次使用建议先在系统设置中核对服务器地址，再登录以避免接口认证失败。',
		// 		'若更换环境，需要重新保存服务器地址并退出登录清理缓存后再次登录。'
		// 	]
		// },
		{
			title: '首页功能入口介绍',
			items: [
				'查询设备：进入设备列表页，支持二维码与 RFID 双模式查询与滚动加载。',
				'验收设备：跳转至验收页面，扫描新设备二维码并执行入库流程。',
				'维护设备：查看即将到期或待维护设备，可批量更新设备状态。',
				'帮助中心：查看本使用说明，快速解答日常操作问题。'
			]
		},
		{
			title: '设备查询（查询设备页面）',
			steps: [{
					title: '选择扫描模式',
					desc: '顶部单选可在“扫描二维码”与“感应标签”之间切换，系统会同步调整内部扫描模式。'
				},
				{
					title: '执行扫描或滚动加载',
					desc: '按压机身扳机触发扫码/盘点，或直接向下滚动列表触发自动分页加载。'
				},
				{
					title: '浏览关键字段',
					desc: '列表展示出厂编号、产品名称/型号、RFID 绑定状态及使用人信息，未分配用户以红色标识。'
				},
				{
					title: '查看/编辑详情',
					desc: '点击列表项跳转到“设备绑定”页面，可查看详情并更新 RFID、维护状态等。'
				}
			],
			tips: [
				'当接口返回总数耗尽时会提示“没有更多数据”，无需重复触发加载。',
				'若扫码提示未入库，可按提示跳转至“验收设备”页面完成入库操作。'
			]
		},
		{
			title: '设备验收流程（验收设备页面）',
			steps: [{
					title: '扫码并拉取信息',
					desc: '触发二维码扫描，系统会先校验是否已入库，未入库时自动从安标接口拉取产品资料。'
				},
				{
					title: '核对基础信息',
					desc: '页面以卡片形式展示企业信息、产品型号、安标证号等字段，验收人默认为当前登录者。'
				},
				{
					title: '验收决策',
					desc: '支持“不合格”重置当前结果，也可点击“验收通过”将设备资料写入系统并准备下一台。'
				}
			],
			tips: [
				'验收通过后系统会清空缓存字段，提示“验收成功”，可立即继续下一台设备。',
				'若扫码失败或接口无响应，可检查终端网络及服务器地址是否填写正确。'
			]
		},
		{
			title: 'RFID 绑定与状态管理（设备绑定页面）',
			steps: [{
					title: '进入绑定页面',
					desc: '在查询或维护列表点击设备卡片进入，自动展示当前设备与 RFID 标签信息。'
				},
				{
					title: '读取标签',
					desc: '按住扳机开启超高频盘点，系统会依次填充标签1、标签2，读取完成后自动停止。'
				},
				{
					title: '保存或解绑',
					desc: '点击“绑定标签”写入标签数据；如需解绑，可选择“解除绑定”并恢复设备为在库状态。'
				},
				{
					title: '更新状态',
					desc: '支持将设备状态一键更新为“维护”“报废”等，系统会调用批量状态接口。'
				}
			],
			tips: [
				'读取标签时请保持单台设备操作，避免多标签干扰导致分配错误。',
				'若 3 秒内未读到标签会触发超时提示，可重新靠近设备再次触发。'
			]
		},
		{
			title: '维护管理（维护设备页面）',
			steps: [{
					title: '获取待维护清单',
					desc: '页面默认查询未来 30 天内需要维护的设备，列表字段包含下次维护日期。'
				},
				{
					title: '筛查与核对',
					desc: '可通过扫码或 RFID 盘点快速定位设备，红色日期代表即将到期需优先处理。'
				},
				{
					title: '批量处理',
					desc: '点击底部“一键维护当前所有设备”可批量更新状态，长按设备项可从清单临时移除。'
				}
			],
			tips: [
				'执行批量维护前请确认所选设备均已实际维护完成，避免状态误报。',
				'如需进一步操作单台设备，可点击列表项跳转至绑定页面做深入处理。'
			]
		},
		{
			title: '个人中心（我的页面）',
			items: [
				'登录与缓存：支持账号登录、重置表单、退出登录后清空 token 与姓名信息。',
				// '隐藏入口：多次点击头像触发计数，当次数达到 10 时显示“系统设置”快捷入口。',
				'账号信息：登录成功后展示实名与手机号（若接口返回），方便现场核对。'
			]
		},
		{
			title: '系统设置与缓存管理',
			items: [
				'服务器地址：可在设置页面输入并保存接口域名，保存在本地存储供全局请求使用。',
				'清除缓存：选择“重置数据”将触发对缓存的清理，包含 token、人员信息、URL 等。',
				'安全建议：切换环境或设备交接时务必执行退出登录与清除缓存，避免凭证泄露。'
			]
		}
	])

	const faqList = ref([{
			question: '为什么扫码没有反应？',
			answer: '请确认当前页面的扫描模式与硬件操作一致，且设备已启用扫码服务。必要时重新进入页面以便系统重新初始化事件管理器。'
		},
		{
			question: 'RFID 无法完成绑定怎么办？',
			answer: '检查手持终端天线位置并保持单台设备读取，若仍失败，请手动停止盘点后再次按住扳机，或重启应用确保 UHF 控制器已就绪。'
		},
		{
			question: '登录后列表仍提示未登录？',
			answer: '说明本地 token 可能被清除或过期，请重新登录；若刚修改服务器地址，也需要退出后重新登录以刷新凭证。'
		},
		{
			question: '如何切换到新的接口环境？',
			answer: '在“系统设置”更新服务器地址，保存后返回“我的”页面退出登录，再次登录即可使用新的环境。'
		}
	])

	const supportTips = ref([
		'建议每日核对服务器地址是否正确，避免访问测试或停用环境。',
		'所有业务操作均依赖成功登录后的 token，请勿在未登录状态下进行验收或维护操作。',
		'RFID 操作需在感应标签模式下进行，同时保证周围无多余标签干扰。',
		'遇到网络异常或接口报错时，可通过退出登录并重启应用恢复默认配置。'
	])
</script>

<style>
	.container {
		flex: 1;
		background-color: #f4f7ff;
		padding: 40rpx 30rpx 60rpx;
	}

	.hero {
		align-items: center;
		justify-content: center;
		padding: 40rpx 30rpx;
		border-radius: 8px;
		background-color: #121820;
		margin-bottom: 30rpx;
		box-shadow: none;
	}

	.hero-logo {
		width: 160rpx;
		height: 160rpx;
		margin-bottom: 20rpx;
		border-radius: 8px;
	}

	.hero-title {
		font-size: 40rpx;
		font-weight: 700;
		color: #1f3b73;
		margin-bottom: 12rpx;
	}

	.hero-subtitle {
		font-size: 26rpx;
		color: #4a5d87;
		text-align: center;
		line-height: 38rpx;
	}

	.card {
		background-color: #fff;
		border-radius: 8px;
		padding: 32rpx 28rpx;
		margin-bottom: 24rpx;
		box-shadow: none;
	}

	.card-title {
		font-size: 32rpx;
		color: #1f3b73;
		font-weight: 600;
		margin-bottom: 20rpx;
	}

	.card-intro {
		margin-bottom: 16rpx;
	}

	.paragraph {
		font-size: 28rpx;
		color: #4a4a4a;
		line-height: 42rpx;
	}

	.card-list {
		margin-bottom: 10rpx;
	}

	.list-item {
		flex-direction: row;
		align-items: flex-start;
		margin-bottom: 16rpx;
	}

	.list-dot {
		font-size: 32rpx;
		color: #2F85FC;
		margin-right: 12rpx;
		line-height: 36rpx;
	}

	.list-text {
		flex: 1;
		font-size: 28rpx;
		color: #4a4a4a;
		line-height: 40rpx;
	}

	.steps {
		margin-top: 10rpx;
	}

	.step-item {
		flex-direction: row;
		align-items: flex-start;
		margin-bottom: 24rpx;
	}

	.step-index {
		width: 48rpx;
		height: 48rpx;
		border-radius: 8px;
		background-color: #2F85FC;
		font-size: 28rpx;
		margin-right: 16rpx;
		font-weight: 600;
	}

	.step-text {
		text-align: center;
		color: #fff;
		line-height: 48rpx;

	}

	.step-content {
		flex: 1;
	}

	.step-title {
		font-size: 30rpx;
		color: #1f3b73;
		font-weight: 600;
		margin-bottom: 6rpx;
	}

	.step-desc {
		font-size: 28rpx;
		color: #4a4a4a;
		line-height: 40rpx;
	}

	.tips {
		margin-top: 12rpx;
		padding: 20rpx;
		background-color: #f0f6ff;
		border-radius: 8px;
	}

	.tips-title {
		font-size: 28rpx;
		color: #2F85FC;
		font-weight: 600;
		margin-bottom: 8rpx;
	}

	.tips-text {
		font-size: 26rpx;
		color: #335075;
		line-height: 38rpx;
		margin-bottom: 4rpx;
	}

	.faq-item {
		margin-bottom: 24rpx;
		padding: 20rpx 24rpx;
		background-color: #f9fbff;
		border-radius: 8px;
	}

	.faq-question {
		font-size: 28rpx;
		color: #1f3b73;
		font-weight: 600;
		margin-bottom: 8rpx;
	}

	.faq-answer {
		font-size: 26rpx;
		color: #4a4a4a;
		line-height: 38rpx;
	}

	.support-box {
		margin-top: 20rpx;
		padding: 24rpx;
		background-color: #eef3ff;
		border-radius: 8px;
	}

	.support-title {
		font-size: 28rpx;
		color: #1f3b73;
		font-weight: 600;
		margin-bottom: 12rpx;
	}

	.support-line {
		font-size: 26rpx;
		color: #335075;
		line-height: 38rpx;
	}

	.container {
		background-color: #0B0F14;
		padding: 16px;
	}

	.hero {
		align-items: flex-start;
		padding: 24px;
		border-width: 1px;
		border-style: solid;
		border-color: #34414F;
		border-radius: 8px;
		background-color: #121820;
		background-image: none;
		margin-bottom: 16px;
		box-shadow: none;
	}

	.hero-title {
		font-size: 22px;
		color: #F4F7FA;
		margin-bottom: 8px;
	}

	.hero-subtitle {
		font-size: 15px;
		color: #A9B4C0;
		text-align: left;
		line-height: 24px;
	}

	.card {
		background-color: #121820;
		border-width: 1px;
		border-style: solid;
		border-color: #34414F;
		border-radius: 8px;
		padding: 16px;
		margin-bottom: 16px;
		box-shadow: none;
	}

	.card-title {
		font-size: 18px;
		color: #F4F7FA;
		margin-bottom: 16px;
	}

	.card-intro,
	.card-list {
		margin-bottom: 8px;
	}

	.paragraph,
	.list-text,
	.step-desc,
	.faq-answer {
		font-size: 15px;
		color: #C8D0D8;
		line-height: 24px;
	}

	.list-item {
		height: 48px;
		align-items: center;
		margin-bottom: 8px;
	}

	.list-marker {
		width: 8px;
		height: 24px;
		background-color: #F5B301;
		border-radius: 0px;
		margin-right: 16px;
	}

	.steps {
		margin-top: 8px;
	}

	.step-item {
		height: 64px;
		margin-bottom: 8px;
	}

	.step-index {
		width: 32px;
		height: 32px;
		border-radius: 0px;
		background-color: #F5B301;
		margin-right: 16px;
	}

	.step-text {
		font-family: monospace;
		font-size: 16px;
		font-weight: 700;
		text-align: center;
		color: #0B0F14;
		line-height: 32px;
	}

	.step-title,
	.faq-question,
	.tips-title,
	.support-title {
		font-size: 16px;
		color: #F4F7FA;
	}

	.step-title,
	.faq-question {
		margin-bottom: 8px;
	}

	.tips,
	.faq-item,
	.support-box {
		background-color: #18212B;
		border-width: 1px;
		border-style: solid;
		border-color: #34414F;
		border-radius: 8px;
		padding: 16px;
	}

	.tips {
		margin-top: 8px;
	}

	.tips-title,
	.support-title {
		margin-bottom: 8px;
	}

	.tips-text,
	.support-line {
		font-family: monospace;
		font-size: 14px;
		color: #A9B4C0;
		line-height: 24px;
		margin-bottom: 8px;
	}

	.faq-item {
		margin-bottom: 8px;
	}

	.support-box {
		margin-top: 16px;
	}
</style>
