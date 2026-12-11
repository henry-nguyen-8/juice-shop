/*
 * U10: setup (bật 2FA)   (routes/2fa.ts:97)
 *
 * Kỹ thuật: Decision Table + BVA (hộp đen), Branch coverage C2 (hộp trắng)
 * Stub: UserModel.findByPk. Đồng hồ đóng băng bằng mock.timers để BVA cửa sổ TOTP ổn định.
 * KHÔNG stub otplib / security.verify: ta tạo setupToken thật (security.authorize) và
 * mã TOTP thật (otplib.generateSync) -> test sát với hành vi thật mà vẫn không cần DB.
 * Thiết kế chi tiết: test/group/unit/design/U10_2fa.md
 */

import { describe, it, beforeEach, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { generateSecret, generateSync } from 'otplib'
import { setup } from '../../../routes/2fa'
import { UserModel } from '../../../models/user'
import * as security from '../../../lib/insecurity'
import { makeRes, statusOf, bearer, clearSessions } from './helpers'

const NOW = new Date(2026, 11, 12, 10, 0, 15) // giữa 1 bước TOTP 30s, không quan trọng nhưng cố định
const NOW_SEC = Math.floor(NOW.getTime() / 1000)
const SESSION = 'session-token'
const PASSWORD = 'J6aVjTgOpRs@?5l!Zkq2AYnCE@RF$P'

let req: any, res: any, secret: string, userModel: any

function login (totpSecret = '') {
  security.authenticatedUsers.put(SESSION, { data: { id: 1, email: 'wurstbrot@juice-sh.op', password: security.hash(PASSWORD), totpSecret } } as any)
}

const setupTokenFor = (s: string, type = 'totp_setup_secret') => security.authorize({ secret: s, type })
const totpAt = (offsetSeconds: number, s = secret) => generateSync({ secret: s, epoch: NOW_SEC + offsetSeconds })

async function run (body: Record<string, unknown>) {
  req.body = body
  await setup(req, res)
}

/** Body hợp lệ đầy đủ, có thể ghi đè từng trường */
const valid = (extra: Record<string, unknown> = {}) => ({
  password: PASSWORD, setupToken: setupTokenFor(secret), initialToken: totpAt(0), ...extra
})

function assertOk () {
  assert.equal(statusOf(res), 200)
  assert.equal(userModel.totpSecret, secret)
  assert.equal(userModel.save.mock.callCount(), 1)
  // session cache cũng được cập nhật
  assert.equal(security.authenticatedUsers.get(SESSION).data.totpSecret, secret)
}

function assert401 () {
  assert.equal(statusOf(res), 401)
  assert.equal(userModel.save.mock.callCount(), 0)
}

beforeEach(() => {
  mock.timers.enable({ apis: ['Date'], now: NOW })
  secret = generateSecret()
  req = { headers: bearer(SESSION), body: {} }
  res = makeRes()
  userModel = { id: 1, totpSecret: '' }
  userModel.save = mock.fn(async () => userModel)
  mock.method(UserModel, 'findByPk', async () => userModel)
})

afterEach(() => {
  mock.timers.reset()
  mock.restoreAll()
  clearSessions()
})

void describe('U10 2fa.setup', () => {
  void describe('Hộp đen: Decision Table', () => {
    // C1 đã đăng nhập | C2 mật khẩu đúng | C3 chưa bật 2FA | C4 setupToken đúng chữ ký
    // C5 setupToken đúng type | C6 initialToken đúng | C7 user có trong DB
    void it('U10-DT-R1: chưa đăng nhập -> 401', async () => {
      await run(valid())
      assert401()
    })
    void it('U10-DT-R2: sai mật khẩu -> 401', async () => {
      login()
      await run(valid({ password: 'wrong' }))
      assert401()
    })
    void it('U10-DT-R3: đã bật 2FA rồi -> 401', async () => {
      login('EXISTINGSECRET')
      await run(valid())
      assert401()
    })
    void it('U10-DT-R4: setupToken bị sửa (chữ ký sai) -> 401', async () => {
      login()
      const token = setupTokenFor(secret)
      await run(valid({ setupToken: token.slice(0, -4) + 'AAAA' }))
      assert401()
    })
    void it('U10-DT-R5: setupToken đúng chữ ký nhưng sai type -> 401', async () => {
      login()
      await run(valid({ setupToken: setupTokenFor(secret, 'password_valid_needs_second_factor_token') }))
      assert401()
    })
    void it('U10-DT-R6: initialToken sai -> 401', async () => {
      login()
      // chọn 1 mã chắc chắn khác mã đúng hiện tại
      await run(valid({ initialToken: totpAt(0) === '000000' ? '111111' : '000000' }))
      assert401()
    })
    void it('U10-DT-R7: user không còn trong DB -> 401', async () => {
      login()
      mock.method(UserModel, 'findByPk', async () => null)
      await run(valid())
      assert.equal(statusOf(res), 401)
    })
    void it('U10-DT-R8: tất cả hợp lệ -> 200, lưu totpSecret', async () => {
      login()
      await run(valid())
      assertOk()
    })
  })

  void describe('Hộp đen: BVA trên cửa sổ thời gian TOTP (epochTolerance = 30s)', () => {
    // Mã tạo ở thời điểm lệch t giây so với "bây giờ". Hợp lệ khi |t| <= 30.
    for (const [offset, ok] of [[-60, false], [-30, true], [0, true], [30, true], [60, false]] as const) {
      void it(`U10-BVA-T${offset}: mã của ${offset}s -> ${ok ? '200' : '401'}`, async () => {
        login()
        await run(valid({ initialToken: totpAt(offset) }))
        ok ? assertOk() : assert401()
      })
    }
  })

  void describe('Hộp đen: BVA trên mật khẩu xác nhận', () => {
    void it('U10-BVA-P1: thiếu 1 ký tự cuối -> 401', async () => {
      login()
      await run(valid({ password: PASSWORD.slice(0, -1) }))
      assert401()
    })
    void it('U10-BVA-P2: thừa 1 ký tự -> 401', async () => {
      login()
      await run(valid({ password: PASSWORD + 'x' }))
      assert401()
    })
    void it('U10-BVA-P3: chuỗi rỗng -> 401', async () => {
      login()
      await run(valid({ password: '' }))
      assert401()
    })
  })

  void describe('Hộp trắng: Branch coverage', () => {
    void it('U10-WB-B1: không gửi setupToken -> verify() = false -> destructure từ false -> type undefined -> 401', async () => {
      login()
      await run(valid({ setupToken: undefined }))
      assert401()
    })
    void it('U10-WB-B2: không gửi password -> hash(undefined) ném lỗi -> catch -> 401', async () => {
      login()
      await run(valid({ password: undefined }))
      assert401()
    })
    void it('U10-WB-B3: setupToken chứa secret khác với secret dùng tạo initialToken -> 401', async () => {
      login()
      const other = generateSecret()
      await run(valid({ setupToken: setupTokenFor(other) }))
      assert401()
    })
    void it('U10-WB-B4: userModel.save reject -> catch -> 401', async () => {
      login()
      userModel.save = mock.fn(async () => { throw new Error('db down') })
      await run(valid())
      assert.equal(statusOf(res), 401)
    })
  })
})
