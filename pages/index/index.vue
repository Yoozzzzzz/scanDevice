<template>
	<scroll-view class="page" scroll-y>
		<view class="hero-card">
			<view class="hero-text">
				<text class="hero-title">山东赛福特</text>
				<text class="hero-subtitle">自救器管理系统</text>
				<text v-if="!loading && !fetchError" class="hero-total">设备总量 {{ totalDevicesDisplay }} 台</text>
				<text class="hero-meta">{{ heroMeta }}</text>
			</view>
		</view>

		<view class="action-grid">
			<view v-for="action in quickActions" :key="action.key" class="action-card" @click="handleAction(action)">
				<text class="action-label">{{ action.label }}</text>
				<text class="action-desc">{{ action.desc }}</text>
			</view>
		</view>

		<view v-if="loading" class="loading-state">
			<text class="loading-text">首页数据加载中...</text>
		</view>

		<view v-else>
			<view v-if="fetchError" class="error-state">
				<text class="error-text">{{ fetchError }}</text>
				<view class="retry-button" @click="handleRetry">重新加载</view>
			</view>

			<view v-else>
				<view class="section">
					<view class="section-header">
						<text class="section-title">设备状态分布</text>
						<text class="section-subtitle">总计 {{ totalDevicesDisplay }} 台</text>
					</view>
					<view class="donut-layout">
						<view class="donut-visual">
							<view class="donut-chart" :style="statusDonutStyle"></view>
							<view class="donut-center">
								<text class="donut-center-label">状态</text>
								<text class="donut-center-value">{{ totalDevicesDisplay }}</text>
							</view>
						</view>
						<view class="donut-legend">
							<view class="donut-legend-item" v-for="status in deviceUnitStatsView" :key="status.rawName">
								<view class="donut-swatch" :style="{ backgroundColor: status.barColor }"></view>
								<text class="donut-legend-name">{{ status.name }}</text>
								<text class="donut-legend-value">{{ status.value }} ({{ status.percent }}%)</text>
							</view>
							<text v-if="deviceUnitStatsView.length === 0" class="donut-empty">暂无数据</text>
						</view>
					</view>
				</view>

				<view class="section">
					<view class="section-header">
						<text class="section-title">设备类型占比</text>
						<text class="section-subtitle">类型数 {{ deviceTypeStatsView.length }}</text>
					</view>
					<view class="donut-layout">
						<view class="donut-visual">
							<view class="donut-chart" :style="typeDonutStyle"></view>
							<view class="donut-center">
								<text class="donut-center-label">类型</text>
								<text class="donut-center-value">{{ typeDonutTotal }}</text>
							</view>
						</view>
						<scroll-view class="donut-legend type-donut-legend" scroll-y="true">
							<view class="donut-legend-item" v-for="type in deviceTypeStatsView" :key="type.name">
								<view class="donut-swatch" :style="{ backgroundColor: type.barColor }"></view>
								<text class="donut-legend-name">{{ type.name }}</text>
								<text class="donut-legend-value">{{ type.value }} ({{ type.percent }}%)</text>
							</view>
							<text v-if="deviceTypeStatsView.length === 0" class="donut-empty">暂无数据</text>
						</scroll-view>
					</view>
				</view>

				<view class="section">
					<view class="section-header">
						<text class="section-title">部门配备概览</text>
						<text class="section-subtitle">在岗人员 {{ totalWorkersDisplay }} 人</text>
					</view>
					<view class="department-list">
						<view class="department-card" v-for="dept in departmentStatsView" :key="dept.name"
							:style="{ backgroundColor: dept.backgroundColor, borderColor: dept.borderColor }">
							<view class="department-header">
								<text class="department-name">{{ dept.name }}</text>
								<text class="department-meta">{{ dept.workerCount }} 人</text>
							</view>
							<view class="department-body">
								<text class="department-count" :style="{ color: dept.barColor }">设备
									{{ dept.deviceCount }} 台</text>
								<view class="progress progress-thin">
									<view class="progress-bar"
										:style="{ width: dept.ratio + '%', backgroundColor: dept.barColor }"></view>
								</view>
							</view>
						</view>
					</view>
				</view>

				<view class="section">
					<view class="section-header">
						<text class="section-title">月度进出统计</text>
						<text class="section-subtitle">近 12 个月</text>
					</view>
					<view class="monthly-list">
						<view class="monthly-item" v-for="month in monthlyStatsView" :key="month.label">
							<view class="monthly-top">
								<text class="monthly-label">{{ month.label }}</text>
								<text class="monthly-total">{{ month.total }} 台</text>
							</view>
							<view class="monthly-compare-bar" v-if="month.total > 0">
								<view class="compare-segment compare-in"
									:style="{ width: month.inPercent + '%', backgroundColor: '#1677FF' }">
									<text v-if="month.inCount > 0" class="compare-text">{{ month.inCount }} ({{ month.inPercent }}%)</text>
								</view>
								<view class="compare-segment compare-out"
									:style="{ width: month.outPercent + '%', backgroundColor: '#F59E0B'}">
									<text v-if="month.outCount > 0" class="compare-text">{{ month.outCount }} ({{ month.outPercent }}%)</text>
								</view>
							</view>
							<view class="monthly-compare-bar empty" v-else>
								<text class="compare-text-empty">本月暂无出入库记录</text>
							</view>
							<view class="monthly-legend">
								<view class="legend-item">
									<view class="legend-dot legend-in"></view>
									<text class="legend-text">入库 {{ month.inCount }}</text>
								</view>
								<view class="legend-item">
									<view class="legend-dot legend-out"></view>
									<text class="legend-text">出库 {{ month.outCount }}</text>
								</view>
							</view>
						</view>
					</view>
				</view>
			</view>
		</view>
	</scroll-view>
</template>

<script setup>
	import {
		ref,
		computed
	} from 'vue'
	import {
		onShow
	} from '@dcloudio/uni-app'
	import {
		dashboard
	} from '../../api/urlList.js'
	import {
		safeNavigateTo,
		safeSwitchTab
	} from '../../utils/navigation.js'

	const loading = ref(true)
	const fetchError = ref('')
	const dashboardPayload = ref({
		deviceBasicInfoStats: {},
		deviceUnitStats: [],
		deviceTypeStats: [],
		departmentStats: {},
		monthlyInventoryStats: []
	})
	const lastTimestamp = ref('')

	const quickActions = [{
			key: 'placement',
			label: '连续上柜',
			desc: '扫码进下一门 · 可离线',
			url: '/pages/placement/placement'
		}, {
			key: 'rfid',
			label: '按柜补扫 RFID',
			desc: '离线采集 · 按柜上传',
			url: '/pages/rfid/rfid'
		}, {
			key: 'device',
			label: '查询设备',
			desc: '快速跳转设备列表',
			badge: '高频',
			type: 'switchTab',
			url: '/pages/device/device'
		},
		{
			key: 'accept',
			label: '验收设备',
			desc: '执行入库验收流程',
			badge: '入库',
			type: 'switchTab',
			url: '/pages/accept/accept'
		},
		{
			key: 'maintenance',
			label: '维护设备',
			desc: '设备保养与报修',
			badge: '维护',
			type: 'navigateTo',
			url: '/pages/maintenance/maintenance'
		},
		{
			key: 'settings',
			label: 'RFID 功率',
			desc: '绑定与盘点分别设置',
			url: '/pages/set/set'
		}, {
			key: 'help',
			label: '帮助中心',
			desc: '查看使用指南',
			badge: '指引',
			type: 'navigateTo',
			url: '/pages/help/help'
		}
	]

	onShow(() => {
		fetchDashboard()
	})

	const handleAction = (action) => {
		if (!action || !action.url) {
			return
		}
		if (action.type === 'switchTab') {
			safeSwitchTab({
				url: action.url
			})
			return
		}
		safeNavigateTo({
			url: action.url,
			fail: () => {
				uni.showToast({
					title: '页面跳转失败',
					icon: 'none'
				})
			}
		})
	}

	const statusNameMap = {
		IN: '在库',
		OUT: '出库',
		MAINTAIN: '维护',
		SCRAPPED: '报废',
		LOST: '丢失'
	}

	const statusColorMap = {
		IN: {
			backgroundColor: '#FFFFFF',
			borderColor: '#E2E8F0',
			barColor: '#1677FF'
		},
		OUT: {
			backgroundColor: '#FFFFFF',
			borderColor: '#E2E8F0',
			barColor: '#F59E0B'
		},
		MAINTAIN: {
			backgroundColor: '#FFFFFF',
			borderColor: '#E2E8F0',
			barColor: '#8B5CF6'
		},
		SCRAPPED: {
			backgroundColor: '#FFFFFF',
			borderColor: '#E2E8F0',
			barColor: '#DC2626'
		},
		LOST: {
			backgroundColor: '#FFFFFF',
			borderColor: '#E2E8F0',
			barColor: '#8B5CF6'
		},
		default: {
			backgroundColor: '#FFFFFF',
			borderColor: '#E2E8F0',
			barColor: '#64748B'
		}
	}

	const typePalette = ['#1677FF', '#16A34A', '#F59E0B', '#8B5CF6', '#DC2626', '#64748B']
	const departmentPalette = ['#16A34A', '#1677FF', '#F59E0B', '#8B5CF6', '#DC2626', '#64748B']

	const hexToRgba = (hex, alpha = 1) => {
		if (!hex) return `rgba(0,0,0,${alpha})`
		let normalized = hex.replace('#', '')
		if (normalized.length === 3) {
			normalized = normalized.split('').map(char => char + char).join('')
		}
		const bigint = parseInt(normalized, 16)
		const r = (bigint >> 16) & 255
		const g = (bigint >> 8) & 255
		const b = bigint & 255
		return `rgba(${r}, ${g}, ${b}, ${alpha})`
	}

	const formatNumber = (value) => {
		if (value === undefined || value === null) {
			return '0'
		}
		const numberValue = Number(value)
		if (Number.isNaN(numberValue)) {
			return '0'
		}
		return numberValue.toLocaleString('zh-CN')
	}

	const fetchDashboard = async () => {
		loading.value = true
		fetchError.value = ''
		try {
			const res = await dashboard()
			if (res.code !== 200) {
				throw new Error(res.message || '仪表盘数据获取失败')
			}
			dashboardPayload.value = {
				deviceBasicInfoStats: res.data?.deviceBasicInfoStats || {},
				deviceUnitStats: res.data?.deviceUnitStats || [],
				deviceTypeStats: res.data?.deviceTypeStats || [],
				departmentStats: res.data?.departmentStats || {},
				monthlyInventoryStats: res.data?.monthlyInventoryStats || []
			}
			lastTimestamp.value = res.timestamp || ''
		} catch (error) {
			console.log('仪表盘加载失败', error)
			fetchError.value = error?.message || '仪表盘数据加载失败'
		} finally {
			loading.value = false
		}
	}

	const basicInfo = computed(() => dashboardPayload.value.deviceBasicInfoStats || {})
	const totalDevices = computed(() => Number(basicInfo.value.totalDevices) || 0)
	const totalWorkers = computed(() => Number(basicInfo.value.totalWorkers) || 0)
	const averageDevicesPerWorker = computed(() => {
		if (!totalWorkers.value) {
			return '0.0'
		}
		return (totalDevices.value / totalWorkers.value).toFixed(1)
	})

	const totalDevicesDisplay = computed(() => formatNumber(totalDevices.value))
	const totalWorkersDisplay = computed(() => formatNumber(totalWorkers.value))

	const lastUpdateDisplay = computed(() => {
		if (!lastTimestamp.value) {
			return '数据更新时间 --'
		}
		return `数据更新时间 ${lastTimestamp.value}`
	})

	const heroMeta = computed(() => {
		if (loading.value) {
			return '仪表盘数据加载中...'
		}
		if (fetchError.value) {
			return fetchError.value
		}
		return lastUpdateDisplay.value
	})

	const summaryCards = computed(() => {
		const info = basicInfo.value
		const warningCount = (Number(info.expiringSoonDevices) || 0) + (Number(info.expiredDevices) || 0)
		return [{
				key: 'totalDevices',
				label: '设备总量',
				value: formatNumber(totalDevices.value),
				desc: `未绑定 ${formatNumber(info.unboundDevices ?? 0)} 台`,
				badge: '总览',
				badgeType: 'primary'
			},
			{
				key: 'inStockDevices',
				label: '在库设备',
				value: formatNumber(info.inStockDevices ?? 0),
				desc: `出库 ${formatNumber(info.outStockDevices ?? 0)} 台`,
				badge: '库存',
				badgeType: 'info'
			},
			{
				key: 'maintenanceDevices',
				label: '维护中',
				value: formatNumber(info.maintenanceDevices ?? 0),
				desc: `报废 ${formatNumber(info.scrappedDevices ?? 0)} 台`,
				badge: '维护',
				badgeType: 'warning'
			},
			{
				key: 'safety',
				label: '有效期预警',
				value: formatNumber(warningCount),
				desc: `已过期 ${formatNumber(info.expiredDevices ?? 0)} 台`,
				badge: warningCount > 0 ? '预警' : '正常',
				badgeType: warningCount > 0 ? 'danger' : 'success'
			},
			{
				key: 'workers',
				label: '在岗人员',
				value: formatNumber(totalWorkers.value),
				desc: `人均 ${averageDevicesPerWorker.value} 台`,
				badge: '人员',
				badgeType: 'info'
			}
		]
	})

	const deviceUnitStatsView = computed(() => {
		const list = dashboardPayload.value.deviceUnitStats || []
		const total = list.reduce((sum, item) => sum + (Number(item.value) || 0), 0)
		return list.map((item) => {
			const value = Number(item.value) || 0
			const color = statusColorMap[item.name] || statusColorMap.default
			return {
				rawName: item.name || '',
				name: statusNameMap[item.name] || item.name || '未知',
				value,
				percent: total > 0 ? Math.round((value / total) * 100) : 0,
				backgroundColor: color.backgroundColor,
				borderColor: color.borderColor,
				barColor: color.barColor
			}
		})
	})

	const deviceTypeStatsView = computed(() => {
		const list = dashboardPayload.value.deviceTypeStats || []
		const total = list.reduce((sum, item) => sum + (Number(item.value) || 0), 0)
		return list.map((item, index) => {
			const value = Number(item.value) || 0
			const color = typePalette[index % typePalette.length]
			return {
				name: item.name || '未知类型',
				value,
				percent: total > 0 ? Math.round((value / total) * 100) : 0,
				barColor: color,
				backgroundColor: '#FFFFFF',
				borderColor: '#E2E8F0'
			}
		})
	})

	const typeDonutTotal = computed(() => {
		return formatNumber(deviceTypeStatsView.value.reduce((sum, item) => sum + item.value, 0))
	})

	const donutStyle = (entries) => {
		const total = entries.reduce((sum, item) => sum + item.value, 0)
		if (!total) {
			return { background: '#E2E8F0' }
		}
		let degree = 0
		const stops = entries.filter(item => item.value > 0).map(item => {
			const nextDegree = degree + item.value / total * 360
			const stop = `${item.barColor} ${degree}deg ${nextDegree}deg`
			degree = nextDegree
			return stop
		})
		return { background: `conic-gradient(from -90deg, ${stops.join(', ')})` }
	}

	const statusDonutStyle = computed(() => donutStyle(deviceUnitStatsView.value))
	const typeDonutStyle = computed(() => donutStyle(deviceTypeStatsView.value))

	const departmentStatsView = computed(() => {
		const stats = dashboardPayload.value.departmentStats || {}
		const names = stats.departmentNameList || []
		const workers = stats.workerCountList || []
		const devices = stats.deviceCountList || []
		return names.map((name, index) => {
			const worker = Number(workers[index]) || 0
			const device = Number(devices[index]) || 0
			const color = departmentPalette[index % departmentPalette.length]
			return {
				name: name || '未命名部门',
				workerCount: worker,
				deviceCount: device,
				ratio: worker > 0 ? Math.min(Math.round((device / worker) * 100), 100) : 0,
				barColor: color,
				backgroundColor: '#FFFFFF',
				borderColor: '#E2E8F0'
			}
		})
	})

	const monthlyStatsView = computed(() => {
		const list = dashboardPayload.value.monthlyInventoryStats || []
		return list.map(item => {
			const inCount = Number(item.inCount) || 0
			const outCount = Number(item.outCount) || 0
			const total = inCount + outCount
			return {
				label: `${item.month}月`,
				inCount,
				outCount,
				total,
				inPercent: total > 0 ? Math.round((inCount / total) * 100) : 0,
				outPercent: total > 0 ? Math.round((outCount / total) * 100) : 0
			}
		})
	})

	const handleRetry = () => {
		if (!loading.value) {
			fetchDashboard()
		}
	}
</script>

<style>
	.page {
		flex: 1;
		width: 100%;
		height: 100%;
		box-sizing: border-box;
		overflow-x: hidden;
		background-color: #FFFFFF;
		padding: 32rpx 40rpx 10rpx;
	}

	.hero-card {
		background-color: #1677FF;
		border-radius: 8px;
		padding: 48rpx;
		flex-direction: row;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 32rpx;
	}


	.hero-text {
		flex: 1;
	}

	.hero-title {
		font-size: 48rpx;
		font-weight: 700;
		color: #ffffff;
		margin-bottom: 12rpx;
	}

	.hero-subtitle {
		font-size: 28rpx;
		color: rgba(255, 255, 255, 0.85);
		margin-bottom: 24rpx;
	}

	.hero-total {
		font-size: 40rpx;
		font-weight: 600;
		color: #ffffff;
		margin-bottom: 20rpx;
	}

	.hero-meta {
		font-size: 24rpx;
		color: rgba(255, 255, 255, 0.85);
	}

	.hero-illustration {
		width: 160rpx;
		height: 160rpx;
		margin-left: 24rpx;
		opacity: 0.85;
	}

	.loading-state,
	.error-state {
		background-color: #ffffff;
		border-radius: 8px;
		padding: 80rpx 40rpx;
		align-items: center;
		justify-content: center;
		margin-bottom: 32rpx;
	}

	.loading-text {
		font-size: 28rpx;
		color: #64748B;
	}

	.error-text {
		font-size: 28rpx;
		color: #DC2626;
		margin-bottom: 32rpx;
		text-align: center;
	}

	.retry-button {
		background-color: #1677FF;
		color: #ffffff;
		padding: 20rpx 60rpx;
		border-radius: 0px;
		font-size: 28rpx;
	}

	.summary-section {
		display: flex;
		flex-direction: row;
		flex-wrap: wrap;
		justify-content: space-between;
		margin-bottom: 32rpx;
	}

	.summary-card {
		width: 48%;
		min-width: 320rpx;
		background-color: #ffffff;
		border-radius: 8px;
		padding: 32rpx;
		margin-bottom: 24rpx;
		display: flex;
		flex-direction: column;
	}

	.summary-card-header {
		display: flex;
		flex-direction: row;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 24rpx;
	}

	.summary-label {
		font-size: 28rpx;
		color: #64748B;
	}

	.summary-badge {
		padding: 8rpx 20rpx;
		border-radius: 0px;
		font-size: 22rpx;
		color: #ffffff;
	}

	.badge-primary {
		background-color: #1677FF;
	}

	.badge-info {
		background-color: #60A5FA;
	}

	.badge-warning {
		background-color: #f59e0b;
	}

	.badge-success {
		background-color: #16A34A;
	}

	.badge-danger {
		background-color: #DC2626;
	}

	.summary-value {
		font-size: 44rpx;
		font-weight: 600;
		color: #1F2937;
		margin-bottom: 12rpx;
	}

	.summary-desc {
		font-size: 24rpx;
		color: #64748B;
	}

	.section {
		background-color: #ffffff;
		border-radius: 8px;
		padding: 32rpx;
		margin-bottom: 32rpx;
	}

	.section-header {
		display: flex;
		flex-direction: row;
		align-items: center;
		justify-content: space-between;
		width: 100%;
		min-width: 0;
		margin-bottom: 24rpx;
	}

	.section-title {
		flex: 1;
		font-size: 32rpx;
		font-weight: 600;
		color: #1F2937;
		min-width: 0;
	}

	.section-subtitle {
		font-size: 24rpx;
		color: #64748B;
		white-space: nowrap;
		margin-left: 12px;
	}

	.status-list {
		display: flex;
		flex-direction: column;
		gap: 20rpx;
	}

	.status-item {
		display: flex;
		flex-direction: column;
		padding: 24rpx;
		border-radius: 8px;
		border-width: 1rpx;
		border-style: solid;
		margin: 10rpx 0;
	}

	.status-head {
		display: flex;
		flex-direction: row;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 12rpx;
	}

	.status-name {
		font-size: 28rpx;
		color: #1F2937;
	}

	.status-count {
		font-size: 26rpx;
		color: #64748B;
	}

	.progress {
		height: 16rpx;
		background-color: #EAF3FF;
		border-radius: 0px;
		overflow: hidden;
		margin-bottom: 12rpx;
	}

	.progress-bar {
		height: 100%;
		border-radius: 0px;
	}

	.status-percent {
		font-size: 22rpx;
		color: #64748B;
	}

	.progress-thin {
		height: 12rpx;
	}

	.type-list {
		display: flex;
		flex-direction: column;
		gap: 20rpx;
	}

	.type-card {
		display: flex;
		flex-direction: column;
		padding: 24rpx;
		border-radius: 8px;
		border-width: 1rpx;
		border-style: solid;
		margin: 10rpx 0;
	}

	.type-card-head {
		display: flex;
		flex-direction: row;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 12rpx;
	}

	.type-name {
		font-size: 28rpx;
		color: #1F2937;
	}

	.type-count {
		font-size: 26rpx;
		color: #64748B;
	}

	.department-list {
		display: flex;
		flex-direction: column;
		gap: 20rpx;
	}

	.department-card {
		border-radius: 8px;
		padding: 24rpx;
		border-width: 1rpx;
		border-style: solid;
		margin: 10rpx 0;
	}

	.department-body {
		display: flex;
		flex-direction: column;
		gap: 12rpx;
	}

	.department-header {
		display: flex;
		flex-direction: row;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 16rpx;
	}

	.department-name {
		font-size: 28rpx;
		color: #1F2937;
	}

	.department-meta {
		font-size: 24rpx;
		color: #64748B;
	}

	.department-count {
		font-size: 26rpx;
		margin-bottom: 12rpx;
	}

	.action-grid {
		display: flex;
		flex-direction: row;
		flex-wrap: wrap;
		justify-content: space-between;
		row-gap: 24rpx;
		column-gap: 24rpx;
	}

	.action-card {
		flex: 2;
		height: 220rpx;
		border-radius: 8px;
		padding: 32rpx 28rpx;
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		justify-content: space-between;
		border: 1rpx solid transparent;
		margin: 10rpx;
		box-sizing: border-box;
		transition: none;
	}

	.action-card:active {
		transform: none;
	}

	.action-head {
		display: flex;
		flex-direction: row;
		align-items: center;
		justify-content: space-between;
		flex: 1;
	}

	.action-icon-wrap {
		width: 80rpx;
		height: 80rpx;
		border-radius: 8px;
		background-color: rgba(47, 133, 252, 0.12);
		align-items: center;
		justify-content: center;
		display: flex;
		margin: 10rpx;
	}

	.action-icon {
		font-size: 48rpx;
	}

	.action-badge {
		font-size: 22rpx;
		padding: 8rpx 20rpx;
		border-radius: 0px;
		border-width: 1rpx;
		border-style: solid;
	}

	.action-body {
		display: flex;
		flex-direction: column;
		gap: 12rpx;
		flex: 1;
	}

	.action-body text {
		line-height: 36rpx;
	}

	.action-label {
		font-size: 30rpx;
		font-weight: 600;
		color: #1F2937;
	}

	.action-label-row {
		display: flex;
		flex-direction: row;
		align-items: center;
		gap: 16rpx;
	}

	.action-chip {
		font-size: 22rpx;
		color: #1677FF;
		background-color: rgba(47, 133, 252, 0.12);
		padding: 6rpx 16rpx;
		border-radius: 0px;
	}

	.action-desc {
		font-size: 24rpx;
		color: #64748B;
	}

	.monthly-list {
		display: flex;
		flex-direction: column;
		gap: 16rpx;
	}

	.monthly-item {
		border-radius: 8px;
		padding: 24rpx;
		border: 1rpx solid #E2E8F0;
		background-color: #F8FAFC;
		margin: 10rpx 0;
	}

	.monthly-top {
		display: flex;
		flex-direction: row;
		align-items: center;
		justify-content: space-between;
		margin-bottom: 16rpx;
	}

	.monthly-label {
		font-size: 28rpx;
		color: #1F2937;
	}

	.monthly-total {
		font-size: 26rpx;
		color: #64748B;
	}

	.monthly-compare-bar {
		display: flex;
		flex-direction: row;
		height: 40rpx;
		border-radius: 8px;
		overflow: hidden;
		margin-bottom: 16rpx;
	}

	.monthly-compare-bar.empty {
		background-color: #f0f0f0;
		align-items: center;
		justify-content: center;
	}

	.compare-segment {
		display: flex;
		height: 100%;
		flex: none;
		justify-content: center;
		align-items: center;
	}

	.compare-in {
		margin-right: 2rpx;
	}

	.compare-out {
		margin-left: 2rpx;
	}

	.compare-text {
		font-size: 22rpx;
		color: #ffffff;
		text-align: center;
	}

	.compare-text-empty {
		font-size: 22rpx;
		color: #999;
	}

	.monthly-legend {
		flex-direction: row;
		justify-content: space-around;
	}

	.legend-item {
		flex-direction: row;
		align-items: center;
	}

	.legend-dot {
		width: 16rpx;
		height: 16rpx;
		border-radius: 0px;
		margin-right: 8rpx;
	}

	.legend-text {
		font-size: 22rpx;
		color: #64748B;
	}

	/* Industrial PDA dark theme */
	.page {
		background-color: #FFFFFF;
		padding: 16px;
	}

	.hero-card {
		background-color: #FFFFFF;
		background-image: none;
		border-width: 1px;
		border-style: solid;
		border-color: #E2E8F0;
		border-radius: 8px;
		padding: 24px;
		margin-bottom: 16px;
	}

	.hero-text {
		width: 100%;
		min-width: 0;
	}

	.hero-title {
		display: block;
		font-size: 24px;
		color: #1F2937;
		margin-bottom: 8px;
	}

	.hero-subtitle {
		display: block;
		font-size: 16px;
		color: #64748B;
		margin-bottom: 16px;
	}

	.hero-total {
		display: block;
		width: 100%;
		max-width: 100%;
		font-family: monospace;
		font-size: 24px;
		line-height: 32px;
		color: #1677FF;
		white-space: normal;
		word-break: break-all;
		margin-bottom: 8px;
	}

	.hero-meta {
		display: block;
		max-width: 100%;
		font-family: monospace;
		font-size: 14px;
		color: #64748B;
	}

	.loading-state,
	.error-state {
		background-color: #FFFFFF;
		border-width: 1px;
		border-style: solid;
		border-color: #E2E8F0;
		border-radius: 8px;
		padding: 32px 16px;
		margin-bottom: 16px;
	}

	.loading-text {
		font-size: 16px;
		color: #64748B;
	}

	.error-text {
		font-size: 16px;
		color: #DC2626;
		margin-bottom: 16px;
	}

	.retry-button {
		height: 48px;
		padding: 0 24px;
		background-color: #1677FF;
		border-radius: 0px;
		font-size: 16px;
		font-weight: 600;
		color: #FFFFFF;
		align-items: center;
		justify-content: center;
	}

	.summary-section {
		display: flex;
		flex-direction: row;
		flex-wrap: wrap;
		justify-content: space-between;
		margin-bottom: 0px;
	}

	.summary-card {
		width: 48%;
		min-width: 0px;
		flex-grow: 0;
		flex-shrink: 0;
		flex-basis: auto;
		box-sizing: border-box;
		background-color: #FFFFFF;
		border-width: 1px;
		border-style: solid;
		border-color: #E2E8F0;
		border-radius: 8px;
		padding: 16px;
		margin-bottom: 16px;
		box-shadow: none;
	}

	.summary-card-header {
		margin-bottom: 16px;
	}

	.summary-label,
	.summary-desc,
	.section-subtitle,
	.department-meta,
	.action-desc,
	.legend-text {
		color: #64748B;
	}

	.summary-label {
		font-size: 14px;
		color: #1F2937;
	}

	.summary-badge,
	.action-badge {
		padding: 8px;
		border-radius: 0px;
		font-size: 12px;
		font-weight: 600;
		color: #FFFFFF;
		background-color: #1677FF;
		border-color: #1677FF;
	}

	.badge-primary,
	.badge-info,
	.badge-warning {
		background-color: #1677FF;
	}

	.badge-success {
		background-color: #16A34A;
	}

	.badge-danger {
		background-color: #DC2626;
	}

	.summary-value {
		font-family: monospace;
		font-size: 24px;
		color: #1F2937;
		margin-bottom: 8px;
	}

	.summary-desc {
		font-family: monospace;
		font-size: 13px;
		color: #64748B;
	}

	.section {
		background-color: #FFFFFF;
		border-width: 1px;
		border-style: solid;
		border-color: #E2E8F0;
		border-radius: 8px;
		padding: 16px;
		margin-bottom: 16px;
		box-shadow: none;
	}

	.section-header {
		margin-bottom: 16px;
	}

	.section-title {
		font-size: 18px;
		color: #1F2937;
	}

	.section-subtitle {
		font-family: monospace;
		font-size: 13px;
		color: #64748B;
	}

	.status-list,
	.type-list,
	.department-list,
	.monthly-list {
		gap: 0px;
	}

	.donut-layout {
		display: flex;
		flex-direction: row;
		align-items: center;
		width: 100%;
		height: 144px;
	}

	.donut-visual {
		position: relative;
		width: 144px;
		height: 144px;
		flex-grow: 0;
		flex-shrink: 0;
		flex-basis: auto;
	}

	.donut-canvas {
		width: 144px;
		height: 144px;
	}

	.donut-chart {
		width: 144px;
		height: 144px;
		border-radius: 50%;
	}


	.donut-fallback {
		width: 144px;
		height: 144px;
		align-items: center;
		justify-content: center;
		background-color: #E2E8F0;
	}

	.donut-fallback-text {
		font-size: 12px;
		color: #64748B;
		text-align: center;
	}

	.donut-center {
		position: absolute;
		left: 32px;
		top: 32px;
		width: 80px;
		height: 80px;
		align-items: center;
		justify-content: center;
		background-color: #FFFFFF;
		border-radius: 50%;
	}

	.donut-center-label {
		font-size: 12px;
		color: #64748B;
		line-height: 18px;
	}

	.donut-center-value {
		font-family: monospace;
		font-size: 18px;
		color: #1F2937;
		line-height: 24px;
	}

	.donut-legend {
		flex: 1;
		min-width: 0px;
		margin-left: 16px;
	}

	.type-donut-legend {
		height: 144px;
		max-height: 144px;
		align-self: stretch;
		overflow: hidden;
	}

	.donut-legend-item {
		height: 40px;
		flex-shrink: 0;
		flex-direction: row;
		align-items: center;
	}

	.donut-swatch {
		width: 12px;
		height: 12px;
		flex-grow: 0;
		flex-shrink: 0;
		border-radius: 0px;
		margin-right: 8px;
	}

	.donut-legend-name {
		flex: 1;
		min-width: 0px;
		font-size: 14px;
		color: #1F2937;
		lines: 1;
		text-overflow: ellipsis;
	}

	.donut-legend-value {
		font-family: monospace;
		font-size: 12px;
		color: #64748B;
		margin-left: 8px;
	}

	.donut-empty {
		font-size: 14px;
		color: #64748B;
	}

	.status-item,
	.type-card,
	.department-card,
	.monthly-item {
		background-color: #FFFFFF;
		border-width: 1px;
		border-style: solid;
		border-color: #E2E8F0;
		border-radius: 8px;
		padding: 16px;
		margin: 0 0 8px 0;
	}

	.status-head,
	.type-card-head {
		margin-bottom: 8px;
	}

	.status-name,
	.type-name,
	.department-name,
	.monthly-label {
		font-size: 15px;
		color: #1F2937;
	}

	.status-count,
	.status-percent,
	.type-count,
	.department-count,
	.department-meta,
	.monthly-total,
	.compare-text,
	.compare-text-empty,
	.legend-text {
		font-family: monospace;
	}

	.status-count,
	.type-count,
	.department-count,
	.monthly-total {
		font-size: 14px;
	}

	.status-percent,
	.compare-text,
	.compare-text-empty,
	.legend-text {
		font-size: 12px;
	}

	.progress,
	.progress-bar,
	.monthly-compare-bar {
		border-radius: 0px;
	}

	.progress {
		height: 8px;
		background-color: #E2E8F0;
		margin-bottom: 8px;
	}

	.progress-thin {
		height: 8px;
	}

	.department-header {
		margin-bottom: 8px;
	}

	.department-body {
		gap: 8px;
	}

	.department-count {
		margin-bottom: 8px;
	}

	.action-grid {
		display: flex;
		flex-direction: row;
		flex-wrap: wrap;
		justify-content: space-between;
		row-gap: 0px;
		column-gap: 0px;
	}

	.action-card {
		width: 48%;
		flex-grow: 0;
		flex-shrink: 0;
		flex-basis: auto;
		box-sizing: border-box;
		display: flex;
		flex-direction: column;
		justify-content: center;
		min-height: 88px;
		height: auto;
		background-color: #FFFFFF;
		border-width: 1px;
		border-style: solid;
		border-color: #E2E8F0;
		border-radius: 0px;
		padding: 16px;
		margin: 0 0 16px 0;
		transition: none;
		box-shadow: none;
	}

	.action-card:active {
		background-color: #F1F5F9;
		transform: none;
	}

	.action-head {
		width: 100%;
		flex-grow: 0;
		flex-shrink: 0;
		flex-basis: auto;
		justify-content: flex-end;
		margin-bottom: 16px;
	}

	.action-body {
		gap: 8px;
	}

	.action-body text {
		line-height: 24px;
	}

	.action-label {
		font-size: 16px;
		color: #1F2937;
		lines: 2;
		text-overflow: clip;
	}

	.action-desc {
		font-size: 13px;
		color: #64748B;
		lines: 2;
		text-overflow: clip;
	}

	.monthly-top,
	.monthly-compare-bar {
		margin-bottom: 16px;
	}

	.monthly-compare-bar {
		height: 32px;
		background-color: #E2E8F0;
	}

	.monthly-compare-bar.empty {
		background-color: #E2E8F0;
	}

	.compare-in,
	.compare-out {
		margin: 0px;
	}

	.compare-text {
		color: #FFFFFF;
	}

	.compare-text-empty {
		color: #64748B;
	}

	.legend-dot {
		width: 8px;
		height: 8px;
		border-radius: 0px;
		margin-right: 8px;
	}

	.legend-in {
		background-color: #1677FF;
	}

	.legend-out {
		background-color: #F59E0B;
	}
</style>
