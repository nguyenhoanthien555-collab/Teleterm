# Kiểm thử TeleTerm tại Sakura Valley

## Phạm vi đã chơi thử

- Chrome trên Windows chạy bản web ở chế độ game bằng tài khoản khách. Hai phiên trình duyệt độc lập kiểm tra đồng bộ cần câu, dây câu, ghế đôi, nhắn tin riêng, chỉ đường và kết nối lại.
- Kiểm ảnh ngày, chiều và đêm ở Hub, quảng trường, ruộng lúa, rừng tre, suối nóng, vườn anh đào, cầu gỗ, hồ cá, rừng phong, đài quan sát, đường núi, lửa trại, bãi biển và cầu tàu.
- Ghi nhận 43 điểm trong danh sách tương tác, gồm 25 chỗ ngồi và điểm làm việc của NPC pha chế. Kiểm tra vào ghế và rời ghế qua API game. Kiểm tra riêng phím E và Esc tại kính viễn vọng, loa, bảng nhiệm vụ, biển chỉ đường và Pomodoro.
- Thử 21 vật cầm tay, sáu biểu cảm và bốn bộ trang phục. Đã giữ model gốc. Khi chặn hai yêu cầu tải model đầu tiên, nhân vật xuất hiện sau yêu cầu thứ ba.
- Kiểm tra cài đặt giờ khóa, giờ tự động, chuyển sang chụp ảnh và khôi phục nửa đêm. Kiểm tra hai chiếu trà ở ba góc camera. Đi qua cầu sông theo hai chiều.
- Thử giao diện sáng và tối, tiếng Anh và tiếng Việt, màn hình cảm ứng giả lập 320 × 568 và 390 × 844.

## Chi phí dựng hình

Ảnh chụp ở 960 × 600, cùng tọa độ và hướng nhìn. Số liệu lấy từ bộ đếm WebGL của Three.js tại một khung hình. Thời điểm tải, NPC và chế độ chi tiết có thể làm số liệu dao động. Đây không phải phép đo FPS trung bình.

| Góc nhìn | Lượt vẽ trước | Lượt vẽ sau | Tam giác trước | Tam giác sau |
| --- | ---: | ---: | ---: | ---: |
| Đường ra ruộng | 283 | 232 | 442862 | 381574 |
| Cầu thang Hub | 392 | 399 | 563597 | 508379 |
| Cầu tàu | 131 | 135 | 228072 | 216844 |

Số tam giác giảm ở cả ba vị trí. Hub và cầu tàu vẫn tăng nhẹ số lượt vẽ khi có thêm nhà, cửa giấy, đèn và chi tiết bờ biển.

## Chạy lại

Chạy từ gốc dự án với Node 24 và Chrome. Bài kiểm thử trình duyệt dùng một máy chủ game cục bộ với dữ liệu thử riêng, tạo tài khoản khách và ghi ảnh vào thư mục scratch/playtest/valley-regression. Có thể đặt TELETERM_QA_URL để đổi cổng mặc định 4196.

```sh
npm test
npm run test:release
node test/test-water-ocean-master.mjs
node test/verify-terrain-math.mjs
node test/verify-valley-browser.cjs
```

## Giới hạn

Chưa kiểm trên điện thoại thật, nhiều loại GPU, phòng đông người hoặc kết nối qua VPS. Chưa ghép máy riêng thật, sử dụng micro thật hay kiểm thử toàn bộ công cụ của máy chủ riêng. Chrome có cảnh báo độ chính xác shader và FXAA. Bài kiểm tra địa hình lấy mẫu theo bước 0,5 m. Bốn nhà mới là ngoại cảnh có va chạm, chưa có nội thất để đi vào.
