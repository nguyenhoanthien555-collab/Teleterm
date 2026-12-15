# Audit thế giới TeleTerm 3D

Ngày 06/12/2026. Bản kiểm tra là TeleTerm 1.0 RC1 đang chạy ở chế độ game trên VPS. Em vào bằng Guest trong Orca, khảo sát 10 vùng và ba góc bổ sung ở Onsen và ban đêm, đọc scene graph trực tiếp và đối chiếu với mã trong workspace. Các góc lấy mẫu dùng dịch chuyển cục bộ và cố định giờ trên trình duyệt QA. Bài đo hiệu năng riêng dùng Chrome, vào game qua cùng link và di chuyển bằng phím W.

## Kiểm kê runtime

| Hạng mục | Kết quả |
| --- | --- |
| Địa hình | Một mesh 450 × 450 m, lưới 180 × 180 ô, 32.761 đỉnh, 64.800 tam giác. Độ cao va chạm nội suy đúng theo tam giác của lưới. |
| Phạm vi multiplayer | Máy chủ giới hạn tọa độ người chơi X từ −65 đến 65 m, Z từ −85 đến 101 m. Tầm nhìn có cả địa hình cảnh nền ngoài khu này. |
| Quét mặt đất | 24.497 điểm cách nhau 1 m trong phạm vi máy chủ, không có giá trị độ cao hoặc độ dốc bất hợp lệ. Cao độ mesh đo được từ −1,58 đến 12,64 m. Độ dốc lớn nhất trong lưới mẫu là 41,8° tại mép đông bờ sông `(64, 34)`. Kết quả này đo nền, chưa bao gồm mặt sàn hay kiểm tra tuyến đi bộ. |
| Vùng và đường | 10 vùng ambience, một trục đường chính từ làng đến cầu tàu và năm nhánh đường. Sáu cổng Torii có đích nằm trên nền đi được. |
| Điểm tương tác | 35 anchor đăng ký, trong đó 25 anchor ghế hoặc chỗ ngồi. NPC, cổng Torii và vùng ngâm Onsen có cơ chế tiếp cận riêng, nên 35 là số anchor registry. |
| Va chạm cứng | 25 hộp va chạm và 22 vùng đá tròn trong registry hiện tại. Cầu, cầu tàu, bậc và sàn có công thức cao độ bổ sung. |
| Scene graph | Mẫu có 171 nút gốc, 1.153 nút Mesh, 133 SkinnedMesh, 84 lô instancing với 5.701 instance cộng dồn, 1.083 geometry và 536 material khác nhau. Mẫu có người chơi từ xa, nên các số liên quan avatar thay đổi theo phòng. |
| Hiệu ứng và đèn | 20 nhóm Points, 3 DirectionalLight, 1 HemisphereLight và 17 PointLight được tạo trong mẫu. Số đèn xuất hiện hoặc đổ bóng thay đổi theo giờ và vị trí. |
| Entity có lịch | Lumina, Sakura, Ren, Kaede, Kaito. Người chơi và avatar từ xa, pet Shiba và đạo cụ trên tay được tạo theo phiên. |
| Mô phỏng tự nhiên | Cấu hình 48 chim theo đàn, 12 chim đậu, 36 côn trùng, 16 koi, 14 cụm lá súng, 48 hạt hơi Onsen. Cỏ, hoa, lúa, tre, phong, thông, đá và ván lặp dùng instancing ở nhiều nhóm. |
| Tệp model | Sakura Alice nguồn 9.778.824 byte, SHA-256 bắt đầu bằng `76a750b2e6e3`. Workspace có thêm một GLB custom 7.771.364 byte, tách khỏi avatar mặc định. |

Danh mục JSON ghi tọa độ sáu cổng, 35 anchor, cao độ nền và sàn ở các điểm, năm NPC, cùng thống kê theo từng nhóm gốc. Đây là ảnh chụp scene tại một thời điểm. [Dữ liệu kiểm kê runtime](scratch/playtest/world-audit-inventory.json)

## Kiểm kê theo vùng

| Vùng | Địa hình, công trình và entity | Nhận xét tại góc đã khảo sát |
| --- | --- | --- |
| Developer Hub | Sàn gỗ, bậc, lan can, mái pergola, bàn laptop, bốn ghế làm việc, bốn ghế quầy, lounge, đèn, cây chậu, kiosk, bảng và NPC. Bốn preset nội thất dùng 160 mesh tồn tại trong scene, gồm các preset ẩn. | Cảng Torii, người chơi, NPC, nametag và cầu thang dồn trên cùng trục nhìn ở lối vào. Khu làm việc có cấu trúc rõ, cần nhìn thấy cửa vào chính và điểm Quest ngay từ spawn. [Ảnh](scratch/playtest/world-audit/developer_hub.png) |
| Village Plaza | Đường, nền đá, bảng làng, máy bán trà, xe đạp, đèn đá, biển chỉ đường, cột điện và dây. | Các điểm dừng có mặt nhưng quảng trường chưa thành một khoảng không dễ nhận ra. Bảng làng, máy bán trà và xe đạp cần một cụm nhìn thấy từ đường chính. [Ảnh](scratch/playtest/world-audit/village_plaza.png) |
| Rice Country | Ruộng ngập, lúa instanced, bờ đất, mương bê tông, cống và cầu gỗ hẹp. | Hàng lúa và nước lặp đều. Bờ đi bộ và mặt ruộng ngập thiếu tương phản ở khoảng cách chơi. Kiểm lại ranh giới đi bộ, lội và cấm vào sâu. [Ảnh](scratch/playtest/world-audit/rice_country.png) |
| River Valley | Lòng sông, bãi sỏi, đá bước, cầu gỗ vòm, ghế ngắm, bãi câu và khu lửa trại lân cận. | Cầu làm mốc tốt nhìn từ đường chính. Bờ sông và cỏ còn phẳng, mép nước cắt rõ. Biển nhỏ khó đọc theo hướng tiếp cận. [Ảnh](scratch/playtest/world-audit/river_valley.png) |
| Cherry Grove | Sườn đồi, cây sakura, băng ghế, cánh hoa, đường từ Hub. | Một số tán quá lớn và thấp so với camera. Dáng tán và texture lặp gần Hub khiến cảnh mất chiều sâu. [Ảnh](scratch/playtest/world-audit/cherry_grove.png) |
| Alpine Overlook | Đồi, đường leo, nền ngắm cảnh, cụm đá, ghế và kính viễn vọng. | Cụm tán và đá che góc nhìn ở một hướng tiếp cận. Anchor kính có Y 4,58 m, trong khi sàn đi ở cùng X/Z là 6,71 m. [Ảnh](scratch/playtest/world-audit/hill_overlook.png) |
| Deep Forest | Tán cedar và thông, boulder, crag, sườn đá và đường vùng núi. | Có góc mà đá hoặc tán che hết avatar. Camera hiện chỉ nâng theo mặt đất ở điểm đặt camera, thiếu xử lý vật thể nằm giữa camera và nhân vật. [Ảnh](scratch/playtest/world-audit/deep_forest.png) |
| Azure Coast | Cồn cát, cát khô và ướt, biển, bọt sóng, chân cầu, cầu tàu có bến chữ T, dù, ghế và gỗ trôi. | Bố cục cổng và cầu tàu dễ nhận ra. Dải biển, bờ cát và chân trời ban đêm có đường chuyển màu rõ. Cần giữ độ đọc được của mặt sàn ở khu câu đêm. [Ảnh ngày](scratch/playtest/world-audit/coastal_beach.png) · [Ảnh đêm](scratch/playtest/world-audit/coastal_night.png) |
| Bamboo Forest | Tre, măng, trà đình, tatami, đèn đá, đài nước, ao Onsen, đá cuội, cầu đỏ, khay nổi và hơi nước. | Tre xuyên mái trà đình và lấn lối. Hơi sáng mạnh ở góc nhìn từ đình sang Onsen. Giữ hai chức năng ngồi uống trà và ngâm nước như hai điểm đến có lối tiếp cận riêng. [Trà đình](scratch/playtest/world-audit/bamboo_forest.png) · [Onsen](scratch/playtest/world-audit/onsen.png) |
| Maple Valley | Tán phong, khe suối, cầu gỗ, bãi picnic, hồ koi, thác, đèn và khu Pomodoro. | Cổng ghi “Zen Koi Pond & Maple Valley” đưa đến `(28, -22.2)`, tại đó game chọn vùng Cherry Grove. Tâm Maple vẫn nhận đúng vùng. Anchor Pomodoro có Y 0,90 m, sàn tại tâm là 2,33 m. [Góc tiếp cận từ cổng](scratch/playtest/world-audit/maple_valley.png) |

## Kiểm kê lớp dùng chung

| Lớp | Thành phần và điểm cần kiểm |
| --- | --- |
| Khối xây dựng | Bậc, ván, dầm, cột, mái, lan can, móng, đường ghép nền, ô đá, bờ đất, mương, sàn cầu và chân cọc. Các công trình được dựng procedural theo từng module. Một phần cao độ và footprint được lặp giữa khối vẽ và va chạm. |
| Nội thất và đạo cụ | Ghế, bàn làm việc, ghế quầy, băng ghế công viên, ghế picnic, khúc gỗ ngồi quanh lửa, chiếu, laptop, cốc, máy pha, đèn giấy, bảng, kiosk, máy bán trà, xe đạp, kính viễn vọng, khay Onsen, radio và boombox. Hợp nhất vật liệu và mesh của phần tĩnh theo cụm, giữ bộ phận động riêng. |
| Sinh thái | Tán sakura, cedar, tre, maple, thông, cỏ, hoa, lúa, cây bãi cát, đá, koi, chim, côn trùng và Shiba. Đã có instancing và LOD cục bộ ở vài subsystem. Bộ streaming chung có 0 entity đăng ký ở bản đang chạy. |
| Thủy hệ | Ruộng, mương, sông, suối Maple, hồ koi/thác, Onsen và biển có các lớp shader và quy tắc riêng. Vị trí mặt nước, độ sâu đi được, vùng câu và hiệu ứng chân cần đối chiếu cùng tọa độ. |
| Hiệu ứng và âm thanh | Trời, núi xa, sương, ngày đêm, mưa/tuyết, lá, đom đóm, pháo sáng cổng, hơi Onsen, khói/lửa, bọt sóng, ripple, đèn, bloom, bóng, vết chân, tiếng bề mặt và âm thanh vùng. Mỗi lớp cần giới hạn khoảng cách và mật độ theo preset. |
| Tương tác và hiển thị | Ghế, trà, câu, nấu, pet, bảng, kiosk, quest, Torii, Pomodoro, boombox, Onsen, camera/chụp ảnh và bảng ảnh. Render có thể thay LOD trong khi hành vi dùng ID và collider ổn định. |

## Việc ưu tiên theo bằng chứng

| Mức | Phát hiện | Bằng chứng |
| --- | --- | --- |
| P0 | Camera bị cảnh che hoàn toàn | Ảnh Deep Forest cho thấy HUD và prompt hiện nhưng avatar khuất. `updateCamera` chỉ clamp theo cao độ đất tại vị trí đặt máy quay. [Camera hiện tại](public/js/open-world-3d.js#L3564) |
| P0 | Sinh cây chồng lên công trình | Trà đình bị tre xuyên mái tại góc khảo sát. Cần vùng loại trừ theo footprint, lối tiếp cận và không gian camera. [Ảnh trà đình](scratch/playtest/world-audit/bamboo_forest.png) |
| P0 | Mesh, mặt đi, collider và anchor có dữ liệu rời | Kính đỉnh núi lệch 2,13 m giữa Y anchor và mặt đi tại cùng X/Z. Pomodoro lệch 1,43 m tại tâm. Số liệu xác nhận lệch dữ liệu. Tần suất người chơi hụt prompt cần đo quanh từng hướng tiếp cận. [Collider hiện tại](public/js/world/world-collision-system.js) |
| P1 | Cổng Maple/Zen trả về vùng Cherry Grove | Lấy mẫu trực tiếp điểm đến `(28, -22.2)`. Quy tắc chọn tâm gần trong vùng chồng lấn đủ để test ở tâm vùng qua, nhưng cần thêm test các cổng, đường và điểm tương tác. [Bộ phân vùng](public/js/world/world-region-system.js) |
| P1 | Surface ID của bãi quan sát trả về cỏ | Detector phát `gravel_path`. Registry thiếu ID và alias tương ứng nên trả về `grass_meadow`. [Detector](public/js/world/surface-detector.js#L103) · [Registry](public/js/world/surface-registry.js#L207) |
| P1 | Terrain và nhóm cây kích thước lớn được tạo lúc vào game | `buildAll()` dựng toàn map rồi freeze matrix tĩnh. Streaming registry trống. Freeze giảm tính lại transform, mỗi mesh vẫn cần xét khi dựng hình nếu nằm trong scene. [WorldComposition](public/js/world/world-composition.js#L115) · [Streaming](public/js/world/terrain-streaming.js) |
| P1 | Lô to làm culling kém trong từng hướng nhìn | Điểm Hub tốn nhiều draw call nhất trong lượt đo. Riêng nhóm Hub 99 mesh, xe đạp 77 mesh, trà đình 72 mesh. Instancing hiệu quả cho đối tượng lặp chung geometry/material. Cần đo lại sau khi gom lô theo ô không gian. [Hướng dẫn tối ưu nhiều vật thể của Three.js](https://threejs.org/manual/pages/optimize-lots-of-objects.html) |
| P2 | Vật liệu, độ sáng và đường chân trời thiếu nhất quán | Nền đi có texture lặp nổi rõ, các tán màu khối lớn, nước và chân trời chuyển lớp gắt ở cảnh đêm. Góc Hub đêm và biển đêm dùng làm ảnh so trước/sau. [Hub đêm](scratch/playtest/world-audit/hub_night.png) · [Biển đêm](scratch/playtest/world-audit/coastal_night.png) |

## Đo hiệu năng trên bản hiện tại

Chrome, RTX 4060 Laptop, 1440 × 900, PC Max, DPR 1, bóng 1024, giới hạn 60 FPS. Khoảng 2,3 giây di chuyển cho mỗi đoạn. Draw call và tam giác lấy từ Three.js, gồm các pass được cấu hình. Đây là một lượt ngắn với tải multiplayer nhẹ. HUD trong Orca bị chậm khi chạy capture nền, nên số FPS trên ảnh Orca chỉ thuộc phiên capture đó.

| Đoạn | FPS trung bình | Frame time p95 | Draw call trung bình | Tam giác đỉnh |
| --- | ---: | ---: | ---: | ---: |
| Hub | 58,4 | 21,1 ms | 489 | 895.243 |
| Đường tới Maple | 60,0 | 21,0 ms | 323 | 682.226 |
| Bờ biển | 59,9 | 20,9 ms | 167 | 363.245 |

Bản hiện tại còn một cảnh báo biên dịch shader trong lượt đo. Cần đo cold start, nhiệt độ sau 15 phút, mobile thật và Hub có nhiều avatar gần nhau trước khi chốt ngân sách cuối. Hai test nhận diện vùng hiện có đều qua. Audit này kiểm kê hệ thống và lấy mẫu thực tế ở các vùng. Hồi quy từng hướng tiếp cận của mọi điểm tương tác nằm trong kế hoạch nghiệm thu.

[Kế hoạch thiết kế lại](WORLD_REDESIGN_PLAN.md).
