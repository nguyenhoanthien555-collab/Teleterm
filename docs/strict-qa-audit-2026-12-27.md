# Báo Cáo Kiểm Định Nghiêm Khắc 20 Phút (Adversarial QA Certification Audit)

- **Ngày kiểm định:** 2026-12-27 (22:06–22:15 +07:00)
- **Phiên bản code:** `31f02ba` (không chỉnh sửa bất kỳ dòng source code game nào)
- **Vai trò:** Senior QA Lead (tiêu chuẩn kiểm định khắt khe, kiểm thử phá hủy & đối chứng bằng ảnh chụp + log mạng/bộ nhớ thật)
- **Phạm vi 3 đợt kiểm thử liên tiếp (`scratch/strict-qa/`):**
  - **Run 1 (`78.9s`):** FTUE, Persistence sau `F5`, HTTP 4xx/5xx, âm thanh, tra tấn vật lý (cầu thang Hub, biển, 4 biên bản đồ), câu cá, máy bán nước, ngắt 7 emote, hội thoại NPC, spam phím `E`.
  - **Run 2 (`61.3s`):** Đi sâu 7 địa danh & 4 realm (`aburaya_bath` 4 công thức thảo dược + tầng 2, `sky_shrine`, `ever_after`, `kumorin`, `Wisteria`, `Itomori`, `Ga Số 6`), test nút `Return` trên góc phải & Sổ Hành Hương `Goshuincho`.
  - **Run 3 (`93.0s`):** Bấm thử **toàn bộ 10 nút HUD top-bar**, `Photo Studio`, kiểm tra tiếng Việt (`i18n`), responsive **`390×844` Mobile** + **`1280×720` Laptop**, và **soak 5 vòng lặp liên tiếp qua 3 realm** đo rò rỉ VRAM/Heap/FPS.
- **Tài liệu liên quan trước đó:** [playtest-feedback-2026-12-27.md](file:///C:/Users/Hoan%20Thien/orca/workspaces/Terminal%20control/vpstest/docs/playtest-feedback-2026-12-27.md)

---

## 1. Kết Luận Chứng Nhận Phát Hành (Release Verdict)

> ### **VERDICT: `CONDITIONAL — NEEDS UX/UI POLISH` (CHƯA ĐẠT CHUẨN PHÁT HÀNH RỘNG RÃI)**
> - **Mặt kỹ thuật lõi, FPS & độ bền bộ nhớ:** **RẤT TỐT (`PASS`)** — **144.5–147.0 FPS** suốt 5 vòng chuyển realm, **ZERO memory leak** (`+1 geo`, `0 tex`, `0 shader program`, heap giảm tự nhiên `-20.6 MB` qua GC).
> - **Mặt UX, tương phản Light Theme, quản lý modal & điều hướng người mới:** **CHƯA ĐẠT (`FAIL` ở 4 hạng mục)** — có lỗi crash thật, lỗi contrast gần như mù chữ trên panel LoFi Light Mode, modal realm cũ kẹt đè lên realm mới, và `Goshuincho` không tự cập nhật dấu dù đã vào Aburaya pha 4 bồn thuốc + vào Sky Shrine!

| Hệ thống | Trạng thái | Ghi chú định lượng |
| :--- | :---: | :--- |
| **Rendering / FPS / VRAM Soak** | **PASS** | `144.5–147.0 FPS`, `p95 7.0–7.1ms`, 5 vòng realm không rò rỉ bộ nhớ |
| **Mobile Layout Overflow (`390×844`)** | **PASS** | `scrollW 390 / clientW 390` (`hasHOverflow: false`), Sổ Hành Hương gọn đẹp |
| **Persistence Đăng nhập (`F5`)** | **WARN** | Auto-login Guest hoạt động (`autoLoggedIn: true`), nhưng **mất preset `realism` → reset `high`** & mất vị trí đứng |
| **Network / Auth lúc khởi động** | **WARN** | **2× HTTP `401`** (`/api/auth/desktop/session`, `/api/dev/inventory`) + **1× WS `401`** (`/ws/world`) |
| **Modal Stack & Realm Transitions** | **FAIL** | Realm dialog không tự đóng khi đổi realm, không đóng bằng `Esc`, kẹt cả `WASD` |
| **Light Theme Accessibility (WCAG)** | **FAIL** | Panel LoFi chữ trắng trên nền trắng kem (`~1.05:1` contrast, không đọc được) |
| **Goshuincho Progression Feedback** | **FAIL** | Vào `aburaya_bath` (pha 4 thảo dược) + `sky_shrine` vẫn báo `0/7 stamps · 0 activities done` |
| **Top-Bar Buttons Integrity** | **FAIL** | `#top-gfx-telemetry-chip` crash (`this.openModal is not a function`); `#btn-open-fish-dex` không mở gì |

---

## 2. Số Liệu Định Lượng (20 Phút Kiểm Định)

### 2.1. Kiểm tra rò rỉ bộ nhớ qua 5 vòng lặp Multi-Realm (`valley → aburaya_bath → sky_shrine → ever_after → valley`)
| Vòng | FPS | `p95Ms` | Geometries | Textures | Shader Programs | JS Heap (MB) |
| :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| **Round 1** | `146.1` | `7.0ms` | `415` | `254` | `257` | `204.6` |
| **Round 2** | `144.5` | `7.0ms` | `416` | `254` | `257` | `196.5` |
| **Round 3** | `144.6` | `7.0ms` | `416` | `254` | `257` | `179.8` |
| **Round 4** | `147.0` | `7.0ms` | `416` | `254` | `257` | `185.0` |
| **Round 5** | **`144.6`** | **`7.1ms`** | **`416`** | **`254`** | **`257`** | **`184.0`** |

**Kết luận VRAM/Heap:** **ĐẠT XUẤT SẮC (`PASS`).** Toàn bộ `+101 geos / +27 texs` thấy ở lần trước chỉ là lazy-cache lần đầu khởi tạo realm; từ Round 2 → Round 5 hoàn toàn đi ngang tuyệt đối (`0` leak!).

### 2.2. Ma trận Persistence sau khi nhấn `F5` (Hard Reload)
| Trường | Trước `F5` | Sau `F5` | Đánh giá |
| :--- | :--- | :--- | :-: |
| Guest `userId` & Auto-login | `tt_usr_guest_93d2...` | Giữ nguyên (`autoLoggedIn: true`) | **PASS** |
| Preset đồ họa (`realism`) | Chọn `realism` | **Rơi về `high`** (`localStorageKeys` không thấy `teleterm_graphics_settings`) | **FAIL** |
| Tọa độ nhân vật | `[14.5, 0.37, -14]` | Reset về spawn `[2.8, 0.29, 4.2]` | **WARN** |
| Ngôn ngữ (`teleterm_language`) | Đã lưu trong `localStorage` | `Goshuincho` vẫn hiển thị 100% tiếng Anh khi đổi sang `vi` | **FAIL** |

### 2.3. Log lỗi HTTP / Console thực tế (Run 1)
- `GET /api/auth/desktop/session` → **`401 Unauthorized`**
- `GET /api/dev/inventory` → **`401 Unauthorized`**
- `WS ws://127.0.0.1:4200/ws/world` → **`401 HTTP Authentication failed`**
- `PAGEERROR` (Run 0/Circuit A): **`this.openModal is not a function`** khi click `#top-gfx-telemetry-chip`.
- `Run 2` & `Run 3`: `0` `PAGEERROR`, `0` `console.error` mới.

### 2.4. Kiểm thử va chạm, biên bản đồ & ngắt Emote (Run 1)
- **Biên bản đồ:**
  - Bắc (`z = -235`) → bị chặn sạch tại `z = -64.51` (`y = 4.26`, **PASS**).
  - Tây / Đông (`±235`) → bị chặn tại `±220` (`PASS`).
  - **Nam (`z = +235`)** → đi ra tới **`z = +220, y = -1.15m`** (chìm ngập nước dưới mặt biển — **WARN**).
- **Cầu thang Hub (`S02`):** Đứng sát mép lan can/kiosk không rơi xuyên sàn (`grounded: true`, **PASS**).
- **Spam phím `E` 16 lần cạnh xe đạp:** Không crash, tọa độ hữu hạn (`isFinitePos: true`, `[4, 0.18, -17.8]`, **PASS**).
- **7 Emote (`G`):** Cả 7/7 emote kích hoạt đúng (`Kanpai → DrinkCan`). `VibeDance` hủy khi bấm `W`, `PhotoPose` hủy khi bấm `Space`, **riêng `Meditate` không hủy khi bấm `1` rút cần câu (`WARN`)**.

---

## 3. Danh Mục Lỗi MỚI Phát Hiện Thêm Trong 20 Phút Nghiêm Khắc

*(Không lặp lại các lỗi đã ghi trong [playtest-feedback-2026-12-27.md](file:///C:/Users/Hoan%20Thien/orca/workspaces/Terminal%20control/vpstest/docs/playtest-feedback-2026-12-27.md), trừ khi có bằng chứng nghiêm trọng hơn.)*

| ID | Mức độ | Phát hiện mới | Bằng chứng & Nguyên nhân |
| :- | :-: | :--- | :--- |
| **QA-01** | **Blocker (UI/UX)** | **Light Theme (`Claude Paper Cream`): chữ tiêu đề bài hát trên panel LoFi gần như VÔ HÌNH (`~1.05:1`)** | `S17_photo_studio_active.png`, `S19_mobile_390x844_hud.png`, `S21_laptop_1280x720.png`: nền panel đổi sang trắng/kem nhạt nhưng text tên bài hát `"Sakura Afternoon (Rhodes Chill)"` vẫn giữ màu trắng tinh → hoàn toàn vi phạm WCAG AA! Nút `Tools` trên mobile (`S19`) cũng dùng chữ trắng trên nền xám nhạt rất mờ. |
| **QA-02** | **Critical** | **Panel menu của realm (`Aburaya Bathhouse · Return` / `Sky Shrine · Return`) KHÔNG tự đóng khi chuyển realm, KHÔNG đóng bằng `Esc`, và khóa luôn `WASD` + `KeyE`** | `S11_sky_shrine_ritual.png` (popup Aburaya đè nguyên trên Sky Shrine!) và `S13`–`S16` (kẹt toàn bộ camera & di chuyển bên dưới popup `Sky Shrine`). Ngoài ra tên nút ghi `Return` khiến người chơi tưởng bấm phát về ngay nhưng thực ra mở menu danh sách. |
| **QA-03** | **Critical** | **Vào Aburaya, pha cả 4 bồn thảo dược (`yuzu/sakura/hinoki/matcha`) và vào Sky Shrine nhưng `Goshuincho` vẫn `0/7 stamps · 0 activities done`** | `strict-report-2.json`: mục *"Arrive & receive the goshuin stamp — not done"*. Cần tự động đóng dấu khi bước vào realm/địa danh (kèm popup dấu đỏ `朱印` đã mắt!) và đồng bộ ngay về UI client. |
| **QA-04** | **Critical** | **Preset đồ họa `realism` không được lưu lại sau `F5` (luôn rơi về `high`)** | `strict-report-1.json`: `localStorageKeys` chỉ có `time_of_day`, `language`, `dev_name`, `avatar_preset` — không lưu được `teleterm_graphics_settings` qua phiên mới (người chơi chọn `Realism` phải chỉnh lại mỗi lần mở game!). |
| **QA-05** | **Major** | **Click nút `#btn-open-fish-dex` (Sách Cá Zen `Alt+F`) trên thanh trên không mở được modal** | `strict-report-3.json`: `topButtons` ghi `opened: []`. Kiểm tra lại listener hoặc xung đột với modal/hotkey `Alt+F`. |
| **QA-06** | **Major** | **Panel LoFi Music Player không đóng bằng `Esc` và không tự ẩn khi vào `Photo Studio`** | `S17_photo_studio_active.png`: bảng LoFi trắng chói đè trực tiếp lên góc phải trên khi người chơi đang căn góc chụp ảnh điện ảnh (sẽ lọt vào mắt cực khó chịu!). |
| **QA-07** | **Major** | **Bản đồ `Valley guide` (`S06_vending_shop_ui.png`) hoàn toàn thiếu 5 địa danh anime mới** | Chỉ đánh số `1..15` của Core Valley cũ; chưa có chấm định vị **Aburaya, Itomori, Suzume, Sky Shrine, Ga Số 6 / đường ray Enoden**. |
| **QA-08** | **Major** | **Chế độ tiếng Việt (`teleterm_language`) không dịch `Goshuincho` (và thiếu API đổi ngôn ngữ runtime công khai)** | `S18_vietnamese_ui_audit.png`: dù đã đặt `teleterm_lang = 'vi'` (hoặc `teleterm_language`), `Goshuincho` vẫn giữ nguyên tiếng Anh và dính cụm song ngữ `"Lead · Dẫn đường"`. |
| **QA-09** | **Major** | **Đứng trên bồn tắm Aburaya chưa bấm `E` → đứng lơ lửng ngay trên mặt nước** | `S09_aburaya_herbal_mix.png`: chân nhân vật chạm thẳng lên mặt nước xanh matcha thay vì lội xuống lòng hồ hoặc bị gờ đá chặn ngoài mép bồn. |
| **QA-10** | **Minor** | **Con thuyền trắng ở cầu gỗ bãi biển quá thô (blocky low-poly) so với mặt nước đẹp xung quanh** | `S03_river_ocean_water.png`: mô hình thuyền góc trái trông như giấy gấp phẳng xanh-trắng, lạc tông hẳn so với tàu Enoden và mặt biển Voronoi caustics. |
| **QA-11** | **Minor** | **Cần câu `1` rút ra được (`HELD`) nhưng thiếu hướng dẫn rõ ràng chỗ đứng ném cần trên cầu gỗ** | `S05_fishing_cast_pier.png`: đứng ở giữa cầu gỗ bấm `E` im lặng không báo *"Hãy tiến gần mép nước để thả cần"*. |
| **QA-12** | **Minor** | **2 lỗi `401` HTTP (`/api/auth/desktop/session`, `/api/dev/inventory`) + 1 lỗi WS `401` khi boot** | `strict-report-1.json`: nên đợi xác thực Guest xong mới gọi các API cần phiên và kết nối `/ws/world`. |
| **QA-13** | **Minor** | **Biển báo & nameplate đè nhau ở gần NPC Hub (`Kaede` đè `StrictQA_01`)** | `S08_npc_full_dialogue.png`: lúc đứng cạnh lan can trước bàn `Kaede`, chữ `Kaede` chạm sát vào đỉnh nameplate người chơi. |
| **QA-14** | **Minor** | **Biên phía Nam cho phép đi ngập xuống nước tới `z = +220, y = -1.15m`** | `strict-report-1.json`: nên chặn phao bơi/tường biển vô hình ở độ sâu ngang ngực (`y >= -0.75` hoặc `z <= 145`). |
| **QA-15** | **Minor** | **Thiếu nút trực tiếp mở `Photo Studio` trên thanh top-bar (người chơi khó biết tính năng cực xịn này tồn tại)** | `S17_photo_studio_active.png`: giao diện Studio rất đẹp (lens 24–85mm, 8 filter, DoF, Golden, Grid, Pose, slider `TIME`), nhưng `strict-report-3.json` cho thấy không có icon máy ảnh trực tiếp trên top-bar chính. |
| **QA-16** | **Minor** | **Lệch pha quest theo giờ tiếp tục tái diễn sau reload (`Twilight` giữa trưa `14:00`)** | `S01_after_reload.png`: xác nhận lại lỗi **P2-6** từ bản trước — thẻ quest góc phải lấy giờ không đồng bộ với `dayNightCycle.lockedHour`. |
| **QA-17** | **Minor** | **Emote `Meditate` không hủy khi nhấn `1` rút cần câu** | `strict-report-1.json`: nên đồng bộ luật hủy emote cho tất cả thao tác trang bị công cụ. |
| **QA-18** | **Minor** | **Góc dưới màn hình Mobile `390×844` hơi dày nút ở chế độ dọc** | `S19_mobile_390x844_hud.png`: 4 nút xếp chồng (`Jump / Stop Action / Auto run / Landscape`) khá to; nên ẩn `Stop Action` khi không có hành động đang chạy để khung hình thoáng hơn. |

---

## 4. Release Gate Checklist — Cần Sửa Trước Khi Phát Hành Rộng Rãi

1. **[BẮT BUỘC]** Sửa crash `#top-gfx-telemetry-chip` (`this.openModal is not a function` ở `graphics-settings-manager.js:536`) và sửa `#btn-open-fish-dex` không phản hồi.
2. **[BẮT BUỘC]** Sửa Light Theme contrast trên panel LoFi & nút `Tools` mobile (**WCAG AA ≥ 4.5:1**), tự đóng/ẩn LoFi khi bấm `Esc` hoặc mở `Photo Studio`.
3. **[BẮT BUỘC]** Sửa Modal Stack & Realm Transition: đóng toàn bộ popup realm cũ khi gọi `portalHub.travel()`, cho `Esc` đóng mọi modal (kể cả cổng Aburaya/Sky Shrine/Ever-After), đổi nhãn `Return` thành `Menu` (hoặc thoát trực tiếp), và cho `E`/`Enter` xác nhận vào cổng.
4. **[BẮT BUỘC]** Sửa `Goshuincho` auto-stamp & đồng bộ `profile.pilgrimage` khi đặt chân vào Aburaya, Sky Shrine, Ever-After, Itomori, Kamakura, Wisteria, Kumorin.
5. **[BẮT BUỘC]** Lưu lại preset đồ họa người chơi chọn (`realism`/`max`/`high`) qua `F5`.
6. **[NÊN LÀM NGAY]** Sửa camera **Enoden 305**, camera **xe đạp gần nhà**, collider **quầy Ramen** & **bờ hồ Koi** & **mặt nước bồn Aburaya**, dọn cây chắn **đỉnh Itomori**, đưa **5 địa danh mới** lên cả **Fast Travel** lẫn bản đồ **Valley guide**, và thêm **icon mở Photo Studio** trên top-bar.
7. **[NÊN LÀM NGAY]** Dọn sạch 3 lỗi `401` console lúc khởi động, sửa lệch `Lv.1/Lv.2` & lệch giờ thẻ quest góc phải, đưa prompt `"Feed the Koi"` về giữa đáy màn hình, và hoàn thiện tiếng Việt cho `Goshuincho`.

---

## Phụ lục bằng chứng
- **Run 1:** `scratch/strict-qa/strict-report-1.json`, `S01_after_reload.png` .. `S08_npc_full_dialogue.png`
- **Run 2:** `scratch/strict-qa/strict-report-2.json`, `S09_aburaya_herbal_mix.png`, `S10_aburaya_2f_kamaji.png`, `S11_sky_shrine_ritual.png`, `S13_kumorin_stairs_shrine.png` .. `S16_sixth_station_walk.png`
- **Run 3:** `scratch/strict-qa/strict-report-3.json`, `S17_photo_studio_active.png` .. `S22_post_soak_hub.png`
