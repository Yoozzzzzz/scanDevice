import { serverUrl } from '../api/index.js'
import { currentProfile } from '../api/urlList.js'

export async function ensureAccount() {
	if (!uni.getStorageSync('token')) throw new Error('请先在“我的”登录')
	if (!accountScope()) {
		const server = serverUrl()
		const token = uni.getStorageSync('token')
		const { data } = await currentProfile()
		if (server !== serverUrl() || token !== uni.getStorageSync('token')) throw new Error('账号已变化')
		uni.setStorageSync('rfidAccount', { id: data.id, server })
	}
	return accountScope()
}

export function requestId() {
	// #ifdef APP-PLUS
	if (typeof plus !== 'undefined' && plus.android) {
		const uuid = plus.android.invoke('java.util.UUID', 'randomUUID')
		return String(plus.android.invoke(uuid, 'toString'))
	}
	// #endif
	return globalThis.crypto.randomUUID()
}

export function terminalId() {
	let id = uni.getStorageSync('rfid.terminal')
	if (!id) {
		id = requestId()
		uni.setStorageSync('rfid.terminal', id)
	}
	return id
}

export function accountScope() {
	const account = uni.getStorageSync('rfidAccount')
	if (!uni.getStorageSync('token') || !account?.id || account.server !== serverUrl()) return ''
	return 'rfid.' + encodeURIComponent(account.server) + '.' + account.id + '.' + terminalId() + '.'
}

// AndroidKeyStore 密钥仅在本机使用。加密或读回失败时保留上一次清单。
function crypt(key, input, decrypt) {
	if (typeof plus === 'undefined' || !plus.android) throw new Error('请在 Android PDA 上使用离线清单')
	const android = plus.android
	const call = (obj, method, ...args) => android.invoke(obj, method, ...args)
	const bytes = str => call(android.newObject('java.lang.String', str), 'getBytes', 'UTF-8')
	const base64 = data => call('android.util.Base64', 'encodeToString', data, 2)
	const decode = str => call('android.util.Base64', 'decode', str, 2)
	const alias = 'pda.rfid.v1'
	const store = call('java.security.KeyStore', 'getInstance', 'AndroidKeyStore')
	call(store, 'load', null)
	let secret = call(store, 'getKey', alias, null)
	if (!secret && !decrypt && call(store, 'containsAlias', alias) === false) {
		const builder = android.newObject('android.security.keystore.KeyGenParameterSpec$Builder', alias, 3)
		call(builder, 'setBlockModes', ['GCM'])
		call(builder, 'setEncryptionPaddings', ['NoPadding'])
		const generator = call('javax.crypto.KeyGenerator', 'getInstance', 'AES', 'AndroidKeyStore')
		call(generator, 'init', call(builder, 'build'))
		secret = call(generator, 'generateKey')
	}
	if (!secret) throw new Error('本机密钥不可用，已保留原数据')
	const cipher = call('javax.crypto.Cipher', 'getInstance', 'AES/GCM/NoPadding')
	const parts = decrypt ? input.split('.') : []
	if (decrypt) {
		call(cipher, 'init', 2, secret, android.newObject('javax.crypto.spec.GCMParameterSpec', 128, decode(parts[0])))
	} else {
		call(cipher, 'init', 1, secret)
	}
	call(cipher, 'updateAAD', bytes(key))
	const data = decrypt ? parts[1] : input
	let result
	if (android.importClass('android.os.Build$VERSION').SDK_INT >= 26) {
		// 长柜单的字节数组跨 Native.js 桥时可能被截断，二进制数据留在 Java 内。
		const utf8 = call('java.nio.charset.Charset', 'forName', 'UTF-8')
		const builder = android.newObject('java.lang.StringBuilder')
		for (let i = 0; i < data.length; i += 4000) call(builder, 'append', data.slice(i, i + 4000))
		let source = call(utf8, 'encode', call('java.nio.CharBuffer', 'wrap', builder))
		if (decrypt) source = call(call('java.util.Base64', 'getDecoder'), 'decode', source)
		const capacity = call(cipher, 'getOutputSize', call(source, 'remaining'))
		let output = call('java.nio.ByteBuffer', 'allocate', capacity)
		call(cipher, 'doFinal', source, output)
		call(output, 'flip')
		if (!decrypt) output = call(call('java.util.Base64', 'getEncoder'), 'encode', output)
		result = call(call(utf8, 'decode', output), 'toString')
	} else {
		const output = call(cipher, 'doFinal', decrypt ? decode(data) : bytes(data))
		result = decrypt ? call(android.newObject('java.lang.String', output, 'UTF-8'), 'toString') : base64(output)
	}
	if (!result) throw new Error('本机数据处理失败，原记录已保留')
	return decrypt ? result : base64(call(cipher, 'getIV')) + '.' + result
}

export function readLocal(scope, name) {
	if (!scope || scope !== accountScope()) throw new Error('请使用原账号登录')
	const key = scope + name
	const value = uni.getStorageSync(key)
	return value ? JSON.parse(crypt(key, value, true)) : null
}

export function saveLocal(scope, name, value) {
	if (!scope || scope !== accountScope()) throw new Error('账号或服务地址已变化，已停止保存')
	const key = scope + name
	const text = JSON.stringify(value)
	const encrypted = crypt(key, text, false)
	if (crypt(key, encrypted, true) !== text) throw new Error('本机加密校验失败')
	uni.setStorageSync(key, encrypted)
	if (uni.getStorageSync(key) !== encrypted) throw new Error('未保存，请检查可用空间')
}

export function localCabinets(scope, kind = 'cabinet') {
	if (!scope) return []
	const prefix = scope + kind + '.'
	return uni.getStorageInfoSync().keys.filter(k => k.startsWith(prefix))
		.map(k => readLocal(scope, k.slice(scope.length))).sort((a, b) => a.cabinetNumber - b.cabinetNumber)
}
