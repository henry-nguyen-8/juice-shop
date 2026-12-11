/*
 * Helpers dùng chung cho unit test của nhóm (test/group/unit).
 *
 * Unit test ở đây "bóc" từng route handler ra khỏi Express:
 *  - req / res / next là đồ giả (test double) do ta tự dựng
 *  - các hàm truy cập DB (Sequelize model) được thay bằng stub qua mock.method()
 * => handler chạy độc lập, không cần server, không cần database.
 */

import { mock } from 'node:test'
import * as security from '../../../lib/insecurity'

/** Response giả: mọi method đều là spy (mock.fn) và trả về chính res để gọi nối chuỗi như Express. */
export function makeRes () {
  const res: any = {}
  res.status = mock.fn(() => res)
  res.json = mock.fn(() => res)
  res.send = mock.fn(() => res)
  res.location = mock.fn(() => res)
  res.redirect = mock.fn(() => res)
  // i18n: res.__('text {{x}}', { x: 1 }) -> 'text 1'
  res.__ = mock.fn((text: string, params?: Record<string, string>) =>
    params ? text.replace(/{{(\w+)}}/g, (_m: string, key: string) => params[key]) : text)
  return res
}

/** Status code cuối cùng mà handler đã set (undefined nếu chưa gọi res.status). */
export function statusOf (res: any): number | undefined {
  const calls = res.status.mock.calls
  return calls.length ? calls[calls.length - 1].arguments[0] : undefined
}

/** Tham số đầu tiên của lần gọi cuối cùng tới một spy (vd: body của res.json). */
export function lastArg (spy: any, index = 0): any {
  const calls = spy.mock.calls
  return calls.length ? calls[calls.length - 1].arguments[index] : undefined
}

/** Đợi các promise "fire-and-forget" (void promise) bên trong handler chạy xong. */
export async function flush () {
  await new Promise(resolve => setImmediate(resolve))
  await new Promise(resolve => setImmediate(resolve))
}

/** Challenge giả: chưa solved, save() không bao giờ resolve nên solve() dừng ngay sau khi set solved=true. */
export function fakeChallenge (): any {
  return { solved: false, save: () => new Promise(() => {}) }
}

/** Header Authorization chứa JWT thật (ký bằng private key của Juice Shop). */
export function bearer (token: string) {
  return { authorization: `Bearer ${token}` }
}

/** JWT của user role deluxe hợp lệ -> security.isDeluxe(req) === true */
export function deluxeToken (email = 'deluxe@juice-sh.op') {
  return security.authorize({ data: { id: 99, email, role: security.roles.deluxe, deluxeToken: security.deluxeToken(email) } })
}

/** JWT của user role customer -> security.isDeluxe(req) === false */
export function customerToken (email = 'customer@juice-sh.op') {
  return security.authorize({ data: { id: 98, email, role: security.roles.customer } })
}

/** JWT giả mạo: role deluxe nhưng deluxeToken sai -> isDeluxe === false */
export function forgedDeluxeToken (email = 'forged@juice-sh.op') {
  return security.authorize({ data: { id: 97, email, role: security.roles.deluxe, deluxeToken: 'not-the-real-hmac' } })
}

/** Xoá các session đã put vào authenticatedUsers trong test để test sau không bị ảnh hưởng. */
export function clearSessions () {
  security.authenticatedUsers.tokenMap = {}
  security.authenticatedUsers.idMap = {}
}
