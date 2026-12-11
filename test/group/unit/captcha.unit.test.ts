/*
 * U11: verifyCaptcha   (routes/captcha.ts:35)
 *
 * Kỹ thuật: Equivalence Partitioning + BVA (hộp đen), Branch + Condition coverage (hộp trắng)
 * Stub: CaptchaModel.findOne
 * Thiết kế chi tiết: test/group/unit/design/U11_captcha.md
 */

import { describe, it, beforeEach, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { verifyCaptcha } from '../../../routes/captcha'
import { CaptchaModel } from '../../../models/captcha'
import { makeRes, statusOf, lastArg } from './helpers'

const WRONG = 'Wrong answer to CAPTCHA. Please try again.'

let req: any, res: any, next: any

/** Captcha id=1 trong DB có đáp án (dạng chuỗi, giống CaptchaModel thật) = answer */
function stubCaptcha (answer: string | null) {
  return mock.method(CaptchaModel, 'findOne', async () => answer === null ? null : { captchaId: 1, answer })
}

async function run (body: Record<string, unknown>) {
  req.body = body
  await verifyCaptcha()(req, res, next)
}

function assertPassed () {
  assert.equal(next.mock.callCount(), 1)
  assert.equal(next.mock.calls[0].arguments.length, 0)
  assert.equal(statusOf(res), undefined)
}

function assertWrong () {
  assert.equal(next.mock.callCount(), 0)
  assert.equal(statusOf(res), 401)
  assert.equal(lastArg(res.send), WRONG)
}

beforeEach(() => {
  req = { body: {} }
  res = makeRes()
  next = mock.fn()
})

afterEach(() => { mock.restoreAll() })

void describe('U11 verifyCaptcha', () => {
  void describe('Hộp đen: Equivalence Partitioning', () => {
    // captchaId: I1 tồn tại | I2 không tồn tại / thiếu
    // captcha (đáp án gửi lên): A1 đúng | A2 sai | A3 thiếu | A4 đúng giá trị nhưng sai kiểu (number)
    void it('U11-EP-01: I1 + A1 -> next()', async () => {
      const findOne = stubCaptcha('10')
      await run({ captchaId: 1, captcha: '10' })
      assertPassed()
      assert.deepEqual(findOne.mock.calls[0].arguments[0], { where: { captchaId: 1 } })
    })
    void it('U11-EP-02: I1 + A2 -> 401', async () => {
      stubCaptcha('10')
      await run({ captchaId: 1, captcha: '42' })
      assertWrong()
    })
    void it('U11-EP-03: I1 + A3 (không gửi đáp án) -> 401', async () => {
      stubCaptcha('10')
      await run({ captchaId: 1 })
      assertWrong()
    })
    void it('U11-EP-04: I1 + A4 (gửi số 10 thay vì chuỗi "10") -> 401 vì so sánh ===', async () => {
      stubCaptcha('10')
      await run({ captchaId: 1, captcha: 10 })
      assertWrong()
    })
    void it('U11-EP-05: I2 (captchaId không tồn tại) -> 401', async () => {
      stubCaptcha(null)
      await run({ captchaId: 999, captcha: '10' })
      assertWrong()
    })
  })

  void describe('Hộp đen: BVA quanh đáp án đúng "10"', () => {
    const cases = [['9', false], ['10', true], ['11', false], ['', false], [' 10', false], ['10 ', false], ['010', false]] as const
    cases.forEach(([given, ok], i) => {
      void it(`U11-BVA-0${i + 1}: captcha="${given}" -> ${ok ? 'next()' : '401'}`, async () => {
        stubCaptcha('10')
        await run({ captchaId: 1, captcha: given })
        ok ? assertPassed() : assertWrong()
      })
    })
    // Đáp án âm (biểu thức kiểu 1-5*2) là chuỗi có dấu trừ
    void it('U11-BVA-08: đáp án âm, gửi "-9" -> next()', async () => {
      stubCaptcha('-9')
      await run({ captchaId: 1, captcha: '-9' })
      assertPassed()
    })
    void it('U11-BVA-09: đáp án âm, gửi thiếu dấu trừ "9" -> 401', async () => {
      stubCaptcha('-9')
      await run({ captchaId: 1, captcha: '9' })
      assertWrong()
    })
  })

  void describe('Hộp trắng: Branch + Condition coverage', () => {
    // Điều kiện dòng 38: (captcha != null) && req.body.captcha === captcha.answer
    // TT -> EP-01 | TF -> EP-02 | F* -> EP-05 ; thêm nhánh catch:
    void it('U11-WB-B1: CaptchaModel.findOne reject -> catch -> next(error)', async () => {
      mock.method(CaptchaModel, 'findOne', async () => { throw new Error('db down') })
      await run({ captchaId: 1, captcha: '10' })
      assert.equal(lastArg(next).message, 'db down')
      assert.equal(statusOf(res), undefined)
    })
  })
})
