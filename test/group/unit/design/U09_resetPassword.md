# U09 · `resetPassword` · `routes/resetPassword.ts:16`

Test: [`../resetPassword.unit.test.ts`](../resetPassword.unit.test.ts)
Stub: `SecurityAnswerModel.findOne`, `UserModel.findByPk` · Không stub `security.hmac` (hàm băm thuần)

Input (body): `email`, `answer` (câu trả lời bảo mật), `new`, `repeat`.

## Hộp trắng: CFG

```mermaid
flowchart TD
  A(["start"]) --> D1{"!email || !answer"}
  D1 -- T --> E1["next(Error Blocked)"]
  D1 -- F --> D2{"!new || new === 'undefined'"}
  D2 -- T --> E2["401 empty"]
  D2 -- F --> D3{"new !== repeat"}
  D3 -- T --> E3["401 do not match"]
  D3 -- F --> F["data = SecurityAnswer.findOne(join User where email)"]
  F --> D4{"data != null && hmac(answer) === data.answer"}
  D4 -- F --> E4["401 Wrong answer"]
  D4 -- T --> U["user = findByPk(data.UserId)"]
  U --> D5{"user?"}
  D5 -- T --> OK["update → verifySecurityAnswerChallenges → json {user}"]
  D5 -- F --> HANG["(không gửi response) DEF-14"]
  F -. throw .-> C["catch → next(error)"]
```

V(G) = 5 quyết định + try/catch + 1 = **7** (chưa tính 8 lambda của `verifySecurityAnswerChallenges`).

### C3

| Điều kiện ghép | Tổ hợp | Test |
|---|---|---|
| D1 `!email \|\| !answer` | T– / FT / FF | DT-R1 / DT-R2 / DT-R7 |
| D2 `!new \|\| new==='undefined'` | T– / FT / FF | DT-R3 / WB-C1 / DT-R7 |
| D4 `data!=null && hmac===answer` | TT / TF / F– | DT-R7 / DT-R5 / DT-R6 |
| 8 lambda `user.id===X && answer===Y` | TT cho từng challenge | WB-S jim … emma |
| | TF (đúng user, sai câu) | WB-S-neg |
| | F (user khác) | mỗi WB-S kiểm tra 7 challenge còn lại **không** bị solve |

Hai lambda geoStalking còn chạy vòng `for` qua `config.memories` để tìm đáp án: được phủ trong WB-S john / emma.

## Hộp đen: Decision Table

| Rule | R1 | R2 | R3 | R4 | R5 | R6 | R7 | R8 |
|---|---|---|---|---|---|---|---|---|
| C1 có email | N | Y | Y | Y | Y | Y | Y | Y |
| C2 có answer | – | N | Y | Y | Y | Y | Y | Y |
| C3 new có giá trị | – | – | N | Y | Y | Y | Y | Y |
| C4 new == repeat | – | – | – | N | Y | Y | Y | Y |
| C5 email có câu hỏi bảo mật | – | – | – | – | Y | N | Y | Y |
| C6 trả lời đúng | – | – | – | – | N | – | Y | Y |
| C7 user tồn tại | – | – | – | – | – | – | Y | N |
| **Expected** | Blocked | Blocked | 401 | 401 | 401 | 401 | 200 | lỗi |
| **Thực tế** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ treo · DEF-14 |

## Hộp đen: BVA

| Biến | Giá trị | Expected |
|---|---|---|
| Độ dài mật khẩu (frontend: ≥ 5) | 0 / 4 / **5** | 401 / từ chối (❌ DEF-13) / OK |
| Câu trả lời (đúng = `Samuel`) | `Samuel` / `Samue` / `samuel` / `Samuel ` | OK / 401 / 401 / 401 |

> **DEF-14**: trả lời đúng nhưng `findByPk` không thấy user → hàm kết thúc mà không gọi `res.*` hay `next()` → client chờ tới timeout.
