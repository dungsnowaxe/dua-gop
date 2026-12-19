# Dưa Góp: rà soát sản phẩm tương tự và specs cải thiện

**Ngày:** 2026-12-19 · **Trạng thái:** đề xuất, chờ Snow duyệt · **Liên quan:** [v1 spec](../duagop-v1.md), [stack spec](../duagop-stack.md)

Tài liệu này so sánh Dưa Góp với các sản phẩm đang có trên thị trường, rút ra điểm mạnh và điểm yếu của chúng, rồi đề xuất các thay đổi cụ thể cho Dưa Góp. Nguồn là trang sản phẩm, trang hỗ trợ và đánh giá công khai (App Store, Trustpilot, diễn đàn góp ý). Những điểm không kiểm chứng được ghi rõ là _chưa xác minh_.

## 1. Kết luận chính

1. **Chưa sản phẩm nào theo dõi “đã trả đến ngày nào” cho từng người.** Splitwise, Tricount, Splid, Spliit chỉ có số dư tiền. Marketplace như Spliiit, Sharesub, GamsGo giữ tiền hộ. App theo dõi subscription như Bobby, Rocket Money chỉ theo dõi tiền của chính chủ. Sổ góp theo kỳ và VietQR chuyển thẳng cho chủ gói là khoảng trống thật.
2. **Không giữ tiền là lợi thế, cần nói rõ.** Gần như mọi phàn nàn về Spliiit, Sharesub, GamsGo là về giữ tiền: khóa tài khoản, xác minh danh tính chậm, rút tiền bị kẹt, hoàn tiền bị từ chối.
3. **Nhắc nợ là điểm đau phổ biến nhất.** Người dùng Splitwise xin nhắc theo lịch cho từng người; MoMo Quỹ nhóm đã có nhắc đóng quỹ theo lịch và người Việt đã quen thói quen này.
4. **Thành viên không muốn tạo tài khoản.** Splid, Splitz, Tricount (link yêu cầu thanh toán) đều thắng nhờ việc không bắt đăng nhập. Dưa Góp đã đi đúng hướng với link chỉ xem.

## 2. Bảng so sánh

| Sản phẩm | Làm gì | Điểm mạnh | Điểm yếu, phàn nàn | Bài học cho Dưa Góp |
| --- | --- | --- | --- | --- |
| **Splitwise** | Chia chi tiêu nhóm | Chi phí định kỳ tự tạo (tuần, tháng, năm), email báo trước; đổi số tiền chỉ áp dụng cho kỳ sau; khôi phục khoản đã xóa; lịch sử sửa; xuất CSV | Khoản định kỳ chạy mãi tới khi hủy, app di động không có trang liệt kê chúng; nhắc nợ chỉ là email tổng hợp hoặc nhắc tay; thành viên phải đăng ký; nhiều phàn nàn về paywall | Giá đổi chỉ áp dụng kỳ sau (đã có trong v1 §3). Cần một nơi xem mọi khoản định kỳ, và nhắc theo lịch cho từng người |
| **Tricount (bunq)** | Chia chi tiêu nhóm, chuyến đi | Đơn giản; link yêu cầu thanh toán cho người chưa có tài khoản (chỉ vài nước EU, phí thẻ 2,5%) | Có báo cáo mất dữ liệu sau khi cập nhật; không có xuất dữ liệu; không tìm kiếm | Xuất dữ liệu miễn phí là cam kết đáng nói (v1 đã có) |
| **Splid** | Chia tiền không cần đăng ký | Không tài khoản, vào nhóm bằng mã (mã dài 9 ký tự), chạy offline, xuất PDF | Không có khoản định kỳ; xuất Excel phải trả tiền; người dùng xin báo khi khoản bị xóa và chế độ “đây là tôi” chỉ xem phần của mình | Link riêng theo người (v1 §5.6) đúng nhu cầu; token phải đủ dài và thu hồi được |
| **Spliit** (mã nguồn mở) | Web chia tiền, cài được dạng PWA | Nhật ký hoạt động; khôi phục 30 ngày trước khi xóa hẳn | Khoản định kỳ và nhập từ Splitwise mới nằm trong lộ trình | Nhật ký hoạt động và hoàn tác |
| **Splitz** | Chia tiền, có cả subscription | Vào nhóm không cần tài khoản, mời bằng link | Không chuyển tiền; thành viên tự ghi khoản trả | Nhất quán với cách Dưa Góp chỉ ghi sổ |
| **ComboSub** | Ghép gói, thành viên trả thẳng cho chủ gói | Thành viên tải ảnh chứng từ, chủ gói xác nhận bằng một chạm; dòng thời gian thanh toán từng combo; tổng “đã tiết kiệm” | Không thấy nhắc nợ; chưa có đánh giá | **Gần nhất với Dưa Góp.** Nút “Tôi đã chuyển” chờ chủ gói xác nhận |
| **SubSplit, PayAll, SubsKeeper** | App nhỏ chia subscription | Báo trước ngày gia hạn; mời bạn bằng mã QR hoặc link | Gần như không có đánh giá; PayAll không nói thành viên trả tiền thế nào | Báo trước ngày nhà cung cấp trừ tiền |
| **Spliiit, Sharesub, Together Price** | Marketplace giữ tiền, trừ thẻ hằng tháng | Tự trừ thẻ, cam kết hoàn tiền, nhiều dịch vụ | Spliiit 4,3 sao trên khoảng 5,7 nghìn đánh giá Trustpilot nhưng nhiều phàn nàn khóa tài khoản, xác minh chậm, kẹt tiền; phí khoảng 5% cộng 0,99 €/tháng. Together Price: _chưa xác minh_ | **Tránh** giữ tiền và tránh hình ảnh “chợ bán slot” |
| **GamsGo** | Bán lại slot tài khoản | Rẻ | Bị khóa, bị đá khỏi tài khoản, từ chối hoàn tiền (18% đánh giá 1 sao) | Tránh |
| **Bobby** | Theo dõi subscription nhập tay | Thư viện icon thương hiệu, ô màu tùy chỉnh, không cần liên kết ngân hàng | Chỉ có iPhone, nhập tay | Icon thương hiệu và màu cho từng gói |
| **Rocket Money** | Theo dõi subscription qua ngân hàng | Tự phát hiện khoản định kỳ, dịch vụ hủy hộ | Premium 7–14 USD/tháng; lấy 35–60% khoản tiết kiệm đàm phán được; chỉ ở Mỹ | Không áp dụng ở Việt Nam |
| **SubTracker** | Danh sách subscription dùng chung | Danh sách chung thời gian thực, nhắc gia hạn, **cảnh báo tăng giá**, báo cáo | Trả phí (5,90–9,90 USD/tháng) | Cảnh báo giá nhà cung cấp tăng |
| **MoMo Quỹ nhóm** | Quỹ nhóm trong ví | Nhắc đóng quỹ theo lịch; góp định kỳ; lịch sử ai cũng xem; tối đa 3 người quản lý, 200 thành viên | Tiền nằm trong MoMo; cần xác minh danh tính và liên kết ngân hàng; chỉ người dùng MoMo. Người không có MoMo góp được không: _chưa xác minh_ | Thói quen “nhắc đóng quỹ” đã quen thuộc; Dưa Góp cần bản nhắc dùng được trên Zalo, Messenger |
| **Chia Tiền Nhóm** (app VN) | Chia tiền chuyến đi | 4,9 sao (449 đánh giá), xuất Excel/PDF, mời bằng QR | Đăng nhập Google/Apple; không thấy VietQR | VietQR là điểm khác biệt |
| **Money Lover** | Quản lý chi tiêu cá nhân | Nhắc hóa đơn định kỳ, theo dõi khoản vay | Không thu tiền nhóm | Không cạnh tranh trực tiếp |
| **SePay, Casso** | API đối soát chuyển khoản | SePay: webhook khoảng 10 giây, báo Telegram/Zalo/Discord, mã thanh toán ngẫu nhiên, API đối soát lại. Casso: khớp tiền tố + số trong nội dung, gọi “đồng bộ ngay” khi người trả bấm “đã chuyển”, cửa sổ khớp 3 ngày | Không tài liệu nào nói rõ xử lý trả thiếu hoặc trả dư | Lộ trình đối soát tự động sau v1 (đã có trong v1 §10) |

Không kiểm chứng được: nhóm thanh toán ZaloPay, quỹ chung Cake/Timo, MISA Money Keeper, link thanh toán payOS, TrackMySubs.

## 3. Đề xuất cải thiện

Mỗi mục có mức ưu tiên: **P1** nên làm trước khi dogfood một chu kỳ thật (M4), **P2** ngay sau v1, **P3** khi có thời gian. Đề xuất không thay đổi quy tắc sổ góp đã chốt trong v1 §3.

### P1-1. Thông điệp “Dưa Góp không giữ tiền”
**Từ:** phàn nàn về Spliiit, Sharesub, GamsGo.
**Thay đổi:** thêm một dòng trên trang đăng nhập và trang chia sẻ: “Tiền chuyển thẳng vào tài khoản của chủ gói. Dưa Góp chỉ ghi sổ.”
**Chấp nhận:** dòng này có trên `/signin` và `/s/:token`; không có câu nào ngụ ý Dưa Góp nhận hoặc giữ tiền.

### P1-2. Một bill gộp cho mỗi người, nhiều gói
**Từ:** hướng dẫn của spliit.pro; người dùng Splid xin chế độ “đây là tôi”.
**Thay đổi:** link riêng và bill text theo người (vé #15) gộp mọi gói người đó đang nợ thành một tổng, một VietQR, một memo. v1 §5.6 đã mô tả; cần ưu tiên làm trước bill theo gói.
**Chấp nhận:** người góp Netflix và YouTube nhận một tổng duy nhất và một memo `CHI TONG T12`.

### P1-3. Danh sách “Cần nhắc hôm nay” và tin nhắn nhắc soạn sẵn
**Từ:** góp ý Splitwise về nhắc theo lịch; MoMo Quỹ nhóm.
**Thay đổi:** v1 không gửi thông báo cho thành viên (giữ nguyên). Thay vào đó, Home có nhóm “Đến hạn hôm nay” và “Quá hạn”; mỗi dòng có nút **Sao chép lời nhắc** tạo tin nhắn ngắn, lịch sự, có số tiền, kỳ, memo và link riêng. Giọng nhắc khéo đúng tagline.
**Chấp nhận:** một chạm sao chép được tin nhắn dán vào Zalo/Messenger; không lộ thông tin người khác.

### P1-4. Hoàn tác ngay sau khi ghi tiền
**Từ:** Splitwise (khôi phục), Spliit (nhật ký, khôi phục 30 ngày), Splid (báo khi xóa).
**Thay đổi:** sau **Đã nhận**, hiện toast “Đã ghi 156.000đ của Chi · Hoàn tác” trong vài giây. Hoàn tác là huỷ (void) biên nhận, giữ dòng đã huỷ trong lịch sử. Đây là phần đầu của vé #9.
**Chấp nhận:** bấm Hoàn tác trả Paid-through và Next due về như trước; lịch sử ghi “Đã huỷ”.

### P2-1. Người góp tự báo “Tôi đã chuyển”
**Từ:** ComboSub (ảnh chứng từ, chủ gói xác nhận một chạm), Casso (nút “đã thanh toán” kích hoạt đồng bộ).
**Thay đổi:** trên link riêng, nút **Tôi đã chuyển** tạo một yêu cầu _chờ xác nhận_; không đổi sổ góp. Home của chủ gói hiện “Chi báo đã chuyển 74.250đ”, bấm vào mở sẵn màn Ghi nhận với số kỳ và số tiền. v1 §10 đã ghi ý này ở mục “Later”; đề xuất đưa lên ngay sau v1 vì giảm hẳn việc hỏi “trả chưa”.
**Chấp nhận:** link chỉ xem vẫn không ghi được tiền; yêu cầu hết hạn khi số tiền hoặc kỳ thay đổi; có giới hạn tần suất theo token.

### P2-2. Báo trước ngày nhà cung cấp trừ tiền và khi giá đổi
**Từ:** SubSplit, PayAll, SubTracker.
**Thay đổi:** Home có dải “30 ngày tới” (đã có); thêm nhãn “Còn 3 ngày” cho gói sắp gia hạn mà chưa thu đủ. Khi chủ gói sửa giá có ngày hiệu lực (vé #10), bill của thành viên ghi “Giá đổi từ 52.000đ thành 60.000đ từ kỳ 15/01”.
**Chấp nhận:** bill text và link riêng hiện dòng đổi giá cho kỳ bị ảnh hưởng.

### P2-3. Tiền “ứng trước” khi thu tháng cho gói năm
**Từ:** khoảng trống, không sản phẩm nào làm.
**Thay đổi:** trên gói năm thu theo tháng, hiện “Đã ứng 2.400.000đ · đã thu về 800.000đ” để chủ gói thấy số tiền mình đang ứng.
**Chấp nhận:** con số khớp tổng phần phải thu trong chu kỳ nhà cung cấp hiện tại trừ biên nhận đã phân bổ vào chu kỳ đó.

### P2-4. Icon thương hiệu và màu gói
**Từ:** Bobby.
**Thay đổi:** mở rộng bảng `planMarks` thành thư viện nhỏ (Netflix, Spotify, YouTube, iCloud, Google One, ChatGPT, Claude, Cursor, Canva, Microsoft 365…) và cho chọn màu khi không khớp. Chỉ dùng chữ cái và màu, không dùng logo có bản quyền.
**Chấp nhận:** gói mới tự nhận chữ và màu; chủ gói đổi được.

### P2-5. Rời gói rõ ràng
**Từ:** hướng dẫn spliit.pro; Splitwise khoản định kỳ chạy mãi.
**Thay đổi:** vé #11 đã có. Bổ sung: khi đặt ngày rời, xem trước các kỳ không còn tính, số tiền đã trả trước dư và gợi ý hoàn; không để người đã rời tiếp tục phát sinh nợ.

### P3-1. Đối soát chuyển khoản tự động (Pro)
**Từ:** SePay, Casso. Đã có trong lộ trình v1 §10 và stack §7.
**Bổ sung:** memo ngẫu nhiên khó đoán hơn khi bật tự động, bỏ qua giao dịch trùng mã, đối soát lại định kỳ cho webhook bị lỡ. Trả thiếu thành góp thiếu, trả dư thành tiền góp dư (đúng quy tắc v1 §14); không tự áp dụng trong chu kỳ đầu.

### P3-2. “Bạn tiết kiệm được”
**Từ:** ComboSub.
**Thay đổi:** link riêng có dòng nhỏ “Góp chung giúp Chi tiết kiệm khoảng 208.000đ/tháng so với mua riêng” khi chủ gói nhập giá gói đơn. Tuỳ chọn, mặc định tắt.

### P3-3. Ghi chú quy định hộ gia đình
**Từ:** phàn nàn Spliiit về YouTube Family.
**Thay đổi:** khi thêm gói Spotify Family, YouTube Premium Family, hiện một dòng nhắc nhà cung cấp yêu cầu cùng hộ gia đình. Chỉ thông tin, không chặn.

## 4. Điểm Dưa Góp đã làm tốt hơn đối thủ

- Sổ góp theo kỳ: Paid-through và Next due thay cho số dư tiền.
- Thu theo tháng cho gói trả theo năm, có quy tắc làm tròn đồng rõ ràng.
- VietQR điền sẵn số tiền và memo cho từng người, không cần đăng nhập.
- Bill text tiếng Việt để dán vào Zalo, Messenger.
- Góp thiếu và tiền góp dư có quy tắc rõ ràng; SePay, Casso đều để phần này cho người tích hợp.
- Xuất dữ liệu miễn phí, không quảng cáo, không giữ tiền.

## 5. Nguồn đã đọc

- https://apps.apple.com/us/app/splitwise/id458023433
- https://kb.splitwise.com/balances-and-expenses/how-can-i-manage-recurring-expenses
- https://splitwise.uservoice.com/forums/162446-general/suggestions/10691979-enhancement-to-reminders
- https://apps.apple.com/us/app/tricount/id349866256
- https://help.tricount.com/articles/tricount-request-links
- https://apps.apple.com/gb/app/splid-split-group-bills/id991473495
- https://github.com/spliit-app/spliit
- https://alternativeto.net/software/splitz/about/
- https://apps.apple.com/us/app/combosub-split-save/id6759197918
- https://apps.apple.com/za/app/subsplit/id6759211379
- https://apps.apple.com/us/app/payall/id6479172059
- https://apps.apple.com/ee/app/subskeeper/id6748348220
- https://ie.trustpilot.com/review/spliiit.com
- https://www.alucare.fr/en/spliiit-avis/
- https://www.sharesub.com/cms/en/subscription-sharing-at-no-cost/
- https://ca.trustpilot.com/review/gamsgo.com
- https://www.whistleout.com/CellPhones/Apps/bobby-app-review
- https://www.cnbc.com/select/rocket-money-review/
- https://www.subtracker.io/best/how-to-track-shared-subscriptions
- https://spliit.pro/blog/subscription-sharing-safely/
- https://www.momo.vn/tai-chinh/quy-nhom
- https://www.momo.vn/tai-chinh/blog/app-chia-tien-5307
- https://apps.apple.com/vn/app/id1665079610
- https://apps.apple.com/vn/app/money-lover-s%E1%BB%95-thu-chi/id486312413?l=vi
- https://sepay.vn/en
- https://developer.sepay.vn/en/sepay-webhooks/doi-soat-giao-dich
- https://flow.casso.vn/docs/v1/thuc-hanh/tich-hop-xac-nhan-thanh-toan/
