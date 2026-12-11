# U11 · `verifyCaptcha` · `routes/captcha.ts:35`

Test: [`../captcha.unit.test.ts`](../captcha.unit.test.ts) · Stub: `CaptchaModel.findOne`

Chức năng: middleware trước khi gửi feedback; so đáp án gửi lên (`body.captcha`) với đáp án lưu trong DB (chuỗi).

## Hộp trắng: CFG

```mermaid
flowchart TD
  A(["start"]) --> F["captcha = findOne(captchaId)"]
  F --> D1{"captcha != null && body.captcha === captcha.answer"}
  D1 -- T --> N["next()"]
  D1 -- F --> E["401 Wrong answer to CAPTCHA"]
  F -. throw .-> C["catch → next(error)"]
```

V(G) = 1 quyết định + try/catch + 1 = **3**.

| captcha != null | === answer | Kết quả | Test |
|---|---|---|---|
| T | T | next() | U11-EP-01 |
| T | F | 401 | U11-EP-02 |
| F | – | 401 | U11-EP-05 |
| (throw) | | next(error) | U11-WB-B1 |

## Hộp đen: Equivalence Partitioning

| Biến | Lớp | TC | Expected |
|---|---|---|---|
| captchaId | I1 tồn tại | EP-01 | – |
| | I2 không tồn tại | EP-05 | 401 |
| captcha | A1 đúng | EP-01 | next() |
| | A2 sai | EP-02 | 401 |
| | A3 thiếu | EP-03 | 401 |
| | A4 đúng giá trị nhưng kiểu number | EP-04 | 401 (so sánh `===` chặt) |

## Hộp đen: BVA (đáp án đúng = `"10"`)

| Input | `9` | **`10`** | `11` | `""` | `" 10"` | `"10 "` | `010` |
|---|---|---|---|---|---|---|---|
| Expected | 401 | next | 401 | 401 | 401 | 401 | 401 |

Đáp án âm: đúng `"-9"` → next; gửi `"9"` → 401.
