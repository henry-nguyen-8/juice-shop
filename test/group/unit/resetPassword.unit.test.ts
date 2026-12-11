/*
 * U09: resetPassword   (routes/resetPassword.ts:16) + helper verifySecurityAnswerChallenges (:57)
 *
 * Kỹ thuật: Decision Table + BVA (hộp đen), Branch + Condition coverage (hộp trắng)
 * Stub: SecurityAnswerModel.findOne, UserModel.findByPk
 * security.hmac KHÔNG stub (hàm băm thuần) -> câu trả lời đúng = security.hmac(answer)
 * Đặc tả ngầm cho BVA độ dài mật khẩu: frontend yêu cầu tối thiểu 5 ký tự
 *   (frontend/src/app/forgot-password/forgot-password.component.ts:63)
 * Thiết kế chi tiết: test/group/unit/design/U09_resetPassword.md
 */

import { describe, it, beforeEach, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import config from 'config'
import { resetPassword } from '../../../routes/resetPassword'
import { SecurityAnswerModel } from '../../../models/securityAnswer'
import { UserModel } from '../../../models/user'
import { challenges, users } from '../../../data/datacache'
import * as security from '../../../lib/insecurity'
import { makeRes, statusOf, lastArg, fakeChallenge } from './helpers'

const ANSWER = 'Samuel'
const RESET_CHALLENGES = [
  'resetPasswordJimChallenge', 'resetPasswordBenderChallenge', 'resetPasswordBjoernChallenge',
  'resetPasswordMortyChallenge', 'resetPasswordBjoernOwaspChallenge', 'resetPasswordUvoginChallenge',
  'geoStalkingMetaChallenge', 'geoStalkingVisualChallenge'
] as const
// id thật của các user này trong data/static/users.yml không quan trọng với unit test, chỉ cần phân biệt
const USER_IDS = { jim: 2, bender: 3, bjoern: 4, morty: 5, bjoernOwasp: 6, uvogin: 7, john: 8, emma: 9 }

let req: any, res: any, next: any, dbUser: any

function stubAnswer (userId: number | null, answer = ANSWER) {
  return mock.method(SecurityAnswerModel, 'findOne', async () =>
    userId === null ? null : { UserId: userId, answer: security.hmac(answer) })
}

function stubUser (id: number) {
  dbUser = { id }
  dbUser.update = mock.fn(async () => dbUser)
  return mock.method(UserModel, 'findByPk', async () => dbUser)
}

async function run (body: Record<string, unknown>) {
  req.body = body
  await resetPassword()(req, res, next)
}

const valid = (extra: Record<string, unknown> = {}) => ({ email: 'jim@juice-sh.op', answer: ANSWER, new: 'abcde', repeat: 'abcde', ...extra })

function memoryAnswer (key: 'geoStalkingMetaSecurityAnswer' | 'geoStalkingVisualSecurityAnswer'): string {
  return config.get<any[]>('memories').find(m => m[key])[key]
}

beforeEach(() => {
  req = { body: {}, connection: { remoteAddress: '1.2.3.4' } }
  res = makeRes()
  next = mock.fn()
  for (const key of RESET_CHALLENGES) challenges[key] = fakeChallenge()
  for (const [name, id] of Object.entries(USER_IDS)) users[name] = { id } as any
})

afterEach(() => {
  mock.restoreAll()
  for (const name of Object.keys(USER_IDS)) delete users[name]
})

void describe('U09 resetPassword', () => {
  void describe('Hộp đen: Decision Table', () => {
    // C1 có email | C2 có answer | C3 new có giá trị | C4 new == repeat | C5 câu trả lời đúng | C6 user tồn tại
    void it('U09-DT-R1: thiếu email -> next(Error Blocked)', async () => {
      await run(valid({ email: undefined }))
      assert.equal(lastArg(next).message, 'Blocked illegal activity by 1.2.3.4')
    })
    void it('U09-DT-R2: thiếu answer -> next(Error Blocked)', async () => {
      await run(valid({ answer: '' }))
      assert.equal(lastArg(next).message, 'Blocked illegal activity by 1.2.3.4')
    })
    void it('U09-DT-R3: new rỗng -> 401 Password cannot be empty.', async () => {
      await run(valid({ new: '', repeat: '' }))
      assert.equal(statusOf(res), 401)
      assert.equal(lastArg(res.send), 'Password cannot be empty.')
    })
    void it('U09-DT-R4: new != repeat -> 401 do not match', async () => {
      await run(valid({ repeat: 'abcdX' }))
      assert.equal(lastArg(res.send), 'New and repeated password do not match.')
    })
    void it('U09-DT-R5: câu trả lời sai -> 401 Wrong answer', async () => {
      stubAnswer(USER_IDS.jim, 'Something else')
      await run(valid())
      assert.equal(statusOf(res), 401)
      assert.equal(lastArg(res.send), 'Wrong answer to security question.')
    })
    void it('U09-DT-R6: email không có câu hỏi bảo mật (DB null) -> 401 Wrong answer', async () => {
      stubAnswer(null)
      await run(valid())
      assert.equal(lastArg(res.send), 'Wrong answer to security question.')
    })
    void it('U09-DT-R7: tất cả hợp lệ -> json {user}, cập nhật mật khẩu', async () => {
      const findOne = stubAnswer(USER_IDS.jim)
      stubUser(USER_IDS.jim)
      await run(valid())
      assert.deepEqual(lastArg(dbUser.update), { password: 'abcde' })
      assert.deepEqual(lastArg(res.json), { user: dbUser })
      // truy vấn join theo email
      assert.deepEqual(findOne.mock.calls[0].arguments[0].include[0].where, { email: 'jim@juice-sh.op' })
    })
    void it('U09-DT-R8: trả lời đúng nhưng user không còn trong DB -> phải trả về lỗi', { todo: 'DEF-14: không gửi response nào -> request bị treo' }, async () => {
      stubAnswer(USER_IDS.jim)
      mock.method(UserModel, 'findByPk', async () => null)
      await run(valid())
      assert.ok(res.json.mock.callCount() + res.send.mock.callCount() + next.mock.callCount() > 0)
    })
  })

  void describe('Hộp đen: BVA', () => {
    void it('U09-BVA-L5: mật khẩu 5 ký tự (biên dưới frontend) -> thành công', async () => {
      stubAnswer(USER_IDS.jim)
      stubUser(USER_IDS.jim)
      await run(valid({ new: '12345', repeat: '12345' }))
      assert.deepEqual(lastArg(dbUser.update), { password: '12345' })
    })
    void it('U09-BVA-L4: mật khẩu 4 ký tự -> phải bị từ chối', { todo: 'DEF-13: backend không kiểm tra độ dài tối thiểu' }, async () => {
      stubAnswer(USER_IDS.jim)
      stubUser(USER_IDS.jim)
      await run(valid({ new: '1234', repeat: '1234' }))
      assert.equal(dbUser.update.mock.callCount(), 0)
    })
    void it('U09-BVA-L0: mật khẩu 0 ký tự -> 401 empty', async () => {
      await run(valid({ new: '', repeat: '' }))
      assert.equal(lastArg(res.send), 'Password cannot be empty.')
    })
    // Biên của câu trả lời: khớp tuyệt đối, sai 1 ký tự, khác hoa/thường, thừa khoảng trắng
    const answers = [['Samuel', true], ['Samue', false], ['samuel', false], ['Samuel ', false]] as const
    answers.forEach(([answer, ok], i) => {
      void it(`U09-BVA-A${i + 1}: answer="${answer}" -> ${ok ? 'thành công' : '401 Wrong answer'}`, async () => {
        stubAnswer(USER_IDS.jim, ANSWER)
        stubUser(USER_IDS.jim)
        await run(valid({ answer }))
        ok ? assert.equal(dbUser.update.mock.callCount(), 1) : assert.equal(lastArg(res.send), 'Wrong answer to security question.')
      })
    })
  })

  void describe('Hộp trắng: Branch + Condition coverage', () => {
    void it('U09-WB-C1: new = chuỗi "undefined" -> 401 empty', async () => {
      await run(valid({ new: 'undefined', repeat: 'undefined' }))
      assert.equal(lastArg(res.send), 'Password cannot be empty.')
    })
    void it('U09-WB-B1: SecurityAnswerModel.findOne reject -> catch -> next(error)', async () => {
      mock.method(SecurityAnswerModel, 'findOne', async () => { throw new Error('db down') })
      await run(valid())
      assert.equal(lastArg(next).message, 'db down')
    })

    // verifySecurityAnswerChallenges: mỗi lambda có dạng user.id === X && answer === Y
    const solveCases: Array<[keyof typeof USER_IDS, string | (() => string), typeof RESET_CHALLENGES[number]]> = [
      ['jim', 'Samuel', 'resetPasswordJimChallenge'],
      ['bender', 'Stop\'n\'Drop', 'resetPasswordBenderChallenge'],
      ['bjoern', 'West-2082', 'resetPasswordBjoernChallenge'],
      ['morty', '5N0wb41L', 'resetPasswordMortyChallenge'],
      ['bjoernOwasp', 'Zaya', 'resetPasswordBjoernOwaspChallenge'],
      ['uvogin', 'Silence of the Lambs', 'resetPasswordUvoginChallenge'],
      ['john', () => memoryAnswer('geoStalkingMetaSecurityAnswer'), 'geoStalkingMetaChallenge'],
      ['emma', () => memoryAnswer('geoStalkingVisualSecurityAnswer'), 'geoStalkingVisualChallenge']
    ]
    solveCases.forEach(([name, answerOf, challengeKey], i) => {
      void it(`U09-WB-S${i + 1}: user ${name} + đúng câu trả lời -> solve ${challengeKey}`, async () => {
        const answer = typeof answerOf === 'function' ? answerOf() : answerOf
        stubAnswer(USER_IDS[name], answer)
        stubUser(USER_IDS[name])
        await run(valid({ answer }))
        assert.equal(challenges[challengeKey].solved, true)
        // các challenge khác không bị solve nhầm
        const others = RESET_CHALLENGES.filter(k => k !== challengeKey && challenges[k].solved)
        assert.deepEqual(others, [])
      })
    })

    void it('U09-WB-S9: user Jim nhưng câu trả lời khác "Samuel" -> không solve', async () => {
      stubAnswer(USER_IDS.jim, 'Other')
      stubUser(USER_IDS.jim)
      await run(valid({ answer: 'Other' }))
      assert.equal(challenges.resetPasswordJimChallenge.solved, false)
    })
  })
})
