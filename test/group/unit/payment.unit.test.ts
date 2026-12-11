/*
 * U05: getPaymentMethodById   (routes/payment.ts:39)
 *
 * Kỹ thuật: Equivalence Partitioning + BVA (hộp đen), Branch + Condition coverage (hộp trắng)
 * Stub: CardModel.findOne
 * Thiết kế chi tiết: test/group/unit/design/U05_payment.md
 *
 * Ghi chú hộp trắng: điều kiện `(card != null) && displayableCard` ở dòng 60 có vế phải là
 * một object literal -> luôn truthy. Nhánh "card != null nhưng displayableCard falsy" là
 * INFEASIBLE (không thể xảy ra). nyc vẫn báo 100% vì istanbul chỉ đếm "vế có được tính",
 * còn theo condition coverage (C3) chặt thì vế phải chưa bao giờ nhận giá trị false.
 */

import { describe, it, beforeEach, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { getPaymentMethodById } from '../../../routes/payment'
import { CardModel } from '../../../models/card'
import { makeRes, statusOf, lastArg } from './helpers'

let req: any, res: any, next: any

const card = (cardNum: number | string) => ({ UserId: 1, id: 3, fullName: 'Jim', cardNum, expMonth: 12, expYear: 2099 })

async function run (cardInDb: object | null) {
  const findOne = mock.method(CardModel, 'findOne', async () => cardInDb)
  await getPaymentMethodById()(req, res, next)
  return findOne
}

beforeEach(() => {
  req = { params: { id: '3' }, body: { UserId: 1 } }
  res = makeRes()
  next = mock.fn()
})

afterEach(() => { mock.restoreAll() })

void describe('U05 getPaymentMethodById', () => {
  void describe('Hộp đen: Equivalence Partitioning', () => {
    // Lớp: E1 thẻ tồn tại và thuộc user | E2 không tồn tại / thuộc user khác (DB trả null)
    void it('U05-EP-01: E1 -> 200, che 12 số đầu, giữ nguyên các trường khác', async () => {
      const findOne = await run(card(4716190207394368))
      assert.equal(statusOf(res), 200)
      assert.deepEqual(lastArg(res.json), {
        status: 'success',
        data: { UserId: 1, id: 3, fullName: 'Jim', cardNum: '************4368', expMonth: 12, expYear: 2099 }
      })
      // Truy vấn phải ràng buộc theo cả id thẻ lẫn UserId (chống xem thẻ người khác)
      assert.deepEqual(findOne.mock.calls[0].arguments[0], { where: { id: '3', UserId: 1 } })
    })

    void it('U05-EP-02: E2 -> 400 Malicious activity detected', async () => {
      await run(null)
      assert.equal(statusOf(res), 400)
      assert.deepEqual(lastArg(res.json), { status: 'error', data: 'Malicious activity detected' })
    })
  })

  void describe('Hộp đen: BVA trên độ dài số thẻ (luôn hiển thị 12 dấu * + 4 số cuối)', () => {
    const cases: Array<[number | string, string, string]> = [
      ['1234567890123456', '************3456', '16 số (chuẩn)'],
      ['12345', '************2345', '5 số (biên 4+1)'],
      ['1234', '************1234', '4 số (đúng biên)'],
      ['123', '************123', '3 số (biên 4-1): substring(-1) trả cả chuỗi']
    ]
    cases.forEach(([num, masked, label], i) => {
      void it(`U05-BVA-0${i + 1}: số thẻ ${label} -> ${masked}`, async () => {
        await run(card(num))
        assert.equal(lastArg(res.json).data.cardNum, masked)
      })
    })

    void it('U05-BVA-05: cardNum kiểu number như trong DB (được String() trước khi che) -> ************0001', async () => {
      await run(card(1000000000000001))
      assert.equal(lastArg(res.json).data.cardNum, '************0001')
    })
  })
})
