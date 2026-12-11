/*
 * U07: upgradeToDeluxe   (routes/deluxe.ts:16)
 *
 * Kỹ thuật: Decision Table + BVA (hộp đen), Branch + Condition coverage (hộp trắng)
 * Stub: UserModel.findOne, WalletModel.findOne/decrement, CardModel.findOne
 * Thời gian được đóng băng ở 15/12/2026 bằng mock.timers để BVA ngày hết hạn thẻ ổn định.
 * Thiết kế chi tiết: test/group/unit/design/U07_deluxe.md
 */

import { describe, it, beforeEach, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { upgradeToDeluxe } from '../../../routes/deluxe'
import { UserModel } from '../../../models/user'
import { WalletModel } from '../../../models/wallet'
import { CardModel } from '../../../models/card'
import { challenges } from '../../../data/datacache'
import * as security from '../../../lib/insecurity'
import { makeRes, statusOf, lastArg, fakeChallenge, bearer, customerToken, clearSessions } from './helpers'

const TODAY = new Date(2026, 11, 15) // tháng 12 -> getMonth() = 11

let req: any, res: any, next: any, user: any, decrement: any

function stubWallet (wallet: { balance: number } | null) {
  return mock.method(WalletModel, 'findOne', async () => wallet)
}
function stubCard (c: { expMonth: number, expYear: number } | null) {
  return mock.method(CardModel, 'findOne', async () => c)
}

async function run (body: Record<string, unknown>) {
  req.body = { UserId: 1, ...body }
  await upgradeToDeluxe()(req, res, next)
}

function assertUpgraded () {
  assert.equal(statusOf(res), 200)
  const body = lastArg(res.json)
  assert.equal(body.status, 'success')
  assert.equal(body.data.confirmation, 'Congratulations! You are now a deluxe member!')
  assert.equal(typeof body.data.token, 'string')
  assert.equal(lastArg(user.update).role, security.roles.deluxe)
  assert.equal(lastArg(user.update).deluxeToken, security.deluxeToken('jim@juice-sh.op'))
}

function assertError (message: string) {
  assert.equal(statusOf(res), 400)
  assert.deepEqual(lastArg(res.json), { status: 'error', error: message })
  assert.equal(user.update.mock.callCount(), 0)
}

beforeEach(() => {
  mock.timers.enable({ apis: ['Date'], now: TODAY })
  req = { body: {}, headers: {} }
  res = makeRes()
  next = mock.fn()
  user = { id: 1, email: 'jim@juice-sh.op' }
  user.update = mock.fn(async (values: object) => ({ ...user, ...values }))
  mock.method(UserModel, 'findOne', async () => user)
  decrement = mock.method(WalletModel, 'decrement', async () => [[[], 1]])
  challenges.freeDeluxeChallenge = fakeChallenge()
})

afterEach(() => {
  mock.timers.reset()
  mock.restoreAll()
  clearSessions()
})

void describe('U07 upgradeToDeluxe', () => {
  void describe('Hộp đen: Decision Table', () => {
    // C1 là customer | C2 paymentMode | C3 ví đủ tiền | C4 thẻ tồn tại & còn hạn
    void it('U07-DT-R1: không phải customer (DB không tìm thấy) -> 400', async () => {
      mock.method(UserModel, 'findOne', async () => null)
      await run({ paymentMode: 'wallet' })
      assert.equal(statusOf(res), 400)
      assert.deepEqual(lastArg(res.json), { status: 'error', error: 'Something went wrong. Please try again!' })
    })

    void it('U07-DT-R2: wallet, đủ tiền -> 200, trừ 49 vào ví', async () => {
      stubWallet({ balance: 100 })
      await run({ paymentMode: 'wallet' })
      assertUpgraded()
      assert.deepEqual(decrement.mock.calls[0].arguments, [{ balance: 49 }, { where: { UserId: 1 } }])
    })

    void it('U07-DT-R3: wallet, không đủ tiền -> 400 Insuffienct funds', async () => {
      stubWallet({ balance: 10 })
      await run({ paymentMode: 'wallet' })
      assertError('Insuffienct funds in Wallet')
      assert.equal(decrement.mock.callCount(), 0)
    })

    void it('U07-DT-R4: card, thẻ còn hạn -> 200, không đụng tới ví', async () => {
      const findCard = stubCard({ expMonth: 1, expYear: 2030 })
      await run({ paymentMode: 'card', paymentId: 4 })
      assertUpgraded()
      assert.equal(decrement.mock.callCount(), 0)
      assert.deepEqual(findCard.mock.calls[0].arguments[0], { where: { id: 4, UserId: 1 } })
    })

    void it('U07-DT-R5: card, thẻ không tồn tại -> 400 Invalid Card', async () => {
      stubCard(null)
      await run({ paymentMode: 'card', paymentId: 4 })
      assertError('Invalid Card')
    })

    void it('U07-DT-R6: card, thẻ hết hạn -> 400 Invalid Card', async () => {
      stubCard({ expMonth: 1, expYear: 2020 })
      await run({ paymentMode: 'card', paymentId: 4 })
      assertError('Invalid Card')
    })

    void it('U07-DT-R7: paymentMode khác wallet/card -> phải bị từ chối', { todo: 'DEF-10: không trả tiền vẫn được nâng cấp Deluxe (lỗ hổng cố ý, challenge freeDeluxe)' }, async () => {
      await run({ paymentMode: 'free' })
      assert.equal(statusOf(res), 400)
    })

    void it('U07-DT-R8: wallet nhưng user chưa có ví (null) -> phải bị từ chối', { todo: 'DEF-11: wallet == null vẫn đi vào nhánh decrement và được nâng cấp' }, async () => {
      stubWallet(null)
      await run({ paymentMode: 'wallet' })
      assert.equal(statusOf(res), 400)
    })
  })

  void describe('Hộp đen: BVA trên số dư ví (phí = 49)', () => {
    for (const [balance, ok] of [[48, false], [49, true], [50, true]] as const) {
      void it(`U07-BVA-W${balance}: balance=${balance} -> ${ok ? '200' : '400'}`, async () => {
        stubWallet({ balance })
        await run({ paymentMode: 'wallet' })
        ok ? assertUpgraded() : assertError('Insuffienct funds in Wallet')
      })
    }
  })

  void describe('Hộp đen: BVA trên ngày hết hạn thẻ (hôm nay = 12/2026)', () => {
    const cases: Array<[number, number, boolean, string]> = [
      [12, 2025, false, 'năm trước'],
      [11, 2026, false, 'tháng trước cùng năm (biên - 1)'],
      [12, 2026, true, 'đúng tháng hiện tại (biên)'],
      [1, 2027, true, 'tháng sau (biên + 1)']
    ]
    cases.forEach(([expMonth, expYear, ok, label], i) => {
      void it(`U07-BVA-C${i + 1}: thẻ hạn ${expMonth}/${expYear}, ${label} -> ${ok ? '200' : '400 Invalid Card'}`, async () => {
        stubCard({ expMonth, expYear })
        await run({ paymentMode: 'card', paymentId: 4 })
        ok ? assertUpgraded() : assertError('Invalid Card')
      })
    })
  })

  void describe('Hộp trắng: Branch + Condition coverage', () => {
    void it('U07-WB-B1: UserModel.findOne reject -> catch ngoài -> 400 "Something went wrong: <msg>"', async () => {
      mock.method(UserModel, 'findOne', async () => { throw new Error('db down') })
      await run({ paymentMode: 'wallet' })
      assert.deepEqual(lastArg(res.json), { status: 'error', error: 'Something went wrong: db down' })
    })

    void it('U07-WB-B2: user.update reject -> catch trong -> 400 "Something went wrong. Please try again!"', async () => {
      stubCard({ expMonth: 1, expYear: 2030 })
      user.update = mock.fn(async () => { throw new Error('update failed') })
      await run({ paymentMode: 'card', paymentId: 4 })
      assert.deepEqual(lastArg(res.json), { status: 'error', error: 'Something went wrong. Please try again!' })
    })

    void it('U07-WB-B3: token mới được lưu vào authenticatedUsers', async () => {
      stubWallet({ balance: 100 })
      await run({ paymentMode: 'wallet' })
      const token = lastArg(res.json).data.token
      assert.equal(security.authenticatedUsers.get(token).data.role, security.roles.deluxe)
    })

    // Lambda freeDeluxeChallenge: verify(jwt) && paymentMode !== 'wallet' && paymentMode !== 'card'
    void it('U07-WB-C1: JWT hợp lệ + paymentMode lạ -> solve freeDeluxeChallenge', async () => {
      req.headers = bearer(customerToken())
      await run({ paymentMode: 'free' })
      assert.equal(challenges.freeDeluxeChallenge.solved, true)
    })

    void it('U07-WB-C2: JWT hợp lệ + paymentMode=wallet -> không solve', async () => {
      req.headers = bearer(customerToken())
      stubWallet({ balance: 100 })
      await run({ paymentMode: 'wallet' })
      assert.equal(challenges.freeDeluxeChallenge.solved, false)
    })

    void it('U07-WB-C3: JWT hợp lệ + paymentMode=card -> không solve', async () => {
      req.headers = bearer(customerToken())
      stubCard({ expMonth: 1, expYear: 2030 })
      await run({ paymentMode: 'card', paymentId: 4 })
      assert.equal(challenges.freeDeluxeChallenge.solved, false)
    })

    void it('U07-WB-C4: không có JWT -> không solve', async () => {
      await run({ paymentMode: 'free' })
      assert.equal(challenges.freeDeluxeChallenge.solved, false)
    })
  })
})
