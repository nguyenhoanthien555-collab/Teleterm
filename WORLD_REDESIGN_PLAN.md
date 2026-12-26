# Kế hoạch thiết kế lại thế giới TeleTerm 3D

## Cập nhật ngày 26/12/2026

### Điểm mượn xe ở làng

Hai phiên Chrome từng thấy xe trên giá chồng lên xe của người vừa mượn. Đã tách mẫu xe đang chạy khỏi xe trưng bày, giữ giá gỗ và thêm biển xe đạp. Khi đang mượn xe, người lái không thấy xe trưng bày. Với người quan sát, xe trên giá ẩn khi có người đạp xe trong bán kính 3 m và hiện lại khi không còn người đạp xe trong bán kính 4 m. Hai ngưỡng giúp xe không chớp tắt ở ranh giới.

Hai người đã mượn cùng lúc. Một người xuống xe, người kia ngắt kết nối ngay tại giá, sau đó xe trên giá hiện lại. Đã thử chuông, E, Escape, đổi vật phẩm, tự chạy trên màn hình cảm ứng giả lập và đo tốc độ tối đa 11 m/s trên PC. `node test/valley-inputs.cjs` kiểm tra cả ba kiểu nhập, mỗi kiểu đạt 42/42. Số mesh trên riêng xe trưng bày giảm từ 74 xuống 14. Chưa đo được thay đổi FPS do riêng điều chỉnh này.

### Quầy nước trong làng và giao diện khi xoay ngang

Đã mở rộng vùng va chạm đến hết thùng tái chế. Điểm thử (3.6, −20.72) nay đưa nhân vật ra trước máy tại (2.68, −20.72). Mua khi tay trống sẽ tự cầm món mới nếu nằm trong 9 ô nhanh. Khi đang cầm cần câu, game giữ nguyên cần và báo ô chứa nước. Nếu món nằm trong túi, game báo vị trí lưu thay vì tự đổi trang bị.

Đã dời nút tương tác và tên món sang trái trên màn hình ngang thấp. Quầy nước xoay theo chế độ ngang của game. Bảng tên, bong bóng chat và vùng tránh giao diện dùng cùng kích thước khung hình. Đã kiểm tra hình ảnh bảng tên trong hai phiên Chrome ở PC và màn hình 390 × 844 ép ngang.

Chạy `node test/valley-vending.cjs` và chạy lại với `--forced` trên máy chủ loopback qua `TELETERM_QA_URL`. Hai chế độ đều chọn được 9 món, hủy uống giữ nguyên trà, uống xong mất đúng một món, mua khi cầm cần câu giữ nguyên cần. Ba lần mua trà thảo mộc đưa số dư từ 120 xuống 15 TC, lần kế tiếp bị từ chối. `test/valley-inputs.cjs` đã qua 42 điểm bằng phím, chuột và chạm, kiểm lại 42 điểm chạm sau khi sửa khung bảng tên. Đây là kiểm tra cảm ứng giả lập.

## Cập nhật ngày 21/12/2026

### Câu cá ở cầu cảng và đồng bộ khi vào muộn

Máy chủ trả cùng hạn chót cho lần thả câu đầu và khi gửi lại cùng mã thao tác. Khi có hình trở lại, game kiểm tra hạn trước khi báo cá cắn. Lượt đã hết hạn chỉ báo tuột cá một lần. Lượt còn hạn nhưng quá thời gian kéo tay được kéo tự động. Mất kết nối trong lúc chờ sẽ dọn cần và phao. Lượt đã gửi yêu cầu nhận cá vẫn chờ kết quả.

Chạy `node test/valley-fishing-recovery.cjs` với `TELETERM_QA_URL=http://127.0.0.1:4201` trên máy chủ thử riêng. Hai phiên Chrome, PC tắt bảng tên và cảm ứng giả lập 430 × 884. Mất WebGL 16 giây không nhận cá nhầm, mất 3,5 giây khi cá cắn nhận đúng một lượt tự kéo. Câu lại bằng chạm nhận đúng một lượt kéo tay. Đóng kết nối lúc chờ đưa cần về trạng thái nghỉ.

Kiểm riêng người vào sau khi bạn đã thả câu. Dây chỉ hiện sau khi có vị trí đầu cần. Sai số đo ở khung đầu giảm từ 101,38 m xuống dưới 0,01 mm. Camera xét vị trí đèn thực trên cầu cảng. Đã kiểm tra ảnh và kéo cá ở hai vị trí (10.05, 99.4) và (10.5, 98), thấy rõ đầu cần, phao và chân nhân vật.

### Khôi phục sau khi mất WebGL

Trước sửa, giữ W khi mất hình khiến nhân vật đi thêm 5,88 m trên PC và 6,22 m trên Chrome mobile giả lập. Game nay dừng điều khiển và chuyển động, báo trạng thái đứng yên qua kết nối đang có và chỉ cho điều khiển lại sau khi dựng được một khung hình. Màn hình chờ có tiếng Việt và tiếng Anh.

Chạy `node test/valley-recovery.cjs` và chạy lại với `--mobile` trên máy chủ cục bộ cổng 4200. Dùng WEBGL_lose_context hai lần trên từng cấu hình, lần sau tạm dừng vòng vẽ trước khi khôi phục. Cả bốn lần độ trôi bằng 0, gói di chuyển gửi tốc độ 0, giữ nguyên WebSocket. Đã xem 10 ảnh sau sửa và kiểm tra nhảy, tiếp đất. Bài này chưa mô phỏng việc hệ điều hành đóng hẳn tab hoặc đo trên điện thoại thật.

### Cột gỗ và vách shoji tại Hub

Đã tái hiện tia nhìn từ camera xuyên cột lối vào đến Lumina trên ghế đầu tiên. Phép kiểm tra nhãn dùng bề rộng cột lối vào 13 cm, cột mái 17 cm và giới hạn cao độ của vách. Phần này không đổi đường đi hay bán kính camera. Trên PC và mobile giả lập, tia bị chặn ở góc 5,279621 rad và thông khi xoay thêm 0,15 rad. Mỗi cấu hình qua 720 góc quay. Hai phiên Chrome qua thoại, ghế chung, kết nối lại và đọc cả ba biển.

### Nhãn nhân vật sát mép màn hình và phòng ảnh

Nhân vật ra khỏi khung hình hoặc bị cụm nút điều khiển che đầu sẽ ẩn nhãn. Nhãn NPC dịch ngang tối đa 24 px. Hai mặt bảng ảnh giữ khoảng trống khi xếp tên. Đổi ngôn ngữ cập nhật tiêu đề, ảnh mặc định và nút Thế giới 3D trong game công khai, giữ nguyên ảnh đã chia sẻ.

Chạy `node test/valley-orbit.cjs` và thêm `--mobile` trên Chrome cục bộ. Sau khi Lumina ngồi đúng ghế, mỗi cấu hình qua 720 góc, kiểm tra 4 ảnh và chuyển ngôn ngữ. Lượt PC Max `--crowd --plates` với 30 và 60 nhân vật cùng đạt 30 FPS, p95 34,9 ms. Cả hai lượt có 7 tên từ xa hiện, không chồng nhau và bật lại đủ. Ở góc nhìn qua cột gỗ, tên Lumina vẫn có thể hiện khi mặt bị che.

### Bảng nhiệm vụ song ngữ và tải nhiều người

Biển Hub có tiêu đề theo ngôn ngữ, biểu tượng quyển sách và con dấu. Đã bỏ số liệu online cố định và lời nhắc phím trên mặt biển. Đổi ngôn ngữ cập nhật cả biển làng, hộp nhiệm vụ và thông báo theo thời điểm đang hiện. Chạy `node test/valley-boards.cjs` bằng Edge, chạy thêm `--touch` và `--touch --small` bằng Chrome giả lập 430 × 884 và 320 × 568. Cả ba lượt mở được hai bảng bằng hai ngôn ngữ, thử bốn bộ lọc và đóng. Chưa kiểm trên điện thoại thật.

Máy chủ thử riêng trên loopback với 60 người trong 180 giây nhận 116.148 bản tin trạng thái, p95 khoảng cách 99,2 ms. Có 12 lần kết nối lại theo kịch bản, không có ngắt bất ngờ. Nhận đủ 18 tin chung và 18 tin riêng. Kết quả này chưa đo đường truyền VPS.

### Bảng làng, bảng nhiệm vụ và Edge

Hai bảng thông báo dùng góc mặt bảng trong cảnh để chừa chỗ khi xếp tên. Bảng làng giữ ma trận trước khi gộp hình học. Ba đích đến dùng chữ hai dòng. Hai phiên Chrome đã kiểm tra cả hai bảng ở khung 430 × 884. Không có nhãn đè lên phần chữ, tên tại máy vẫn hiện. Kiểm lại bằng ảnh đường về từ ruộng ở cả hai thời điểm.

Microsoft Edge 159.0.4402.72 trên Windows đã qua `node test/verify-valley-browser.cjs` khi đặt `TELETERM_QA_BROWSER` tới msedge.exe và `TELETERM_QA_URL` tới máy chủ game cục bộ. Bài thử dùng Edge headless, vào và rời 25 ghế, kiểm tra gấu váy và giày ở 4 chỗ ngồi, mở và thoát 5 tương tác, khôi phục nửa đêm khi tắt chế độ ảnh. Edge có thể khởi động không có tab nên bài thử tự mở trang đầu tiên.

### Biển Sakura Hub và nhãn người chơi

Hai phiên Chrome trên cùng máy tái hiện tên MapleQA và Lo…QA che chữ ở cổng. Hệ thống chiếu mặt biển lên màn hình, ưu tiên nhãn của người điều khiển và dành cùng vùng trống khi xếp tên NPC và người chơi khác. Khi thiếu chỗ, nhãn có thể tạm ẩn.

Sau sửa, `node test/valley-duo.cjs` kiểm tra vùng chữ ở 1440 × 900 và 430 × 884. Không có nhãn nào đè lên biển, tên tại máy vẫn hiện và thấy tên người kia khi quay ngược lại. Kiểm tra ghế đôi, kết nối lại và thoại bằng mic mô phỏng đều qua. Trong `--crowd --plates`, cả 30 và 60 nhân vật giả lập đều có 8 nhãn từ xa hiện, không chồng nhau và hiện lại đủ sau khi bật tên. PC Max đạt 30 và 28,5 FPS tương ứng khi chạy cùng bài kiểm tra khác. Cần đo riêng khi đánh giá hiệu năng.

Đo lại ba vòng không chạy bài tuyến đường cùng lúc, PC Max đạt 30 FPS với 30 nhân vật và 28,9–30 FPS với 60 nhân vật, p95 lần lượt 34,9–35 và 36,3–39 ms. Cả sáu vòng đều không có tên chồng nhau. Hai cấu hình PC Max và Mobile Low giả lập đều qua 72/72 lượt trên 21.266 bước mỗi cấu hình. Đã xem 36 ảnh mỗi cấu hình, đọc rõ cả hai dòng chữ Sakura Hub ở cả 12 ảnh quay về từ bến tàu. Ở lối về từ ruộng, tên tại máy còn che bảng thông báo trên màn hình dọc.

### Camera tại Hub và Maple

Khi mái bàn làm việc, biển Sakura Hub hoặc tán phong chắn tầm nhìn, camera thử hạ góc và kiểm tra va chạm trước khi đổi vị trí. Ra khỏi vùng che, camera trở lại góc đã chọn. Giữ nguyên hướng điều khiển. Bỏ qua điều chỉnh này khi ngồi, câu cá, zoom gần từ 3 m trở xuống và ở Kumorin.

Chạy `node test/valley-benchmark.cjs --routes` và thêm `--mobile` cho màn hình dọc giả lập. Mỗi cấu hình qua 72 lượt hai chiều, ngày và đêm, ba góc, 21.266 bước. Kiểm tra vị trí chiếu đầu và chân ở ba điểm từng bị che. Lượt PC ban ngày ở cuối đường về từ bến tàu có khoảng cách camera 5,45 m ở hai góc 0,31 và 0,75 rad, trước sửa 1,07 và 0,95 m. Đã xem 36 ảnh mỗi cấu hình. Tên người chơi khác đôi khi còn che biển hiệu.

Ba lượt PC Max 1440 × 900, DPR 1,5 trên tuyến đo thông thường cho Hub 79,7–112,4 FPS, p95 13–15,1 ms, trung bình 330–353 lệnh vẽ và đỉnh 676.866 tam giác. Maple p95 9,3–10,3 ms, rừng 7,1–7,2 ms và bờ biển 7,1 ms. Số liệu có thể dao động theo tải nền và lịch NPC.

### Mưa và phản ứng của NPC

NPC dùng thời tiết tại vị trí của mình và mưa chung của thung lũng. Ô theo tay khi chuyển buổi, đóng khi vào mái và khi cần tay cho hoạt động. Kiosk nằm ngoài trời. Mái Hub che dãy bàn làm việc. Mưa neon dùng các cột cố định trong vùng Hub ngoài mái. Mưa xiên kiểm tra cả hai đầu vệt.

Chrome Max qua 9 trường hợp với Kaede trong và ngoài mái, ở biển, khi người chơi đi xa và khi mưa chiều. Không thấy vệt lọt vào vùng mái bàn làm việc trong 337.500 mẫu neon và 415.060 mẫu mưa chiều gần Hub. Trước sửa có 53 đầu vệt mưa xiên lọt vào mép mái trong hai lượt thử. Chạy `node --test test/release-weather.test.cjs` để kiểm tra lại quy tắc giọt mưa, đổi chất lượng, chuyển vùng và ô.

### Tiếp xúc của giày với mặt đường

Đo ban đầu ở 30 Hz thấy giày Sakura Alice xuyên bậc Hub tới 14,79 cm và cầu Maple 6,38 cm dù tọa độ gốc đúng. Đã bổ sung điểm đo ở gót, hai mép và mũi giày sau khi trộn tư thế. Chỉnh góc bàn chân theo dốc liên tục và nâng chân theo bậc, giữ nguyên tọa độ va chạm. Không áp dụng khi ngồi, nhảy, đạp xe hoặc khi người chơi từ xa đã chuyển sang mô hình giảm chi tiết.

Chạy `node test/valley-benchmark.cjs --soles` trên Chrome Max. Bài thử đo 656 đỉnh giày so với độ cao mặt đi ở 30 và 60 Hz, hai chiều, ba tốc độ 2,15 / 3,8 / 7,2 m/s. Qua 48 lượt với 5.617 khung mô phỏng, độ xuyên sâu nhất ở Hub là 4,49 mm và Maple 0,99 mm. Không thấy xuyên mặt đi trên cầu sông và bến tàu. Khoảng hở lớn nhất của chân thấp hơn là 8,32 cm, gồm cả lúc chạy nhanh. Các phép đo dùng độ cao va chạm. Đặt `TELETERM_QA_SHOTS` để chụp thêm tám góc ngang giữa đường.

Đã chạy lại 72/72 tuyến ngày đêm, 25 ghế và 5 tương tác. Ảnh tại Hub lúc 22 giờ cho thấy Kaede và người chơi đứng trùng trước Terminal.

### Kaede tại Terminal

Kaede xem màn hình từ bên cạnh, đổi phía qua lối giữa khi người chơi đến chỗ cô đứng. Bỏ đoạn đứng tại chỗ với trạng thái đi bộ 16 giây. Chạy `node test/valley-benchmark.cjs --kiosk` ở 22 giờ trong game. Khoảng cách nhỏ nhất tới điểm đứng trước máy là 1,03 m ở cả hai hướng. Kaede không chiếm chỗ sử dụng máy. Phím E mở và Escape đóng ở cả hai phía. Đã kiểm tra rời Terminal và thử riêng thao tác nhận ghế ở Maple.

### Bảng tên trong Hub và khi ngồi chung

Tính vị trí tên người chơi sau khi cập nhật bảng tên NPC trong cùng khung hình. Ưu tiên vùng hiển thị của NPC và người chơi tại máy. Ẩn nhãn bị nhà hoặc thân cây trong nhóm `TreeTrunks` che khuất. Tùy chọn tắt tên áp dụng cho cả người chơi từ xa.

Thêm `--plates` vào bài thử đám đông. Ở Hub với 30 và 60 bản sao di chuyển, không có nhãn người chơi chồng lên nhau hoặc đè lên bảng tên có sẵn. Max có 9 nhãn và 3 bảng tên, Low giả lập có 4 nhãn và 1 bảng tên. Tắt và bật lại khôi phục đúng số lượng. Trong hai cảnh có lần lượt 4 và 12 nhân vật bị thân cây chắn. Khi dịch camera ngang, tên hiện lại ở cả hai cấu hình. Lượt cuối với 60 bản sao đạt 30 FPS, p95 Max 35 ms và Low 36,3 ms. Lượt Max trước đó đạt 28,8 FPS, p95 39 ms.

Chạy `node test/valley-duo.cjs` trên hai phiên Chrome riêng ở cổng 4200. Khoảng cách giữa hai bảng tên trên ghế bến biển đạt 13,34 và 12,61 px. Đã thử đi, nhảy, thoại hai chiều với mic giả, tắt mic, ngồi chung và kết nối lại. Hai phiên khớp tọa độ sau kết nối lại.

### Biểu cảm và hiệu năng khi Hub đông người

Giữ model Sakura Alice. Tóc và nơ dùng chung phép tính lò xo trên mỗi nhân vật. Từng mảnh váy vẫn xoay độc lập. Khi vẽ theo nhóm, shader chỉ đọc các biểu cảm có trọng số khác 0. Dùng chỉ số đỉnh gốc để tránh nhầm vị trí mắt và cằm. So ảnh 320 × 320 cùng tư thế trước và sau khi nhắm mắt, mở miệng. Trên cả Max và Low, không có kênh màu nào lệch quá 4/255 giữa hai cách vẽ.

Chạy `node test/valley-benchmark.cjs --crowd --moving --mixed --faces --repeat` với `--expect-batches` trên Max hoặc `--mobile` trên Low. Ba lượt mỗi nhóm, 5 giây mỗi lượt, bản sao cục bộ di chuyển với bản tin 12 Hz.

| Chrome | Số nhân vật | FPS trung bình từng lượt | p95 khung hình từng lượt (ms) |
| --- | ---: | --- | --- |
| Max | 30 | 30 / 30 / 30 | 34,9 / 34,9 / 34,9 |
| Max | 60 | 30,1 / 30 / 30 | 36 / 37,4 / 36,3 |
| Mobile Low giả lập | 30 | 30 / 30 / 30 | 35,6 / 35,7 / 34,9 |
| Mobile Low giả lập | 60 | 30 / 30 / 30 | 36,4 / 36 / 35,8 |

Ở 60 nhân vật, lần đo đầu trước tối ưu đạt 27,4 FPS trên Max và 24 FPS trên Low. Bản trung gian trên Max dao động 25,6–27,8 FPS. Tải nền có thể ảnh hưởng kết quả. Vẫn cần thử dài trên máy thật và kết nối qua VPS.

## Cập nhật ngày 20/12/2026

### Váy và tư thế ngồi trên model Sakura Alice

Giữ nguyên tệp GLB. Hai lớp váy ở đường nối sau hông dùng chung hướng khi quỳ. Vạt sau thu lại trên ghế, vạt trước phủ đùi. Đã chỉnh cổ tay, gối và cổ chân theo chiếu, ghế thường và vòng đồng của ghế cao. Khi tay trống ở quầy, nhân vật đặt tay trên đùi thay vì nâng cốc vô hình.

Đặt `TELETERM_QA_URL=http://127.0.0.1:4200` rồi chạy `node test/verify-valley-browser.cjs`. Lượt Chrome kiểm tra vào và rời 25 ghế. Tại bốn điểm dưới đây, bài thử dùng phím E và đo các đỉnh sau khi tạo dáng, rồi kiểm tra xương váy trở về vị trí và tỉ lệ gốc khi đứng dậy.

| Điểm thử | Khoảng hở thấp nhất của váy trên vùng đỡ | Khoảng hở đế giày |
|---|---:|---:|
| Ghế bến tàu | 5,1 mm | 2,5 mm |
| Ghế cao quầy cà phê | 11,9 mm | 2,4–2,7 mm trên vòng đồng |
| Chiếu trà số 1 | 7,4 mm | 5,0 mm |
| Ghế bờ sông | 5,9 mm | 2,5 mm |

Đã xem 15 ảnh ở ba vị trí đầu, mỗi vị trí năm góc. Số đo áp dụng cho tư thế ổn định của model mặc định. Chưa kiểm chứng mọi khung hình chuyển tư thế hay trang phục tùy chỉnh.

### Thử 42 điểm tương tác bằng ba cách

Chạy `node test/valley-inputs.cjs` trên game loopback cổng 4200. Mỗi lượt tạo khách riêng, đưa người chơi tới cạnh từng điểm rồi thao tác qua giao diện. Chrome 960 × 600 đạt 42/42 bằng phím và 42/42 bằng chuột. Chrome mô phỏng cảm ứng ngang 740 × 380 đạt 42/42. Đã kiểm tra vào và rời 25 chỗ ngồi, 7 biển chỉ đường, 2 bảng tin, kính viễn vọng, Pomodoro, loa, xe đạp, kiosk, máy bán nước, quầy Kaito và bếp. Lượt này kiểm tra thao tác tại chỗ. Chưa xác nhận đường đi bộ đến mọi điểm hoặc thiết bị cảm ứng thật.

Kaito có lời thoại riêng và mở quầy nước từ lựa chọn đầu tiên. Bếp hiện hướng dẫn khi túi trống, nút đóng và đồng hồ nướng vừa màn hình ngang 568 × 320. Đã thử một cá và nhiều cá với dữ liệu mô phỏng. Bốn cột trà đình giữ vùng cản camera sau khi gộp mô hình. Khi quỳ trên chiếu, camera hạ theo người để nút đứng dậy không che nhân vật. Còn thấy lớp đỏ của váy lộ nhẹ ở đầu gối.

### Hai người chơi qua WebSocket và WebRTC

Đã tái hiện trường hợp bản tin giờ đến trước khi cảnh 3D khởi tạo, khiến hai máy lệch 5,54 giờ trong game. Client giữ bản tin mới nhất, tính bù khoảng chờ tải và đo thời gian thực khi tab bị tạm dừng. Lượt Chrome sau sửa lệch 0,41 giây trong game khi ngồi và 34,58 giây sau kết nối lại. Chế độ ảnh vẫn trả đúng giờ khi khóa lúc nửa đêm.

Nhãn người ngồi chung ghế từng bị đẩy lên 84 px. Đã đo kích thước nhãn sau thu phóng và làm tròn ra ngoài khi dịch ngang. Kiểm thử hồi quy bao gồm tâm nhãn ở 480,04 px và nhãn rộng hơn khi hiện micro. Giới hạn dịch ngang 24 px. Lượt xác nhận độc lập ở bến câu đo được khoảng trống giữa hai nhãn 13,33 và 12,60 px, độ lệch dọc 9,46 px. Đồng hồ lệch 1,94 giây trong game sau khi kết nối lại.

Chạy `node test/valley-duo.cjs` trên máy chủ game riêng ở loopback cổng 4200. Hai phiên Chrome độc lập dùng micro giả lập. Đã nhận gói audio hai chiều, tắt mic, ngắt thoại khi ra xa, kiểm tra chat, đi, nhảy, tiếp đất, dùng phím E ngồi hai vị trí trên cùng ghế ở bến câu, đóng kết nối rồi vào lại.

Trước sửa, sau kết nối lại hai phiên từng lệch 340 giây trong game. Máy chủ gửi giờ từ lần phát định kỳ cũ kèm thời điểm gửi mới. Bây giờ giờ game được tính tại thời điểm gửi cho cả bốn loại bản tin. Hai lần kiểm lại lệch 1,04 và 28,88 giây trong game sau khi vào lại. Tọa độ hai phiên khớp khi ngồi và khi kết nối lại. Thời tiết giống nhau trong lượt thử. Chưa đo hai thiết bị khác mạng hoặc cuộc gọi trên VPS.

### Khu chợ cá và tầm nhìn

Chrome Max đã kiểm tra 26 góc quanh bốn căn nhà, dù và ghế biển. Điểm thử ban đầu `(-22, 61)` nằm trong nhà. Dịch chuyển tới đó giờ đáp ở `(-22, 63.38)`, ngoài rèm. Đã thử ray từ hai phía, điểm đáp trong nhà và che nhãn qua tường. Dù trước căn thứ ba đã dời ra bãi cát. Cột dù cạnh ghế nằm bên hông chỗ ngồi. Kumorin giữ nguyên.

### Đám đông trên đường vào Hub

Chạy `node test/valley-benchmark.cjs --crowd --compare --repeat --expect-batches` trên Chrome Max 1440 × 900, DPR cố định 1,5. Thêm `--moving --mixed` cho bốn màu trang phục và bước đi. Mỗi cặp đo 5 giây mỗi chế độ trong cùng tab, cùng camera, cùng số bản sao. Bản đối chứng tắt vẽ theo nhóm nhưng giữ tối ưu xương và tóc hôm trước. Bộ mô phỏng bù mốc trễ, gửi bản cập nhật với thời gian riêng ở nhịp 12 Hz. Bảng ghi trung vị ba lượt, đảo thứ tự ở lượt giữa. Đây là phép đo dựng hình cục bộ, không đo độ trễ mạng thật.

| Trạng thái | FPS trước → sau | p95 trước → sau (ms) | Lệnh vẽ trước → sau |
| --- | --- | --- | --- |
| 30 đứng | 29,6 → 30 | 40 → 34,9 | 1.049 → 465 |
| 60 đứng | 18,9 → 26,4 | 67 → 43,9 | 1.716 → 496 |
| 30 đi | 29,9 → 30 | 38,3 → 34,9 | 1.048 → 465 |
| 60 đi | 18,8 → 26,6 | 66,7 → 44,6 | 1.725 → 495 |

Trên bãi cát trống `--clear`, cả 60 nhân vật đi đạt 30 FPS, p95 37,7 ms. Hub Mobile Low giả lập với 60 nhân vật đi đạt 28,2 FPS, p95 41,5 ms. 57 nhân vật đủ điều kiện vẽ theo nhóm ở khung lấy mẫu. Chưa đạt 30 FPS và 40 ms trong bài ngắn này. Vẫn cần thử trên điện thoại thật 15 phút.

Thử riêng 14 người, 19 phần model, cầm cần, cử động miệng, nhảy, ngồi và trở lại độ chi tiết gần. Qua ba lượt rời và vào lại, bộ đếm hình học/texture ổn định ở 374/185 sau khi rời và 388/193 khi quay lại.

### Trình duyệt

Đặt `TELETERM_QA_BROWSER` thành đường dẫn tuyệt đối tới trình duyệt. Firefox 162.0.1 headless trên Windows với WebGL bật đã qua 25 ghế, 5 tương tác và Escape, khôi phục nửa đêm sau chế độ chụp ảnh. Chạy `node test/verify-valley-browser.cjs` với `TELETERM_QA_URL=http://127.0.0.1:4200`.

Firefox High vẽ được cả 60 người đi trên bãi cát với bốn bộ màu. Bộ đo trong game báo 17,8 FPS, p95 63 ms. Hiệu năng còn thấp dù hình ảnh và hoạt ảnh hiển thị đầy đủ. Đã kiểm tra 20 lần dịch chuyển trong Chrome, đủ 42 điểm tương tác. Từ lần thứ 6 đến lần thứ 20 duy trì 625 hình học và 193 texture.

## Đối chiếu nghiệm thu ngày 19/12/2026

Phạm vi hiện tại giữ nguyên Kumorin và Sakura Alice, bỏ pet theo yêu cầu mới. Các mục Shiba bên dưới là lịch sử. Bản thử dùng chế độ game, Terminal ghép máy riêng.

| Mốc | Bằng chứng mới | Phần chưa xác nhận |
| --- | --- | --- |
| 0 | Chạy `node test/valley-benchmark.cjs` trên Chrome với Max, High và Low giả lập, mỗi cấu hình ba vòng qua Hub, Maple, Deep Forest và Coast. Thêm `--crowd` đo tại đường vào Hub với 30 và 60 bản sao Sakura Alice dựng bằng hệ thống multiplayer. | Bản sao đứng yên, không đo tải mạng hay nhiều người cùng di chuyển. |
| 1 | `--warps` gọi 20 lần qua 6 cổng. Kiểm vùng, vị trí, va chạm tại đích và 42 ID tương tác sau từng lần. Từ lần 9 đến 20 bộ đếm WebGL giữ 624 geometry và 193 texture. Kiểm 120 mẫu quanh biên 10 vùng. | ID tồn tại chưa chứng minh dùng được mọi thao tác ở cả ba kiểu nhập. |
| 2 | Kiểm hội thoại Lumina, ngồi gõ phím, thoát, chạy, nhảy, hủy cử chỉ. Kiểm giao diện Anh và Việt trên Chrome cảm ứng 320 × 568 và 568 × 320. | Duyệt hình trên thiết bị thật. |
| 3–4 | Dời ba khối đá và collider, mở đường đèn qua rừng, trồng hai hàng thông. Chạy `node test/valley-benchmark.cjs --routes` trên Chrome Max, 6 tuyến × 2 hướng × 3 góc × 2 thời điểm. Cả 72 lượt đều đến đích. | Đã đo vị trí gốc nhân vật, cần kiểm tra thêm tiếp xúc từng bàn chân khi đổi tốc độ. |
| 5 | Kiểm 25 ảnh tại Hub, sông, rừng, onsen, biển qua bốn thời điểm và mưa. Mưa theo vị trí người chơi, tránh mái che, tự chạy 15:15–16:30 giờ game. | Đánh giá âm thanh theo vùng trên thiết bị thật. |
| 6 | Kiểm sáu người từ xa sau khi kết nối lại. Sửa nhãn chồng nhau và giữ hậu tố khi tên dài. SHA-256 Sakura Alice `76a750b2e6e32a12699dbf26743592b17872c64720a8f6ea0f68fe31a2179ca5`. | Chưa có bằng chứng mọi chuyển động chân và váy ở mọi tốc độ khung hình. |
| 7 | Máy chủ thử riêng trên loopback với 30 người trong 20 giây và 60 người trong 25 giây. Mỗi bài có 2 lần kết nối lại, không mất kết nối ngoài dự kiến, p95 khoảng cách giữa hai bản tin 95,3 và 96,7 ms. | Chưa chạy staging VPS, Android và iPhone thật 15 phút, kiểm đủ trình duyệt và tải kéo dài. |

Đo `--cold` từ thao tác đăng nhập khách đến khi rig đã tải và phím W làm nhân vật đi hơn 3 cm. Ba lần Chrome mới qua loopback trước giới hạn đèn là 23,43 / 42,14 / 40,25 giây, sau giới hạn còn 14,36 / 13,49 / 13,40 giây. Trung vị giảm 66,5% trên máy này. Đây là phép đo cục bộ, chịu ảnh hưởng của tải nền và bộ nhớ đệm driver.

Mẫu mới có thêm rừng. Trước khi tối ưu bóng tóc NPC, Hub trên Max có lượt đạt 770.506 tam giác. Sau khi thay hai lớp tóc trong lượt vẽ bóng bằng một khối bám xương đầu, cả 5 NPC vẫn giữ tóc gốc ở lượt vẽ chính. Ba lượt Max sau sửa trên Chrome 1440 × 900, DPR 1,5, bóng 2048, giờ 14:00 cho kết quả sau.

| Điểm | FPS trung bình từng lượt | Median khung hình (ms) | p95 cao nhất (ms) | Lệnh vẽ trung bình mỗi lượt | Đỉnh tam giác |
| --- | --- | --- | --- | --- | --- |
| Hub | 92,3 / 95,9 / 104,7 | 9,6–10,9 | 15,6 | 315–353 | 676.730 |
| Maple | 117,4 / 134,2 / 133,4 | 7–8,6 | 10,6 | 229 | 380.417 |
| Deep Forest | 142,3 / 142,7 / 143,6 | 6,9–7 | 7,2 | 99–104 | 273.555 |
| Coast | 143,1 / 143,1 / 143,1 | 6,9 | 7,1 | 96 | 209.879 |

Trước khi đổi bóng NPC, High đạt 59,6–60,1 FPS và p95 tối đa 21 ms. Low giả lập đạt 30–30,1 FPS và p95 tối đa 36,4 ms. Đây là bài đo ngắn trên máy tính, chưa thay cho bài kiểm tra điện thoại 15 phút.

Đặt `TELETERM_QA_URL=http://127.0.0.1:4200` rồi chạy `node test/verify-valley-browser.cjs`. Đã thử vào và rời 25 ghế qua API, camera 5 hướng tại bàn đầu tiên, phím E và Escape ở kính, boombox, bảng làng, bản đồ, Pomodoro và khôi phục giờ sau chụp ảnh. Trên Chrome cảm ứng 568 × 320 và 667 × 375 đã xác nhận cột vào Hub không che người ngồi, thông báo nhiệm vụ không đè tên và nút nhảy.

Hướng đề xuất là thung lũng miền quê Nhật cách điệu, với Hub công nghệ làm điểm nhấn. Giữ độ mềm của phong cảnh và Sakura Alice, dùng màu và silhouette để phân biệt nơi chốn. Gỗ dầu, đá phong hóa, đồng sẫm và giấy đèn tạo nền chung. Cyan, cam và ánh màn hình tập trung ở Hub, kiosk và bảng thông tin. [Audit bản RC1](WORLD_AUDIT.md)

### Kiểm tra đường đi và tương tác

Lần đo Max sau khi chỉnh đường đi đạt 71–76,7 FPS tại Hub, p95 tối đa 17,2 ms. Bài đo riêng `--crowd` dùng cùng cấu hình, camera cố định hướng vào Hub và 5 giây lấy mẫu mỗi mức. Ba lượt sau tối ưu đều kiểm tra từng bản sao có bộ xương riêng và đã giảm chi tiết ở xa. Lượt đầu dùng vòng chân lớn hơn hai lượt cuối.

| Bản sao | FPS ban đầu | FPS sau sửa | p95 trước → sau (ms) | Đỉnh tam giác trước → sau |
| --- | --- | --- | --- | --- |
| 30 | 20 | 27,1 / 26,8 / 26,7 | 60 → 43,6–44 | 3.149.892 → 1.696.032 |
| 60 | 11,6 | 16,4 / 16,2 / 15,7 | 106,2 → 73,2–74,3 | 5.643.192 → 2.735.472 |

Từ 12 người từ xa, tóc và da thân dùng ít tam giác hơn khi cách camera trên 7 m, trở về chi tiết gốc trong 6 m. Các phần có cùng xương và ma trận liên kết trong một nhân vật dùng chung dữ liệu biến đổi xương. Khuôn mặt và vật liệu gốc được giữ. Đã thử 14 bản sao, đi, nhảy, tiếp đất, giảm còn 10 người và vào lại. Cảnh 60 nhân vật vẫn dưới 30 FPS.

Mỗi lượt bắt đầu bằng một lần dịch chuyển. Sau đó bộ điều khiển thật đi và chạy theo các điểm dẫn đường với bước thời gian 1/30 giây, bốn bước mỗi khung hình. Kiểm tra lúc 14h và 22h với góc camera 0,06 / 0,31 / 0,75 radian. Qua 21.266 bước, mức tăng độ cao lớn nhất giảm từ 58 xuống 14,3 cm sau khi thay mặt phẳng vô hình ở đài quan sát bằng cao độ nền sỏi. Số bước mất tiếp đất giảm từ 48 về 0. Khoảng cách camera tối thiểu 0,379 m. Đã kiểm tra riêng góc bị biển Hub che đầu và đường qua cổng biển.

Trên Chrome 1440 × 900 tiếng Anh và cảm ứng giả lập 430 × 884 tiếng Việt, thử bốn kiểu bàn, ba chế độ hẹn giờ, tạm dừng, tiếp tục, đặt lại, lưu qua tải lại và các nút kiosk khách. Trên desktop kiểm tra thêm Alt+D, Tab và Escape. Trên Opera GX đã thử mua và uống trà, câu cá, nướng cá và qua cổng 20 lần.

## Bản đồ trải nghiệm

| Tuyến | Thay đổi bố cục | Điểm dừng chính |
| --- | --- | --- |
| Spawn → Hub | Đưa lối vào và Lumina vào trục nhìn đầu tiên. Tách luồng qua cầu thang với đường vòng, ghế và cổng dịch chuyển. Dọn khoảng đứng nói chuyện đủ cho nhóm nhỏ. | Mái pergola, đèn dẫn lối, bảng công cộng, khu bàn yên tĩnh, quầy trà và sân ngồi. |
| Hub → Làng → Ruộng | Tạo nền đá nhận ra từ xa, mở lối đi cạnh các vật thể tương tác. Chuyển dần từ đường nén sang bờ ruộng và nền lội nông. | Bảng làng, xe đạp, máy bán trà, cống, cầu nhỏ và ruộng có tuyến đi rõ. |
| Làng → Rừng Tre → Onsen | Bố trí tre thành cụm quanh hành lang đủ cho camera. Dùng đèn đá và cổng nhỏ để báo lối trà đình. Mở khoảng tĩnh quanh hồ tắm. | Mái trà đình, hai chiếu, đài nước, cầu đỏ, hồ ngâm và khu vực thay đổi âm thanh. |
| Hub → Sakura → Maple | Tách silhouette và mặt nền của Sakura và Maple. Dời hoặc hiệu chỉnh điểm đáp Zen để phục vụ đúng hồ/khu Maple. Đường có các khoảng mở giữa cụm cây để thấy hồ và thác. | Ghế Sakura, cầu suối, bãi picnic, hồ koi, thác và Pomodoro. |
| Maple → Overlook → Deep Forest | Mở tầm nhìn chủ đích tại kính viễn vọng. Định hình đường leo và bậc từ độ dốc, dùng đá hướng đường và giới hạn camera trong các đoạn hẹp. | Kính, nền ngắm cảnh, sống núi, khe rừng, cây cedar và nơi dừng. |
| Hub → River Valley → Coast | Để cầu vòm và cổng biển làm mốc định hướng. Tách điểm ngồi, lửa trại, khu câu và đường xuyên qua. Chuyển vật liệu liên tục từ bờ sỏi qua cồn cát đến mép ướt. | Cầu, bậc đá, lửa trại, boombox, cồn cát, dù, cầu tàu và bến câu. |

## Hợp đồng dữ liệu thế giới

Mỗi địa điểm có định nghĩa tác giả chỉnh được cho `id`, vùng, transform, footprint, surface, collider, điểm tiếp cận, điểm tương tác và nhóm hiển thị. Các biến thể mesh, VFX và âm thanh tham chiếu định nghĩa này. Các anchor dùng ID ổn định. Ví dụ, dời kính viễn vọng là sửa cùng một placement để thân kính, bệ, collider, prompt, vị trí người chơi và điểm quest dịch chuyển đồng bộ.

- Địa hình, đường, mặt cầu và sàn cung cấp cùng một API lấy độ cao và bề mặt cho avatar, NPC, pet và camera. Đánh dấu miền đi được, đá cản, nước nông/sâu và điểm tiếp đất.
- Mỗi cổng khai báo ID đích và polygon đáp an toàn. Hệ thống kiểm tra vùng mong đợi, độ dốc, va chạm, nước và tầm nhìn khi spawn gần cổng. Nếu tải vùng đích lỗi, giữ người chơi ở bệ xuất phát và trả quyền điều khiển.
- Cây, cỏ và đá được rải theo seed ổn định. Footprint của kiến trúc, đường đi, bridge span, vùng tương tác, camera và quest waypoint trở thành vùng loại trừ.
- Phần render từng ô có thể giảm LOD hoặc gỡ khỏi scene. Tọa độ, collider và trạng thái gameplay vẫn sẵn khi nhân vật hoặc NPC cần chúng. Dùng hysteresis và cache ở ranh giới ô khi chạy nhanh hoặc teleport.
- Quest, ghế, Torii, đồ đã lưu và thao tác multiplayer giữ hợp đồng ID. Với điểm được dời, cập nhật vị trí client, điều kiện server và lịch NPC trong cùng thay đổi. Với hồ sơ cũ, kiểm thử điểm spawn mặc định, nhiệm vụ đang làm và những ghế đang được đồng bộ.

## Trình tự thực hiện

| Mốc | Công việc | Điều kiện chuyển mốc |
| --- | --- | --- |
| 0 · Chuẩn hóa bài đo | Lưu snapshot ngày/đêm theo góc cố định, phân tích cold start và GPU/CPU, đo High/Max/Low ở Hub, Maple, Coast, rừng dày và Hub đông. Ghi preset, DPR, browser, driver, số avatar, giờ, route và asset tải. | Ba lượt lặp cho từng cấu hình chuẩn. Báo cáo median, p95, draw call, tam giác, long task, thời gian điều khiển được và bộ nhớ. Giữ số liệu RC1 để so trực tiếp. |
| 1 · Vật lý, camera và địa lý | Sửa điểm sai vùng, cao độ kính/Pomodoro và ID bề mặt. Ghép mesh với colliders và anchor cho cầu, bậc và ghế. Cố định vùng cấm rải cây. Thêm camera sweep với proxy collider, thu gần nhanh khi vướng và giãn ra có độ trễ. Điều chỉnh camera làm việc trong mái thấp và chạy giữa cây. | Cả 6 cổng đáp đúng vùng có chủ đích, 35 anchor kiểm được từ lối đi, 10 vùng và đường biên đều có test. Không xuyên mái ở trà đình, che avatar toàn khung ở các góc Deep Forest đã ghi, hoặc sai cao độ ở kính/Pomodoro. |
| 2 · Dựng mẫu Hub và đường sang làng | Chốt bảng màu, vật liệu, ánh sáng, nét biển chỉ đường và tỷ lệ công trình. Dựng kit gỗ, đá, mái, lan can, bậc, đèn và các module nội thất. Giữ silhouette cửa vào khi nhìn từ spawn. Tạo mẫu gần, trung và xa cho một cổng, một bàn, một tán cây và một bộ đá. | Các ảnh trước/sau từ spawn, bậc Hub, ghế, kiosk, làng ở ngày và đêm, PC và mobile. Đi từ spawn tới Lumina và kiosk bằng prompt thật. Chủ dự án chốt hướng nhìn ở mốc này trước khi nhân rộng. |
| 3 · Địa hình và mạng đường | Chia theo ô render, giữ biên chung để tránh nứt. Kit đường ướt/khô, bờ ruộng, suối, cồn cát, taluy và đá dùng lại vật liệu theo vùng. Tạo lối rõ ràng cho bờ sâu, bề mặt trơn và các đoạn dốc. Hạ mật độ ở khoảng mở, tăng chi tiết trong foreground. | Đi bộ, chạy, nhảy và quay camera liên tục từ làng tới bến câu và từ Hub qua Maple tới đỉnh. Không lọt qua biên ô, đi xuyên lan can, chìm sàn hoặc kẹt sau teleport. Texture không tạo đường nối rõ ở ngã ba và cầu. |
| 4 · Dựng lại 10 vùng và prop | Làm theo cụm Hub/Làng, Rice/River/Coast, Bamboo/Onsen, Cherry/Maple/Alpine/Forest. Kit tĩnh dùng vật liệu chia sẻ, prop chính có detail gần, mesh đơn giản ở khoảng xa. Mở các hành lang nhìn cần thiết và phân bố các landmark theo tuyến đi. | Mỗi vùng có ít nhất một landmark nhận ra từ lối vào và một góc ảnh chuẩn. Các props hero có bóng tiếp xúc đúng tỷ lệ người. Các vị trí đồ tương tác và đường NPC được đối chiếu với bản đồ mới. |
| 5 · Lighting, nước, VFX và ambient | Hiệu chỉnh một nguồn ánh sáng chính theo đồng hồ, giảm đèn phụ bên ngoài tầm nhìn. Thống nhất fog và màu chân trời nước/trời. Cân bloom ở biển, Onsen và Torii. Phân mức particles, motion, bóng, độ trong nước và âm thanh theo vùng, thời điểm và preset. | So sáng sớm, trưa, chiều, đêm và mưa ở Hub, River, Forest, Onsen và biển. Mặt đất, silhouette nhân vật, ghế và bậc vẫn đọc được trong preset thấp. Tránh hiệu ứng nháy mạnh khi chọn giảm chuyển động. |
| 6 · Entity sống và animation | Dùng Sakura Alice gốc làm chuẩn tỷ lệ và bóng. Canh chân dốc, cầu, bậc; lấy mẫu chạy, dừng, đổi hướng, tiếp đất, ngồi và thoát hành động. Tách update của NPC, thú, chim và cá theo khoảng cách. Cải thiện dáng Shiba và hoạt ảnh theo sau, quay đầu, dừng và nằm. Cho NPC nghỉ, nói chuyện và nhìn về điểm có chủ đích. | Giữ checksum model. Chân tiếp xúc đúng ở các bề mặt cứng, không trượt thấy rõ khi dừng, và thay đổi hướng không giật yaw. Người xem từ xa thấy animation tương ứng với vận tốc và hành động sau reconnect. |
| 7 · Hiệu năng, tương thích và phát hành | Tách build Hub và vùng xa, làm nóng shader dùng ngay, giữ ngân sách asset và cấp phát. So hình ảnh và hiệu năng với RC1. Chạy route desktop, touch, multiplayer, cold start, stress teleport và staging. | Qua ngân sách bên dưới, qua smoke gameplay và thiết bị, chạy ổn trên VPS trong bản thử riêng. Đưa lên link game sau khi chủ dự án duyệt hình và kết quả. |

Các mốc 1 và 2 tạo bản chơi thử Hub → Làng → Cầu. Bản thử này là mốc duyệt đầu tiên. Các vùng khác áp dụng cùng kit, tiêu chuẩn collider và quy tắc vật liệu sau khi hướng này được chốt.

## Hiệu năng theo loại công việc

- **Geometry tĩnh.** Gom phần kiến trúc tĩnh cùng vật liệu trong một ô nhỏ. Instance cây, cột, ray, ván và đá lặp theo ô và LOD. Giữ bản đặc trưng có silhouette tốt ở foreground. Đo số instance thật sự được vẽ, shader pass và độ ổn định khi qua biên. [InstancedMesh](https://threejs.org/docs/pages/InstancedMesh.html) · [Tối ưu nhiều đối tượng](https://threejs.org/manual/pages/optimize-lots-of-objects.html)
- **Mô phỏng và occlusion.** Chạy logic nhanh cho nhân vật, camera, thao tác gần và NPC quan trọng. Hạ tần số hoặc tạm dừng update với đối tượng xa. Bóng đổ chỉ do vật lớn hoặc đối tượng có ý nghĩa. Dọn tài nguyên khi stream out và giữ cache vừa đủ cho việc đi lui. [Chi phí shadow map](https://threejs.org/manual/pages/shadows.html) · [Vòng đời tài nguyên GPU](https://threejs.org/manual/pages/how-to-dispose-of-objects.html)
- **Asset mới.** Giữ nguồn thiết kế và bản xuất riêng. Đặt pivot tại mặt lắp ráp, thống nhất đơn vị mét, dùng atlas ở các kit. Thử Meshopt và KTX2 cho asset môi trường sau khi có số đo thời gian tải và giải mã. Kiểm tra vật liệu, màu, alpha và fallback trên Safari, Android và Chrome trước khi chọn. [Skill Three.js Asset Pipeline trên GitHub](https://github.com/CloudAI-X/threejs-skills/blob/main/skills/threejs-asset-pipeline/SKILL.md) · [glTF Transform](https://github.com/donmccurdy/glTF-Transform)
- **Khởi động.** Cho tải tài nguyên Hub, collider và avatar cần thiết trước khi dựng nội thất xa. Giảm công việc đồng bộ từ `buildAll()` và tránh tải lại asset chỉ vì nhảy giữa cổng. Đo thời điểm điều khiển được lần đầu, thay cho chỉ đo lúc trang launcher hiện.

## Ngân sách đề xuất

| Thước đo | Baseline có bằng chứng | Mục tiêu nghiệm thu |
| --- | --- | --- |
| Draw call Hub, Max | 489 trung bình ở route hiện tại | ≤ 360 ở cùng góc, độ phân giải, preset và số player. |
| Tam giác Hub, Max | 895 nghìn ở đỉnh route | ≤ 700 nghìn ở đỉnh route tương đương. |
| Frame time p95 Hub, Max | 21,1 ms trên RTX 4060 Laptop | ≤ 19 ms. Maple và Coast giữ ≤ 21 ms. So cùng phần cứng và test lặp. |
| Mobile | Cảm ứng đã chơi được trong Chromium giả lập. Số liệu máy thật cần đo ở mốc 0. | Mobile Low trên thiết bị chuẩn giữ ≥ 30 FPS trung bình và p95 ≤ 40 ms sau 15 phút. Máy tham chiếu cần có Android tầm trung và iPhone thật. |
| Khởi động | Terrain và vùng xa cùng khởi tạo trong lần đầu. Chưa có số liệu cold-start theo mạng cố định trong audit. | Giảm ít nhất 20% thời gian đến lúc điều khiển được ở cấu hình cold-load đã ghi. Duy trì chất lượng hiển thị Sakura Alice. |
| Chuyển vùng | Streaming registry trống ở RC1. | Sau 20 lần qua lại giữa các cổng, không mất collider/anchor và bộ nhớ hình học, texture ổn định ở các chu kỳ cuối. Biến động cần giữ trong 10% sau warm-up. |
| Gameplay | 35 anchor, 6 cổng, 10 vùng và 5 NPC kịch bản trên RC1. | Danh tính và điều kiện hành vi được kiểm lại theo danh mục. Sai số mặt đi trong đường tiếp cận cứng dưới 5 cm so với mesh thiết kế. |

Mục tiêu dùng để chọn giải pháp và phát hiện hồi quy. Khi một góc đẹp hơn nhưng vượt ngân sách, chỉnh mật độ, số pass, bóng và khoảng cách hiển thị trước khi giảm chất lượng toàn map.

## Ma trận nghiệm thu

- **Đường đi và camera.** Từ spawn đến Lumina và kiosk, từ Làng qua Ruộng sang cầu nhỏ, Maple qua cầu tới Pomodoro, Hub qua cầu sông tới bến câu, Bamboo qua trà đình tới Onsen, Overlook qua rừng dày. Chạy ở cả hai hướng, kiểm từ ba cao độ camera và thêm lượt đêm.
- **Tương tác.** Thử toàn bộ danh sách anchor bằng phím E, click hoặc touch theo nền tảng. Kiểm ngồi/đứng, giữ hoặc hủy action, mua/cầm/uống trà, câu/nấu, pet, kính, chụp ảnh, đổi decor, vào/ra Onsen, Pomodoro, boombox và kiosk Guest. Kiểm khoảng đứng, hướng camera và phím Escape tương ứng.
- **Multiplayer.** So tọa độ hai người, ghế chung, warp, đồng hồ và thời tiết, reconnect, audio ở vùng gần và độ ổn định tài nguyên khi rời nhóm. Load test đầu cuối chạy ở VPS fixture với 30 người và đỉnh 60 theo bài có sẵn.
- **Thiết bị và khả năng đọc.** Chrome, Edge, Opera GX, Firefox, Safari iPhone và Chrome Android thật. So PC High, Max và Mobile Low. Ghi tỷ lệ khung hình, chế độ ngang/dọc, mất WebGL context, lỗi shader và độ dễ thấy của prompt.

## Tiến độ bản chơi thử Hub → Làng → Cầu

Lối vào Hub có bảng dẫn hướng và khung gỗ. Làng có sân đá và lối tiếp cận máy bán trà. Cầu sông dùng chung footprint và cao độ cho ván, lan can, va chạm và âm thanh bước chân. Cọc cầu nằm dưới mặt ván. Nội thất tĩnh ở Hub được gom theo vật liệu trong cùng cụm, ván cầu và phiến đá lát được vẽ bằng instancing.

Tre được dời khỏi mái trà đình và lối chính. Cổng Zen đáp trong Maple Valley. Kính viễn vọng và Pomodoro dùng cao độ mặt sàn tại anchor. Camera thu ngắn khi đá, cây hoặc địa hình chắn điểm nhìn. Một số góc sát vách Deep Forest còn cần tinh chỉnh độ thoáng của camera.

Lượt Max 1440×900 trên RTX 4060 Laptop ghi khoảng 395 draw call ở Hub, so với 466 ở baseline cục bộ. Tam giác đỉnh từ 819 nghìn xuống 741 nghìn. Hai lượt ngắn giữ xấp xỉ 60 FPS và p95 quanh 22 ms. Mục tiêu 360 draw call và 19 ms p95 vẫn thuộc tiêu chí nghiệm thu.

Lượt chơi Guest xác nhận có thể đi từ spawn tới Lumina, leo bậc lên Hub, mở kiosk, mua trà và đi hết cầu sông. Lan can chặn di chuyển ngang ở giữa cầu. Lượt Chromium giả lập cảm ứng chạy qua joystick, nhảy, hủy hành động và mua, trang bị, uống trà. Đo hiệu năng trên điện thoại thật thuộc mốc kiểm thử thiết bị.

Theo phản hồi khi chơi bản mẫu, lượt chỉnh animation đã làm mềm xoay người, đánh tay, dồn trọng lượng và tiếp đất. Chân trụ giữ điểm tiếp xúc ngang trong phần giữa nhịp bước. Bốn preset và năm NPC dùng cùng mô phỏng váy theo xương, với lò xo riêng cho phần trên và gấu váy. Mô phỏng đáp ứng gia tốc, xoay người và chuyển động hông, đồng thời giảm chi tiết ở khoảng xa.

Lượt kiểm tra tiếp theo tập trung vào đảo hướng và tiếp đất. Khi đảo chiều chạy trên đoạn thử, độ trượt ngang giảm từ 1,05 m xuống 0,25 m. Nhân vật phanh, đổi trọng tâm qua chân và tăng tốc khi đã xoay sang hướng mới. Tư thế tiếp đất bắt đầu khi người chơi đang hạ xuống, chọn chân theo nhịp chạy trước cú nhảy. Bộ test release kiểm tra thêm cú đảo chiều ở 30, 60 và 120 FPS.

Bản chơi thử cục bộ dùng để duyệt hướng hình ảnh. Sau mốc duyệt, các vùng còn lại tiếp tục theo thứ tự địa hình và mạng đường, kit vùng, lighting và VFX, animation, rồi kiểm thử trước khi cập nhật VPS.

## Lượt sửa theo ảnh chơi thử

- Đài quan sát hướng kính và ghế về hồ Koi. Bấm E để nhìn qua kính, rồi bấm Escape hoặc nút rời kính để quay lại. Cổng Alpine đặt ở lối đồi mở với hai chân đế tự lấy cao độ đất.
- Nền onsen và hồ Koi được khoét xuống dưới nước. Đá viền onsen bám mặt đất và chừa lối vào. Hồ onsen có tư thế thư giãn, vòi hơi nhẹ hơn và cầu đỏ dùng cùng mặt bước với collider.
- Chín ô ruộng, mương và cầu ruộng chia chung dữ liệu bố trí. Lưới địa hình dày hơn quanh các mép nước. Sông dùng dải sỏi tô trực tiếp trên địa hình, giảm dải sáng lặp trong mặt nước. Đá bước qua sông có cao độ đứng khớp mặt đá.
- Tư thế ban đầu của avatar và NPC áp dụng ngay khi nạp rig. Cánh tay thả gần thân khi đi, tay đặt lên đùi ở các tư thế ngồi nghỉ. NPC đánh nhịp theo quãng đường đã đi và giữ ô mưa tại bàn tay. Shiba dùng mặt đi chung của thế giới, có khớp gối và tư thế chèo khi qua đoạn sông sâu.

## Bản đồ thung lũng và lối đi ngày 16/12/2026

Nhấn **B** hoặc dùng **E** tại biển chỉ đường. Trên màn hình cảm ứng, mở **Tools → Bản đồ thung lũng**. Chọn một trong 14 ghim hoặc tên trong danh sách. Chỉ dẫn hiển thị hướng theo camera và khoảng cách đường chim bay. Chạm vào chỉ dẫn để hủy. Khi đến gần đích trong phạm vi 2,1 m, chỉ dẫn tự đóng.

Đường đất được chia nhỏ theo chiều dài và chiều ngang để bám địa hình. Các nhánh mới dẫn tới ruộng, rừng tuyết tùng và lửa trại. Hệ thống đặt cây, chọn tiếng bước chân và vẽ bản đồ dùng cùng dữ liệu đường. Mặt bờ ruộng, ván cầu, đá bước và cầu tàu có kiểm thử riêng trong `test/release-landscape.test.cjs`.

Các mảng màu theo vùng và bóng tiếp đất được tính một lần khi dựng cảnh. Vật thể tĩnh nhỏ được ẩn theo khoảng cách đến camera. Khi kiểm tra hiệu năng, so cùng vị trí, hướng máy và thời gian trong game. Đo riêng thời gian mỗi khung hình vì số lệnh vẽ chỉ phản ánh một phần chi phí dựng hình.

Lượt kiểm tra trên Chrome cục bộ gồm 15 góc nhìn, sáu cổng dịch chuyển, camera, bảng làng, bản đồ, ngồi, nhảy, mua đồ uống, suối nóng, máy nghe nhạc và Pomodoro. Kiểm tra cảm ứng dùng mô phỏng thiết bị của Chrome. Vẫn cần kiểm tra trực tiếp trên điện thoại và đo khi có đông người cùng chơi.

## Kiểm tra thung lũng ngày 18/12/2026

Giữ Sakura Alice và khu Kumorin. Theo yêu cầu mới, Shiba đã rời gameplay. Tại quảng trường, đến gần xe đạp và nhấn E hoặc chạm để mượn xe. Nhấn Space để rung chuông. Nhấn E hoặc Escape để xuống xe. Máy bán nước và xe đạp ưu tiên điểm gần người chơi hơn.

| Tuyến | Thay đổi đã kiểm tra trên Chrome |
| --- | --- |
| Làng và Hub | Đèn giấy hai màu, chân cầu thang trồng đỗ quyên, ánh sáng đêm, lối sang cổng và khoảng tránh cột cho camera. |
| Trà đình và onsen | Rèm ngắn, lối vào thông thoáng, hàng rào bám dốc, vườn cây và viền đá. Đã thử ngồi và ngâm mình. |
| Maple và hồ koi | Nối lại ngã rẽ, gắn nhánh phong vào thân, bổ sung khay trà, dango và bệ đá. Ghế nghỉ và góc ngắm từ kính vẫn dùng được. |
| Đường núi và rừng tuyết tùng | Sân sỏi, miếu nhỏ, đèn đá và va chạm tại chân đèn. Đã nối lối lên đài quan sát. |
| Ruộng, sông và biển | Thử qua cầu, kiểm tra nhà kho củi, phố ven biển, thuyền và sóng. Dốc cầu tàu và va chạm dùng chung hàm cao độ. Đã ngồi và thử thả cần, hủy câu. |

### Đo lại hiệu năng

Chạy game thử riêng trên loopback, cổng mặc định 4200. Đặt `TELETERM_QA_PORT` và `TELETERM_QA_BROWSER` nếu đổi cổng hoặc đường dẫn Chrome. Chạy `node test/valley-benchmark.cjs` cho Max, thêm `--high` cho High hoặc `--mobile` cho Low mô phỏng cảm ứng. Mỗi lần tạo một khách, cố định 14 giờ trong game và chạy ba vòng bằng phím W. Biến `TELETERM_QA_SHOTS` trỏ đến thư mục có sẵn nếu muốn giữ ảnh. Thử cảm ứng bằng tay hoặc sự kiện touch riêng để kiểm tra joystick.

Lần đo cũ ghi nhầm Max cho cấu hình tùy chỉnh DPR 1, bóng 1024 và giới hạn 60 FPS. Bài đo mới chọn cấu hình trước khi khởi tạo renderer, kiểm tra lại trong game và ghi DPR thực tế. Không dùng chênh lệch FPS giữa hai lần đo để suy ra mức tăng hiệu năng.

Chrome trên RTX 4060 Laptop, ba vòng, 2,3 giây mỗi điểm mỗi vòng. PC 1440 × 900 dùng Max (DPR 1,5, bóng 2048, không giới hạn FPS) và High (DPR 1,25, bóng 1024, 60 FPS). Low giả lập cảm ứng 430 × 884 (DPR 0,8, tắt bóng, 30 FPS).

| Cấu hình | Điểm | FPS trung bình mỗi lượt | p95 khung hình (ms) | Lệnh vẽ trung bình mỗi lượt | Đỉnh tam giác |
| --- | --- | --- | --- | --- | --- |
| Max | Hub | 141–143,6 | 7,3–7,8 | 319–335 | 693.118 |
| Max | Maple | 143,1–143,6 | 7,1 | 231 | 380.825 |
| Max | Coast | 143,1–144 | 7,1 | 96 | 209.855 |
| High | Hub | 55,8–59,9 | 20,9–23,5 | 324–348 | 738.179 |
| High | Maple | 59,5–60 | 20,9–22,3 | 232–239 | 387.991 |
| High | Coast | 59,3–60,1 | 21–21,3 | 97–101 | 217.021 |
| Low | Hub | 29,9–30 | 35,2–38,4 | 216–228 | 403.634 |
| Low | Maple | 30 | 35–35,7 | 186–187 | 263.031 |
| Low | Coast | 29,9–30 | 34,9–35,6 | 78 | 148.085 |

Hub trên Max đạt các ngưỡng 360 lệnh vẽ, 700.000 tam giác và p95 19 ms trong bài đo ngắn. High vượt ngưỡng tam giác ở vòng cuối và p95 cao hơn 19 ms. Cần đo thêm thời gian chờ do giới hạn FPS.

Đã kiểm tra lại camera sát vách giấy, ngồi gõ phím và rời bàn trên PC và Chrome giả lập cảm ứng. Tự chạy bộ và đạp xe vẫn giữ trạng thái hoạt động sau 4,3 giây. Lần thử máy chủ cục bộ trước với 24 client mô phỏng trong 20 giây ghi nhận hai lần tái kết nối, không mất kết nối ngoài dự kiến. Còn cần đo 15 phút trên điện thoại thật, đo khởi động lạnh có đối chứng và xác nhận bản thử trên VPS.
