# Unit test – 12 unit (U01 – U12)

Phần **Unit test** trong kế hoạch kiểm thử OWASP Juice Shop của nhóm.

## Chạy

```bash
npm install                        # lần đầu
npm run test:group:unit            # chạy toàn bộ unit test (khoảng 5 giây)
npm run test:group:unit:coverage   # chạy + đo coverage + bảng coverage theo unit
npm run test:group:unit:cases      # xuất test-cases.csv để dán vào Google Sheet
```

Kết quả coverage nằm ở:
- `coverage/group-unit/index.html`: báo cáo HTML, dòng đỏ/vàng (minh chứng)
- `coverage/group-unit/by-unit.md`: bảng coverage **theo từng unit** (`coverage-by-unit.mjs` sinh ra)

## Cấu trúc

| File | Nội dung |
|---|---|
| `helpers.ts` | `req`/`res`/`next` giả, tạo JWT customer/deluxe, dọn session |
| `basketItems.unit.test.ts` | U01, U02 |
| `wallet.unit.test.ts` | U03 |
| `coupon.unit.test.ts` | U04 |
| `payment.unit.test.ts` | U05 |
| `delivery.unit.test.ts` | U06 |
| `deluxe.unit.test.ts` | U07 |
| `changePassword.unit.test.ts` | U08 |
| `resetPassword.unit.test.ts` | U09 |
| `2fa.unit.test.ts` | U10 |
| `captcha.unit.test.ts` | U11 |
| `profileImageFileUpload.unit.test.ts` | U12 |
| `design/Uxx_*.md` | Thiết kế: CFG, V(G), bảng DT/EP/BVA, đối chiếu nhánh ↔ test |
| `design/test-cases.csv` | Danh sách test case (sinh tự động) |
| `nycrc.json` | Cấu hình nyc: chỉ đo 11 file route của nhóm |
| `coverage-by-unit.mjs` | Tính coverage theo phạm vi dòng của từng unit, tách nhánh giả do transpiler |
| `export-test-cases.mjs` | Xuất CSV từ kết quả chạy thật |

## Quy ước

- **Tên test** = `<ID>: <input> -> <expected>`. ID có dạng `Uxx-<kỹ thuật>-<số>`:
  `DT` Decision Table · `EP` Equivalence Partitioning · `BVA` Boundary Value Analysis · `WB` hộp trắng.
- **Cô lập unit**: mọi truy cập DB (Sequelize model) được thay bằng stub `mock.method(Model, 'findOne', ...)`.
  Logic thuần không I/O (`security.hash/hmac/authorize/isDeluxe`, `discountFromCoupon`, `file-type`, `otplib`) **không** stub.
  Ta đưa vào input thật để hành vi sát thực tế.
- **Thời gian** được đóng băng bằng `mock.timers` (U04, U07, U10) để test không phụ thuộc ngày chạy.
- **Test ghi nhận defect** có option `{ todo: 'DEF-xx: ...' }`. Expected được viết theo hành vi *đúng*, nên test hiện **fail**.
  `node:test` báo các test này là `# TODO` thay vì làm đỏ cả bộ. Khi dev sửa lỗi, test sẽ tự chuyển sang pass.

## Tiêu chí phủ

**C2 (branch) cho mọi unit + C3 (condition) cho các điều kiện ghép**. Kết quả (xem `by-unit.md`):

- Statement (C1): **100%** cả 12 unit
- Branch thực (C2): **100%** cho 11 unit; U12 đạt 16/17, nhánh còn lại *infeasible*
- Function: **100%**

Hai lưu ý khi đọc số liệu nyc:
1. **Nhánh giả (artifact)**: tsx/esbuild chèn hàm phụ vào code đã biên dịch, source map gán nhầm về dòng khai báo hàm.
   Chúng xuất hiện như `binary-expr` mà mọi vế cùng vị trí. Script `coverage-by-unit.mjs` loại chúng ra và in số lượng.
2. **nyc không đo C3 chặt**: istanbul coi một vế của `&&`/`||` là đã phủ khi vế đó *được tính*, không cần nó nhận cả true lẫn false.
   C3 vì vậy được chứng minh bằng bảng tổ hợp trong `design/*.md`. Ví dụ U05: nyc báo 100% nhưng có 1 tổ hợp infeasible.

## Kiểm chứng bộ test (mutation testing thủ công)

Gài 3 lỗi "lệch biên" vào code, chạy test, rồi khôi phục bằng `git checkout`:

| Mutant | Bị bắt bởi |
|---|---|
| `basketItems.ts:95` `>=` → `>` | U01-BVA-S10, U02-BVA-Q1 |
| `deluxe.ts:26` `< 49` → `<= 49` | U07-BVA-W49 |
| `deluxe.ts:36` `expMonth - 1 <` → `expMonth <` | U07-BVA-C2 |

Cả 3 mutant đều bị bắt, và chỉ các test **BVA** bắt được. Đây là minh chứng cho vai trò của phân tích giá trị biên.

## Defect phát hiện (nối tiếp DEF-01..08 của nhóm)

| ID | Unit | Mô tả | Test |
|---|---|---|---|
| DEF-09 | U03 | Nạp ví số âm / 0 vẫn trả 200; số âm làm *giảm* số dư | U03-EP-04, U03-BVA-B0, U03-BVA-Bm1 |
| DEF-10 | U07 | `paymentMode` khác `wallet`/`card` → Deluxe miễn phí (lỗ hổng cố ý, challenge *freeDeluxe*) | U07-DT-R7 |
| DEF-11 | U07 | User không có ví (`wallet == null`) vẫn được nâng cấp bằng ví | U07-DT-R8 |
| DEF-12 | U08 | Bỏ trống mật khẩu hiện tại thì bỏ qua bước xác minh (lỗ hổng cố ý, challenge *changePasswordBender*) | U08-DT-R8 |
| DEF-13 | U08, U09 | Backend không kiểm tra độ dài mật khẩu 5..40 (chỉ frontend kiểm tra) | U08-BVA-L1/L4/L41, U09-BVA-L4 |
| DEF-14 | U09 | Trả lời đúng nhưng user không tồn tại → không gửi response, request treo | U09-DT-R8 |
| DEF-15 | U12 | `user.update` lỗi → `next(error)` rồi vẫn `res.redirect` → 2 response | U12-WB-B3 |

> DEF-10 và DEF-12 là lỗ hổng **cố ý** của Juice Shop (ứng dụng dùng để luyện tấn công). Chúng vẫn được ghi nhận vì
> vi phạm hành vi mong đợi; trong báo cáo nên chú thích "intended vulnerability".
