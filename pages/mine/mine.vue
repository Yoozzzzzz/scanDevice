<template>
	<view class="container">
		<!-- 未登录状态 -->
		<scroll-view v-if="!isLoggedIn" class="login-container" scroll-y="true">
			<view class="header">
				<view class="logo-section">
					<image class="logo" src="/static/sftlogo.png" mode="aspectFit" @click="count"></image>
					<text class="title">自救器管理系统</text>
					<text class="subtitle">请登录以使用系统功能</text>
				</view>
			</view>

			<view class="login-form">
				<form @submit="formSubmit" @reset="formReset">
					<view class="form-group">
						<view class="input-wrapper">
							<text class="input-label red">账号 *</text>
							<input class="uni-input" name="username" placeholder="请输入账号"
								placeholder-style="color: #64748B;" v-model="loginForm.username" />
						</view>
					</view>
					<view class="form-group">
						<view class="input-wrapper">
							<text class="input-label red">密码 *</text>
							<input class="uni-input" name="password" type="password" placeholder="请输入密码"
								placeholder-style="color: #64748B;" v-model="loginForm.password" />
						</view>
					</view>
					<view class="button-group">
						<button form-type="submit" type="primary" class="back-btn">登录系统</button>
						<button type="default" form-type="reset" class="back-btn secondary-btn">重置数据</button>
					</view>
				</form>
			</view>

			<button class="set-server-btn" @click="scanCode">扫码设置服务器地址</button>
		</scroll-view>

		<!-- 已登录状态 -->
		<scroll-view v-else class="user-container" scroll-y="true">
			<view class="user-header">
				<view class="user-info">
					<view class="avatar" @click="count">
						<image class="avatar-text" src="/static/sftlogo.png" mode="aspectFit"></image>
					</view>
					<view class="user-details">
						<text class="user-name">{{ userInfo.acceptname || '用户' }}</text>
						<text class="user-status">已登录</text>
					</view>
				</view>
				<view class="logout-btn" @click="logout">
					<text class="logout-text">退出</text>
				</view>
			</view>
			<button class="set-server-btn" @click="goToSettings">RFID 功率与系统设置</button>
			<!-- <button class="set-server-btn" @click="scanCode">扫码设置服务器地址</button> -->
		</scroll-view>
	</view>
</template>

<script setup>
	import {
		ref,
		onMounted,
		computed
	} from 'vue'
	import {
		onShow
	} from '@dcloudio/uni-app'
	import { safeNavigateTo } from '../../utils/navigation.js'
	import { clearLogin, serverUrl, setServerUrl } from '../../api/index.js'
	import { refreshIndex } from '../../utils/placementIndex.js'
	import {
		loginApi
	} from '../../api/urlList.js'

	const loginForm = ref({ username: '', password: '' })
	const userInfo = ref({
		acceptname: '',
		phone: ''
	})

	// 响应式数据：登录状态
	const isLoggedIn = ref(false)

	onMounted(() => {
		// 初始化用户信息
		initUserInfo()
	})

	onShow(() => {
		index.value = 0
		initUserInfo()
	})

	// 检查登录状态
	function checkLoginStatus() {
		const token = uni.getStorageSync('token')
		const acceptname = uni.getStorageSync('acceptname')
		isLoggedIn.value = !!(token && acceptname)
	}

	// 初始化用户信息
	function initUserInfo() {
		const acceptname = uni.getStorageSync('acceptname')
		const phone = uni.getStorageSync('phone')
		if (acceptname) {
			userInfo.value.acceptname = acceptname
		}
		if (phone) {
			userInfo.value.phone = phone
		}
		// 检查登录状态
		checkLoginStatus()
	}


	// 登录表单提交
	async function formSubmit(e) {
		const { username, password } = e.detail.value
		if (!username?.trim() || !password) {
			uni.showToast({ title: '请输入账号和密码', icon: 'none' })
			return
		}

		// 显示加载提示
		uni.showLoading({
			title: '登录中...'
		})

		try {
			const server = serverUrl()
			const res = await loginApi({ username: username.trim(), password })
			if (server !== serverUrl()) throw new Error('服务地址已变更，请重新登录')
			// 保存登录信息
			uni.setStorageSync('token', res.data.accessToken)
			uni.setStorageSync('rfidAccount', { id: res.data.user.id, server })
			loginForm.value.password = ''
			uni.setStorageSync('acceptname', res.data.user.name || '用户')
			uni.setStorageSync('phone', res.data.user.phone || null)
			refreshIndex().catch(() => console.warn('暂未更新离线上柜编号表'))

			// 更新用户信息
			userInfo.value.acceptname = res.data.user.name || '用户'
			userInfo.value.phone = res.data.user.phone || null

			// 更新登录状态
			isLoggedIn.value = true

			uni.hideLoading()

			// 显示成功提示
			uni.showToast({
				title: '登录成功',
				icon: 'success'
			})

		} catch (error) {
			uni.hideLoading()
			uni.showToast({
				title: '登录失败',
				icon: 'error'
			})
			console.error('登录失败:', error)
		}
	}

	// 重置表单
	function formReset(e) {
		console.log('清空数据')
		loginForm.value = {
			username: '',
			password: '',
			acceptname: '',
			phone: ''
		}
	}

	// 退出登录
	function logout() {
		uni.showModal({
			title: '确认退出',
			content: '确定要退出登录吗？',
			success: (res) => {
				if (res.confirm) {
					// 清除登录信息
					clearLogin()

					// 重置用户信息
					userInfo.value.acceptname = ''
					userInfo.value.phone = ''

					// 更新登录状态
					isLoggedIn.value = false

					uni.showToast({
						title: '已退出登录',
						icon: 'success'
					})
				}
			}
		})
	}
	const index = ref(0);

	function count() {
		index.value += 1
		if (index.value == 10) {
			goToSettings()
		}
		if (index.value >= 11) {
			index.value = 0
			return
		}
		if (index.value >= 7) {
			uni.showToast({
				icon: 'none',
				title: index.value
			})
		}
	}

	function goToSettings() {
		safeNavigateTo({
			url: '/pages/set/set',
			success: () => {
				console.log('跳转到设置页面成功')
			},
			fail: (err) => {
				console.log('跳转失败:', err)
				uni.showToast({
					title: '页面跳转失败',
					icon: 'none'
				})
			}
		})
	}

	// 扫码设置服务器地址：解析二维码内容并规范化为含 /api/v1 的基础地址
	function parseServerUrl(content) {
		let str = String(content || '').trim()
		if (!str) return ''
		// 无 scheme 时自动补 http://
		if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(str)) {
			str = 'http://' + str
		}
		// 校验是否为合法 http(s) 地址（协议 + 主机需带端口）
		const match = str.match(/^(https?):\/\/([^/]+)(\/.*)?$/i)
		if (!match) return ''
		const scheme = match[1].toLowerCase()
		const host = match[2]
		if (!/:\d+$/.test(host)) return ''
		let path = match[3] || ''
		// 去掉尾部多余斜杠
		path = path.replace(/\/+$/, '')
		let baseUrl = scheme + '://' + host + path
		// 已含 /api/v1 时不重复拼接，否则补上
		if (!/\/api\/v1$/i.test(baseUrl)) {
			baseUrl += '/api/v1'
		}
		return baseUrl
	}

	function scanCode() {
		uni.scanCode({
			success: (res) => {
				const result = res.result
				const parsed = parseServerUrl(result)
				if (!parsed) {
					uni.showToast({
						title: '二维码内容不是合法的服务器地址',
						icon: 'none'
					})
					return
				}
				// 写入本地存储，api/index.js 会自动读取该 key 作为请求基础地址
				setServerUrl(parsed)
				checkLoginStatus()
				uni.showToast({
					title: '扫码设置成功',
					icon: 'success'
				})
			},
			fail: (err) => {
				console.log('scanCode fail: ', err)
				uni.showToast({
					title: '扫码失败',
					icon: 'none'
				})
			}
		})
	}
</script>

<style>
	.container {
		flex: 1;
		background-color: #FFFFFF;
		height: 100vh;
	}

	.red {
		color: red;
	}

	.grid-item {
		display: flex;
		flex-direction: row;
		margin-top: 20rpx;
	}

	/* 未登录状态样式 */
	.login-container {
		flex: 1;
		padding: 40rpx 30rpx;
	}

	.header {
		text-align: center;
		margin-bottom: 10rpx;
		padding: 10rpx 0;
	}

	.logo-section {
		display: flex;
		flex-direction: column;
		align-items: center;
	}

	.logo {
		width: 240rpx;
		height: 240rpx;
		margin-bottom: 30rpx;
		border-radius: 8px;
		box-shadow: none;
	}

	.title {
		font-size: 48rpx;
		font-weight: bold;
		color: #1677FF;
		margin-bottom: 10rpx;
		text-shadow: none;
	}

	.subtitle {
		font-size: 28rpx;
		color: rgba(47, 132, 252, 0.51);
		margin-bottom: 20rpx;
	}

	.login-form {
		background-color: rgba(255, 255, 255, 0.95);
		border-radius: 8px;
		padding: 40rpx 30rpx;
		box-shadow: none;
		backdrop-filter: none;
	}

	.form-group {
		margin-bottom: 30rpx;
	}

	.input-wrapper {
		display: flex;
		flex-direction: column;
	}

	.input-label {
		font-size: 28rpx;
		color: #333;
		margin-bottom: 10rpx;
		font-weight: 500;
	}

	.uni-input {
		border: 2rpx solid #e0e0e0;
		padding: 20rpx 24rpx;
		height: 88rpx;
		border-radius: 0px;
		font-size: 30rpx;
		background-color: #fff;
		transition: none;
	}

	.uni-input:focus {
		border-color: #1677FF;
		box-shadow: none;
	}

	.button-group {
		display: flex;
		flex-direction: row;
		justify-content: space-between;
		gap: 20rpx;
	}


	.reset-btn {
		background-color: #f8f9fa;
		color: #666;
		border-radius: 0px;
		height: 88rpx;
		font-size: 30rpx;
		border: 2rpx solid #e0e0e0;
		transition: none;
	}

	/* 已登录状态样式 */
	.user-container {
		flex: 1;
		padding: 40rpx 30rpx;
	}

	.user-header {
		background-color: #FFFFFF;
		height: 300rpx;
		border-radius: 8px;
		padding: 40rpx 30rpx;
		margin-bottom: 30rpx;
		display: flex;
		justify-content: space-between;
		align-items: center;
		box-shadow: none;
		backdrop-filter: none;
	}

	.user-info {
		display: flex;
		align-items: center;
		flex: 1;
	}

	.avatar {
		width: 300rpx;
		height: 300rpx;
		border-radius: 8px;
		background-color: #FFFFFF;
		display: flex;
		align-items: center;
		justify-content: center;
		margin-right: 24rpx;
		box-shadow: none;
	}

	.avatar-text {
		font-size: 36rpx;
		font-weight: bold;
		color: #fff;
	}

	.user-details {
		display: flex;
		flex-direction: column;
		flex: 1;
	}

	.user-name {
		font-size: 32rpx;
		font-weight: 600;
		color: #333;
		margin: 28rpx 0;

	}

	.user-status {
		font-size: 24rpx;
		color: #16A34A;
		background-color: rgba(40, 167, 69, 0.1);
		padding: 4rpx 12rpx;
		border-radius: 0px;
		align-self: flex-start;
		margin: 12rpx 0;
	}

	.logout-btn {
		background-color: #DC2626;
		color: #fff;
		padding: 16rpx 24rpx;
		border-radius: 0px;
		font-size: 26rpx;
		transition: none;
		width: 300rpx;
		height: 80rpx;
	}

	.logout-text {
		text-align: center;
		color: #fff;
		line-height: 50rpx;
		font-weight: 500;
	}




	.mode-text {
		font-size: 26rpx;
		color: #666;
	}

	.status-text {
		font-size: 26rpx;
		padding: 6rpx 12rpx;
		border-radius: 0px;
		font-weight: 500;
	}

	.status-online {
		background-color: rgba(40, 167, 69, 0.1);
		color: #16A34A;
	}

	.status-offline {
		background-color: rgba(220, 53, 69, 0.1);
		color: #DC2626;
	}


	.back-btn {
		background-color: #1677FF;
		color: #fff;
		border-radius: 0px;
		padding: 10rpx;
		margin: 10rpx;
	}

	.back-btn:active {
		transform: none;
		box-shadow: none;
	}

	.set-server-btn {
		background-color: #16A34A;
		color: #fff;
		border-radius: 0px;
		padding: 20rpx 24rpx;
		margin-top: 30rpx;
		height: 88rpx;
		line-height: 88rpx;
		font-size: 30rpx;
		transition: none;
	}

	/* Industrial PDA dark theme */
	.container {
		background-color: #FFFFFF;
		background-image: none;
	}

	.login-container,
	.user-container {
		padding: 16px;
	}

	.header {
		margin-bottom: 16px;
		padding: 16px 0;
	}

	.logo {
		width: 128px;
		height: 128px;
		margin-bottom: 16px;
		border-radius: 8px;
		box-shadow: none;
	}

	.title {
		font-size: 24px;
		color: #1F2937;
		margin-bottom: 8px;
		text-shadow: none;
	}

	.subtitle {
		font-size: 15px;
		color: #64748B;
		margin-bottom: 0px;
	}

	.login-form,
	.user-header {
		background-color: #FFFFFF;
		background-image: none;
		border-width: 1px;
		border-style: solid;
		border-color: #E2E8F0;
		border-radius: 8px;
		padding: 24px;
		box-shadow: none;
		backdrop-filter: none;
	}

	.form-group {
		margin-bottom: 16px;
	}

	.input-label {
		font-size: 15px;
		color: #1F2937;
		margin-bottom: 8px;
	}

	.red {
		color: #DC2626;
	}

	.uni-input {
		height: 48px;
		padding: 0 16px;
		border-width: 1px;
		border-style: solid;
		border-color: #526170;
		border-radius: 0px;
		font-size: 16px;
		color: #1F2937;
		background-color: #FFFFFF;
		transition: none;
	}

	.uni-input:focus {
		border-color: #1677FF;
		box-shadow: none;
	}

	.button-group {
		gap: 8px;
	}

	.back-btn,
	.set-server-btn,
	.logout-btn {
		height: 48px;
		border-radius: 0px;
		font-size: 16px;
		font-weight: 600;
		transition: none;
		box-shadow: none;
	}

	.back-btn {
		flex: 1;
		background-color: #1677FF;
		color: #FFFFFF;
		padding: 0 16px;
		margin: 0px;
		border-width: 1px;
		border-style: solid;
		border-color: #1677FF;
	}

	.secondary-btn {
		background-color: #E2E8F0;
		color: #FFFFFF;
		border-width: 1px;
		border-style: solid;
		border-color: #1677FF;
	}

	.back-btn:active {
		background-color: #D99E00;
		transform: none;
		box-shadow: none;
	}

	.user-header {
		height: 160px;
		margin-bottom: 16px;
	}

	.avatar {
		width: 96px;
		height: 96px;
		border-radius: 8px;
		background-color: #FFFFFF;
		background-image: none;
		margin-right: 16px;
		box-shadow: none;
	}

	.avatar-text {
		width: 80px;
		height: 80px;
	}

	.user-name {
		font-size: 20px;
		color: #1F2937;
		margin: 8px 0;
	}

	.user-status,
	.status-text {
		font-family: monospace;
		font-size: 13px;
		color: #16A34A;
		background-color: #FFFFFF;
		border-radius: 0px;
		padding: 8px;
		margin: 8px 0;
	}

	.logout-btn {
		width: 96px;
		padding: 0px;
		background-color: #DC2626;
		border-width: 1px;
		border-style: solid;
		border-color: #DC2626;
		align-items: center;
		justify-content: center;
	}

	.logout-text {
		font-size: 16px;
		line-height: 48px;
		color: #FFFFFF;
	}

	.set-server-btn {
		background-color: #1677FF;
		color: #FFFFFF;
		border-width: 1px;
		border-style: solid;
		border-color: #1677FF;
		padding: 0 16px;
		margin-top: 16px;
		line-height: 48px;
	}
	.container,
	.login-container,
	.user-container,
	.login-form,
	.user-header,
	.button-group,
	.set-server-btn {
		box-sizing: border-box;
		max-width: 100%;
	}

	.container {
		overflow-x: hidden;
	}
</style>
