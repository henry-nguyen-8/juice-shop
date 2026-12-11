# U12 · `profileImageFileUpload` · `routes/profileImageFileUpload.ts:14`

Test: [`../profileImageFileUpload.unit.test.ts`](../profileImageFileUpload.unit.test.ts)
Stub: `fs.writeFile` (không ghi đĩa), `UserModel.findByPk`, `logger.warn` (để kiểm tra log)
Không stub: thư viện `file-type` — dùng buffer thật (`test/files/validProfileImage.jpg`, `.docx`, PNG/PDF dựng từ magic bytes).

> Giới hạn **kích thước** file nằm ở cấu hình `multer` trong `server.ts`, không thuộc unit này. BVA ở đây làm trên buffer theo góc độ *nhận dạng loại file*.

## Hộp trắng: CFG

```mermaid
flowchart TD
  A(["start"]) --> D1{"buffer === undefined"}
  D1 -- T --> E1["500 + next(Illegal file type)"]
  D1 -- F --> FT["type = fileType.fromBuffer"]
  FT --> D2{"type === undefined"}
  D2 -- T --> E2["500 + next(Illegal file type)"]
  D2 -- F --> D3{"type === null || !mime.startsWith('image')"}
  D3 -- T --> E3["415 + next(Error ...: mime)"]
  D3 -- F --> D4{"!loggedInUser"}
  D4 -- T --> E4["next(Error Blocked)"]
  D4 -- F --> W["try fs.writeFile"]
  W -. throw .-> LOG["logger.warn"]
  W --> U["user = findByPk"]
  LOG --> U
  U --> D5{"user != null"}
  D5 -- T --> UP["user.update(profileImage)"]
  D5 -- F --> R
  UP --> R["res.redirect /profile"]
  UP -. throw .-> C["next(error)"]
  C --> R
```

V(G) = 5 quyết định + 2 try/catch + 1 = **8**.

| Nhánh / điều kiện | Test |
|---|---|
| D1=T | DT-R1 |
| D2=T | DT-R2, BVA-0, BVA-1, BVA-7 |
| D3: `type===null` | **Infeasible ở mức C3** — `fromBuffer` chỉ trả object hoặc `undefined`, nên vế này luôn `false`. nyc vẫn tính là "đã phủ" vì vế được *tính* (xem ghi chú ở U05) |
| D3: `!mime.startsWith('image')` T/F | DT-R3 / DT-R5 |
| ternary `uploadedFileType ? ': '+mime : '.'` nhánh `'.'` | **Infeasible** (cùng lý do) |
| D4=T/F | DT-R4 / DT-R5 |
| catch writeFile: `err instanceof Error` T/F | WB-B1 / WB-B2 |
| D5=T/F | DT-R5 / DT-R6 |
| catch update | WB-B3 (→ **DEF-15**) |

## Hộp đen: Decision Table

| Rule | R1 | R2 | R3 | R4 | R5 | R6 |
|---|---|---|---|---|---|---|
| C1 có file | N | Y | Y | Y | Y | Y |
| C2 nhận dạng được | – | N | Y | Y | Y | Y |
| C3 là ảnh | – | – | N | Y | Y | Y |
| C4 đã đăng nhập | – | – | – | N | Y | Y |
| C5 user trong DB | – | – | – | – | Y | N |
| **Expected** | 500 | 500 | 415 | Blocked | lưu + redirect | redirect, không update |

## Hộp đen: BVA (kích thước buffer so với chữ ký PNG 8 byte)

| Buffer | 0 byte | 1 byte | 7 byte | 16 byte (đủ chữ ký + IHDR) |
|---|---|---|---|---|
| Expected | 500 | 500 | 500 | lưu `.png` |

> **DEF-15**: khi `user.update` lỗi, code gọi `next(error)` nhưng **không `return`**, nên vẫn chạy `res.redirect` → gửi 2 response cho 1 request (Express báo *Cannot set headers after they are sent*).
