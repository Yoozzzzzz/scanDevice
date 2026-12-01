import { safeSwitchTab } from '../utils/navigation.js';

const BASE_URL = 'http://192.168.6.168:9320/api/v1'; // 基础接口地址
const ABW_URL = 'http://app.aqbz.cn:8085'; // 安标网接口地址
const TIMEOUT = 2000; // 超时时间
const request = (options, address = false) => {
	return new Promise((resolve, reject) => {
		// 设置请求头
		let headers = {
			'Content-Type': 'application/json',
			...options.headers,
		};
		// 添加 token（如果存在）
		const token = uni.getStorageSync('token');
		if (token) {
			headers['Authorization'] = `Bearer ${token}`;
		}
		if (address) {
			uni.request({
				url: ABW_URL + options.url,
				method: options.method || 'GET',
				data: options.data || {},
				// header: headers,
				timeout: options.timeout || TIMEOUT,
				success: (res) => {
					if (res.statusCode === 200) {
						resolve(res.data);
					} else {
						uni.showToast({
							title: res.data.message || '请求失败',
							icon: 'none'
						});
						reject(res);
					}
				},
				fail: (err) => {
					uni.showToast({
						title: '网络错误',
						icon: 'none'
					});
					reject(err);
				},
			});
		} else {
			let url = null 
			if(uni.getStorageSync('url')){
				url = uni.getStorageSync('url')
			}else{
				url = BASE_URL
			}
			console.log('url-----',url)
			uni.request({
				url: url + options.url,
				method: options.method || 'GET',
				data: options.data || {},
				header: headers,
				timeout: options.timeout || TIMEOUT,
				success: (res) => {
					if (res.statusCode === 200 || res.statusCode === 201) {
						resolve(res.data);
					} else if (res.statusCode === 401) {
						// 登录已过期：清除本地登录态并跳回"我的"页
						uni.removeStorageSync('token');
						uni.removeStorageSync('acceptname');
						uni.removeStorageSync('phone');
						uni.showToast({
							title: '登录已过期，请重新登录',
							icon: 'none'
						});
						// mine 是 tabBar 页面，必须用 switchTab，navigateTo 在 App 端会失败
						safeSwitchTab({
							url: '/pages/mine/mine'
						})
						reject(res);
					} else {
						uni.showToast({
							title: res.data.message.message || '请求失败',
							icon: 'none'
						});
						reject(res);
					}
				},
				fail: (err) => {
					console.log('err: ', err);
					uni.showToast({
						title: '网络错误',
						icon: 'none'
					});
					reject(err);
				},
			});

		}
	});
};
export default request;
