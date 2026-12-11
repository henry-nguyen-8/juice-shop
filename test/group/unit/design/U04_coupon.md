# U04 · `applyCoupon` · `routes/coupon.ts:10`

Test: [`../coupon.unit.test.ts`](../coupon.unit.test.ts) · Stub: `BasketModel.findByPk` · Đồng hồ: `mock.timers` cố định **15/12/2026**

Chức năng: áp mã giảm giá cho giỏ `id`. Mã là chuỗi Z85 của `"MMMYY-DD"` (vd `DEC26-10` = giảm 10% trong tháng 12/2026). Logic giải mã `security.discountFromCoupon` là hàm thuần nên **không stub**, coi như một phần của unit.

## Hộp trắng: CFG

```mermaid
flowchart TD
  A(["start"]) --> D1{"params.coupon?"}
  D1 -- T --> DEC["coupon = decodeURIComponent(...)"]
  D1 -- F --> UND["coupon = undefined"]
  DEC --> DIS["discount = discountFromCoupon(coupon)"]
  UND --> DIS
  DIS --> D2{"discount?"}
  D2 -- T --> K["giữ coupon"]
  D2 -- F --> NUL["coupon = null"]
  K --> FB["basket = findByPk(id)"]
  NUL --> FB
  FB --> D3{"!basket?"}
  D3 -- T --> E["next(Error basket not exist)"]
  D3 -- F --> UP["basket.update({coupon})"]
  UP --> D4{"discount?"}
  D4 -- T --> OK["json {discount}"]
  D4 -- F --> R404["404 Invalid coupon."]
  DEC -. URIError .-> C["catch → next(error)"]
  UP -. reject .-> C
```

V(G) = 4 quyết định + try/catch + 1 = **6**.

| Nhánh | Test |
|---|---|
| D1=T / D1=F | U04-EP-01 / U04-EP-05 |
| D2=T / D2=F | U04-EP-01 / U04-EP-02 |
| D3=T | U04-EP-06 |
| D4=T / D4=F | U04-EP-01 / U04-EP-02 |
| catch do decodeURIComponent | U04-WB-B1 (`"%"`) |
| catch do update | U04-WB-B2 |
| `coupon?.toString()` khi null | U04-EP-02 (update `{coupon: undefined}`) |

## Hộp đen: Equivalence Partitioning

| Lớp | Mô tả | TC | Expected |
|---|---|---|---|
| E1 | mã đúng tháng hiện tại | EP-01, EP-07 (URL-encoded) | 200 `{discount}` |
| E2 | mã hết hạn | EP-02 | 404 |
| E3 | sai định dạng (rác / không khớp regex) | EP-03, EP-04 | 404 |
| E4 | không gửi mã | EP-05 | 404 |
| G2 | giỏ không tồn tại | EP-06 | next(Error) |

## Hộp đen: BVA

| Biến | Giá trị | Expected |
|---|---|---|
| Tháng hiệu lực | NOV26 / **DEC26** / JAN27 / DEC25 | 404 / 200 / 404 / 404 |
| Thời điểm | 31/12/2026 23:59:59 · 01/01/2027 00:00 | 200 · 404 |
| % giảm (2 chữ số) | 00 / 01 / 99 | 404 (0 là falsy) / 200 / 200 |
