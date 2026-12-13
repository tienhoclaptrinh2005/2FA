# TOTP Studio — Next.js / Vercel

Website hiển thị mã TOTP tự đổi theo thời gian, hỗ trợ nhiều Secret Key (100+ tài khoản), hoàn toàn tính toán trong trình duyệt qua Web Crypto API.

## Chạy thử

Cần Node.js >= 20.9.

```bash
npm install
npm run dev
```

Mở http://localhost:3000.

## Cách nhập

Mỗi dòng là một tài khoản. Hỗ trợ:

```text
JBSWY3DPEHPK3PXP
Email công việc | JBSWY3DPEHPK3PXP
otpauth://totp/Test%3Aalice?secret=JBSWY3DPEHPK3PXP&issuer=Test
```

Khi ô nhập đang trống, chỉ cần dán một danh sách hợp lệ là hệ thống tự thêm ngay (không cần nhấn nút). Dòng trống được bỏ qua. Dòng lỗi sẽ được thông báo và giữ lại trong ô nhập để sửa. Mã là TOTP (mặc định SHA-1, 6 số, 30 giây); URL `otpauth://` có thể chỉ định SHA-256/SHA-512 và chu kỳ khác.

## Đưa lên Vercel

1. Đưa nguyên thư mục dự án lên một repository GitHub **riêng tư** (không commit Secret Key).
2. Trên https://vercel.com/new, chọn **Import Git Repository**.
3. Chọn repository, Vercel tự nhận Next.js; Build Command `npm run build`.
4. Bấm **Deploy**. Không cần Environment Variables, database hay API.

`output: 'export'` trong `next.config.ts` giúp xuất trang tĩnh. Website không có backend nhận Secret Key.

## Bảo mật và giới hạn

- Secret Key chỉ tồn tại trong bộ nhớ tab trình duyệt. **Không dùng localStorage, cookie, server database, fetch hoặc analytics**.
- Reload hoặc đóng tab sẽ **mất danh sách**. Muốn dùng tiếp, dán lại; đó là chủ ý để giảm nguy cơ rò rỉ dữ liệu.
- Trang chạy trên HTTPS khi triển khai Vercel; Web Crypto chỉ được hỗ trợ trong secure context (`localhost` cũng được tính).
- **Không có nghĩa là bảo mật tuyệt đối:** mã JavaScript website, tiện ích mở rộng trình duyệt, người có quyền truy cập máy hoặc người kiểm soát bản deploy có thể truy cập Secret Key khi đang mở. Dùng phần mềm authenticator đáng tin cậy cho tài khoản nhạy cảm.
- Hãy đồng bộ đồng hồ hệ thống để tránh sai mã TOTP.
- Đây không phải mã 2FA nhận từ SMS, email, và không hỗ trợ HOTP.

## Kiểm thử thuật toán

Các vector trong `tests/test-totp.mjs` đối chiếu với RFC 6238. Chạy khi đã cài TypeScript:

```bash
npm run test
```

## Cấu trúc

```
app/
  globals.css
  layout.tsx
  page.tsx
lib/
  totp.ts
public/
  favicon.svg
next.config.ts
package.json
vercel.json
```
"# 2FA" 
