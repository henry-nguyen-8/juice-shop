/*
 * U08: changePassword   (routes/changePassword.ts:12)
 *
 * Kỹ thuật: Decision Table + BVA (hộp đen), Branch + Condition coverage (hộp trắng)
 * Stub: UserModel.findByPk; phiên đăng nhập được giả lập bằng security.authenticatedUsers.put()
 * Đặc tả ngầm cho BVA độ dài mật khẩu: frontend chỉ cho 5..40 ký tự
 *   (frontend/src/app/change-password/change-password.component.ts:63-64)
 * Thiết kế chi tiết: test/group/unit/design/U08_changePassword.md
 */

import { describe, it, beforeEach, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { changePassword } from '../../../routes/changePassword'
import { UserModel } from '../../../models/user'
import { challenges } from '../../../data/datacache'
import * as security from '../../../lib/insecurity'
import { makeRes, statusOf, lastArg, fakeChallenge, clearSessions } from './helpers'

const TOKEN = 'session-token-of-jim'
const CURRENT = 'ncc-1701'

let req: any, res: any, next: any, dbUser: any

/** Đăng nhập giả: session TOKEN ứng với user id (mặc định 2 = Jim). */
function login (id = 2, password = CURRENT) {
  security.authenticatedUsers.put(TOKEN, { data: { id, password: security.hash(password) } } as any)
}

// Lưu ý: truyền null (không phải undefined) để test "không có header",
// vì truyền undefined vào tham số có default thì JS sẽ dùng luôn giá trị default.
async function run (query: Record<string, unknown>, authorization: string | null = `Bearer ${TOKEN}`) {
  req.query = query
  req.headers = authorization ? { authorization } : {}
  await changePassword()(req, res, next)
}

function assert401 (message: string) {
  assert.equal(statusOf(res), 401)
  assert.equal(lastArg(res.send), message)
}

function assertBlocked () {
  assert.match(lastArg(next).message, /^Blocked illegal activity by 1\.2\.3\.4$/)
}

beforeEach(() => {
  req = { query: {}, headers: {}, connection: { remoteAddress: '1.2.3.4' } }
  res = makeRes()
  next = mock.fn()
  dbUser = { id: 2, password: security.hash(CURRENT) }
  // Giống model thật: setter password sẽ băm MD5 trước khi lưu
  dbUser.update = mock.fn(async ({ password }: { password: string }) => { dbUser.password = security.hash(password); return dbUser })
  mock.method(UserModel, 'findByPk', async () => dbUser)
  challenges.changePasswordBenderChallenge = fakeChallenge()
})

afterEach(() => {
  mock.restoreAll()
  clearSessions()
})

void describe('U08 changePassword', () => {
  void describe('Hộp đen: Decision Table', () => {
    // C1 new có giá trị | C2 new == repeat | C3 có header Authorization | C4 session hợp lệ
    // C5 có gửi current | C6 current đúng | C7 user còn trong DB
    void it('U08-DT-R1: new rỗng -> 401 Password cannot be empty.', async () => {
      await run({ current: CURRENT, new: '', repeat: '' })
      assert401('Password cannot be empty.')
    })

    void it('U08-DT-R2: new != repeat -> 401 do not match', async () => {
      await run({ current: CURRENT, new: 'abcde', repeat: 'abcdf' })
      assert401('New and repeated password do not match.')
    })

    void it('U08-DT-R3: không có Authorization -> next(Error Blocked)', async () => {
      const get = mock.method(security.authenticatedUsers, 'get')
      await run({ current: CURRENT, new: 'abcde', repeat: 'abcde' }, null)
      assertBlocked()
      // phải dừng ở nhánh token === null, chưa hề tra session
      assert.equal(get.mock.callCount(), 0)
    })

    void it('U08-DT-R4: token không có session -> next(Error Blocked)', async () => {
      await run({ current: CURRENT, new: 'abcde', repeat: 'abcde' })
      assertBlocked()
    })

    void it('U08-DT-R5: current sai -> 401 Current password is not correct.', async () => {
      login()
      await run({ current: 'wrong', new: 'abcde', repeat: 'abcde' })
      assert401('Current password is not correct.')
      assert.equal(dbUser.update.mock.callCount(), 0)
    })

    void it('U08-DT-R6: tất cả hợp lệ -> 200 {user}, lưu mật khẩu mới', async () => {
      login()
      await run({ current: CURRENT, new: 'abcde', repeat: 'abcde' })
      assert.deepEqual(lastArg(dbUser.update), { password: 'abcde' })
      assert.equal(lastArg(res.json).user, dbUser)
      assert.equal(statusOf(res), undefined)
    })

    void it('U08-DT-R7: user đã bị xoá khỏi DB -> 404 User not found.', async () => {
      login()
      mock.method(UserModel, 'findByPk', async () => null)
      await run({ current: CURRENT, new: 'abcde', repeat: 'abcde' })
      assert.equal(statusOf(res), 404)
      assert.equal(lastArg(res.send), 'User not found.')
    })

    void it('U08-DT-R8: không gửi current -> phải bị từ chối', { todo: 'DEF-12: bỏ trống current password thì bỏ qua bước kiểm tra (lỗ hổng cố ý, challenge changePasswordBender)' }, async () => {
      login()
      await run({ new: 'abcde', repeat: 'abcde' })
      assert.equal(statusOf(res), 401)
    })
  })

  void describe('Hộp đen: BVA trên độ dài mật khẩu mới (đặc tả frontend: 5..40)', () => {
    // Biên hợp lệ: 5 và 40 -> phải đổi được
    for (const len of [5, 40]) {
      void it(`U08-BVA-L${len}: ${len} ký tự -> đổi thành công`, async () => {
        login()
        const pw = 'x'.repeat(len)
        await run({ current: CURRENT, new: pw, repeat: pw })
        assert.deepEqual(lastArg(dbUser.update), { password: pw })
      })
    }
    // Ngoài biên: 4 và 41 -> theo đặc tả phải bị chặn, nhưng backend không kiểm tra
    for (const len of [4, 41]) {
      void it(`U08-BVA-L${len}: ${len} ký tự -> phải bị từ chối`, { todo: 'DEF-13: backend không kiểm tra độ dài mật khẩu 5..40' }, async () => {
        login()
        const pw = 'x'.repeat(len)
        await run({ current: CURRENT, new: pw, repeat: pw })
        assert.equal(dbUser.update.mock.callCount(), 0)
      })
    }
    void it('U08-BVA-L0: 0 ký tự -> 401 Password cannot be empty.', async () => {
      await run({ current: CURRENT, new: '', repeat: '' })
      assert401('Password cannot be empty.')
    })
    void it('U08-BVA-L1: 1 ký tự -> phải bị từ chối', { todo: 'DEF-13: backend không kiểm tra độ dài mật khẩu 5..40' }, async () => {
      login()
      await run({ current: CURRENT, new: 'x', repeat: 'x' })
      assert.equal(dbUser.update.mock.callCount(), 0)
    })
  })

  void describe('Hộp trắng: Branch + Condition coverage', () => {
    // Điều kiện ghép dòng 19: !newPassword || newPassword === 'undefined'
    void it('U08-WB-C1: new thiếu hẳn (undefined) -> vế trái đúng -> 401 empty', async () => {
      await run({ current: CURRENT })
      assert401('Password cannot be empty.')
    })
    void it('U08-WB-C2: new = chuỗi "undefined" -> vế phải đúng -> 401 empty', async () => {
      await run({ current: CURRENT, new: 'undefined', repeat: 'undefined' })
      assert401('Password cannot be empty.')
    })

    void it('U08-WB-B1: user.update reject -> catch -> next(error)', async () => {
      login()
      dbUser.update = mock.fn(async () => { throw new Error('db down') })
      await run({ current: CURRENT, new: 'abcde', repeat: 'abcde' })
      assert.equal(lastArg(next).message, 'db down')
    })

    // Lambda Bender: user.id === 3 && !currentPassword && user.password === hash('slurmCl4ssic')
    void it('U08-WB-C3: id=3, không current, new=slurmCl4ssic -> solve changePasswordBenderChallenge', async () => {
      login(3, 'whatever')
      dbUser.id = 3
      await run({ new: 'slurmCl4ssic', repeat: 'slurmCl4ssic' })
      assert.equal(challenges.changePasswordBenderChallenge.solved, true)
    })
    void it('U08-WB-C4: id=3, có current đúng -> không solve', async () => {
      login(3, CURRENT)
      dbUser.id = 3
      await run({ current: CURRENT, new: 'slurmCl4ssic', repeat: 'slurmCl4ssic' })
      assert.equal(challenges.changePasswordBenderChallenge.solved, false)
    })
    void it('U08-WB-C5: id=3, không current, mật khẩu khác -> không solve', async () => {
      login(3, 'whatever')
      dbUser.id = 3
      await run({ new: 'other-pass', repeat: 'other-pass' })
      assert.equal(challenges.changePasswordBenderChallenge.solved, false)
    })
    void it('U08-WB-C6: id khác 3 -> không solve', async () => {
      login()
      await run({ new: 'slurmCl4ssic', repeat: 'slurmCl4ssic' })
      assert.equal(challenges.changePasswordBenderChallenge.solved, false)
    })
  })
})
