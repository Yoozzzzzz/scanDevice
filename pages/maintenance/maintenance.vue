<template>
	<view class="container">
		<!-- <view>
			<text class="item active" @click="change(1)">
				待维护
			</text>
			<text class="item" @click="change(2)">
				维护中
			</text>
		</view> -->
		<view class="uni-list">
			<view class="mode-switch">
				<view class="mode-option" :class="index === current ? 'mode-option-active' : ''"
					v-for="(item, index) in items" :key="item.value" @click="selectMode(index)">
					<text class="mode-text" :class="index === current ? 'mode-text-active' : ''">{{item.name}}</text>
				</view>
			</view>
		</view>
		<scroll-view scroll-top="0" scroll-y="true" class="list" @scrolltolower="loadmore">
			<view class="list-item-head">
				<text class="list-item-text-id">出厂编号</text>
				<text class="list-item-text-epc">名称</text>
				<text class="list-item-text-count">型号</text>
				<text class="list-item-text-date">下次维护时间</text>
			</view>
			<view class="list-item" :class="index%2 == 0 ? 'gray':''" v-for="(item, index) in filterData"
				v-bind:key="item.id" @click="itemClick(item)" @longpress="longTap(item)">
				<text class="list-item-text-id">{{item.serialNumber}}</text>
				<text class="list-item-text-epc">{{formatProductName(item.productName)}}</text>
				<text class="list-item-text-count">{{item.productType}}</text>
				<text class="list-item-text-date"
					:class="isWithin30Days(item.deviceUnit.nextMaintenanceDate)?'noactive':'active'">{{item.deviceUnit.nextMaintenanceDate}}</text>
			</view>

			<!-- 无更多数据提示 -->
			<view class="no-more-container" v-if="!hasMore && dataList.length > 0">
				<text class="no-more-text">没有更多数据了</text>
			</view>
		</scroll-view>
		<view class="maintenance-footer">
			<text class="count-data">设备总数：{{filterData.length}} / {{total}}</text>
			<text class="batch-button" @click="weihu">一键维护当前所有设备</text>
		</view>
	</view>
</template>

<script setup>
	import {
		ref,
		computed
	} from 'vue'
	import {
		onLoad,
		onShow,
		onHide
	} from "@dcloudio/uni-app"
	import {
		getDeviceList,
		getDeviceByRfid,
		batchUpdateDeviceStatus
	} from '../../api/urlList.js'
	import eventManager from '../../utils/eventManager.js'
	import {
		safeNavigateTo,
		safeSwitchTab
	} from '../../utils/navigation.js'
	const dataList = ref([])
	const limit = ref(50)
	const page = ref(1)
	const total = ref(0)

	const items = ref([{
			value: 'code',
			name: '扫描二维码',
			checked: 'true'
		},
		{
			value: 'rfid',
			name: '感应标签'
		}
	])
	const current = ref(0)

	function change(e) {
		console.log('e: ', e);
	}

	function weihu() {
		const ids = filterData.value.map(item => item.id)
		if (!ids.length) return
		uni.showModal({
			content: '是否维护该批次设备？',
			success: (res) => {
				if (res.confirm) {
					batchUpdateDeviceStatus('MAINTAIN', ids).then(res => {
						console.log('res: ', res);
						uni.showToast({
							title: '已添加至维护区'
						})
					}).catch(err => {
							uni.showToast({
								title:'添加失败',
								icon:'error'
							})
							console.log('err: ', err);
						}).finally(()=>{
							uni.showToast({
								title:'未知错误',
								icon:'error'
							})
						})

				}
			}
		})
	}

	function selectMode(index) {
		current.value = index
		eventManager.setMode(index)
	}

	function longTap(ite) {
		uni.showModal({
			content: `您确定要取消维护：${ite.serialNumber}号设备？`,
			success(res) {
				if (res.confirm) {
					// console.log('确认', res);
					dataList.value = dataList.value.filter(item => item.deviceCode != ite.deviceCode)
				}
			}
		})
	}

	function isWithin30Days(inputDate) {
		const now = new Date();
		const date = new Date(inputDate);

		// 计算时间差（毫秒）
		const diff = now - date;

		// 30 天对应的毫秒数
		const thirtyDays = 30 * 24 * 60 * 60 * 1000;

		// 如果 inputDate 在未来，可以取绝对值比较
		return Math.abs(diff) < thirtyDays;
	}

	function itemClick(item) {
		const cacheKey = `device_detail_${Date.now()}`
		try {
			const serializedItem = JSON.stringify(item || {})
			uni.setStorageSync(cacheKey, serializedItem)
			uni.setStorageSync('device_detail_fallback', serializedItem)
			safeNavigateTo({
				url: `/pages/bind/bind?cacheKey=${cacheKey}`,
				fail: () => uni.removeStorageSync(cacheKey)
			})
		} catch (error) {
			console.log('设备详情数据暂存失败', error)
			uni.showToast({
				title: '无法打开设备详情',
				icon: 'none'
			})
		}
	}

	function formatProductName(name) {
		if (name.includes('压缩')) {
			return '压缩氧'
		} else {
			return '化学氧'
		}
	}
	let requestFlag = false
	let hasMore = true

	async function loadmore() {
		// 防止重复请求
		if (requestFlag || !hasMore) {
			console.log('请求中或已无更多数据，跳过')
			return
		}
		requestFlag = true

		try {
			const res = await getDeviceList({
				limit: limit.value,
				page: page.value + 1 // 请求下一页
			})
			// 检查是否还有更多数据
			if (res.data.items.length === 0 || dataList.value.length >= res.data.total) {
				hasMore = false
				uni.showToast({
					mask: true,
					title: '没有更多了',
					icon: 'none'
				})
				return
			}
			// 合并新数据到现有数据
			dataList.value = [...dataList.value, ...res.data.items]
			// 更新分页信息
			page.value = res.data.page
			total.value = res.data.total


		} catch (error) {
			uni.showToast({
				title: '加载失败',
				icon: 'error'
			})
		} finally {
			requestFlag = false
		}
	}

	onShow(() => {
		// 重置分页状态
		page.value = 1
		hasMore = true
		requestFlag = false

		const thirtyDaysLater = new Date();
		thirtyDaysLater.setDate(thirtyDaysLater.getDate() + 30);

		getDeviceList({
			limit: limit.value,
			page: page.value,
			expiryDateFrom: new Date().toISOString().split('T')[0],
			expiryDateTo: thirtyDaysLater.toISOString().split('T')[0]
		}).then(res => {
			dataList.value = res.data.items
			limit.value = res.data.limit
			page.value = res.data.page
			total.value = res.data.total
			// 如果第一页就加载完了所有数据，设置hasMore为false
			if (res.data.items.length < limit.value || dataList.value.length >= res.data.total) {
				hasMore = false
			}
		}).catch(err => {
			uni.showToast({
				title: err.data.message.message,
				icon: 'error'
			})
		})
	})

	let flag = false
	let DEVICECODE = ref('')
	const acceptname = ref('')

	function getCodeFormUrl(url) {
		//  http://124.207.154.87:9999/#/corporate-info?code=376300808500026825MLA1200325PQUD8254
		const match = url.match(/[?&]code=([^&]+)/)
		// console.log('match: ',match[1]);
		return match[1]
	}

	// 设置eventManager的回调函数
	function setupEventManager() {
		eventManager.setCallbacks({
			onScanResult: (barcodeStr) => {
				if (current.value == 1) return
				DEVICECODE.value = getCodeFormUrl(barcodeStr)
				if (!flag) return
				reqData(DEVICECODE.value)
			},
			onInventoryComplete: (epcList) => {
				loadDeviceList().then(res => {
					dataList.value = res.filter(r => r.status === 'fulfilled').map(
						r => r.value.data)
					// console.log('ressss: ', dataList.value);
				}).catch(errrr => {
					console.log('errrr: ', errrr);
				})
			}
		})
	}

	onShow(() => {
		acceptname.value = uni.getStorageSync('acceptname')
		flag = true

		// 初始化eventManager
		console.log('[RFID][maintenance] onShow init')
		console.log('[RFID][maintenance] eventManager.init result', eventManager.init())
		eventManager.setFlag(true)
		eventManager.setMode(current.value)

		// 设置回调函数
		setupEventManager()

		// 初始化二维码扫描，以防扫描服务处于关闭状态，而无法调用扫描
		eventManager.initBarcodeScan()
		// 屏蔽二维码扫描扳机，以便app可以自定义触发
		eventManager.disableBarcodeScanKey()
	})

	async function loadDeviceList() {
		// 从eventManager获取epcList
		const epcList = eventManager.epcList
		const arr = epcList.map(epc => getDeviceByRfid(epc))
		const devices = await Promise.allSettled(arr)
		return devices
	}
	async function reqData(code) {
		try {
			const res = await getDeviceList({
				deviceCode: code.trim()
			})
			if (res.data.items.length !== 0) {
				dataList.value = res.data.items
				// dataList
				uni.showToast({
					title: '查询成功',
					icon: 'success'
				})
			} else {
				throw new Error('未找到')
			}
		} catch (error) {
			uni.showLoading({
				mask: true,
				title: '加载中'
			})
			uni.showModal({
				content: '该设备尚未入库，是否前往入库验收',
				success(res) {
					if (res.confirm) {
						uni.setStorageSync('code', code)
						safeSwitchTab({
							url: '/pages/accept/accept'
						})
					}
				}
			})
			// deviceInfo.value = res.data.data
			uni.hideLoading()
		}
	}

	const filterData = computed(() => {
		const seen = new Set()
		return dataList.value.reduce((acc, item) => {
			if (!seen.has(item.id)) {
				seen.add(item.id)
				acc.push(item)
			}
			return acc
		}, [])
	})
	onHide(() => {
		flag = false
		// 设置eventManager标志位为false
		eventManager.setFlag(false)
	})
</script>

<style scoped>
	.uni-list {
		position: sticky;
		top: 0;
		z-index: 100;
		background-color: #ebebeb;
	}

	.list {
		flex: 1;
		height: 1100rpx;
		background-color: #ebebeb;
	}

	.list-item-head {
		display: flex;
		flex-direction: row;
		background-color: #fff;
		position: sticky;
		top: 0;
		z-index: 100;
	}

	.list-item {
		display: flex;
		flex-direction: row;
		background-color: #fff;
		border-bottom: 1px solid gray;
		padding: 12rpx;
	}

	.gray {
		background-color: #c8c8c8;
	}

	.list-item-text-id {
		width: 90px;
		padding: 8px 5px;
		font-size: 16px;
	}

	.list-item-text-epc {
		width: 60px;
		text-align: center;
		padding: 8px 5px;
		font-size: 16px;
	}

	.list-item-text-count {
		width: 85px;
		padding: 8px 5px;
		font-size: 16px;
		text-align: center;
	}

	.list-item-text-date {
		width: 135px;
		padding: 8px 5px;
		font-size: 16px;
		text-align: center;
	}


	.red {
		background-color: #e38749;
		color: #fff;
	}

	.active {
		color: #00bf00;
	}

	.noactive {
		color: #cc0000;
	}

	.green {
		background-color: #3cb600;
		color: #fff;
	}

	.no-more-container {
		display: flex;
		justify-content: center;
		align-items: center;
		padding: 20rpx;
		background-color: #f5f5f5;
	}

	.no-more-text {
		color: #999;
		font-size: 14px;
	}

	.container {
		flex: 1;
		background-color: #0B0F14;
	}

	.uni-list {
		background-color: #121820;
		border-bottom-width: 1px;
		border-bottom-style: solid;
		border-bottom-color: #34414F;
	}

	.mode-switch {
		flex-direction: row;
		padding: 8px 16px;
		justify-content: space-between;
	}

	.mode-option {
		flex: 1;
		height: 48px;
		flex-direction: row;
		align-items: center;
		justify-content: center;
		padding: 0 16px;
		border-width: 1px;
		border-style: solid;
		border-color: #526170;
		border-radius: 0px;
		color: #F4F7FA;
	}

	.mode-option-active {
		background-color: #F5B301;
		border-color: #F5B301;
	}

	.mode-text {
		font-size: 15px;
		color: #F4F7FA;
	}

	.mode-text-active {
		font-weight: 600;
		color: #0B0F14;
	}

	.list {
		height: 0px;
		flex: 1;
		background-color: #0B0F14;
	}

	.list-item-head,
	.list-item {
		height: 48px;
		background-color: #121820;
		border-bottom-width: 1px;
		border-bottom-style: solid;
		border-bottom-color: #34414F;
		padding: 0px;
		align-items: center;
	}

	.list-item-head {
		background-color: #18212B;
	}

	.gray {
		background-color: #0F151C;
	}

	.list-item-text-id,
	.list-item-text-epc,
	.list-item-text-count,
	.list-item-text-date {
		flex-grow: 0;
		flex-shrink: 0;
		box-sizing: border-box;
		height: 48px;
		padding: 8px;
		font-family: monospace;
		font-size: 13px;
		line-height: 32px;
		text-align: center;
		color: #F4F7FA;
	}

	.list-item-text-id {
		width: 96px;
	}

	.list-item-text-epc,
	.list-item-text-count {
		width: 72px;
	}

	.list-item-text-date {
		width: 136px;
		lines: 1;
		text-overflow: ellipsis;
		overflow: hidden;
	}

	.active {
		color: #32D583;
	}

	.noactive,
	.red {
		background-color: transparent;
		color: #FF5A5F;
	}

	.no-more-container {
		height: 48px;
		padding: 8px 16px;
		background-color: #121820;
	}

	.no-more-text {
		font-family: monospace;
		font-size: 13px;
		color: #A9B4C0;
	}

	.maintenance-footer {
		height: 64px;
		display: flex;
		justify-content: space-between;
		align-items: center;
		flex-direction: row;
		padding: 8px 16px;
		background-color: #121820;
		border-top-width: 1px;
		border-top-style: solid;
		border-top-color: #34414F;
	}

	.count-data {
		font-family: monospace;
		font-size: 14px;
		color: #A9B4C0;
	}

	.batch-button {
		height: 48px;
		padding: 0 16px;
		background-color: #F5B301;
		border-radius: 0px;
		font-size: 14px;
		font-weight: 600;
		line-height: 48px;
		color: #0B0F14;
	}
</style>
