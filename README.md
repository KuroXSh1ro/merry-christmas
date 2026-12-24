# The Christmas Letter

Trải nghiệm Giáng sinh tương tác: một lá thư bay đến, được đọc, được gấp thành ngôi sao giấy và thắp sáng cả khu rừng.

```
npm install
npm run dev        # chạy thử
npm run build      # kiểm tra kiểu và đóng gói vào dist/
npm run preview    # xem bản đóng gói
```

- **Sửa lời thư và lời chúc:** `src/content.ts`. Thư tự dàn trang lại theo độ dài.
- **Màu sắc:** `src/core/shared.ts` (cảnh 3D) và đầu file `src/styles/main.css` (giao diện).
- **Nhịp kể chuyện:** `src/story/Director.ts`, mỗi cảnh một timeline.
- **Ý tưởng, storyboard, kế hoạch kỹ thuật:** `docs/CREATIVE_DIRECTION.md`.

Kiểm thử (cần Google Chrome và `npm run dev -- --port 5188` đang chạy):

```
npm run test:e2e             # hoặc: node tests/e2e.mjs desktop|tablet|mobile|logic
node tests/perf.mjs 1920x1080    # nhịp khung hình, khoảng 50 giây
node tests/prod.mjs 390x844@m    # đi hết câu chuyện trên bản build (chạy npm run build trước)
node tests/browsers.mjs edge firefox webkit iphone    # cần: npx playwright-core install firefox webkit
node tests/shoot.mjs tests/shots 390x844@m f0,f5
```

Giấy phép: three.js (MIT), GSAP (Standard "no charge" license), Old Standard TT và Charm (OFL 1.1).
Mọi hình khối, hoạ tiết và âm thanh được sinh bằng code. Giai điệu "Stille Nacht" (Gruber, 1818) thuộc phạm vi công cộng.
