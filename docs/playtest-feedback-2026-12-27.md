# Báo Cáo Trải Nghiệm Người Chơi & Đề Xuất Cải Thiện — TeleTerm 3D

- **Ngày chơi thử:** 2026-12-27 (21:30–21:45 +07:00)
- **Phiên bản code:** `31f02ba` (sau các đợt khôi phục màu sắc, chống chói và tối ưu hiệu năng)
- **Môi trường:** Chromium `1440×900`, `http://127.0.0.1:4200/`, cấu hình trải nghiệm chính **PC Realism (Ultra+)** + kiểm tra mặc định **PC High**
- **Phạm vi:** 1 vòng chơi nhanh mở đầu + 3 tuyến chơi sâu (Circuit A: Hub/UI/Hoạt động làng · Circuit B: 7 địa danh anime & các realm · Circuit C: Chu kỳ 24h, soak bộ nhớ & đạp xe đường dài)
- **Tổng ảnh chụp đã tự mở kiểm tra:** 29 ảnh thực tế (`scratch/playtest-review/` & `scratch/playtest-deep/`) — *ghi chú: ảnh `B05_sky_shrine_play.png` không được lưu vì cổng `sky_shrine` ở tuyến B trả về `ok: false` (xem lỗi P1 #4).*

---

## 1. Số liệu phiên chơi thử thực tế

| Chỉ số | Kết quả đo | Nhận xét |
| :--- | :--- | :--- |
| Thời gian tải lần đầu (đến khi điều khiển được) | **`17.37s`** | Hơi lâu nếu không có màn hình chờ/preview đẹp |
| FPS thực tế trong realm (`Aburaya`, `Itomori`, `Ever-After`) | **`145.6 – 146.7 FPS`** | Rất mượt, gần chạm trần 144Hz |
| FPS thực tế ngoài trời (`Hub`, sau tối ưu `31f02ba`) | **`114.8 – 121.2 FPS`** | Rất ổn định |
| Lỗi runtime JS (`PAGEERROR`) | **1 lỗi thật** | Click chip FPS góc trên văng `this.openModal is not a function` |
| Lỗi mạng console (`401`) | **2 lỗi lúc khởi động** | `/ws/world` bị gọi trước khi đăng nhập Guest xong |
| Soak chuyển qua 3 realm (`aburaya` → `sky_shrine` → `ever_after`) | `geos: 316 → 417 (+101)`, `texs: 241 → 268 (+27)`, `programs: 167 → 249 (+82)`, `heap: 208.4 → 218.9 MB (+10.5 MB)` | Chủ yếu là lazy-load & cache lần đầu vào realm; cần test thêm vòng lặp 2–3 lần để chắc chắn không rò rỉ |
| Lái xe đạp liên tục 5 giây (`Village → Bridge → Beach`) | **`44.04m` mượt (`speed 11.0`, `camDist 5.98–5.99m`)** | Khoảnh khắc đạp xe qua cầu gỗ cực đã! |

---

## 2. Chấm điểm trải nghiệm dưới góc nhìn người chơi (thang 10)

| Hạng mục | Điểm | Đánh giá ngắn |
| :--- | :---: | :--- |
| **Hình ảnh & Mỹ thuật** | **8.0 / 10** | Ban ngày, bình minh, hoàng hôn Kataware và nội thất Aburaya rất cuốn; hết chói gắt, màu tươi; còn vài chi tiết chưa đồng bộ (cỏ đêm sáng, lửa trại thô, núi gần đa giác phẳng). |
| **Không khí & Cảm xúc Anime** | **8.5 / 10** | Cưỡi xe đạp qua cầu gỗ hướng tàu Enoden, ngâm bồn thảo dược Yuzu, bước qua cửa Suzume ngắm vòng quay mặt trời đúng chất phim Makoto Shinkai / Ghibli. |
| **Điều khiển & Camera** | **6.5 / 10** | Chạy/nhảy/đạp xe đường thoáng rất nhạy, nhưng camera xuyên mái nhà trong ngõ làng và lỗi camera kẹt khe nối 2 toa tàu Enoden làm tụt hứng rõ rệt. |
| **Hoạt động & Chiều sâu Gameplay** | **7.5 / 10** | Nội dung rất nhiều (nướng marshmallow timing bar, bồn thảo dược, sổ hành hương 7 dấu, mèo thần, cá Koi, tàu Enoden), nhưng nhiều tính năng bị "ẩn" khó tìm. |
| **UI/UX & Dẫn đường người mới** | **5.5 / 10** | **Điểm yếu lớn nhất hiện tại.** Kẹt `Esc`/chồng modal, crash chip FPS, thiếu phím tắt trên icon, Fast Travel thiếu 5 vùng anime mới, trộn lẫn Anh–Việt, lệch `Lv.1`/`Lv.2`. |
| **Hiệu năng & Độ ổn định** | **8.5 / 10** | 115–146 FPS rất mượt sau tối ưu; cần sửa badge FPS hay hiển thị số thấp tạm thời và xác minh lại `sky_shrine` enter. |

**Điểm tổng thể người chơi mới cảm nhận: `7.4 / 10`** — *nền tảng thế giới & mỹ thuật đã rất đáng chơi; chỉ cần dọn sạch nhóm lỗi UX/Camera/Onboarding là dễ nhảy vọt lên `8.8–9.0 / 10`!*

---

## 3. Những điểm rất đáng khen (Nên giữ nguyên & phát huy)

1. **Khoảnh khắc "điện ảnh" khi đạp xe qua cầu gỗ hướng biển** (`C04_cycling_road_ride.png`): tàu Enoden chạy ngang phía trước, cổng Torii đỏ, biển xanh, bóng nhân vật + xe đạp sắc nét trên mặt gỗ. Đây xứng đáng là ảnh bìa của game!
2. **Nội thất nhà tắm Aburaya quá ấm cúng** (`B01_aburaya_1f_soak.png`): bồn thảo dược Yuzu vàng óng với lát yuzu nổi, tủ thuốc chữ Hán, lò hơi đồng sáng mịn (hết hẳn lỗi mặt thép nhám), đạt **145.8 FPS**.
3. **Thế giới Tokoyo / Ever-After đầy chất thơ** (`B06_suzume_ever_after.png`): trời hồng tím sao băng, vòng quay mặt trời phía xa, **146.7 FPS**.
4. **Sổ Hành Hương `Goshuincho` (`J`) thiết kế cực có gu** (`A07_goshuincho_full.png`): giấy washi kem, con dấu đỏ `朱印 0/7`, thanh tiến trình 7 ô, nút dẫn đường rõ ràng.
5. **Vòng Emote (`G`) & Fast Travel UI gọn, sang, dễ nhìn** (`02_emote_wheel_open.png`, `04_torii_fast_travel.png`).
6. **Minigame nướng marshmallow (`GOLDEN = PERFECT`)** (`A04_campfire_koi_ramen.png`): thanh canh thời điểm rõ ràng, nút `Pull out (E / Space)` và `Cancel (Esc)` rất trực quan.
7. **Chu kỳ màu ngày/đêm dịu mắt sau khi sửa màu & chống chói**: `06_coast_fishing_play.png`, `C01_dawn_hub.png`, `C02_kataware_coast.png` đều giàu không khí, không còn màn sương trắng bệch hay đốm chói loá mặt nước.

---

## 4. Toàn bộ lỗi & điểm cấn đã phát hiện (gồm cả vòng 1 + 3 tuyến chơi sâu)

### Mức `P0` — Chặn thao tác hoặc crash trực tiếp

| # | Phát hiện | Nguồn | Cách tái hiện & ảnh hưởng | Ảnh / vị trí |
| :- | :--- | :--- | :--- | :--- |
| **P0-1** | **Bấm vào chip FPS góc trên văng lỗi `this.openModal is not a function`** | Tuyến A | Click `#top-gfx-telemetry-chip` (`PC 59 FPS · 20.9ms`) → crash im lặng không mở cài đặt đồ họa. | [graphics-settings-manager.js:536](file:///C:/Users/Hoan%20Thien/orca/workspaces/Terminal%20control/vpstest/public/js/ui/graphics-settings-manager.js#L536), `A08_settings_modal.png` |
| **P0-2** | **Chồng 2 modal & kẹt phím `Esc` ở cổng Aburaya** | Vòng 1 | Đứng trước Aburaya bấm `E` → mở popup `"Enter bathhouse"`. Bấm `J` mở đè **Sổ Hành Hương ở phía sau**. Bấm `Esc` chỉ đóng sổ, **không đóng được popup Aburaya**, chặn cả click nút Cài đặt góc phải. Bấm `E`/`Enter` lần 2 cũng không tự xác nhận vào cổng. | `07_aburaya_interior_play.png`, `08_goshuincho_book.png`, `09_settings_ui.png` |

### Mức `P1` — Phá vỡ trải nghiệm chơi & camera

| # | Phát hiện | Nguồn | Cách tái hiện & ảnh hưởng | Ảnh / chi tiết |
| :- | :--- | :--- | :--- | :--- |
| **P1-1** | **Camera xuyên mái/tường nhà khi đạp xe gần bãi thuê xe** | Vòng 1 | Bấm `E` lên xe đạp tại `(4, -17.8)` và chạy `W` → camera bị chui vào bên trong mái/vách nhà che hơn nửa màn hình. | `05_cycling_experience.png` |
| **P1-2** | **Camera đi tàu Enoden 305 nhìn thẳng vào khe nối giữa 2 toa** | Tuyến B | Lên tàu Enoden ở giao cắt Kamakura → camera hướng trực diện vào mảng đen/khe nối giữa 2 toa tàu, không thấy nhân vật hay cảnh biển. Cần góc camera điện ảnh bên hông/cửa sổ nhìn ra đại dương. | `B04_kamakura_enoden_station.png` |
| **P1-3** | **Quầy Ramen không có va chạm & vùng `E` xe đạp quá rộng đè mất quầy hàng** | Tuyến A | Đi thẳng vào quầy gỗ Ramen ở `(4.5, -20.5)` → nhân vật **xuyên thẳng vào giữa quầy**, hiện prompt `"Press [E] to Ride bicycle (+1)"` và bấm `E` lại leo lên xe đạp thay vì ăn Ramen! | `A05_photo_studio_ui.png`, `A06_wardrobe_shop_ui.png`, `A08_settings_modal.png` |
| **P1-4** | **Cổng `sky_shrine` ở tuyến B trả về `ok: false` tại `(78, 68)`** | Tuyến B | Ở tuyến B gọi vào `sky_shrine` tại `(78, 68)` bị đẩy về `(34, 0.16, 59.2)` (`world: null`), dù ở tuyến C lại vào được (`entered: true`). Cần kiểm tra điều kiện khoảng cách/sync vị trí server (`GATE_TOO_FAR`) hoặc vùng đứng quanh cổng `sky_shrine` để người chơi thật không bị dội ngược. | `report-b.json` (so với `report-c.json`) |
| **P1-5** | **Nhân vật đứng ngập nửa người trong lòng hồ Koi** | Tuyến A | Tiến gần `(34.5, -25)` cho cá Koi ăn → bờ đá quanh hồ không chặn va chạm, người chơi đi thẳng xuống mặt nước xuyên đá. | `A03_village_activities.png` |
| **P1-6** | **Prompt `"Press [E] to Feed the Koi"` bay lệch lên góc trên trái** | Tuyến A | Đứng ở hồ Koi → prompt không nằm giữa phía dưới màn hình như mọi prompt khác mà bị lệch lên ngay cạnh khung nhiệm vụ. | `A03_village_activities.png` |
| **P1-7** | **Tán cây phong & thân cây chắn ngang tầm nhìn từ đỉnh bậc thang Suga (Itomori)** | Tuyến B | Đứng ở chiếu nghỉ đỉnh cầu thang đỏ nhìn xuống hồ miệng núi lửa → hàng cây phong đỏ che gần kín mặt hồ & bầu trời. Nên dọn hành lang tầm nhìn hình quạt hướng ra hồ Goshinboku/sao chổi Tiamat. | `B03_itomori_pilgrimage.png` |
| **P1-8** | **Vùng Fast Travel thiếu cả 5 địa danh anime mới** | Vòng 1 | Mở cổng Torii dịch chuyển chỉ có 6 điểm cũ của Core Valley; người chơi mới không thể đi nhanh hoặc biết đường tới **Aburaya, Itomori, Suzume, Sky Shrine, Ga Số 6**. | `04_torii_fast_travel.png` |

### Mức `P2` — UX người mới, hình ảnh & sự nhất quán

| # | Phát hiện | Nguồn | Chi tiết & đề xuất | Ảnh |
| :- | :--- | :--- | :--- | :--- |
| **P2-1** | **Màn hình đăng nhập tối đen + thời gian tải `17.37s` + 2 lỗi `401 /ws/world`** | Vòng 1 | Nền đen kịt không có ảnh preview thế giới anime hay thanh loading; gọi WS trước khi auth Guest xong gây 2 lỗi đỏ trong console. | `00_landing_screen.png` |
| **P2-2** | **Thiếu nhãn phím tắt trên icon HUD góc trên phải & không có hotkey `P` rõ ràng** | Vòng 1 + A | Hàng icon góc phải không ghi `[J]`, `[G]`, `[P]`, `[M]`; thử bấm `P` không mở Photo Studio (`report-a.json`). Người chơi rất dễ bỏ sót Sổ Hành Hương, Chụp Ảnh Điện Ảnh và Emote Wheel. | `01_spawn_first_impression.png`, `A05_photo_studio_ui.png` |
| **P2-3** | **Cỏ 3D ban đêm hơi sáng xanh quá so với nền đất** | Vòng 1 + C | Đêm `22:45` các bụi cỏ vẫn ánh xanh rõ trên nền đất tối do offset sáng đầu ngọn cỏ chưa nhân giảm theo `daylight`. | `01_spawn_first_impression.png`, `C03_midnight_hub.png` |
| **P2-4** | **Lệch cấp độ `Lv.2` (thanh trên) và `NOVICE · Lv.1` (bảng tên nhân vật)** | Tuyến C | Vừa lên `Lv.2` ở header góc trên nhưng badge trên đầu nhân vật vẫn hiện `NOVICE · Lv.1` chưa đồng bộ. | `C04_cycling_road_ride.png`, `B06_suzume_ever_after.png` |
| **P2-5** | **Trộn lẫn Anh–Việt trong UI** | Tuyến A | UI đang để tiếng Anh nhưng nút trong Sổ Hành Hương ghi `"Lead · Dẫn đường"`; nên thống nhất 100% theo ngôn ngữ người chơi đang chọn (`i18n`). | `A07_goshuincho_full.png` |
| **P2-6** | **Thông báo quest theo giờ góc phải lệch pha với giờ trời** | Tuyến C | Trời đang bình minh `06:35` (`C01_dawn_hub.png`) nhưng thẻ góc phải vẫn hiện `"Midday · High Noon Architecture Sync with Sakura"`. | `C01_dawn_hub.png` |
| **P2-7** | **Nhân vật thoát `aburaya_bath` không được khi đứng ở tầng 2** | Tuyến B | Trong `report-b.json`, đứng trên tầng 2 (`y = 5.4`) không thoát nhanh về Valley được nếu không quay xuống cửa tầng 1 — hoặc nên để nút `Aburaya Bathhouse · Return` góc trên phải hoạt động từ mọi vị trí trong nhà tắm (hoặc rõ tooltip). | `report-b.json`, `B02_aburaya_2f_stairs.png` |
| **P2-8** | **Vách núi gần quá phẳng/đa giác thô & mảng cỏ Ever-After hơi giống gai** | Tuyến B | Đứng sát vách núi (`B08`) lộ các mặt tam giác phẳng tối; ở `B06_suzume_ever_after.png` cánh cửa chắn ngay giữa nhân vật khi mới vào và cỏ trắng-tím hơi sắc cạnh. | `B06_suzume_ever_after.png`, `B08_kumorin_realm.png` |
| **P2-9** | **Tầng 2 Aburaya hơi trống & tường vàng sọc đơn điệu** | Tuyến B | So với tầng 1 quá đẹp, góc hành lang tầng 2 chưa có đèn lồng, rèm noren, bình hoa hay tranh cuộn; cột đỏ hơi vướng camera khi đi sát lan can. | `B02_aburaya_2f_stairs.png` |
| **P2-10** | **Nối đường nhánh cắt ngang cỏ bị cụt mép vuông** | Tuyến A | Bên trái thung lũng Hub có đoạn đường xám thẳng kết thúc đột ngột trên nền cỏ xanh. | `A01_lumina_dialogue.png`, `A02_emote_active.png` |
| **P2-11** | **Thiếu vòng gợi ý trực quan tại điểm câu cá & bãi tương tác** | Vòng 1 | Ra biển rút cần câu (`1`) nhưng chưa có vòng gợn sáng hay biển chỉ dẫn đứng câu chỗ nào. | `06_coast_fishing_play.png` |

### Mức `P3` — Đánh bóng mỹ thuật & cảm giác chơi

| # | Phát hiện | Nguồn | Chi tiết |
| :- | :--- | :--- | :--- |
| **P3-1** | **Chữ thừa `(+1)` / `(+2)` trong prompt xe đạp & Omikuji** | Tuyến A + B | `"Press [E] to Ride bicycle (+1)"` / `"(+2)"`, `"Draw Omikuji Fortune (+1)"` làm người chơi tưởng có 2 chiếc xe hoặc cộng điểm; nếu đây là bộ đếm vật thể gần nhau thì nên ẩn đi hoặc đổi thành `[Tab] Switch`. |
| **P3-2** | **Lửa trại hơi vuông khối (low-poly)** | Tuyến A | Trong `A04_campfire_koi_ramen.png`, ngọn lửa là vài hình chữ nhật vàng dựng đứng; thay bằng sprite/shader ngọn lửa mềm + ánh cam ấm hắt lên ghế gỗ sẽ rất chill. |
| **P3-3** | **Cua biển ở bãi cát Kataware hơi chìm nửa người dưới cát** | Tuyến C | Góc dưới phải `C02_kataware_coast.png` có 1 con cua đỏ ngập cát — nên nâng offset Y thêm `~3–5cm`. |
| **P3-4** | **Thanh Hotbar ô `2–9` trống trơn ngay đầu game** | Vòng 1 + A + C | Người chơi mới chỉ thấy 1 cần câu ở ô `1`, không biết 8 ô còn lại đựng được gì (đèn lồng, trà, máy ảnh, cá, kem...). Có thể hiện gợi ý nhỏ khi mở túi đồ hoặc tặng 1 vật phẩm chill như đèn lồng/trà nóng ở quest đầu! |
| **P3-5** | **Preset mặc định PC là `High (cap 60)` & badge FPS hay hiện số cũ lúc chuyển cảnh** | Vòng 1 + C | Lúc load xong hoặc đổi giờ, thanh trên có lúc báo `PC 5 FPS` / `PC 26 FPS · 34.8ms` dù thực tế đang `115–146 FPS`. |
| **P3-6** | **Tia starburst mờ của `sunFlareMesh` còn sót nhẹ trong Realism** | Pass perf trước | Do `open-world-3d.js:3605` đang check `shaderMode === 'enhanced'` thay vì `isEnhanced`, thỉnh thoảng lóe nhẹ 1 lần lúc mới chuyển sang `Realism`. |
| **P3-7** | **Nhiệm vụ đầu `"Talk to Lumina"` hơi thiếu điểm nhấn ăn mừng & hướng dẫn tiếp theo** | Tuyến A | Khi nói chuyện với Lumina xong (nhấn `Continue`), trên `questAfterLumina` vẫn hiển thị `"Talk to Lumina · 15m to target"` (chưa rõ đã hoàn tất hay phải bấm hết hội thoại mới qua bước). |
| **P3-8** | **Kiểm chứng rò rỉ tài nguyên qua nhiều vòng lặp realm** | Tuyến C | Chuyến đầu qua 3 realm tăng `+101 geos / +27 texs / +82 programs / +10.5 MB heap` (có thể do cache scene lần đầu). Nên test 5 vòng lặp liên tiếp để khẳng định bộ nhớ đi ngang, không tăng vô hạn. |

---

## 5. Cảm nhận nếu chơi thật 30–60 phút (Chiều sâu & Giữ chân người chơi)

- **10 phút đầu:** Rất choáng ngợp và thư giãn! Đi dạo dưới hoa anh đào, đạp xe qua cầu gỗ hướng biển, thử nướng marshmallow và ngâm bồn Aburaya đều tạo được cảm giác *"muốn chụp ảnh lưu lại"*.
- **Phút 10–25:** Rủi ro lớn nhất là **người chơi bị "rối & lạc"** — mở bản đồ dịch chuyển không thấy 5 địa danh mới, mở Sổ Hành Hương (`J`) thấy 7 địa danh cực hay nhưng phải tự biết phím `J` mới mở được, rồi đi tới quầy Ramen thì lại lỡ leo lên xe đạp, đi lên tàu Enoden thì camera bị kẹt khe toa. Nếu gặp 2–3 lỗi kiểu đó liên tiếp, người chơi sẽ nghĩ game "chưa làm xong" dù thực chất nội dung bên trong rất giàu!
- **Phút 25–60 (Động lực ở lại):** Sổ Hành Hương `Goshuincho` 7 dấu + bộ sưu tập cá + công thức tắm thảo dược + bộ lọc ảnh là **hệ thống cốt lõi cực tốt để giữ chân**. Để người chơi muốn quay lại mỗi ngày, game nên:
  - Cho **toast/hiệu ứng đóng dấu hanko đỏ** to rõ, đã tai khi thu thập được dấu mới.
  - Gắn **mục tiêu ngắn dễ hoàn thành** (ví dụ: *"Hôm nay: Ngâm Yuzu ở Aburaya + Ngắm Kataware ở Itomori + Chụp 1 tấm với bộ lọc Shinkai Gold"*).
  - Thêm **người chơi đồng hành / NPC chủ động vẫy chào & mời làm hoạt động** quanh từng địa danh (ví dụ chủ quán Ramen vẫy mời, Kamaji nói chuyện khi tới lò hơi tầng 2).

---

## 6. Lộ trình cải thiện đề xuất (Theo đúng thứ tự ưu tiên)

### Phase 1 — Vá lỗi chặn trải nghiệm & Camera (Tác động lớn nhất, làm trước tiên)
1. Sửa crash `this.openModal is not a function` ở [graphics-settings-manager.js:536](file:///C:/Users/Hoan%20Thien/orca/workspaces/Terminal%20control/vpstest/public/js/ui/graphics-settings-manager.js#L536).
2. Chuẩn hóa **Modal Stack**: chặn mở 2 modal chồng nhau, `Esc` luôn đóng lớp trên cùng (bao gồm popup cổng Aburaya / Sky Shrine / Ever-After), `E`/`Enter` xác nhận vào cổng luôn.
3. Sửa **va chạm & camera**: thêm box collider cho quầy Ramen, thu nhỏ bán kính `E` xe đạp (ưu tiên vật gần hơn & không đè quầy hàng), chặn mép bờ hồ Koi, sửa camera khi đi tàu Enoden 305 sang góc nhìn biển bên hông, siết `cameraCollision` khi đạp xe gần nhà, và kiểm tra `sky_shrine` enter (`GATE_TOO_FAR`).
4. Đưa prompt `"Feed the Koi"` về đúng vị trí giữa phía dưới màn hình; đồng bộ cấp độ `Lv.2` giữa header và nameplate.

### Phase 2 — Dẫn đường người mới, Thẩm mỹ & Đồng nhất UI
5. Thêm cả **5 địa danh anime mới** (Aburaya, Itomori, Suzume, Sky Shrine, Ga Số 6) vào **Torii Fast Travel** và gắn nhãn phím tắt nhỏ (`[J]`, `[G]`, `[P]`, `[M]`) + sửa lỗi `P` mở Photo Studio.
6. Nâng cấp **`launcher.html`**: ảnh nền phong cảnh anime dịu mắt + thanh progress loading + bỏ gọi `/ws/world` trước khi login Guest xong (hết lỗi `401`).
7. Dọn **hành lang tầm nhìn đỉnh Itomori** (dời bớt cây phong chắn mặt hồ), dời/xoay góc spawn **Ever-After** không bị cánh cửa chắn mặt & làm mềm bụi cỏ, trang trí thêm **tầng 2 Aburaya**, sửa đầu đường nhánh cụt mép vuông, và thêm vòng gợn sáng tại các điểm câu cá.
8. Giảm độ sáng cỏ 3D theo `daylight` ban đêm; đồng bộ quest card góc phải theo đúng giờ trời; dịch sạch nhãn Anh–Việt (`Lead · Dẫn đường`) và ẩn `(+1)`/`(+2)` trên prompt.

### Phase 3 — Đánh bóng & Chiều sâu dài hạn
9. Nâng cấp shader/sprite lửa trại mềm hơn, nâng cua biển không chìm cát, ẩn hẳn tia `sunFlareMesh` trong `Realism` (`open-world-3d.js:3605`).
10. Cho phép **người chơi thử 1 vòng chơi có hướng dẫn ngắn 3 bước** (nói chuyện Lumina → đóng dấu đầu tiên → đạp xe ra biển), tặng kèm đèn lồng/trà nóng vào ô hotbar `2`, và chạy bài soak 5 vòng lặp realm để xác nhận không rò rỉ VRAM/heap.
11. Cải thiện bộ lọc làm mượt số liệu trên chip FPS góc trên để không hiện `PC 5 FPS` giả lúc vừa chuyển cảnh.

---

## Phụ lục: Bộ bằng chứng ảnh chụp & JSON
- Vòng 1: `scratch/playtest-review/00_landing_screen.png` .. `09_settings_ui.png`
- Tuyến A (Hub/UI/Làng): `scratch/playtest-deep/A01_lumina_dialogue.png` .. `A08_settings_modal.png` + `report-a.json`
- Tuyến B (7 Địa danh): `scratch/playtest-deep/B01_aburaya_1f_soak.png` .. `B08_kumorin_realm.png` + `report-b.json` *(không có `B05` do `sky_shrine` enter trả về `ok: false` ở tuyến B)*
- Tuyến C (24h/Soak/Xe đạp): `scratch/playtest-deep/C01_dawn_hub.png` .. `C04_cycling_road_ride.png` + `report-c.json`
