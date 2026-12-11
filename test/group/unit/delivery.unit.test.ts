/*
 * U06: getDeliveryMethod (routes/delivery.ts:32) và getDeliveryMethods (routes/delivery.ts:11)
 *
 * Kỹ thuật: Decision Table + BVA (hộp đen), Branch coverage C2 (hộp trắng)
 * Stub: DeliveryModel.findOne, DeliveryModel.findAll
 * security.isDeluxe KHÔNG stub: ta đưa JWT thật vào header để nó tự quyết định.
 * Thiết kế chi tiết: test/group/unit/design/U06_delivery.md
 */

import { describe, it, beforeEach, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { getDeliveryMethod, getDeliveryMethods } from '../../../routes/delivery'
import { DeliveryModel } from '../../../models/delivery'
import { makeRes, statusOf, lastArg, bearer, deluxeToken, customerToken, forgedDeluxeToken } from './helpers'

let req: any, res: any, next: any

const method = (id: number) => ({ id, name: `M${id}`, price: 10 * id, deluxePrice: id, eta: id, icon: 'truck', extra: 'hidden' })

beforeEach(() => {
  req = { params: { id: '1' }, headers: {} }
  res = makeRes()
  next = mock.fn()
})

afterEach(() => { mock.restoreAll() })

void describe('U06 getDeliveryMethod', () => {
  async function run (found: object | null) {
    const findOne = mock.method(DeliveryModel, 'findOne', async () => found)
    await getDeliveryMethod()(req, res, next)
    return findOne
  }

  void describe('Hộp đen: Decision Table', () => {
    // Điều kiện: C1 phương thức tồn tại | C2 user là deluxe hợp lệ
    void it('U06-DT-R1: tồn tại + user thường -> 200, giá thường', async () => {
      req.headers = bearer(customerToken())
      const findOne = await run(method(1))
      assert.equal(statusOf(res), 200)
      assert.deepEqual(lastArg(res.json), { status: 'success', data: { id: 1, name: 'M1', price: 10, eta: 1, icon: 'truck' } })
      assert.deepEqual(findOne.mock.calls[0].arguments[0], { where: { id: '1' } })
    })

    void it('U06-DT-R2: tồn tại + user deluxe -> 200, giá deluxe', async () => {
      req.headers = bearer(deluxeToken())
      await run(method(1))
      assert.equal(lastArg(res.json).data.price, 1)
    })

    void it('U06-DT-R3: không tồn tại + user thường -> 400', async () => {
      req.headers = bearer(customerToken())
      await run(null)
      assert.equal(statusOf(res), 400)
      assert.deepEqual(lastArg(res.json), { status: 'error' })
    })

    void it('U06-DT-R4: không tồn tại + user deluxe -> 400', async () => {
      req.headers = bearer(deluxeToken())
      await run(null)
      assert.equal(statusOf(res), 400)
    })
  })

  void describe('Hộp đen: BVA trên điều kiện "là deluxe"', () => {
    // Đi từ "hoàn toàn không phải deluxe" tới "deluxe hợp lệ": không token | customer | deluxe giả | deluxe thật
    void it('U06-BVA-01: không có token -> giá thường', async () => {
      await run(method(2))
      assert.equal(lastArg(res.json).data.price, 20)
    })
    void it('U06-BVA-02: role deluxe nhưng deluxeToken sai (ngay sát biên) -> giá thường', async () => {
      req.headers = bearer(forgedDeluxeToken())
      await run(method(2))
      assert.equal(lastArg(res.json).data.price, 20)
    })
    void it('U06-BVA-03: deluxe hợp lệ -> giá deluxe', async () => {
      req.headers = bearer(deluxeToken())
      await run(method(2))
      assert.equal(lastArg(res.json).data.price, 2)
    })
  })
})

void describe('U06 getDeliveryMethods', () => {
  async function run (all: object[] | null) {
    mock.method(DeliveryModel, 'findAll', async () => all)
    await getDeliveryMethods()(req, res, next)
  }

  void describe('Hộp đen: BVA trên số phương thức giao hàng (0, 1, nhiều)', () => {
    void it('U06-BVA-N0: danh sách rỗng -> 200, data = []', async () => {
      await run([])
      assert.equal(statusOf(res), 200)
      assert.deepEqual(lastArg(res.json), { status: 'success', data: [] })
    })
    void it('U06-BVA-N1: 1 phương thức -> 200, 1 phần tử, bỏ các trường thừa', async () => {
      await run([method(1)])
      assert.deepEqual(lastArg(res.json).data, [{ id: 1, name: 'M1', price: 10, eta: 1, icon: 'truck' }])
    })
    void it('U06-BVA-N3: 3 phương thức + deluxe -> mọi phần tử đều dùng giá deluxe', async () => {
      req.headers = bearer(deluxeToken())
      await run([method(1), method(2), method(3)])
      assert.deepEqual(lastArg(res.json).data.map((m: any) => m.price), [1, 2, 3])
    })
    void it('U06-BVA-N3b: 3 phương thức + user thường -> giá thường', async () => {
      req.headers = bearer(customerToken())
      await run([method(1), method(2), method(3)])
      assert.deepEqual(lastArg(res.json).data.map((m: any) => m.price), [10, 20, 30])
    })
  })

  void describe('Hộp trắng: Branch coverage', () => {
    // Với DB thật findAll() luôn trả mảng (truthy) -> nhánh else gần như "code chết".
    // Ở unit test ta ép được nhánh này bằng stub trả null.
    void it('U06-WB-B1: findAll trả null -> 400 {status: error}', async () => {
      await run(null)
      assert.equal(statusOf(res), 400)
      assert.deepEqual(lastArg(res.json), { status: 'error' })
    })
  })
})
