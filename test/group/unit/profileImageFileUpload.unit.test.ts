/*
 * U12: profileImageFileUpload   (routes/profileImageFileUpload.ts:14)
 *
 * Kỹ thuật: Decision Table + BVA (hộp đen), Branch + Condition coverage (hộp trắng)
 * Stub: fs.writeFile (không ghi file thật ra đĩa), UserModel.findByPk
 * file-type KHÔNG stub: ta đưa vào buffer thật (ảnh JPG thật trong test/files, PNG/PDF dựng từ "magic bytes")
 * Thiết kế chi tiết: test/group/unit/design/U12_profileImageFileUpload.md
 *
 * Ghi chú hộp trắng: fileType.fromBuffer() trả về object hoặc undefined, không bao giờ trả null
 * -> vế `uploadedFileType === null` ở dòng 29 là INFEASIBLE.
 * Giới hạn KÍCH THƯỚC file không nằm trong unit này: nó do multer cấu hình ở server.ts,
 * nên BVA ở đây làm trên kích thước buffer theo góc nhìn nhận dạng file (0 byte, 1 byte, đủ header).
 */

import { describe, it, beforeEach, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { profileImageFileUpload } from '../../../routes/profileImageFileUpload'
import { UserModel } from '../../../models/user'
import * as security from '../../../lib/insecurity'
import logger from '../../../lib/logger'
import { makeRes, statusOf, lastArg, clearSessions } from './helpers'

const JPG = readFileSync('test/files/validProfileImage.jpg')
const DOCX = readFileSync('test/files/invalidProfileImageType.docx')
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0x0D, 0x49, 0x48, 0x44, 0x52])
const PDF = Buffer.from('%PDF-1.4\n%âãÏÓ\n1 0 obj\n<<>>\nendobj\n')
const TEXT = Buffer.from('just some plain text, no magic bytes here')

const TOKEN = 'cookie-token'
const USER_ID = 42

let req: any, res: any, next: any, dbUser: any, writeFile: any

function login () {
  security.authenticatedUsers.put(TOKEN, { data: { id: USER_ID } } as any)
}

async function run (buffer: Buffer | undefined, hasFile = true) {
  req.file = hasFile ? { buffer } : undefined
  await profileImageFileUpload()(req, res, next)
}

function assertSaved (ext: string) {
  assert.equal(writeFile.mock.calls[0].arguments[0], `frontend/dist/frontend/assets/public/images/uploads/${USER_ID}.${ext}`)
  assert.deepEqual(lastArg(dbUser.update), { profileImage: `assets/public/images/uploads/${USER_ID}.${ext}` })
  assert.equal(lastArg(res.redirect), process.env.BASE_PATH + '/profile')
  assert.equal(next.mock.callCount(), 0)
}

function assertRejected (status: number, message: RegExp) {
  assert.equal(statusOf(res), status)
  assert.match(lastArg(next).message, message)
  assert.equal(writeFile.mock.callCount(), 0)
  assert.equal(res.redirect.mock.callCount(), 0)
}

beforeEach(() => {
  req = { cookies: { token: TOKEN }, socket: { remoteAddress: '1.2.3.4' } }
  res = makeRes()
  next = mock.fn()
  writeFile = mock.method(fs, 'writeFile', async () => {})
  dbUser = { id: USER_ID }
  dbUser.update = mock.fn(async () => dbUser)
  mock.method(UserModel, 'findByPk', async () => dbUser)
})

afterEach(() => {
  mock.restoreAll()
  clearSessions()
})

void describe('U12 profileImageFileUpload', () => {
  void describe('Hộp đen: Decision Table', () => {
    // C1 có file | C2 nhận dạng được loại file | C3 là ảnh (mime image/*) | C4 đã đăng nhập | C5 user có trong DB
    void it('U12-DT-R1: không có file -> 500 Illegal file type', async () => {
      await run(undefined, false)
      assertRejected(500, /^Illegal file type$/)
    })
    void it('U12-DT-R2: file không nhận dạng được (text) -> 500 Illegal file type', async () => {
      login()
      await run(TEXT)
      assertRejected(500, /^Illegal file type$/)
    })
    void it('U12-DT-R3: nhận dạng được nhưng không phải ảnh (PDF) -> 415 kèm mime', async () => {
      login()
      await run(PDF)
      assertRejected(415, /does not accept this file type: application\/pdf/)
    })
    void it('U12-DT-R3b: file DOCX thật -> 415', async () => {
      login()
      await run(DOCX)
      assertRejected(415, /does not accept this file type/)
    })
    void it('U12-DT-R4: là ảnh nhưng chưa đăng nhập -> next(Error Blocked)', async () => {
      await run(JPG)
      assert.equal(lastArg(next).message, 'Blocked illegal activity by 1.2.3.4')
      assert.equal(writeFile.mock.callCount(), 0)
    })
    void it('U12-DT-R5: ảnh JPG + đã đăng nhập -> lưu file .jpg, cập nhật profileImage, redirect', async () => {
      login()
      await run(JPG)
      assertSaved('jpg')
    })
    void it('U12-DT-R6: ảnh + đăng nhập nhưng user không có trong DB -> không update, vẫn redirect', async () => {
      login()
      mock.method(UserModel, 'findByPk', async () => null)
      await run(JPG)
      assert.equal(dbUser.update.mock.callCount(), 0)
      assert.equal(lastArg(res.redirect), process.env.BASE_PATH + '/profile')
    })
  })

  void describe('Hộp đen: BVA trên buffer', () => {
    void it('U12-BVA-0: buffer rỗng (0 byte) -> 500 Illegal file type', async () => {
      login()
      await run(Buffer.alloc(0))
      assertRejected(500, /^Illegal file type$/)
    })
    void it('U12-BVA-1: 1 byte (0x89, mới là đầu của chữ ký PNG) -> 500', async () => {
      login()
      await run(Buffer.from([0x89]))
      assertRejected(500, /^Illegal file type$/)
    })
    void it('U12-BVA-7: 7/8 byte chữ ký PNG (thiếu 1 byte) -> 500', async () => {
      login()
      await run(PNG_SIGNATURE.subarray(0, 7))
      assertRejected(500, /^Illegal file type$/)
    })
    void it('U12-BVA-16: đủ chữ ký PNG + header IHDR -> nhận là ảnh PNG, lưu .png', async () => {
      login()
      await run(PNG_SIGNATURE)
      assertSaved('png')
    })
  })

  void describe('Hộp trắng: Branch coverage', () => {
    void it('U12-WB-B1: fs.writeFile lỗi -> logger.warn, vẫn update DB và redirect', async () => {
      login()
      writeFile.mock.mockImplementation(async () => { throw new Error('disk full') })
      const warn = mock.method(logger, 'warn', () => logger)
      await run(JPG)
      assert.equal(lastArg(warn), 'Error writing file: disk full')
      assert.equal(dbUser.update.mock.callCount(), 1)
      assert.equal(res.redirect.mock.callCount(), 1)
    })
    void it('U12-WB-B2: fs.writeFile ném giá trị không phải Error -> String(err)', async () => {
      login()
      // cố ý ném chuỗi (không phải Error) để đi vào nhánh String(err) của ternary dòng 44
      writeFile.mock.mockImplementation(async () => { throw 'EACCES' }) // eslint-disable-line no-throw-literal
      const warn = mock.method(logger, 'warn', () => logger)
      await run(JPG)
      assert.equal(lastArg(warn), 'Error writing file: EACCES')
    })
    void it('U12-WB-B3: user.update reject -> next(error), nhưng VẪN redirect', { todo: 'DEF-15: sau next(error) code vẫn chạy tiếp res.redirect -> gửi 2 response' }, async () => {
      login()
      dbUser.update = mock.fn(async () => { throw new Error('db down') })
      await run(JPG)
      assert.equal(lastArg(next).message, 'db down')
      assert.equal(res.redirect.mock.callCount(), 0)
    })
  })
})
