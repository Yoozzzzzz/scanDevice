import assert from 'node:assert/strict'
import { readOne, epcHex } from '../utils/rfid.js'
import { fromSnapshot, nextDoor, originalCode, recordDoor, sendCabinet, state, summary, undoBind } from '../utils/cabinetTask.js'
import { setServerUrl } from '../api/index.js'
import { accountScope } from '../utils/rfidStorage.js'

const a = { EpcId: [0, -30, -128, 15] }
const b = { EpcId: [0, 2, 3, 4] }
function plugin(rounds, power = 15) {
	return {
		setPower: (n, done) => done(n === 15),
		getPower: done => done(power),
		setCancleInventoryFilter: done => done(true),
		tagInventoryByTimer: (timeout, done) => done(rounds.shift())
	}
}
assert.equal(epcHex(a.EpcId), '00E2800F')
assert.throws(() => epcHex(new Array(16).fill(0)))
const active = () => true
assert.equal(await readOne(plugin([[a,a],[a]]),15,active), '00E2800F')
for (const rounds of [[[],[a]],[[a],[a,b]],[[a],[b]],[[a],[]]]) {
	await assert.rejects(readOne(plugin(rounds),15,active))
}
await assert.rejects(readOne(plugin([[a],[a]], 30),15,active))
let valid = true
const late = plugin([[a],[a]])
late.tagInventoryByTimer = (_, done) => { valid = false; done([a]) }
assert.equal(await readOne(late,15,() => valid),undefined)
assert.equal(originalCode('https://example.invalid/#/a?code=Z%2F1'),'Z/1')
assert.equal(originalCode('https://example.invalid/?code=%xy'),'')
const snapshot = {
	requestId: 'task', outcome:'APPLIED', terminalId:'pda', operatorId:1, cabinetNumber:18,
	capturedAt:new Date().toISOString(), validUntil:new Date(Date.now()+86400000).toISOString(),
	doors:[1,2,3,4,5].map(number => ({doorId:100+number,number,device:number===4 ? null : {
		deviceId:String(number),serialNumber:String(107500+number),code:'code'+number,rfidTag1:number===5 ? 'FF00' : null
	}}))
}
assert.throws(()=>fromSnapshot(snapshot,'pda',2))
let task = fromSnapshot(snapshot,'pda',1)
assert.equal(task.cursor,101)
const save = (index,input) => {
	task.doors[index] = recordDoor([task], task, task.doors[index], { requestId: crypto.randomUUID(), ...input })
}
const bind = epc => ({ action:'BIND',epc })
assert.throws(()=>save(0,{...bind('00AA'),code:'code2'}))
assert.throws(()=>save(0,bind('FF00')))
assert.throws(()=>save(3,bind('00AA')))
const wrong = { ...task.doors[0], mismatch:'原码冲突', observedCode:'code2' }
const review = recordDoor([task],task,wrong,{requestId:crypto.randomUUID(),action:'REVIEW',reason:'原码冲突'})
assert.match(review.payload.reason,/code2/)
assert.throws(()=>recordDoor([task],task,review,bind('00AA')))
assert.throws(()=>save(4,bind('00AA')))
save(0,bind('00AA'))
task.doors[0] = undoBind(task.doors[0])
assert.equal(state(task.doors[0]),'待扫')
assert.equal(summary(task).pending,0)
save(0,bind('00AA'))
assert.equal(task.doors[0].history[0].epc,'00AA')
assert.throws(()=>save(1,bind('00AA')))
save(1,{ action:'SKIP',epc:'00BB' })
assert.equal(task.doors[1].payload.epc,undefined)
assert.equal(nextDoor(task,2).number,3)
save(2,{...bind('00CC'), code:'code3'})
task = JSON.parse(JSON.stringify(task))
assert.equal(nextDoor(task,3,true).number,2)
assert.equal(nextDoor({ ...task, start:3, end:5 },3,true).number,2)
save(1,bind('00BB'))
assert.equal(task.doors[1].history[0].action,'SKIP')
assert.equal(summary(task).pending,3)
const saveDisk = data => { task = JSON.parse(JSON.stringify(data)) }
let acted = false
await assert.rejects(sendCabinet(task,()=>{throw new Error('disk full')},()=>{acted=true}))
assert.equal(acted,false)
let sent
await assert.rejects(sendCabinet(task,saveDisk,async (_,body)=>{sent=body;throw new Error('offline')}))
assert.equal(summary(task)['待核实'],3)
assert.throws(()=>undoBind(task.doors[0]))
assert.throws(()=>save(0,{action:'SKIP'}))
await sendCabinet(task,saveDisk,async (taskId,body)=>{
	assert.deepEqual(body,sent)
	return { data:{ items:body.items.map((r,i)=>({
		...r,taskId,deviceId:String(i+1),outcome:i===2?'REJECTED':'APPLIED',message:'conflict'
	})) } }
})
assert.equal(summary(task)['已绑定'],2)
assert.equal(state(task.doors[2]),'待核对')
assert.equal(summary(task).pending,0)
await sendCabinet(task,saveDisk,()=>assert.fail('重复上传'))
assert.throws(()=>undoBind(task.doors[0]))

const large = { ...task, doors:Array.from({ length:41 },(_,i) => ({
	doorId:i+1, phase:'SAVED', action:'SKIP', payload:{ doorId:i+1,requestId:crypto.randomUUID(),action:'SKIP' }
})) }
const sizes = []
await sendCabinet(large,saveDisk,async (taskId,body)=>{
	sizes.push(body.items.length)
	return { data:{ items:body.items.slice(1).map(item=>({ ...item,taskId,outcome:'APPLIED' })) } }
})
assert.deepEqual(sizes,[20,20,1])
assert.equal(summary(task)['待核实'],3)
assert.equal(summary(task)['已跳过'],38)

const storage = { url:'https://a.invalid', token:'session', rfidAccount:{ id:1,server:'https://a.invalid' },'rfid.terminal':'pda' }
globalThis.uni = {
	getStorageSync:key=>storage[key],
	removeStorageSync:key=>delete storage[key],
	setStorageSync:(key,value)=>{ storage[key]=value }
}
const key = accountScope() + 'cabinet.18'
storage[key] = '原清单'
setServerUrl(storage.url)
assert.equal(storage.token,'session')
setServerUrl('https://b.invalid')
assert.equal(storage.token,undefined)
assert.equal(accountScope(),'')
assert.equal(storage[key],'原清单')
console.log('RFID 功率、复读、跳过回扫、断电恢复、回执和冲突自检通过')
