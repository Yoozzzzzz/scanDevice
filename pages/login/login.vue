<template>
	<view class="container">
		<view class="header">
			<text class="title">登录</text>
		</view>

		<view class="settings-list">
			<view class="setting-group">
				<text class="group-title">账号验证</text>

				<form @submit="formSubmit" @reset="formReset">
					<view class="setting-item">
						<label class="title">账号</label>
						<input class="uni-input" name="username" placeholder="请输入账号"
							placeholder-style="color: #A9B4C0;" />
					</view>
					<view class="setting-item">
						<view class="title">密码</view>
						<input class="uni-input" name="password" type="password" placeholder="请输入密码"
							placeholder-style="color: #A9B4C0;" />
					</view>
					<view class="uni-btn-v">
						<button form-type="submit" button type="primary" class="back-btn">登录</button>
						<button type="default" form-type="reset" class="secondary-btn">重置</button>
					</view>
				</form>
			</view>
		</view>

		<view class="button-group">
			<button type="primary" @click="goBack" class="back-btn">返回首页</button>
		</view>
	</view>
</template>

<script setup>
	import {
		ref,
		onMounted
	} from 'vue'
	import {
		onShow
	} from '@dcloudio/uni-app'
	import w_md5 from "../../utils/w_md5.js"
	const uhfStatus = ref(false)
	const scanMode = ref(true) // true: 二维码扫描, false: RFID扫描
	const soundEnabled = ref(true)

	onMounted(() => {
		// 检查UHF控制器状态
		checkUhfStatus()
	})

	onShow(() => {
		// 每次显示页面时检查状态
		checkUhfStatus()
	})

	function checkUhfStatus() {
		try {
			const hhwUHFController = getApp().globalData.hhwUHFController
			if (hhwUHFController) {
				uhfStatus.value = true
			} else {
				uhfStatus.value = false
			}
		} catch (error) {
			console.log('检查UHF状态失败:', error)
			uhfStatus.value = false
		}
	}

	function formSubmit(e) {
		console.log('form发生了submit事件，携带数据为：' + JSON.stringify(e.detail.value))
		var formdata = e.detail.value
		console.log(w_md5.hex_md5_32('Qwer1234.'))
		uni.showModal({
			content: '表单数据内容：' + JSON.stringify(formdata),
			showCancel: false
		});
	}

	function formReset(e) {
		console.log('清空数据')
	}

	function goBack() {
		uni.navigateBack({
			delta: 1,
			fail: () => {
				// 如果无法返回，则跳转到首页
				uni.reLaunch({
					url: '/pages/index/index'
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

	.uni-input {
		border: 1rpx solid #a1a1a1;
		padding: 15rpx;
		height: 80rpx;
		border-radius: 0px;
		margin-top: 10rpx;
	}

	.setting-group {
		border-bottom: 1rpx solid #f0f0f0;
	}

	.group-title {
		padding: 30rpx 30rpx 20rpx;
		font-size: 28rpx;
		font-weight: bold;
		color: #666;
		background-color: #f8f8f8;
	}

	.setting-item {
		padding: 30rpx;
	}

	.setting-item:active {
		background-color: #f8f8f8;
	}

	.setting-label {
		font-size: 32rpx;
		color: #333;
	}

	.setting-value {
		font-size: 28rpx;
		font-weight: bold;
		z-index: 1000;
	}

	.setting-arrow {
		font-size: 28rpx;
		color: #999;
	}

	.button-group {
		padding: 20rpx;
	}

	.back-btn {
		background-color: #2F85FC;
		color: #fff;
		border-radius: 0px;
		padding: 10rpx;
		margin: 10rpx;
	}

	.container {
		background-color: #0B0F14;
		padding: 16px;
	}

	.header {
		margin-bottom: 16px;
		padding: 16px 0;
	}

	.title {
		font-size: 24px;
		color: #F4F7FA;
	}

	.settings-list {
		background-color: #121820;
		border-width: 1px;
		border-style: solid;
		border-color: #34414F;
		border-radius: 8px;
		margin-bottom: 16px;
		box-shadow: none;
	}

	.setting-group {
		border-bottom-width: 0px;
	}

	.group-title {
		padding: 16px;
		font-size: 16px;
		color: #F4F7FA;
		background-color: #18212B;
	}

	.setting-item {
		padding: 16px;
	}

	.setting-item:active {
		background-color: #18212B;
	}

	.setting-item .title {
		font-size: 15px;
	}

	.uni-input {
		height: 48px;
		padding: 0 16px;
		margin-top: 8px;
		border-width: 1px;
		border-style: solid;
		border-color: #526170;
		border-radius: 0px;
		background-color: #0B0F14;
		color: #F4F7FA;
		font-size: 16px;
	}

	.uni-btn-v {
		padding: 0 16px 16px;
	}

	.back-btn,
	.secondary-btn {
		height: 48px;
		border-radius: 0px;
		padding: 0 16px;
		margin: 8px 0 0;
		font-size: 16px;
		font-weight: 600;
	}

	.back-btn {
		background-color: #F5B301;
		color: #0B0F14;
	}

	.secondary-btn {
		background-color: #18212B;
		color: #F4F7FA;
		border-width: 1px;
		border-style: solid;
		border-color: #526170;
	}

	.button-group {
		padding: 0px;
	}
</style>
