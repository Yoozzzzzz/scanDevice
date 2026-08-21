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
export const getDeviceList = (params) => {
	return request({
		url: '/devices',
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
// weihu 
export const batchUpdateDeviceStatus = (status, ids) => {
	return request({
		url: `/devices/units/batch-update-status/${status}`,
		data: {
			unitIds: ids
		},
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
export const getDeviceByRfid = (rfidTag) => {
	return request({
		url: `/devices/rfid/${rfidTag}`,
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