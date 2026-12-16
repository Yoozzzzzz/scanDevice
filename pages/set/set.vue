<template>
	<view class="container">
		<view class="header">
			<text class="title">系统设置</text>
		</view>
		<view class="settings-list">
			<view class="setting-group">
				<text class="title">RFID 读取功率</text>
				<view v-for="kind in ['bind','inventory']" :key="kind">
					<text>{{ kind === 'bind' ? '绑定及柜前补扫' : '查询及盘点' }}　{{ power[kind] }}</text>
					<slider :min="1" :max="30" :value="power[kind]" @change="power[kind] = $event.detail.value" />
					<button class="scan-btn" :disabled="testing" @click="testAndSave(kind)">测试并保存功率</button>
				</view>
				<text>柜前先用低功率，隔离实物后试读。功率不代表距离。</text>
			</view>
			<view class="setting-group">
				<form @submit="formSubmit" @reset="formReset">
					<view class="setting-item">
						<label class="title">服务器地址：</label>
						<input class="uni-input" :value="url" name="url" placeholder="url"
							placeholder-style="color: #64748B;" @input="inputEvent" />
					</view>
					<button form-type="submit" button type="primary" class="back-btn">保存地址</button>
					<button type="default" class="scan-btn" @click="scanCode">扫码设置服务器地址</button>
					<!-- <view class="num_box">
						<view class="num" v-for="i in 10" :key="i" @click="num(i-1)" hover-class="btn-active">
							{{i-1}}
						</view>
						<view class="num" @click="num('.')">
							.
						</view>
						<view class="num" @click="num(':')">
							:
						</view>
						<view class="num" @click="num('/api/v1')">
							/api/v1
						</view>
						<view class="num" @click="del">
							←
						</view>
					</view> -->
				<!-- 	<view class="uni-btn-v">
						<button @click="toInput" type="primary">http://</button>
						<button type="default" form-type="reset" class="back-btn">Reset</button>
					</view> -->
				</form>
			</view>
		</view>
	</view>
</template>

<script setup>
	import {
		ref
	} from 'vue'
	import {
		onShow
	} from '@dcloudio/uni-app'
	import { readPower } from '../../utils/rfid.js'
	import { setServerUrl } from '../../api/index.js'
	import eventManager from '../../utils/eventManager.js'
	const power = ref({ bind: readPower('bind'), inventory: readPower('inventory') })
	const testing = ref(false)
	async function testAndSave(kind) {
		const value = power.value[kind]
		testing.value = true
		try {
			await eventManager.testPower(value)
			uni.setStorageSync('uhf.power.' + kind, value)
			uni.showToast({ title: '功率已回读并保存' })
		} catch (error) {
			uni.showToast({ title: error.message || '未保存，请检查读卡器', icon: 'none' })
		} finally {
			testing.value = false
		}
	}
	const url = ref('')

	function toInput() {
		url.value = 'http://'
	}

	function num(i) {
		url.value += i
	}

	function inputEvent(event) {
		url.value = event.detail.value
	}

	function del() {
		url.value = url.value.slice(0, -1)
	}
	onShow(() => {
		url.value = uni.getStorageSync('url') || null
	})
	function formSubmit(e) {
		setServerUrl((e.detail.value.url || '').trim())
		uni.showToast({ title: '服务地址已保存', icon: 'success' })
	}

	function formReset(e) {
		console.log('清空数据')
		clearData()
	}

	function clearData() {
		uni.showModal({
			title: '清除缓存',
			content: '清除登录信息和普通缓存？本机 RFID 清单和待核实记录会保留。',
			success: (res) => {
				if (res.confirm) {
					// 清除本地存储
					for (const key of uni.getStorageInfoSync().keys) {
						if (!key.startsWith('rfid.')) uni.removeStorageSync(key)
					}
					uni.showToast({
						title: '缓存已清除',
						icon: 'success'
					})
				}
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
				// 回填输入框
				url.value = parsed
				// 写入本地存储，api/index.js 会自动读取该 key 作为请求基础地址
				setServerUrl(parsed)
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
		background-color: #f5f5f5;
		padding: 20rpx;
	}

	.header {
		text-align: center;
		margin-bottom: 40rpx;
		padding: 40rpx 0;
	}

	.title {
		font-size: 40rpx;
		font-weight: bold;
		color: #333;
	}

	.settings-list {
		background-color: #fff;
		border-radius: 8px;
		overflow: hidden;
		margin-bottom: 40rpx;
		box-shadow: none;
	}

	.num_box {
		display: flex;
		flex-direction: row;
		flex-wrap: wrap;
	}

	.num {
		height: 150rpx;
		width: 150rpx;
		text-align: center;
		display: flex;
		justify-content: center;
		align-items: center;
		background-color: #fff;
		border: 1px solid black;
		border-radius: 0px;
		margin: 6rpx;
	}

	.btn-active {
		background-color: #46c6f4;
		border: #a1a1a1;
	}

	.uni-input {
		border: 1rpx solid #a1a1a1;
		padding: 15rpx;
		height: 80rpx;
		border-radius: 0px;
		margin-top: 10rpx;
	}

	.setting-group {
		padding: 15rpx;
		border-bottom: 1rpx solid #f0f0f0;
	}

	.button-group {
		padding: 20rpx;
	}

	.back-btn {
		background-color: #1677FF;
		color: #fff;
		border-radius: 0px;
		padding: 10rpx;
		margin: 10rpx;
	}

	.scan-btn {
		background-color: #16A34A;
		color: #fff;
		border-radius: 0px;
		padding: 10rpx;
		margin: 10rpx;
	}

	.container {
		background-color: #FFFFFF;
		padding: 16px;
	}

	.header {
		margin-bottom: 16px;
		padding: 16px 0;
	}

	.title {
		font-size: 20px;
		color: #1F2937;
	}

	.settings-list {
		background-color: #FFFFFF;
		border-width: 1px;
		border-style: solid;
		border-color: #E2E8F0;
		border-radius: 8px;
		margin-bottom: 16px;
		box-shadow: none;
	}

	.setting-group {
		padding: 16px;
		border-bottom-width: 0px;
	}

	.setting-item {
		padding: 0 0 8px;
	}

	.uni-input {
		height: 48px;
		padding: 0 16px;
		margin-top: 8px;
		border-width: 1px;
		border-style: solid;
		border-color: #526170;
		border-radius: 0px;
		background-color: #FFFFFF;
		color: #1F2937;
		font-family: monospace;
		font-size: 15px;
	}

	.back-btn,
	.scan-btn {
		height: 48px;
		border-radius: 0px;
		padding: 0 16px;
		margin: 8px 0 0;
		font-size: 16px;
		font-weight: 600;
	}

	.back-btn {
		background-color: #1677FF;
		color: #FFFFFF;
	}

	.scan-btn {
		background-color: #FFFFFF;
		color: #1F2937;
		border-width: 1px;
		border-style: solid;
		border-color: #526170;
	}
</style>
