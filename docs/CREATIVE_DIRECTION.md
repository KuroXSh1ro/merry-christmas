# The Christmas Letter: creative direction và technical plan

## 1. Concept

**Một tờ giấy duy nhất đi xuyên suốt câu chuyện.** Lá thư bay đến, được đọc, được gấp thành
một ngôi sao giấy (kiểu gấp sao từ dải giấy mà học sinh Việt Nam vẫn làm), rồi bay lên đậu trên
ngọn một cây thông tối đèn. Ngọn cây sáng, ánh sáng chảy từ trên xuống. Ngôi sao trên cây
chính là lá thư người xem vừa đọc.

Toàn bộ diễn ra trong một không gian 3D, một camera, không có cú cắt cảnh nào. Cây thông đã
đứng sẵn trong rừng từ giây đầu tiên, chỉ là chưa ai thắp đèn.

## 2. Học được gì từ research

| Nguồn | Áp dụng |
|---|---|
| Awwwards: Plume and the Forgotten Letter | Vật thể nhỏ (lá thư) dẫn cả câu chuyện |
| Awwwards: Noomo ValenTime | Chuyển cảnh là một nhịp truyện; camera là một đường liền; palette hẹp |
| Codrops: Cinematic 3D scroll | Hệ easing có tên; khoảng lặng giữa các nhịp; camera tween bằng object |
| three.js forum: instanced trees | Lá là hình khối thật, instanced; màu biến thiên theo từng cành; ít draw call |
| Behance, Dribbble | Tránh: đỏ/xanh tươi, đồ trang trí dày đặc, chữ vàng nổi khối |
| Các bài về AI slop | Không glass, không gradient tím, không card bo tròn, không emoji, không glow theo chuột |

Không sao chép mã hay hình của dự án nào. Mọi hình khối, texture, âm thanh được sinh bằng code.

## 3. Art direction

**Đêm màu xanh thông, không phải xanh navy.** Trời và sương mang sắc lá thông; đường chân trời
còn chút ánh hồng rượu. Trên nền đó chỉ có ba thứ ấm: giấy ngà, phong bì đỏ rượu, ánh đèn champagne.

| Vai trò | Màu |
|---|---|
| Nền đêm | `#06120f`, `#0d231d` |
| Lá thông | `#1f4a38` |
| Đỏ rượu (phong bì, ruy băng) | `#6a1624` |
| Giấy ngà | `#f1e7d3` |
| Champagne (đèn, mặt sau giấy) | `#e2b873` |
| Tuyết | `#dfe9e4` |

**Typography.** Old Standard TT (serif sách in, italic thật) cho lời dẫn và UI; Charm (nét bút sắt)
cho mọi thứ "được viết tay". Cả hai đủ dấu tiếng Việt, giấy phép OFL, tự host.

**Ánh sáng.** Một nguồn ấm có lý do trong truyện: đèn rọi lá thư, rồi ngôi sao, rồi đèn trên cây.
Trăng lạnh từ phía sau để tách khối.

**Motion.** Ba easing: `settle` (đáp xuống), `breathe` (vào ra chậm), `lift` (cất lên). Giấy luôn
chậm hơn mắt mong đợi một chút. Sau cao trào có khoảng lặng.

**UI.** Chữ trần, gạch chân mảnh, không hộp. Lời chúc trong quà là một tấm nhãn quà có lỗ xỏ dây.

## 4. Storyboard

1. **Thư đến.** Rừng đêm, tuyết. Một chấm sáng xa thành phong bì, lượn tới, dừng để người xem đọc
   "Gửi bạn", rồi xoay lưng lộ dấu sáp. *A little Christmas surprise for you.*
2. **Mở thư.** Nắp lật lên quanh bản lề, tờ giấy gấp tư trượt ra (mặt lưng ánh vàng), phong bì rơi khỏi
   khung, giấy mở từng nếp, chữ hiện theo nét viết.
3. **Gấp thành sao.** Tái bút: "Đọc xong, hãy gấp thư lại. Nó biết phải đi đâu." Giấy gấp ba lần thành
   dải, dải cuộn hai vòng, mép khép lại thành sao năm cánh. Sao cất cánh, camera bay theo.
4. **Khu rừng.** Sao đậu trên ngọn cây. Một nhịp lặng. Đèn sáng từ ngọn xuống gốc, tuyết quanh cây ấm lên.
5. **Những món quà.** Mỗi hộp quà thêm một điều *ở lại* trong cảnh:
   bình yên (tuyết dày), ấm áp (căn nhà sáng đèn), hy vọng (sao băng), niềm vui (tàu hoả), yêu thương
   (sao giấy trên cây). Mở đủ năm hộp, cả khu rừng lên đèn: đó là cái kết.
   Ngôi sao: tắt rồi thắp lại đèn. Chuông: ngân, rung tuyết, một lời nhắn nhỏ.

## 5. Technical plan

Vite + TypeScript + three.js + GSAP. **Không dùng React**: UI chỉ có vài nút và một canvas, state là
một máy trạng thái tuyến tính, nên React chỉ thêm dung lượng và một lớp vòng đời nữa.

```
src/
  main.ts        khởi động, kiểm tra WebGL, lazy-load phần 3D
  content.ts     toàn bộ lời văn
  core/          Stage (renderer, hậu kỳ, vòng lặp, chất lượng), Rig (camera), audio, tiện ích
  world/         Sky, Forest, Snow, Envelope, Letter, Tree, Gifts, Bell, Train, Cabin, Meteors
  story/         Director: máy trạng thái và timeline
  ui/            lời dẫn, hotspot, nhãn quà, bản đọc không WebGL
```

- **State:** `arrival → sealed → opening → reading → folding → flight → wonderland`. Mọi tương tác kiểm
  tra phase trước khi chạy. Mỗi phase có đúng một timeline.
- **Tương tác:** nút HTML thật đặt đè lên vật thể 3D theo toạ độ chiếu: đủ 44px, dùng được bằng bàn phím
  và trình đọc màn hình, không cần hover.
- **Responsive:** kích thước giấy và số dòng tính theo pixel CSS của thiết bị, không thu nhỏ. Màn thấp thì
  cuộn được tờ giấy. Bố cục cảnh cây riêng cho dọc và ngang.
- **Hiệu năng:** instancing, ánh đèn trên lá được bake vào attribute, một shadow map chỉ cập nhật khi cần,
  giới hạn DPR, dừng khi tab ẩn. Khung hình chậm thì tự hạ độ phân giải (không dưới 70%), mượt lại thì tăng lên;
  lúc đọc thư luôn vẽ đủ nét.
- **Giảm chuyển động:** mặc định đủ chuyển động, giảm bằng nút trên trang; thay chuyến bay camera bằng chuyển sáng ngắn.
- **Fallback:** không có WebGL thì hiển thị bản thư và lời chúc bằng HTML.
