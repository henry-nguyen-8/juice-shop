# U08 · `changePassword` · `routes/changePassword.ts:12`

Test: [`../changePassword.unit.test.ts`](../changePassword.unit.test.ts)
Stub: `UserModel.findByPk` · Phiên đăng nhập giả lập bằng `security.authenticatedUsers.put(token, …)`

Input: query `current`, `new`, `repeat`; header `Authorization: Bearer <token>`.
Đặc tả ngầm (lấy từ frontend `change-password.component.ts:63-64`): mật khẩu mới **5..40** ký tự.

## Hộp trắng: CFG

```mermaid
flowchart TD
  A(["start"]) --> D1{"!new || new === 'undefined'"}
  D1 -- T --> E1["401 Password cannot be empty."]
  D1 -- F --> D2{"new !== repeat"}
  D2 -- T --> E2["401 do not match"]
  D2 -- F --> D3{"token === null"}
  D3 -- T --> E3["next(Error Blocked)"]
  D3 -- F --> D4{"!loggedInUser"}
  D4 -- T --> E4["next(Error Blocked)"]
  D4 -- F --> D5{"current && hash(current) !== stored"}
  D5 -- T --> E5["401 Current password is not correct."]
  D5 -- F --> F["user = findByPk"]
  F --> D6{"!user"}
  D6 -- T --> E6["404 User not found."]
  D6 -- F --> UP["update + solveIf Bender → json {user}"]
  F -. throw .-> C["catch → next(error)"]
  UP -. throw .-> C
```

V(G) = 6 quyết định + try/catch + 1 = **8**.

### C3

| Điều kiện ghép | Tổ hợp | Test |
|---|---|---|
| D1 `!new \|\| new==='undefined'` | T– / FT / FF | WB-C1 / WB-C2 / DT-R6 |
| D5 `current && hash≠stored` | TT / TF / F– | DT-R5 / DT-R6 / DT-R8 |
| Bender `id===3 && !current && pw===hash('slurmCl4ssic')` | TTT / TF / TTF / F | WB-C3 / WB-C4 / WB-C5 / WB-C6 |

## Hộp đen: Decision Table

| Rule | R1 | R2 | R3 | R4 | R5 | R6 | R7 | R8 |
|---|---|---|---|---|---|---|---|---|
| C1 new có giá trị | N | Y | Y | Y | Y | Y | Y | Y |
| C2 new == repeat | – | N | Y | Y | Y | Y | Y | Y |
| C3 có Authorization | – | – | N | Y | Y | Y | Y | Y |
| C4 session hợp lệ | – | – | – | N | Y | Y | Y | Y |
| C5 có current | – | – | – | – | Y | Y | Y | **N** |
| C6 current đúng | – | – | – | – | N | Y | Y | – |
| C7 user còn trong DB | – | – | – | – | – | Y | N | Y |
| **Expected** | 401 | 401 | Blocked | Blocked | 401 | 200 | 404 | **401** |
| **Thực tế** | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ❌ 200 · DEF-12 |

## Hộp đen: BVA (độ dài mật khẩu mới, hợp lệ 5..40)

| Độ dài | 0 | 1 | 4 | **5** | **40** | 41 |
|---|---|---|---|---|---|---|
| Expected | 401 empty | từ chối | từ chối | OK | OK | từ chối |
| Thực tế | ✅ | ❌ DEF-13 | ❌ DEF-13 | ✅ | ✅ | ❌ DEF-13 |

> **DEF-12**: không gửi `current` thì bỏ qua bước xác minh mật khẩu cũ (lỗ hổng cố ý, challenge *changePasswordBender*).
> **DEF-13**: backend không kiểm tra độ dài mật khẩu, chỉ frontend kiểm tra → gọi API trực tiếp đặt được mật khẩu 1 ký tự.
