# TeleTerm 3D · Bàn giao cho Gemini

**Ngày chốt 26/12/2026 · Mục tiêu đang tạm dừng theo yêu cầu chủ dự án · Chưa nghiệm thu bản 1.0**

## 1. Chỉ thị tiếp quản

Gemini, khi chủ dự án yêu cầu bắt đầu, hãy tiếp quản vai trò kỹ sư gameplay, đồ họa Three.js và QA của TeleTerm. Tiếp tục trên đúng nhánh dưới đây. Hãy tự chơi bản hiện tại, tái hiện lỗi, lập kế hoạch từ bằng chứng, sửa rồi tự chơi lại. Làm nhanh bằng cách chia các lượt kiểm tra độc lập. Giữ phạm vi toàn bộ thế giới và mọi chức năng hiện có. Không đánh dấu hoàn tất chỉ vì test tự động xanh. Báo cáo bằng tiếng Việt, xưng em và gọi chủ dự án là anh.

**Việc đầu tiên** là chứng minh người chơi đi được từ spawn tới từng điểm tương tác, dùng được và rời đi được. Đợt kiểm tra này vừa được đề xuất khi chủ dự án tạm dừng. Chưa có thay đổi mã cho đợt đó. Mục 5 có kịch bản bắt đầu. Tránh làm lại từ đầu các phần đã qua kiểm tra.

| Thông tin | Giá trị |
| --- | --- |
| Repo | [nguyenhoanthien555-collab/Teleterm](https://github.com/nguyenhoanthien555-collab/Teleterm) |
| Nhánh cần lấy | `nguyenhoanthien555-collab/vpstest` |
| Mốc mã game đã đối chiếu với origin | `305c042e99993c71d3865a4da48fc109deffe82a`. Commit chứa tài liệu này sẽ đứng sau mốc đó. |
| Workspace Windows | `C:\Users\Hoan Thien\orca\workspaces\Terminal control\vpstest` |
| Môi trường đã dùng | Windows PowerShell, Node.js v24.19.0, npm với `package-lock.json`, Chrome và Puppeteer Core |
| Bản cục bộ | Lần kiểm tra bàn giao có tiến trình lắng nghe trên `127.0.0.1:4201`. Kiểm tra lại trước khi dùng. Địa chỉ cục bộ không phải link chia sẻ. |
| Phát hành | Chưa xác nhận bản trên VPS trùng mã game trên GitHub. Chưa có URL công khai hiện hành được kiểm chứng. |

Đây là một tài liệu bàn giao độc lập. Nếu có repo, dùng `WORLD_AUDIT.md` để xem hiện trạng RC1 ngày 06/12 và `WORLD_REDESIGN_PLAN.md` để truy số liệu từng đợt. Các mục cũ ghi 35 anchor, cải thiện Shiba hoặc đổi model đã bị thay thế bởi quyết định dưới đây.

## 2. Mục tiêu sản phẩm và giới hạn đã chốt

- Phát hành game web công khai trên PC và mobile. Guest vào thế giới được. Terminal chạy trên máy riêng đã ghép. Giữ lối truy cập Terminal, Codex, AGY/Antigravity, ADE Studio và các công cụ liên quan qua luồng ghép máy. Không để khách công khai điều khiển máy chủ. Bộ cài Windows không phải điều kiện của đợt web đầu tiên.
- Thiết kế lại toàn bộ thung lũng hiện hữu theo phong cách Nhật. Ưu tiên đồ họa, chuyển động và bố cục có lý. Giữ cảm giác rộng, nhìn rõ đường và điểm đến. Gỗ, mái, giấy shoji, đá, nước, cây, đèn, bảng chỉ đường và vật dụng phải phù hợp công năng từng nơi. Hình đẹp cả ban ngày, đêm, mưa và preset thấp.
- **Giữ nguyên Sakura Alice gốc** tại `public/models/anime-character.glb`. SHA-256 đã kiểm lại là `76a750b2e6e32a12699dbf26743592b17872c64720a8f6ea0f68fe31a2179ca5`. Chỉnh rig, IK, dáng, vật liệu và chuyển động váy. Không thay bằng model mới. Kiểm cả player, NPC và người chơi từ xa.
- **Loại Kumorin khỏi đợt redesign.** Giữ khu rừng âm u, cây cao dày, chỉ vào bằng dịch chuyển. Kiểm hồi quy vào/ra, cách ly thế giới, camera, thời tiết và tài nguyên. Không mở đường bộ tới đó.
- **Giữ pet Shiba đã bị loại khỏi gameplay.** Không khôi phục prompt pet, theo chân hay tranh tương tác câu cá và uống trà. Giữ các sinh vật môi trường phù hợp.
- Giữ TeleCoins, đồ uống phân biệt bằng icon, mua và dùng thuận tiện, câu cá và kinh tế có kiểm tra phía server. Giữ chạy nhanh, tự chạy, xe đạp và Torii để đi xa. Mọi hành động kéo dài cần có cách hủy rõ trên PC và cảm ứng.
- Chủ dự án từng yêu cầu tham khảo [fast-anything](https://github.com/EL4CTEO/fast-anything) và các skill thiết kế trên GitHub. Chưa xác minh mức tích hợp fast-anything. Trước khi áp dụng, kiểm tra chức năng, giấy phép và lợi ích trên bài đo của game. Không ghi nhận là dependency đã cài nếu chưa có bằng chứng.
- Dùng Cloudflare tạm thời khi staging sẵn sàng. Không đưa mật khẩu, token, file môi trường, khóa SSH hay dữ liệu tài khoản vào tài liệu, ảnh hoặc Git.

## 3. Tiến độ có bằng chứng

Các kết quả dưới đây là những lần chạy đã ghi nhận, không phải toàn bộ được chạy lại trong ngày bàn giao. Không quy đổi thành phần trăm hoàn thành.

| Mốc | Đã thực hiện và kiểm tra | Giới hạn bằng chứng |
| --- | --- | --- |
| 0 · Đo hiện trạng | Đã kiểm kê RC1, có benchmark khởi động, tuyến đường, đám đông, warp, High/Max/Low và ảnh so sánh cục bộ. | Cần chạy lại trên ứng viên phát hành, cùng máy và góc để so. |
| 1 · Vật lý và địa lý | Kiểm 10 vùng, 120 mẫu biên, 6 cổng qua 20 lượt warp. Các lượt cuối ổn định ở 624 geometry và 193 texture trong một lần đo. Đã chỉnh va chạm, cao độ, camera, bậc và cầu. | Số tài nguyên phụ thuộc bản build. Cần xác minh đường tới từng anchor, lỗi khi tải đích và tiếp xúc từng bàn chân. |
| 2 · Hub và làng | Đã sửa camera dưới dầm, vách shoji, biển, nhãn, Kaede tại Terminal, quầy nước, vùng va chạm thùng, giá xe và biển mượn xe. Đã thử hội thoại Lumina và kiosk. | Cần kiểm lại hành trình người mới, quyền Guest và toàn bộ công cụ khi ghép máy thật. |
| 3–4 · Các vùng | Có bài chạy 6 tuyến × 2 hướng × 3 góc × 2 thời điểm, 72 lượt tới đích trên Chrome Max. Đã chỉnh rừng, đường đèn, đá, khu chợ cá, cầu và bến. | Mỗi tuyến bắt đầu bằng một lần đặt vị trí. Chưa chứng minh mọi nơi tiếp cận được từ spawn hoặc mọi cảnh đạt chuẩn hình ảnh. |
| 5 · Ánh sáng và hiệu ứng | Có chỉnh mưa dưới mái, ô NPC, bóng, tầm nhìn, ngày đêm, nhãn và khôi phục WebGL. | Cần ma trận ảnh sáng sớm, trưa, chiều, đêm và mưa trên từng vùng. Kiểm VFX, sương, nước, phản sáng, giảm chuyển động và âm thanh. |
| 6 · Nhân vật | Đã canh giày trên cầu và bậc, váy khi quỳ/ngồi, cổ tay, gối, ghế cao, biểu cảm trong đám đông. Đã thử 25 chỗ ngồi. | Còn phải soi video chuyển động ở nhiều FPS, đổi hướng nhanh, nhảy, hạ đất, váy xuyên ghế và động tác sau reconnect. |
| 7 · Tương thích và phát hành | Bộ Node gần nhất qua 99/99. Chrome qua 42/42 điểm với mỗi cách nhập phím, click và chạm. Đã thử hai phiên và tải loopback. | Thiếu bằng chứng staging VPS, tải qua mạng thật, Safari iPhone và Chrome Android thật 15 phút, kiểm đủ browser và duyệt hình cuối. |

### Các sửa đổi gần nhất

| Commit | Nội dung cần bảo toàn |
| --- | --- |
| `305c042` | Xe đạp không chồng lên xe trưng bày. Giữ giá và biển. Hai người mượn cùng lúc, trả xe và ngắt kết nối đúng. Xe trưng bày giảm 74 xuống 14 mesh. Xe đạt 11 m/s. Chưa đo riêng mức tăng FPS. |
| `2e39b85` | Mua tay trống tự cầm nếu món ở 9 ô nhanh. Đang cầm cần câu vẫn giữ cần và báo ô mới. Đã thử 9 lựa chọn, hủy uống, uống, thiếu tiền. Sửa quầy và bảng tên khi ép ngang. |
| `2c185b3` | Sửa đứng hình khi vào lúc người khác đang câu, đầu dây sai vị trí, đèn che camera và lượt câu hết hạn. Mất hình 16 giây không nhận cá sai, mất 3,5 giây khi cá cắn tự kéo đúng một lượt. |
| `8cfc332` | Mất WebGL dừng điều khiển, giữ kết nối, khôi phục sau khi có khung hình. Hai vòng mỗi cấu hình PC và mobile giả lập đều không trôi vị trí. |
| `1b9318e`, `49b7319`, `93b6eb7`, `30f95c1` | Nhãn khuất sau gỗ, shoji, bảng làng và phòng ảnh. Bảng nhiệm vụ và thông báo song ngữ. |
| `fb1df74`, `8f4beae`, `3584531`, `8b50a4c` | Camera Hub/Maple, mưa và ô, Kaede nhường chỗ, giày trên dốc và bậc. |

**Ảnh local nếu còn trên máy** nằm dưới `scratch/playtest/`, gồm `cycleduo-after28`, `cyclepc-after28`, `shopfixed-phone27`, `shop-wide27`, `shopafter-pc27`, `fishafter26`, `fish-join26`, `gpu-pc25` và `gpu-mobile25`. Đây là dữ liệu QA bỏ qua trong Git. Người nhận bản clone cần tự tạo ảnh mới.

## 4. Bản đồ công việc thiết kế

| Tuyến | Việc cần hoàn thiện và dấu hiệu đạt |
| --- | --- |
| Spawn → Sakura Hub | Từ điểm vào nhìn thấy lối, Lumina và mốc dẫn đường. Bậc, mái pergola, ghế, bàn làm việc, bảng, quầy trà và kiosk tách khỏi luồng đi chính. Camera không xuyên mái, bảng tên không che chữ. |
| Hub → Làng → Ruộng | Liên tục từ sân đá đến bờ ruộng, cống và cầu nhỏ. Bảng, thùng, máy bán nước, giá xe đều có chỗ đứng. Không để cầu cụt, lúa xuyên bờ hay ruộng nổi. |
| Làng → Rừng Tre → Trà đình → Onsen | Tre bao lối đi nhưng camera có chỗ lùi. Kiểm đèn, hai chiếu, đài nước, cầu đỏ, hơi nước, đá ven hồ. Không thấy cỏ cắt mặt nước, đá lơ lửng hay ngâm sai độ cao. |
| Hub → Sakura → Maple | Phân biệt sắc hoa và lá phong. Kiểm ghế Sakura, NPC, cầu suối, picnic, hồ koi, thác và Pomodoro. Ghế và đồ ăn ở đất khô, cá và sen ở nước. |
| Maple → Overlook → Deep Forest | Kính hướng tới cảnh có chủ đích. Rà cổng trong núi, đá chắn lối, bậc, rừng cedar, sương và camera va cây. Deep Forest thuộc thung lũng, tách biệt Kumorin. |
| Hub → River Valley → Coast | Độ cong cầu, mặt đi, bậc đá, bờ sỏi, cồn cát, chợ cá, dù, lửa trại, loa, cầu tàu và ghế. Kiểm dây câu bám tay, phao thấy rõ và bến có đường về. |

Nguyên tắc xuyên suốt là dùng cùng dữ liệu vị trí, hướng và cao độ cho mesh, collider, camera, lối ra, quest và điểm tương tác. Giữ ID ghế, NPC, đồ đã lưu và cổng. Khi di chuyển vật thể phải đồng bộ client, server và lịch NPC. Rải cây đá bằng seed ổn định, loại trừ đường, cửa, cầu, mặt đáp, vùng đứng thao tác và tầm quay camera. Hạ LOD hoặc dỡ phần vẽ ở xa vẫn phải giữ được vật lý và trạng thái.

## 5. Hàng đợi tiếp theo theo thứ tự ưu tiên

### P0 · Chứng minh đi tới và sử dụng được

1. Chụp mốc Git và kiểm tra thay đổi cục bộ. Chạy game riêng, vào Guest sạch, ghi thời gian tới lúc điều khiển được. Tái hiện bằng tay ít nhất tuyến spawn → Lumina → kiosk → làng trước khi sửa.
2. Đọc `test/valley-routes.cjs` và `test/valley-inputs.cjs`. Bài thứ nhất đi thật giữa waypoint sau một lần đặt vị trí đầu tuyến. Bài thứ hai đặt nhân vật sát từng anchor. Giữ cả hai làm kiểm tra hồi quy.
3. Thêm bài đi liên tục từ spawn, dùng điều khiển game và va chạm thật. Không gọi teleport, gán tọa độ hay tắt vật cản để vượt đoạn khó. Kiểm warp qua cổng bằng thao tác người chơi trong bài riêng. Ghi ID đích, tọa độ khi kẹt, khoảng cách, hướng nhìn, thời gian, prompt xuất hiện, thao tác, trạng thái sau khi thoát và ảnh trước/sau. Phân biệt lỗi đường đi, lỗi chọn nhầm prompt và lỗi kịch bản thử.
4. Bao phủ 42 anchor hiện tại gồm 25 ghế, 7 biển chỉ đường, 2 bảng tin, kính, Pomodoro, loa, xe đạp, kiosk, máy bán nước, quầy Kaito và bếp. Kiểm riêng NPC, Torii, Onsen và thao tác tự do như chụp ảnh, đổi decor, emote, câu cá và mở túi. So danh sách runtime nếu số lượng thay đổi.
5. Kiểm các chuỗi hoàn chỉnh. Mua trà → ngồi chiếu → uống → nhận tiến độ nhiệm vụ. Câu → bán hoặc nấu → kiểm số dư và vật phẩm sau tải lại. Mượn xe → đạp qua cầu → xuống → đi bộ. Nhảy hoặc hủy khi đang emote. Hai người dùng chung ghế, tới muộn, rớt mạng, nối lại. Không nhân đôi tiền, vật phẩm hoặc phần thưởng.

### P1 · Hình ảnh, animation và cảm giác điều khiển

- Lưu ảnh cùng góc, giờ, preset và seed trước/sau. So gần, trung, xa và ba độ cao camera. Ưu tiên lỗi xuyên, nổi, thiếu vật thể, khó đọc và tương tác bị che trước khi tăng mật độ chi tiết.
- Quay các đoạn đứng, đi, chạy, xoay 180°, tăng/giảm tốc, nhảy, đáp, ngồi, đứng dậy, đạp xe, uống, câu và nhảy múa ở 30/60 FPS và khi tụt khung hình. So người chơi, NPC và góc nhìn máy thứ hai. Không để T-pose, trượt chân, cổ tay rời đạo cụ hoặc váy cứng và xuyên ghế.
- Duyệt vật liệu và ánh sáng từng tuyến ở mục 4. Kiểm trời/mặt nước đồng màu ở chân trời, bóng tiếp xúc, mưa không lọt mái, mặt người rõ vào đêm, nhãn không che tương tác. Bảo toàn silhouette Sakura Alice và bản sắc riêng của từng vùng.
- Kiểm dọc, ngang thật, ép ngang, xoay khi modal đang mở, bàn phím ảo, chat, joystick, góc chạm và nút hủy. Rà các modal khác theo lỗi từng gặp ở quầy nước. Kiểm cả tiếng Việt và Anh, tên dài và thiết bị có vùng khuyết màn hình.

### P2 · Hiệu năng và multiplayer

- Dựng Hub, collider, rig và shader cần ngay trước phần trang trí xa. Gom mesh tĩnh theo ô và vật liệu, instance vật lặp, giảm bóng nhỏ và tần suất cập nhật đối tượng xa. Có hai ngưỡng ra/vào để tránh nhấp nháy. Kiểm rò geometry, texture, listener, audio và tài nguyên khi reconnect hoặc warp.
- Giữ đồng bộ giờ, mưa, ghế, thế giới, biểu cảm, xe, câu cá, bảng tên và đạo cụ. Thử độ trễ, mất mạng, vào muộn, chuyển tab, mất WebGL, chat chung/riêng và voice gần xa trong môi trường thử có kiểm soát. Không dùng bản sao avatar để kết luận tải mạng.
- Ghi ít nhất 3 lượt mỗi cấu hình, median và p95, phần cứng, driver, trình duyệt, DPR, preset, số người, giờ và route. Giữ ảnh, video và số đo gốc đủ để đối chiếu.

### P3 · Phát hành

- Dựng staging riêng từ SHA đã push, có bản khôi phục và dữ liệu thử tách biệt. Xác nhận mode game, phân quyền Guest, ghép máy, hủy ghép và cách ly Terminal. Thử lại với hồ sơ cũ, nhiệm vụ đang làm và tồn kho cũ.
- Xác nhận SSH và tunnel đang hoạt động qua kênh được cấp quyền. Đích từng dùng là `dv2.nodaroo.fun` cổng `26500`. Lần thử gần nhất bị timeout. Địa chỉ TryCloudflare cũ không còn đáng tin cậy. Không dùng mật khẩu từ ảnh trong chat, đề nghị chủ máy thay thông tin đã lộ và cấp khóa qua kênh riêng.
- Kiểm HTTP, asset GLB, WebSocket, đăng nhập Guest, hai máy khác mạng, quyền riêng tư và tải 30/60 trên staging được phép. Nếu dùng Quick Tunnel, ghi URL mới và cảnh báo URL có thể đổi. Không sửa production hoặc công bố URL chưa duyệt. Chỉ phát hành sau khi chủ dự án duyệt ảnh và kết quả.

## 6. Các ngưỡng để quyết định đạt hay chưa

| Hạng mục | Mục tiêu của plan | Dữ liệu tham khảo đã có |
| --- | --- | --- |
| Hub Max | ≤360 lệnh vẽ, đỉnh ≤700.000 tam giác, p95 ≤19 ms. Maple và Coast p95 ≤21 ms. | Một đợt Chrome Max 1440×900, DPR 1,5 ghi Hub 315–353 lệnh, đỉnh 676.730 tam giác, p95 15,6 ms. Chạy lại sau thay đổi. |
| Mobile Low | Android tầm trung và iPhone thật, mỗi máy chạy 15 phút, trung bình ≥30 FPS, p95 ≤40 ms. | Chỉ có số đo mô phỏng. Không kết luận đạt. |
| Cold start | Giảm ≥20% thời gian đến khi điều khiển được ở cùng điều kiện. | Trung vị loopback từng giảm 40,25 xuống 13,49 giây. Cần đo lại trên mạng kiểm soát. |
| Warp và vật lý | 20 lượt qua 6 cổng, biến động geometry/texture ≤10% sau warm-up, không mất anchor/collider. Sai số mặt cứng <5 cm. | Có lịch sử qua warp. Cần đo lại chân và chuyển trạng thái trên bản chốt. |
| Đám đông | Tách tải dựng hình khỏi tải máy chủ. Đo 30 và 60 người, gồm di chuyển, chat, reconnect. | Chrome Max 60 bản sao chuyển động khoảng 30 FPS, p95 36–37,4 ms. Firefox High từng chỉ 17,8 FPS, p95 63 ms, còn phải tối ưu. |
| Mạng thật | Không mất kết nối bất ngờ, không sai vật phẩm, ghế hoặc thế giới. Đo trên VPS. | Loopback 60 người trong 180 giây, p95 khoảng cách bản tin 99,2 ms, 12 reconnect theo kịch bản. Chưa chứng minh trên VPS. |

Ma trận trình duyệt cần chốt gồm Chrome, Edge, Opera GX, Firefox trên PC, Safari iPhone và Chrome Android. Chạy cả High, Max và Low theo thiết bị. Báo lỗi shader, console, long task, độ trễ thao tác, tải lần đầu và nhiệt độ nếu đo được. Không gộp các số liệu khác phần cứng thành một kết luận.

## 7. Cách chạy lại trên máy Windows

Nếu chưa có workspace, clone đúng nhánh vào thư mục mới. Nếu đã có workspace, kiểm tra trước và giữ nguyên thay đổi của chủ dự án. Chỉ chạy `npm ci` trong bản clone sạch cần cài dependency. Lệnh này thay thế `node_modules`. Không chạy lại chỉ để kiểm tra.

```powershell
git clone --branch nguyenhoanthien555-collab/vpstest https://github.com/nguyenhoanthien555-collab/Teleterm.git TeleTerm-QA
Set-Location TeleTerm-QA
npm ci
```

**Cửa sổ PowerShell thứ nhất** dùng máy chủ game loopback. Chạy từ gốc repo. Chọn cổng 4200 vì một số bài thử cố định cổng này. Nếu cổng đã có tiến trình, xác minh đúng server thử trước khi dùng, không dừng tiến trình lạ.

```powershell
git status -sb
git log -1 --oneline
node -v
Get-FileHash -Algorithm SHA256 public/models/anime-character.glb
Get-NetTCPConnection -LocalPort 4200 -State Listen -ErrorAction SilentlyContinue
$qa = Join-Path $PWD 'scratch\playtest\handoff-4200'
New-Item -ItemType Directory -Path $qa -Force | Out-Null
$env:TELETERM_USER_DATA_PATH = $qa
$env:TELETERM_SERVER_MODE = 'game'
$env:HOST = '127.0.0.1'
$env:PORT = '4200'
node src/server/index.js
```

Mở [launcher Guest cục bộ](http://127.0.0.1:4200/launcher.html?login=1). Dùng dữ liệu thử riêng. Không trỏ các bài QA vào máy chủ công khai.

**Cửa sổ PowerShell thứ hai** cũng ở gốc repo. Chạy lần lượt, kiểm mã thoát và xử lý lỗi từng lệnh. Không chạy đồng thời benchmark và kiểm thử nặng. Dùng thư mục ảnh riêng cho từng lượt để tránh ghi đè.

```powershell
$env:TELETERM_QA_URL = 'http://127.0.0.1:4200'
$env:TELETERM_QA_PORT = '4200'
$env:TELETERM_QA_SHOTS = Join-Path $PWD 'scratch\playtest\handoff-shots'
New-Item -ItemType Directory -Path $env:TELETERM_QA_SHOTS -Force | Out-Null
node --test --test-concurrency=1 --test-reporter=tap "test/release-*.test.cjs" "test/*.test.js" test/security-hardening.js
node test/valley-inputs.cjs
node test/valley-benchmark.cjs --routes
node test/valley-benchmark.cjs --warps
node test/verify-valley-browser.cjs
node test/valley-vending.cjs
node test/valley-vending.cjs --forced
node test/valley-fishing-recovery.cjs
node test/valley-recovery.cjs
node test/valley-recovery.cjs --mobile
node test/valley-duo.cjs
```

Bài `valley-duo` cần máy chủ thử không có người khác. Đóng các tab Guest thủ công trước khi chạy. `valley-orbit` và `valley-recovery` dùng địa chỉ 4200 cố định. Các script dùng `valley-browser.cjs` mặc định mở Chrome. Có thể đặt `TELETERM_QA_BROWSER` thành đường dẫn tuyệt đối khi script hỗ trợ. `npm test` trong repo chỉ chạy bài desktop.

```powershell
node test/valley-orbit.cjs
node test/valley-orbit.cjs --mobile
node test/valley-boards.cjs
node test/valley-benchmark.cjs --soles
node test/valley-benchmark.cjs --kiosk
node test/valley-benchmark.cjs --cold
node test/valley-benchmark.cjs
node test/valley-benchmark.cjs --high
node test/valley-benchmark.cjs --mobile
node test/valley-benchmark.cjs --crowd --moving --mixed --faces --repeat --expect-batches
node test/valley-benchmark.cjs --crowd --moving --mixed --faces --repeat --mobile
```

## 8. Bản đồ mã nguồn

| Phần việc | Điểm vào |
| --- | --- |
| Vòng lặp, điều khiển, camera, hành động, xoay | `public/js/open-world-3d.js`, `public/app.js`, `public/style.css` |
| Địa hình và vật lý | Trong `public/js/world/` đọc `world-composition.js`, `world-collision-system.js`, `terrain-system.js`, `terrain-streaming.js`, `landmark-layout.js`, `hub-layout.js` |
| Nội thất và vùng | Cùng thư mục có `landmarks-system.js`, `hub-furniture.js`, `village-carpentry.js`, `tree-system.js`, `zen-pond-system.js`, `bamboo-onsen-system.js`, `river-system.js`, `beach-system.js`, `torii-warp-system.js` |
| Nhân vật và NPC | `public/js/animation/avatar-retargeter.js`, `public/js/animation/foot-contact.js`, `public/js/npc/npc-life-system.js`, `public/js/world/cycle-rig.js` |
| Tương tác và kinh tế | `public/js/interaction/interaction-manager.js`, `public/js/interaction/bicycle-motion.js`, `public/js/shop/vending.js`, `public/js/shop/drinks.js`, `public/js/inventory/player-inventory.js`, `public/js/minigames/zen-fishing-system.js` |
| HUD, chat, mạng | `public/js/ui/overhead-ui-system.js`, `public/js/i18n.js`, `public/js/mmo-chat.js`, `public/js/multiplayer-client.js` |
| Máy chủ | `src/server/index.js`, `src/server/realtime/gateway.js`, `src/server/realtime/room-manager.js`, `src/server/realtime/economy.js`, `src/server/auth/public-game-api.js`, `src/server/progression/quest-definitions.js` |

## 9. Quy tắc làm việc và điều kiện bàn giao cuối

- Tôn trọng `AGENTS.md` của workspace. Nếu có `.codegraph/`, kiểm tra `codegraph status . --json` trước, rồi dùng explore/search/node trước khi dò mã. Khi bàn giao không có thư mục đó. Không tự tạo chỉ mục.
- Quy trình dự án cho thay đổi đáng kể gồm nhóm kiểm tra độc lập chơi thật và xem ảnh, một người tổng hợp kế hoạch sau khi có đủ báo cáo, phân công sửa rõ phạm vi, rồi nhóm độc lập thử lại. Nếu môi trường Gemini thiếu công cụ hoặc thiết bị, ghi đúng giới hạn và giữ mục chưa đạt mở.
- Tại thời điểm bàn giao đã có thay đổi riêng ở `.dockerignore`, `DEPLOY_RENDER.md`, `Dockerfile`, `docker-compose.yml`, `render.yaml`. Các mục chưa được theo dõi gồm `.github/`, `RELEASE_READINESS.md`, `VPS_DEPLOY_STATUS.md`, `scripts/create-field-avatar.py` và `test/release-load.cjs`. Không reset, xóa, ghi đè hoặc commit lẫn. Bản clone có thể không có các tệp này, nhất là công cụ tải mạng. Xác minh nguồn và quyền dùng trước khi phụ thuộc vào chúng.
- Sau khi kiểm tra mỗi mốc, xem `git status` và `git diff`, stage đúng file đã làm, kiểm `git diff --cached --check`, commit theo Conventional Commits rồi `git push origin HEAD` trên đúng nhánh. Không force push. Không stage bí mật, cache, model lớn, log, DB hay dữ liệu thử.
- **Dọn ổ C sau mỗi lần bàn giao.** Đo dung lượng trước và sau. Chỉ xóa ảnh dư, hồ sơ test đã đóng, file tạm và cache tái tạo do chính lượt đó tạo, sau khi xác thực đường dẫn. Giữ bằng chứng cuối, source, dependency, dữ liệu cá nhân, model và database. Bỏ qua junction, link, phiên đang dùng và file không chắc nguồn gốc. Không quét sạch Rust/Cargo hoặc cache toàn máy.
- Báo cáo từng mốc bằng vấn đề tái hiện, nguyên nhân, file sửa, ảnh hoặc video trước/sau, lệnh đã chạy và kết quả thực, số đo, commit, nhánh, trạng thái deploy, dung lượng C và việc còn lại. Mỗi yêu cầu phải có bằng chứng riêng. Không phát hành khi còn treo hình, mất dữ liệu, thao tác chính không dùng được, quyền Guest sai hoặc chưa đạt kiểm thử máy thật và staging.
