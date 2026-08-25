<script setup>
	import {
		reactive,
		ref
	} from 'vue'

	import {
		onLoad,
		onShow,
		onHide
	} from "@dcloudio/uni-app"
	import {
		loginApi,
		getDeviceList,
		bindingDeviceRfid,
		addDevice
	} from '../../api/urlList.js'
	import eventManager from '../../utils/eventManager.js'

	var main
	// UHF控制器，在App.vue中初始化
	var hhwUHFController
	// 事件监听，在App.vue中初始化
	var globalEvent
	let flag = false
	let DEVICECODE = ref('')
	const hasAcceptDetail = ref(false)
	let deviceInfo = ref({
		"picUrl": "",
		"code": "",
		"serialNumber": "",
		"flag": 0,
		"oldProductInfo": {
			"enterpriseId": "",
			"enterpriseName": "",
			"enterpriseCode": "",
			"enterpriseAddress": "",
			"productionUnit": "",
			"productionAddress": "",
			"productName": "",
			"productType": "",
			"productSafeCode": "",
			"validity": "",
			"standards": ",",
			"scope": null,
			"mainComponents": "",
			"safetyStatus": "",
			"safetyStatusCode": null,
			"remark": null,
			"code": "",
			"serialNumber": "",
			"datePub": "",
			"dateEnd": ""
		},
		"releaseStatus": "",
		"latestAddress": "",
		"id": 0,
		"positiveUrl": "",
		"type": 0,
		"qrCodeRul": "",
		"bindStatus": 1
	})
	var keyDownTime = 1;
	const acceptname = ref('')
	// 设置eventManager的回调函数
	function setupEventManagerCallbacks() {
		eventManager.setCallbacks({
			onScanResult: (barcodeStr) => {
				DEVICECODE.value = getCodeFormUrl(barcodeStr)
				if (!flag) return
				reqData(DEVICECODE.value)
			},
			onKeyPress: ({
				code,
				keyDown
			}) => {
				if (keyDown && keyDownTime == 1 && code == 134 && flag) {
					eventManager.startBarcodeScan()
					keyDownTime++
				} else if (!keyDown) {
					// 停止扫描
					eventManager.stopBarcodeScan()
					keyDownTime = 1
				}
			}
		})
	}

	onShow(() => {
		acceptname.value = uni.getStorageSync('acceptname')
		flag = true
		setTimeout(() => {
			try {

		// 初始化eventManager
		eventManager.init()
		eventManager.setFlag(true)
		eventManager.setMode(0) // 设置为二维码扫描模式

		// 设置回调函数
		setupEventManagerCallbacks()

		// 初始化二维码扫描，以防扫描服务处于关闭状态，而无法调用扫描
		eventManager.initBarcodeScan()
		// 屏蔽二维码扫描扳机，以便app可以自定义触发
				eventManager.disableBarcodeScanKey()
			} catch (error) {
				console.error('验收硬件模块初始化失败', error)
			}
		}, 0)

		let code = uni.getStorageSync('code')
		console.log('code: ', code);
		if (code) {
			reqData(code)
		}
	})

	onHide(() => {
		flag = false
		// 设置eventManager标志位为false
		eventManager.setFlag(false)
		// 注意：不在这里销毁eventManager，因为它是单例，可能被其他页面使用
	})

	function getCodeFormUrl(url) {
		//  http://124.207.154.87:9999/#/corporate-info?code=376300808500026825MLA1200325PQUD8254
		const match = url.match(/[?&]code=([^&]+)/)
		// console.log('match: ',match[1]);
		return match[1]
	}

	async function reqData(code) {
		try {
			const res = await getDeviceList({
				deviceCode: code.trim()
			})
			if (res.data.items.length !== 0) {
				uni.showToast({
					title: '已入库设备',
					icon: 'error'
				})
			} else {
				throw new Error('未找到')
			}
		} catch (error) {
			uni.showLoading({
				mask: true,
				title: '加载中'
			})
			try {
				const res = await uni.request({
					url: `http://124.207.154.87:9999/prod-api/application/qrcode/product/v1?code=${code}`,
					method: 'GET'
				})
				const result = res.data.data || {}
				deviceInfo.value = {
					...deviceInfo.value,
					...result,
					oldProductInfo: {
						...deviceInfo.value.oldProductInfo,
						...(result.oldProductInfo || {})
					}
				}
				hasAcceptDetail.value = !!(deviceInfo.value.code || deviceInfo.value.serialNumber || deviceInfo.value.oldProductInfo.productName)
				uni.showToast({
					title: '点击日期选择',
					icon: 'none'
				})
			} catch (errors) {
				hasAcceptDetail.value = false
				//TODO handle the exception
				console.log('errors: ', errors);
			}
			uni.hideLoading()
		}
		uni.removeStorageSync('code')
	}

	function preImg(img) {
		uni.previewImage({
			urls: img
		})
	}

	// 重置所有数据，准备扫码下一个设备
	function resetForNextDevice() {
		let subimtData = {
			...deviceInfo.value,
			...deviceInfo.value.oldProductInfo,
			apiId: deviceInfo.value.id,
			deviceCode: deviceInfo.value.code,
			validityEnd: deviceInfo.value.oldProductInfo.dateEnd,
			validityStart: deviceInfo.value.oldProductInfo.datePub,
			qrCodeUrl: deviceInfo.value.qrCodeRul,
			manufactureDate: manufactureDate.value,
			acceptanceDate: acceptanceDate.value,
			acceptancePersonName: acceptname.value,
			overallInspectionResult: '1', // 默认合格 验收结果
			signStatus: '1', // 默认合格
			flagStatus: '1', // 默认合格
			appearanceStatus: '1', // 默认合格
			chemicalOxygenStatus: '1', // 默认合格
			compressOxygenStatus: '1', // 默认合格
			arrivalDate: arrivalDate.value,
			acceptanceResult: 1
		}
		if (validateDates()) {
			uni.showToast({
				title: validateDates(),
				icon: 'error'
			})
			if (validateDates() != '日期相同请确认') return
			uni.showModal({
				content: validateDates() + '，是否日期无误？',
				success: async (res) => {
					if (res.confirm) {
						delete subimtData.overallInspectionResult
						delete subimtData.signStatus
						delete subimtData.flagStatus
						delete subimtData.appearanceStatus
						delete subimtData.chemicalOxygenStatus
						delete subimtData.compressOxygenStatus
						delete subimtData.oldProductInfo
						delete subimtData.code
						delete subimtData.qrCodeRul
						delete subimtData.id
						delete subimtData.latestAddress
						delete subimtData.validity
						delete subimtData.remark
						delete subimtData.dateEnd
						delete subimtData.datePub
						await addDevice(subimtData)
						reset(1)
					}
				}
			})
		} else {
			delete subimtData.overallInspectionResult
			delete subimtData.signStatus
			delete subimtData.flagStatus
			delete subimtData.appearanceStatus
			delete subimtData.chemicalOxygenStatus
			delete subimtData.compressOxygenStatus
			delete subimtData.oldProductInfo
			delete subimtData.code
			delete subimtData.qrCodeRul
			delete subimtData.id
			delete subimtData.latestAddress
			delete subimtData.validity
			delete subimtData.remark
			delete subimtData.dateEnd
			delete subimtData.datePub
			addDevice(subimtData)
			reset(1)
		}
	}

	function reset(lock = false) {
		deviceInfo.value = {
			"picUrl": "",
			"code": "",
			"serialNumber": "",
			"flag": 0,
			"oldProductInfo": {
				"enterpriseId": "",
				"enterpriseName": "",
				"enterpriseCode": "",
				"enterpriseAddress": "",
				"productionUnit": "",
				"productionAddress": "",
				"productName": "",
				"productType": "",
				"productSafeCode": "",
				"validity": "",
				"standards": ",",
				"scope": null,
				"mainComponents": "",
				"safetyStatus": "",
				"safetyStatusCode": null,
				"remark": null,
				"code": "",
				"serialNumber": "",
				"datePub": "",
				"dateEnd": ""
			},
			"releaseStatus": "",
			"latestAddress": "",
			"id": 0,
			"positiveUrl": "",
			"type": 0,
			"qrCodeRul": "",
			"bindStatus": 1
		}

		// 重置扫码状态
		DEVICECODE.value = ''
		hasAcceptDetail.value = false
		if (lock) {
			uni.showToast({
				title: '验收成功',
				icon: 'success'
			})
		} else {
			uni.showToast({
				title: '已重置',
				icon: 'none'
			})
		}
	}

	function getDate(type) {
		const date = new Date();
		let year = date.getFullYear();
		let month = date.getMonth() + 1;
		let day = date.getDate();

		if (type === 'start') {
			year = year - 10;
		} else if (type === 'end') {
			year = year + 10;
		}
		month = month > 9 ? month : '0' + month;
		day = day > 9 ? day : '0' + day;
		return `${year}-${month}-${day}`;
	}
	// 验收日期
	const acceptanceDate = ref(getDate({
		format: true
	}))
	const manufactureDate = ref(getDate({
		format: true
	}))
	const arrivalDate = ref(getDate({
		format: true
	}))

	function bindDateChange(e) {
		acceptanceDate.value = e.detail.value
	}

	function bindmanufactureDateChange(e) {
		manufactureDate.value = e.detail.value
	}

	function bindarrivalDateChange(e) {
		arrivalDate.value = e.detail.value
	}
	// 验证日期逻辑
	const validateDates = () => {
		const parseDateString = (value) => {
			if (!value) return null
			const [year, month, day] = value.split('-').map(Number)
			return new Date(year, month - 1, day)
		}

		const manufactureTime = parseDateString(manufactureDate.value)?.getTime() ?? null
		const arrivalTime = parseDateString(arrivalDate.value)?.getTime() ?? null
		const acceptanceTime = parseDateString(acceptanceDate.value)?.getTime() ?? null

		const today = new Date()
		today.setHours(23, 59, 59, 999)
		const todayEndTime = today.getTime()

		const isFuture = (time) => time !== null && time > todayEndTime

		// 三个日期均填写的情况
		if (manufactureTime !== null && arrivalTime !== null && acceptanceTime !== null) {
			if (isFuture(manufactureTime) || isFuture(arrivalTime) || isFuture(acceptanceTime)) {
				return '日期晚于今天'
			}

			if (arrivalTime < manufactureTime) {
				return '到货早于生产'
			}

			if (acceptanceTime < manufactureTime) {
				return '验收早于生产'
			}

			if (acceptanceTime < arrivalTime) {
				return '验收早于到货'
			}

			if (manufactureTime === arrivalTime && manufactureTime === acceptanceTime) {
				return '日期相同请确认'
			}
		} else if (manufactureTime !== null && arrivalTime !== null) {
			// 仅生产与到货日期填写
			if (isFuture(manufactureTime) || isFuture(arrivalTime)) {
				return '日期晚于今天'
			}

			if (arrivalTime < manufactureTime) {
				return '到货早于生产'
			}
		} else {
			// 任意单独填写的情况
			if (isFuture(manufactureTime) || isFuture(arrivalTime) || isFuture(acceptanceTime)) {
				return '日期晚于今天'
			}
		}

		return null
	}
</script>

<template>
	<view class="page">
		<scroll-view class="container" scroll-y="true">
			<!-- 显示扫描结果 -->
			<view class="result-container" v-if="hasAcceptDetail">
				<view class="button-group button-group-top">
					<button type="warn" @click="reset()" class="reset-btn reject-btn">不合格</button>
					<button type="primary" @click="resetForNextDevice" class="reset-btn approve-btn">验收通过</button>
				</view>
				<view class="section border-none pad-none">
					<text class="title">基本信息</text>
					<view class="info-item">
						<text class="label">产品代码：</text>
						<text class="value">{{ deviceInfo.code }}</text>
					</view>
					<view class="info-item">
						<text class="label serial-label">出厂编号：</text>
						<text class="value serial-number">{{ deviceInfo.serialNumber }}</text>
					</view>
					<view class="info-item">
						<text class="label">企业名称：</text>
						<text class="value wide-value">{{ deviceInfo.oldProductInfo.enterpriseName }}</text>
					</view>
					<view class="info-item">
						<text class="label">企业地址：</text>
						<text class="value">{{ deviceInfo.oldProductInfo.enterpriseAddress }}</text>
					</view>
					<view class="info-item">
						<text class="label">产品名称：</text>
						<text class="value">{{ deviceInfo.oldProductInfo.productName }}</text>
					</view>
					<view class="info-item">
						<text class="label">产品型号：</text>
						<text class="value">{{ deviceInfo.oldProductInfo.productType }}</text>
					</view>
					<view class="info-item">
						<text class="label">安标证号：</text>
						<text class="value">{{ deviceInfo.oldProductInfo.productSafeCode }}</text>
					</view>
					<view class="info-item">
						<text class="label">证书状态：</text>
						<text class="value">{{ deviceInfo.oldProductInfo.safetyStatus}}</text>
					</view>
					<view class="info-item">
						<text class="label">验收人：</text>
						<text class="value">{{ acceptname }}</text>
					</view>
					<view class="info-item">
						<text class="label">生产时间：</text>
						<picker mode="date" :value="manufactureDate" :start="getDate('start')" :end="getDate('end')"
							@change="bindmanufactureDateChange">
							<text class="manufactureDate">{{manufactureDate}}</text>
						</picker>
					</view>
					<view class="info-item">
						<text class="label">到货时间：</text>
						<picker mode="date" :value="arrivalDate" :start="getDate('start')" :end="getDate('end')"
							@change="bindarrivalDateChange">
							<text class="arrivalDate">{{arrivalDate}}</text>
						</picker>
					</view>
					<view class="info-item">
						<text class="label">验收时间：</text>
						<picker mode="date" :value="acceptanceDate" :start="getDate('start')" :end="getDate('end')"
							@change="bindDateChange">
							<text class="accept-date">{{acceptanceDate}}</text>
						</picker>
					</view>
				</view>
				<view class="section" v-if="deviceInfo.qrCodeRul" @click="preImg([deviceInfo.qrCodeRul])">
					<text class="title">二维码</text>
					<view class="box">
						<image :src="deviceInfo.qrCodeRul" mode="aspectFit" class="qr-image"></image>
					</view>
				</view>
			</view>
			<view v-else class="no-data">
				<text class="no-data-text">暂无数据，请扫码查询</text>
			</view>
		</scroll-view>
	</view>
</template>

<style>
	.page {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-height: 100vh;
		background-color: #0B0F14;
	}

	.container {
		flex: 1;
		display: flex;
		flex-direction: column;
		min-height: 100%;
	}

	.section {
		border-radius: 8px;
		padding: 8rpx;
		margin: 0 12rpx;
		border: 1px solid #333;
	}

	.border-none {
		border: none;
	}

	.pad-none {
		padding: 0;
	}

	.accept-date {
		color: #fff;
		padding: 5rpx;
		border-radius: 0px;
		background-color: #2196F3;
	}

	.manufactureDate {
		color: #fff;
		padding: 5rpx;
		border-radius: 0px;
		background-color: #4CAF50;
	}

	.arrivalDate {
		color: #fff;
		padding: 5rpx;
		border-radius: 0px;
		background-color: coral;
	}

	.title {
		color: #4CAF50;
		font-size: 36rpx;
		font-weight: bold;
		margin-bottom: 16rpx;
		display: block;
	}

	.info-item {
		display: flex;
		flex-direction: row;
		margin-bottom: 16rpx;
		align-items: flex-start;
		flex-wrap: wrap;
		text-wrap: wrap;
	}

	.info-item .label {
		color: #999999;
		font-size: 28rpx;
	}

	.info-item .value {
		color: #000;
		text-wrap: wrap;
		font-size: 26rpx;
	}

	.no-data-text {
		color: #000;
		text-align: center;
		padding: 50rpx;
		font-size: 60rpx;
	}

	.button-group {
		display: flex;
		flex-direction: row;
		margin: 12rpx;
		gap: 12rpx;
	}

	.rfid {
		height: 200rpx;
	}

	.scan-btn {
		flex: 2;
		background-color: #4CAF50;
		color: #000;
		border: none;
		border-radius: 0px;
		padding: 6rpx;
		font-size: 24rpx;
	}

	.rfid-btn {
		flex: 1;
		background-color: #2196F3;
		color: #000;
		border: none;
		border-radius: 0px;
		padding: 6rpx;
		font-size: 24rpx;
	}

	.rfid-btn:disabled {
		background-color: #666;
		color: #999;
	}

	.reset-btn {
		flex: 1;
		color: #000;
		border: none;
		border-radius: 0px;
		padding: 6rpx;
		font-size: 24rpx;
	}

	.box {
		display: flex;
		width: 700rpx;
		height: 390rpx;
		flex-direction: row;
		align-items: center;
		justify-content: center;
	}

	.qr-image {
		width: 400rpx;
		height: 400rpx;
		border-radius: 0px;
		transform: none;
	}

	.container {
		flex: 1;
		display: flex;
		flex-direction: column;
		background-color: #0B0F14;
		padding: 8px;
	}

	.result-container {
		padding-bottom: 8px;
	}

	.section,
	.border-none {
		background-color: #121820;
		border-width: 1px;
		border-style: solid;
		border-color: #34414F;
		border-radius: 8px;
		padding: 16px;
		margin: 8px;
	}

	.pad-none {
		padding: 16px;
	}

	.title {
		color: #F4F7FA;
		font-size: 18px;
		margin-bottom: 16px;
	}

	.info-item {
		height: 40px;
		flex-wrap: nowrap;
		align-items: center;
		margin-bottom: 0px;
		border-bottom-width: 1px;
		border-bottom-style: solid;
		border-bottom-color: #283440;
	}

	.info-item .label {
		width: 112px;
		font-size: 14px;
		color: #A9B4C0;
	}

	.info-item .value,
	.wide-value {
		flex: 1;
		font-family: monospace;
		font-size: 14px;
		color: #F4F7FA;
	}

	.serial-label {
		height: 40px;
		line-height: 40px;
	}

	.info-item .serial-number {
		font-family: monospace;
		font-size: 24px;
		font-weight: 700;
		color: #F5B301;
	}

	.accept-date,
	.manufactureDate,
	.arrivalDate {
		height: 48px;
		padding: 0 16px;
		border-width: 1px;
		border-style: solid;
		border-color: #526170;
		border-radius: 0px;
		background-color: #18212B;
		font-family: monospace;
		font-size: 14px;
		line-height: 40px;
		color: #F4F7FA;
	}

	.no-data {
		flex: 1;
		align-items: center;
		justify-content: center;
		padding: 32px;
	}

	.no-data-text {
		padding: 0px;
		font-size: 18px;
		color: #A9B4C0;
	}

	.button-group {
		margin: 8px;
		gap: 8px;
	}

	.button-group-top {
		position: sticky;
		top: 0px;
		z-index: 10;
		margin-top: 0px;
		background-color: #0B0F14;
	}

	.reset-btn,
	.rfid-btn,
	.scan-btn {
		height: 56px;
		border-radius: 0px;
		padding: 0 16px;
		font-size: 16px;
		font-weight: 600;
		color: #0B0F14;
	}

	.reject-btn {
		background-color: #FF5A5F;
	}

	.approve-btn {
		background-color: #F5B301;
	}

	.box {
		width: 100%;
		height: 224px;
	}

	.qr-image {
		width: 176px;
		height: 176px;
		border-radius: 0px;
		transform: none;
	}
	.page,
	.container,
	.section,
	.button-group,
	.box {
		box-sizing: border-box;
		max-width: 100%;
	}

	.page {
		overflow-x: hidden;
	}

	.box {
		width: 100%;
	}
</style>
