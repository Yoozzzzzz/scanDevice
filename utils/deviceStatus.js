import { batchUpdateDeviceStatus } from '../api/urlList.js'

export function confirmDeviceStatus(status, devices, onUpdated) {
	if (!devices.length || !['MAINTAIN', 'SCRAPPED'].includes(status)) return
	const ids = devices.map(item => item.deviceUnit?.id)
	const updated = new Set(ids)
	if (updated.size !== ids.length || ids.some(id => !Number.isSafeInteger(id) || id <= 0)) {
		uni.showToast({ title: '设备单元信息异常，请刷新后重试', icon: 'none' })
		return
	}

	const scrap = status === 'SCRAPPED'
	uni.showModal({
		content: scrap ? '是否报废该设备？' : `是否将这 ${ids.length} 台设备添加至维护区？`,
		success: async ({ confirm }) => {
			if (!confirm) return
			try {
				const response = await batchUpdateDeviceStatus(status, ids)
				const { successCount, failedIds } = response?.data || {}
				if (Array.isArray(failedIds)) {
					for (const id of failedIds) updated.delete(id)
				}
				if (!Array.isArray(failedIds) || successCount !== updated.size ||
					successCount + failedIds.length !== ids.length) {
					uni.showToast({ title: '结果待核实，请刷新设备状态', icon: 'none' })
					return
				}
				if (successCount === 0) {
					uni.showToast({ title: scrap ? '报废失败' : '维护操作失败', icon: 'none' })
					return
				}
				if (failedIds.length) {
					uni.showToast({ title: `成功 ${successCount} 台，失败 ${failedIds.length} 台`, icon: 'none' })
				} else {
					uni.showToast({ title: scrap ? '设备已报废' : '已添加至维护区', icon: 'success' })
				}
				onUpdated(updated)
			} catch (error) {
				// 请求层已提示网络、登录或权限错误。
				console.error('设备状态更新失败', error)
			}
		}
	})
}
