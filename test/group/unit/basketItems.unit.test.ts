/*
 * U01: quantityCheckBeforeBasketItemAddition + quantityCheck   (routes/basketItems.ts:58, :87)
 * U02: quantityCheckBeforeBasketItemUpdate                      (routes/basketItems.ts:65)
 *
 * Kỹ thuật: Decision Table + BVA (hộp đen), Branch (C2) + Condition (C3) coverage (hộp trắng)
 * Stub: QuantityModel.findOne, BasketItemModel.findOne
 * Thiết kế chi tiết: test/group/unit/design/U01-U02_basketItems.md
 */

import { describe, it, beforeEach, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { quantityCheckBeforeBasketItemAddition, quantityCheckBeforeBasketItemUpdate } from '../../../routes/basketItems'
import { QuantityModel } from '../../../models/quantity'
import { BasketItemModel } from '../../../models/basketitem'
import { challenges } from '../../../data/datacache'
import * as security from '../../../lib/insecurity'
import { makeRes, statusOf, lastArg, flush, fakeChallenge, bearer, deluxeToken, customerToken, clearSessions } from './helpers'

const LIMIT_MSG = 'You can order only up to 5 items of this product.'
const STOCK_MSG = 'We are out of stock! Sorry for the inconvenience.'

/** Stub DB: sản phẩm có tồn kho `quantity` và giới hạn `limitPerUser` (null = không giới hạn). */
function stubProduct (product: { quantity: number, limitPerUser: number | null } | null) {
  return mock.method(QuantityModel, 'findOne', async () => product)
}

let req: any, res: any, next: any

beforeEach(() => {
  req = { body: {}, params: {}, headers: {} }
  res = makeRes()
  next = mock.fn()
  challenges.basketManipulateChallenge = fakeChallenge()
})

afterEach(() => {
  mock.restoreAll()
  clearSessions()
})

/** Chạy U01 với ProductId=1 và quantity cho trước, đợi promise bên trong xong. */
async function runAdd (quantity: number) {
  req.body = { ProductId: 1, quantity }
  quantityCheckBeforeBasketItemAddition()(req, res, next)
  await flush()
}

/** Khẳng định handler cho đi tiếp (next() không kèm lỗi) và không trả lỗi. */
function assertPassed () {
  assert.equal(next.mock.callCount(), 1)
  assert.equal(next.mock.calls[0].arguments.length, 0)
  assert.equal(statusOf(res), undefined)
}

function assertRejected (message: string) {
  assert.equal(next.mock.callCount(), 0)
  assert.equal(statusOf(res), 400)
  assert.deepEqual(lastArg(res.json), { error: message })
}

void describe('U01 quantityCheckBeforeBasketItemAddition / quantityCheck', () => {
  void describe('Hộp đen: Decision Table', () => {
    // Điều kiện: C1 sản phẩm tồn tại | C2 có limitPerUser | C3 qty <= limit | C4 user deluxe | C5 qty <= tồn kho
    void it('U01-DT-R1: sản phẩm không tồn tại -> next(Error)', async () => {
      stubProduct(null)
      await runAdd(1)
      assert.equal(next.mock.callCount(), 1)
      assert.match(lastArg(next).message, /No such product found!/)
    })

    void it('U01-DT-R2: không giới hạn, đủ hàng -> next()', async () => {
      stubProduct({ quantity: 100, limitPerUser: null })
      await runAdd(50)
      assertPassed()
    })

    void it('U01-DT-R3: không giới hạn, hết hàng -> 400 out of stock', async () => {
      stubProduct({ quantity: 3, limitPerUser: null })
      await runAdd(10)
      assertRejected(STOCK_MSG)
    })

    void it('U01-DT-R4: có giới hạn, trong giới hạn, đủ hàng -> next()', async () => {
      stubProduct({ quantity: 100, limitPerUser: 5 })
      await runAdd(3)
      assertPassed()
    })

    void it('U01-DT-R5: có giới hạn, trong giới hạn, hết hàng -> 400 out of stock', async () => {
      stubProduct({ quantity: 2, limitPerUser: 5 })
      await runAdd(3)
      assertRejected(STOCK_MSG)
    })

    void it('U01-DT-R6: vượt giới hạn, user thường -> 400 limit', async () => {
      stubProduct({ quantity: 100, limitPerUser: 5 })
      req.headers = bearer(customerToken())
      await runAdd(8)
      assertRejected(LIMIT_MSG)
    })

    void it('U01-DT-R7: vượt giới hạn, user deluxe, đủ hàng -> next() (deluxe được bỏ qua giới hạn)', async () => {
      stubProduct({ quantity: 100, limitPerUser: 5 })
      req.headers = bearer(deluxeToken())
      await runAdd(8)
      assertPassed()
    })

    void it('U01-DT-R8: vượt giới hạn, user deluxe, hết hàng -> 400 out of stock', async () => {
      stubProduct({ quantity: 6, limitPerUser: 5 })
      req.headers = bearer(deluxeToken())
      await runAdd(8)
      assertRejected(STOCK_MSG)
    })
  })

  void describe('Hộp đen: BVA', () => {
    // Biên giới hạn mỗi người: limitPerUser = 5 (giá trị thật trong data/static/products.yml)
    for (const [qty, ok] of [[4, true], [5, true], [6, false]] as const) {
      void it(`U01-BVA-L${qty}: limitPerUser=5, quantity=${qty} -> ${ok ? 'next()' : '400 limit'}`, async () => {
        stubProduct({ quantity: 100, limitPerUser: 5 })
        await runAdd(qty)
        ok ? assertPassed() : assertRejected(LIMIT_MSG)
      })
    }

    // Biên tồn kho: stock = 10, không giới hạn
    for (const [qty, ok] of [[9, true], [10, true], [11, false]] as const) {
      void it(`U01-BVA-S${qty}: tồn kho=10, quantity=${qty} -> ${ok ? 'next()' : '400 out of stock'}`, async () => {
        stubProduct({ quantity: 10, limitPerUser: null })
        await runAdd(qty)
        ok ? assertPassed() : assertRejected(STOCK_MSG)
      })
    }

    // Biên dưới của quantity: unit này KHÔNG chặn quantity <= 0 (việc đó do model/validator khác lo)
    for (const qty of [1, 0, -1]) {
      void it(`U01-BVA-Q${qty}: quantity=${qty} -> next() (unit không kiểm tra biên dưới)`, async () => {
        stubProduct({ quantity: 10, limitPerUser: 5 })
        await runAdd(qty)
        assertPassed()
      })
    }

    // Biên tồn kho = 0
    void it('U01-BVA-S0: tồn kho=0, quantity=1 -> 400 out of stock', async () => {
      stubProduct({ quantity: 0, limitPerUser: 5 })
      await runAdd(1)
      assertRejected(STOCK_MSG)
    })
  })

  void describe('Hộp trắng: Condition coverage (C3) cho điều kiện ghép dòng 94', () => {
    // A = !limitPerUser, B = limitPerUser && limitPerUser >= quantity, D = isDeluxe(req)
    void it('U01-WB-C1: A=true (limitPerUser=0, coi như không giới hạn) -> vào nhánh kiểm tra kho', async () => {
      stubProduct({ quantity: 10, limitPerUser: 0 })
      await runAdd(7)
      assertPassed()
    })

    void it('U01-WB-C2: A=false, B=false, D=false (không có token) -> 400 limit', async () => {
      stubProduct({ quantity: 10, limitPerUser: 5 })
      await runAdd(6)
      assertRejected(LIMIT_MSG)
    })

    void it('U01-WB-C3: lỗi DB (findOne reject) -> next(error) qua .catch của wrapper', async () => {
      mock.method(QuantityModel, 'findOne', async () => { throw new Error('db down') })
      await runAdd(1)
      assert.equal(lastArg(next).message, 'db down')
    })

    void it('U01-WB-C4: truy vấn đúng ProductId', async () => {
      const findOne = stubProduct({ quantity: 10, limitPerUser: 5 })
      await runAdd(1)
      assert.deepEqual(findOne.mock.calls[0].arguments[0], { where: { ProductId: 1 } })
    })
  })
})

void describe('U02 quantityCheckBeforeBasketItemUpdate', () => {
  /** Stub DB: basket item id=7 thuộc ProductId=1 (hoặc null nếu không có). */
  function stubItem (item: { ProductId: number } | null) {
    return mock.method(BasketItemModel, 'findOne', async () => item)
  }

  async function runUpdate (body: Record<string, unknown>) {
    req.params.id = 7
    req.body = body
    await quantityCheckBeforeBasketItemUpdate()(req, res, next)
    await flush()
  }

  void describe('Hộp đen: Decision Table', () => {
    // Điều kiện: C1 có quantity trong body | C2 item tồn tại | C3 kết quả quantityCheck
    void it('U02-DT-R1: không gửi quantity -> next() (bỏ qua kiểm tra)', async () => {
      stubItem({ ProductId: 1 })
      const findProduct = stubProduct({ quantity: 10, limitPerUser: 5 })
      await runUpdate({})
      assertPassed()
      assert.equal(findProduct.mock.callCount(), 0)
    })

    void it('U02-DT-R2: có quantity, item không tồn tại -> next(Error)', async () => {
      stubItem(null)
      await runUpdate({ quantity: 2 })
      assert.match(lastArg(next).message, /No such item found!/)
    })

    void it('U02-DT-R3: có quantity, item tồn tại, hợp lệ -> next()', async () => {
      stubItem({ ProductId: 1 })
      const findProduct = stubProduct({ quantity: 10, limitPerUser: 5 })
      await runUpdate({ quantity: 2 })
      assertPassed()
      assert.deepEqual(findProduct.mock.calls[0].arguments[0], { where: { ProductId: 1 } })
    })

    void it('U02-DT-R4: có quantity, vượt giới hạn -> 400 limit', async () => {
      stubItem({ ProductId: 1 })
      stubProduct({ quantity: 10, limitPerUser: 5 })
      await runUpdate({ quantity: 6 })
      assertRejected(LIMIT_MSG)
    })

    void it('U02-DT-R5: có quantity, hết hàng -> 400 out of stock', async () => {
      stubItem({ ProductId: 1 })
      stubProduct({ quantity: 1, limitPerUser: 5 })
      await runUpdate({ quantity: 2 })
      assertRejected(STOCK_MSG)
    })
  })

  void describe('Hộp đen: BVA', () => {
    for (const [qty, ok] of [[4, true], [5, true], [6, false]] as const) {
      void it(`U02-BVA-L${qty}: limitPerUser=5, quantity=${qty} -> ${ok ? 'next()' : '400 limit'}`, async () => {
        stubItem({ ProductId: 1 })
        stubProduct({ quantity: 100, limitPerUser: 5 })
        await runUpdate({ quantity: qty })
        ok ? assertPassed() : assertRejected(LIMIT_MSG)
      })
    }

    void it('U02-BVA-Q0: quantity=0 là falsy -> bỏ qua kiểm tra, next() mà không truy vấn sản phẩm', async () => {
      stubItem({ ProductId: 1 })
      const findProduct = stubProduct({ quantity: 0, limitPerUser: 5 })
      await runUpdate({ quantity: 0 })
      assertPassed()
      assert.equal(findProduct.mock.callCount(), 0)
    })

    void it('U02-BVA-Q1: quantity=1 -> có kiểm tra, next()', async () => {
      stubItem({ ProductId: 1 })
      const findProduct = stubProduct({ quantity: 1, limitPerUser: 5 })
      await runUpdate({ quantity: 1 })
      assertPassed()
      assert.equal(findProduct.mock.callCount(), 1)
    })
  })

  void describe('Hộp trắng: Branch + Condition coverage', () => {
    void it('U02-WB-B1: BasketItemModel.findOne reject -> catch -> next(error)', async () => {
      mock.method(BasketItemModel, 'findOne', async () => { throw new Error('db down') })
      await runUpdate({ quantity: 1 })
      assert.equal(lastArg(next).message, 'db down')
    })

    void it('U02-WB-B2: quantityCheck reject (lỗi DB sản phẩm) -> next(error) qua .catch', async () => {
      stubItem({ ProductId: 1 })
      mock.method(QuantityModel, 'findOne', async () => { throw new Error('quantity db down') })
      await runUpdate({ quantity: 1 })
      assert.equal(lastArg(next).message, 'quantity db down')
    })

    // Lambda của solveIf(basketManipulateChallenge): user && req.body.BasketId && user.bid != req.body.BasketId
    void it('U02-WB-C1: user đăng nhập, BasketId khác giỏ của mình -> solve basketManipulateChallenge', async () => {
      const token = customerToken()
      security.authenticatedUsers.put(token, { data: { id: 98 }, bid: 1 } as any)
      req.headers = bearer(token)
      stubItem({ ProductId: 1 })
      await runUpdate({ BasketId: 2 })
      assert.equal(challenges.basketManipulateChallenge.solved, true)
    })

    void it('U02-WB-C2: user đăng nhập, BasketId trùng giỏ của mình -> không solve', async () => {
      const token = customerToken()
      security.authenticatedUsers.put(token, { data: { id: 98 }, bid: 1 } as any)
      req.headers = bearer(token)
      stubItem({ ProductId: 1 })
      await runUpdate({ BasketId: 1 })
      assert.equal(challenges.basketManipulateChallenge.solved, false)
    })

    void it('U02-WB-C3: user đăng nhập, không gửi BasketId -> không solve', async () => {
      const token = customerToken()
      security.authenticatedUsers.put(token, { data: { id: 98 }, bid: 1 } as any)
      req.headers = bearer(token)
      stubItem({ ProductId: 1 })
      await runUpdate({})
      assert.equal(challenges.basketManipulateChallenge.solved, false)
    })

    void it('U02-WB-C4: chưa đăng nhập -> không solve', async () => {
      stubItem({ ProductId: 1 })
      await runUpdate({ BasketId: 2 })
      assert.equal(challenges.basketManipulateChallenge.solved, false)
    })
  })
})
