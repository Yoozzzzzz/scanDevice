let isNavigating = false
let pendingTimer = null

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
		const complete = options.complete
		const fail = options.fail
		uni[methodName]({
			...options,
			fail: (...args) => {
				isNavigating = false
				releasePending(0)
				if (typeof fail === 'function') {
					fail(...args)
				}
			},
			complete: (...args) => {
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
