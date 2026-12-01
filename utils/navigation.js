let isNavigating = false
let pendingTimer = null
let watchdogTimer = null

function clearWatchdog() {
	if (watchdogTimer) {
		clearTimeout(watchdogTimer)
		watchdogTimer = null
	}
}

function normalizeUrl(url) {
	if (!url) {
		return ''
	}
	return String(url).split('?')[0]
}

function getCurrentRoute() {
	const pages = getCurrentPages()
	if (!pages || !pages.length) {
		return ''
	}
	return '/' + (pages[pages.length - 1].route || '')
}

function releasePending(delay = 300) {
	if (pendingTimer) {
		clearTimeout(pendingTimer)
	}
	pendingTimer = setTimeout(() => {
		isNavigating = false
		pendingTimer = null
	}, delay)
}

function createNavigateMethod(methodName) {
	return function(options = {}) {
		const targetUrl = normalizeUrl(options.url)
		if (!targetUrl) {
			return false
		}

		if (isNavigating) {
			return false
		}

		if (methodName === 'switchTab' && getCurrentRoute() === targetUrl) {
			return false
		}

		isNavigating = true
		clearWatchdog()
		watchdogTimer = setTimeout(() => {
			isNavigating = false
			watchdogTimer = null
		}, 1500)
		const complete = options.complete
		const fail = options.fail
		uni[methodName]({
			...options,
			fail: (...args) => {
				clearWatchdog()
				isNavigating = false
				releasePending(0)
				if (typeof fail === 'function') {
					fail(...args)
				}
			},
			complete: (...args) => {
				clearWatchdog()
				releasePending()
				if (typeof complete === 'function') {
					complete(...args)
				}
			}
		})
		return true
	}
}

export const safeSwitchTab = createNavigateMethod('switchTab')
export const safeNavigateTo = createNavigateMethod('navigateTo')
