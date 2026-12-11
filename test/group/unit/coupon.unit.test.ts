/*
 * U04: applyCoupon   (routes/coupon.ts:10)
 *
 * Kỹ thuật: Equivalence Partitioning + BVA (hộp đen), Branch coverage C2 (hộp trắng)
 * Stub: BasketModel.findByPk; đồng hồ hệ thống được "đóng băng" bằng mock.timers
 *       để coupon "hợp lệ theo tháng" không phụ thuộc ngày chạy test.
 * security.discountFromCoupon KHÔNG stub: đây là logic thuần (không I/O), là một phần của unit.
 * Thiết kế chi tiết: test/group/unit/design/U04_coupon.md
 */

import { describe, it, beforeEach, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
// @ts-expect-error FIXME no typescript definitions for z85
import * as z85 from 'z85'
import { applyCoupon } from '../../../routes/coupon'
import { BasketModel } from '../../../models/basket'
import { makeRes, statusOf, lastArg } from './helpers'

// "Hôm nay" trong test: 15/12/2026 -> coupon hợp lệ phải có tiền tố DEC26
const TODAY = new Date(2026, 11, 15)

/** Tạo coupon dạng Z85("MMMYY-DD"). Chuỗi gốc phải dài bội số của 4 (giới hạn của Z85). */
const coupon = (plain: string): string => z85.encode(plain)

let res: any, next: any, basket: any

async function run (params: Record<string, unknown>) {
  await applyCoupon()({ params } as any, res, next)
}

beforeEach(() => {
  mock.timers.enable({ apis: ['Date'], now: TODAY })
  res = makeRes()
  next = mock.fn()
  basket = { update: mock.fn(async () => basket) }
  mock.method(BasketModel, 'findByPk', async () => basket)
})

afterEach(() => {
  mock.timers.reset()
  mock.restoreAll()
})

void describe('U04 applyCoupon', () => {
  void describe('Hộp đen: Equivalence Partitioning', () => {
    // Lớp của coupon: E1 hợp lệ tháng này | E2 hết hạn | E3 sai định dạng | E4 không gửi
    // Lớp của basket: G1 tồn tại | G2 không tồn tại
    void it('U04-EP-01: E1 + G1 -> 200 {discount}, lưu coupon vào giỏ', async () => {
      const code = coupon('DEC26-10')
      await run({ id: '1', coupon: code })
      assert.deepEqual(lastArg(res.json), { discount: 10 })
      assert.deepEqual(lastArg(basket.update), { coupon: code })
    })

    void it('U04-EP-02: E2 (coupon tháng trước) -> 404 Invalid coupon, xoá coupon khỏi giỏ', async () => {
      await run({ id: '1', coupon: coupon('NOV26-10') })
      assert.equal(statusOf(res), 404)
      assert.equal(lastArg(res.send), 'Invalid coupon.')
      assert.deepEqual(lastArg(basket.update), { coupon: undefined })
    })

    void it('U04-EP-03: E3 (chuỗi rác, không decode được) -> 404', async () => {
      await run({ id: '1', coupon: 'hello' })
      assert.equal(statusOf(res), 404)
    })

    void it('U04-EP-04: E3 (decode được nhưng sai format MMMYY-DD) -> 404', async () => {
      await run({ id: '1', coupon: coupon('XYZ26-10') })
      assert.equal(statusOf(res), 404)
    })

    void it('U04-EP-05: E4 (không có coupon) -> 404', async () => {
      await run({ id: '1' })
      assert.equal(statusOf(res), 404)
      assert.deepEqual(lastArg(basket.update), { coupon: undefined })
    })

    void it('U04-EP-06: E1 + G2 (giỏ không tồn tại) -> next(Error)', async () => {
      mock.method(BasketModel, 'findByPk', async () => null)
      await run({ id: '42', coupon: coupon('DEC26-10') })
      assert.equal(lastArg(next).message, 'Basket with id=42 does not exist.')
      assert.equal(res.json.mock.callCount(), 0)
    })

    void it('U04-EP-07: coupon được URL-encode -> decodeURIComponent trước khi kiểm tra', async () => {
      const code = coupon('DEC26-10')
      await run({ id: '1', coupon: encodeURIComponent(code) })
      assert.deepEqual(lastArg(res.json), { discount: 10 })
      assert.deepEqual(lastArg(basket.update), { coupon: code })
    })
  })

  void describe('Hộp đen: BVA trên tháng hiệu lực (hôm nay = 15/12/2026)', () => {
    const cases: Array<[string, boolean, string]> = [
      ['NOV26-10', false, 'tháng trước (biên dưới - 1)'],
      ['DEC26-10', true, 'đúng tháng hiện tại'],
      ['JAN27-10', false, 'tháng sau (biên trên + 1)'],
      ['DEC25-10', false, 'cùng tháng nhưng năm trước']
    ]
    cases.forEach(([plain, ok, label], i) => {
      void it(`U04-BVA-M${i + 1}: coupon ${plain}, ${label} -> ${ok ? '200' : '404'}`, async () => {
        await run({ id: '1', coupon: coupon(plain) })
        ok ? assert.deepEqual(lastArg(res.json), { discount: 10 }) : assert.equal(statusOf(res), 404)
      })
    })

    void it('U04-BVA-M5: coupon DEC26, lúc 31/12/2026 23:59:59 (cuối tháng) -> 200', async () => {
      mock.timers.setTime(new Date(2026, 11, 31, 23, 59, 59).getTime())
      await run({ id: '1', coupon: coupon('DEC26-10') })
      assert.deepEqual(lastArg(res.json), { discount: 10 })
    })

    void it('U04-BVA-M6: coupon DEC26, lúc 01/01/2027 00:00 (đầu tháng sau) -> 404', async () => {
      mock.timers.setTime(new Date(2027, 0, 1, 0, 0, 0).getTime())
      await run({ id: '1', coupon: coupon('DEC26-10') })
      assert.equal(statusOf(res), 404)
    })
  })

  void describe('Hộp đen: BVA trên % giảm giá (format 2 chữ số 00..99)', () => {
    void it('U04-BVA-D00: discount=00 -> parseInt = 0 (falsy) -> 404', async () => {
      await run({ id: '1', coupon: coupon('DEC26-00') })
      assert.equal(statusOf(res), 404)
    })
    void it('U04-BVA-D01: discount=01 -> 200 {discount: 1}', async () => {
      await run({ id: '1', coupon: coupon('DEC26-01') })
      assert.deepEqual(lastArg(res.json), { discount: 1 })
    })
    void it('U04-BVA-D99: discount=99 -> 200 {discount: 99}', async () => {
      await run({ id: '1', coupon: coupon('DEC26-99') })
      assert.deepEqual(lastArg(res.json), { discount: 99 })
    })
  })

  void describe('Hộp trắng: Branch coverage', () => {
    void it('U04-WB-B1: decodeURIComponent ném URIError (coupon="%") -> catch -> next(error)', async () => {
      await run({ id: '1', coupon: '%' })
      assert.ok(lastArg(next) instanceof URIError)
    })

    void it('U04-WB-B2: basket.update reject -> catch -> next(error)', async () => {
      basket.update = mock.fn(async () => { throw new Error('db down') })
      await run({ id: '1', coupon: coupon('DEC26-10') })
      assert.equal(lastArg(next).message, 'db down')
    })
  })
})
