import request from "./index.js";

// login 
export const loginApi = (data) => {
	return request({
		url: '/auth/login',
		data,
		method: 'POST'
	})
}

// getDeviceList
export const getDeviceList = (params, silent = false) => {
	return request({
		url: '/devices',
		silent,
		data: params,
		method: 'GET'
	})
}
// BIND
export const bindingDeviceRfid = (data) => {
	return request({
		url: `/devices/${data.id}/unit`,
		data: {
			rfidTag1: data.rfidTag1,
			rfidTag2: data.rfidTag2
		},
		method: 'PUT'
	})
}
export const batchUpdateDeviceStatus = (status, ids) => {
	const data = { unitIds: ids }
	if (status === 'SCRAPPED') data.remake = 'pda现场确认'
	return request({
		url: `/devices/units/batch-update-status/${status}`,
		data,
		method: 'PUT'
	})
}


// 安标网登录
export const loginABW = (data) => {
	return request({
		url: '/coalmine/coalcorpuser/coalUserLogin',
		data,
		method: 'POST'
	}, true)
}

// 根据rfid查询设备信息
export const getDeviceByRfid = (rfidTag, silent = false) => {
	return request({
		url: `/devices/rfid/${rfidTag}`,
		silent,
		method: 'GET'
	})
}

// 验收设备
export const addDevice = (data) => {
	return request({
		url: '/devices',
		data,
		method: 'POST'
	})

}
// 数据大屏
export const dashboard = () => {
	return request({
		url: '/dashboard'
	})
}

export const currentProfile = () => request({ url: '/auth/profile' })
export const cabinetList = page => request({ url: '/cabinets', data: { page, limit: 100 } })
export const placementCodes = () => request({
	url: '/binding-management/assets/scan-index', data: { view: 'devices' }, silent: true, timeout: 15000
})
export const uploadPlacements = data => request({
	url: '/binding-management/assets/scan-batch', method: 'POST', data, timeout: 30000
})
export const downloadCabinet = data => request({
	url: '/binding-management/rfid-tasks', method: 'POST', data, timeout: 15000
})
export const uploadCabinet = (id, data) => request({
	url: `/binding-management/rfid-tasks/${id}/upload`, method: 'POST', data, timeout: 30000
})
export const addRfidTag = data => request({
	url: '/binding-management/rfid-tag', method: 'POST', data, timeout: 15000
})
export const requestResult = id => request({ url: '/issuance/requests/' + id })
export const refreshDevice = id => request({ url: `/devices/${id}` })
