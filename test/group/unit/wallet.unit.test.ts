/*
 * U03: addWalletBalance   (routes/wallet.ts:21)
 *
 * Kỹ thuật: Equivalence Partitioning + BVA (hộp đen), Branch coverage C2 (hộp trắng)
 * Stub: CardModel.findOne, WalletModel.increment
 * Thiết kế chi tiết: test/group/unit/design/U03_wallet.md
 *
 * Quy ước: test có option `todo` là test ghi nhận DEFECT. Nó vẫn chạy (vẫn tính coverage),
 * expected viết theo hành vi ĐÚNG mong muốn nên hiện tại sẽ FAIL, nhưng node:test báo "# TODO"
 * thay vì làm đỏ cả bộ test.
 */

import { describe, it, beforeEach, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { addWalletBalance } from '../../../routes/wallet'
import { CardModel } from '../../../models/card'
import { WalletModel } from '../../../models/wallet'
import { makeRes, statusOf, lastArg } from './helpers'

let req: any, res: any, next: any
let increment: any

function stubCard (card: object | null) {
  return mock.method(CardModel, 'findOne', async () => card)
}

async function run (body: Record<string, unknown>) {
  req.body = { UserId: 1, ...body }
  await addWalletBalance()(req, res, next)
}

beforeEach(() => {
  req = { body: {} }
  res = makeRes()
  next = mock.fn()
  increment = mock.method(WalletModel, 'increment', async () => [[[], 1]])
})

afterEach(() => { mock.restoreAll() })

void describe('U03 addWalletBalance', () => {
  void describe('Hộp đen: Equivalence Partitioning', () => {
    // Biến paymentId: P1 thiếu | P2 thẻ của chính user | P3 thẻ không thuộc user / không tồn tại
    // Biến balance:   B1 > 0 (hợp lệ) | B2 = 0 | B3 < 0 (không hợp lệ theo nghiệp vụ)
    void it('U03-EP-01: P2 + B1 (thẻ hợp lệ, số tiền dương) -> 200, cộng tiền vào ví', async () => {
      const findOne = stubCard({ id: 5, UserId: 1 })
      await run({ paymentId: 5, balance: 100 })
      assert.equal(statusOf(res), 200)
      assert.deepEqual(lastArg(res.json), { status: 'success', data: 100 })
      assert.deepEqual(findOne.mock.calls[0].arguments[0], { where: { id: 5, UserId: 1 } })
      assert.deepEqual(increment.mock.calls[0].arguments, [{ balance: 100 }, { where: { UserId: 1 } }])
    })

    void it('U03-EP-02: P1 (không gửi paymentId) -> 402, không truy vấn thẻ', async () => {
      const findOne = stubCard({ id: 5 })
      await run({ balance: 100 })
      assert.equal(statusOf(res), 402)
      assert.deepEqual(lastArg(res.json), { status: 'error', message: 'Payment not accepted.' })
      assert.equal(findOne.mock.callCount(), 0)
      assert.equal(increment.mock.callCount(), 0)
    })

    void it('U03-EP-03: P3 (thẻ của người khác -> DB trả null) -> 402', async () => {
      stubCard(null)
      await run({ paymentId: 6, balance: 100 })
      assert.equal(statusOf(res), 402)
      assert.equal(increment.mock.callCount(), 0)
    })

    void it('U03-EP-04: P2 + B3 (số tiền âm) -> phải bị từ chối', { todo: 'DEF-09: nạp số âm vẫn trả 200 và trừ tiền ví' }, async () => {
      stubCard({ id: 5, UserId: 1 })
      await run({ paymentId: 5, balance: -100 })
      assert.notEqual(statusOf(res), 200)
    })
  })

  void describe('Hộp đen: BVA', () => {
    // Biên của paymentId: 0 là falsy -> coi như không có thẻ; 1 là id nhỏ nhất hợp lệ
    void it('U03-BVA-P0: paymentId=0 -> 402 (falsy, không truy vấn DB)', async () => {
      const findOne = stubCard({ id: 0 })
      await run({ paymentId: 0, balance: 10 })
      assert.equal(statusOf(res), 402)
      assert.equal(findOne.mock.callCount(), 0)
    })

    void it('U03-BVA-P1: paymentId=1 -> truy vấn DB, thẻ hợp lệ -> 200', async () => {
      stubCard({ id: 1, UserId: 1 })
      await run({ paymentId: 1, balance: 10 })
      assert.equal(statusOf(res), 200)
    })

    // Biên của balance quanh 0: -1 | 0 | 1
    void it('U03-BVA-B1: balance=1 (nhỏ nhất hợp lệ) -> 200', async () => {
      stubCard({ id: 5, UserId: 1 })
      await run({ paymentId: 5, balance: 1 })
      assert.equal(statusOf(res), 200)
      assert.deepEqual(lastArg(res.json), { status: 'success', data: 1 })
    })

    void it('U03-BVA-B0: balance=0 -> phải bị từ chối (nạp 0 đồng vô nghĩa)', { todo: 'DEF-09: không có kiểm tra balance > 0' }, async () => {
      stubCard({ id: 5, UserId: 1 })
      await run({ paymentId: 5, balance: 0 })
      assert.notEqual(statusOf(res), 200)
    })

    void it('U03-BVA-Bm1: balance=-1 -> phải bị từ chối', { todo: 'DEF-09: không có kiểm tra balance > 0' }, async () => {
      stubCard({ id: 5, UserId: 1 })
      await run({ paymentId: 5, balance: -1 })
      assert.notEqual(statusOf(res), 200)
    })
  })

  void describe('Hộp trắng: Branch coverage', () => {
    // Nhánh: (cardId ? T : F) | (card != null ? T : F) | try thành công / catch
    void it('U03-WB-B1: WalletModel.increment ném lỗi -> catch -> 404', async () => {
      stubCard({ id: 5, UserId: 1 })
      increment.mock.mockImplementation(async () => { throw new Error('no wallet') })
      await run({ paymentId: 5, balance: 10 })
      assert.equal(statusOf(res), 404)
      assert.deepEqual(lastArg(res.json), { status: 'error' })
    })
  })
})
