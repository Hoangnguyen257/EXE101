# Danh sách Lỗi cần Fix ngay & Cải tiến (`BUGFIX_AND_IMPROVEMENTS.md`)

> Tài liệu theo dõi các lỗi hiện hữu được phát hiện từ giai đoạn khảo sát codebase và yêu cầu sửa lỗi khẩn cấp.  
> Quy ước: `[ ]` Chưa xử lý · `[x]` Đã hoàn thành & kiểm thử.

---

## 1. Lỗi hiển thị bảng (Table UI)
- [ ] **Mở rộng kích thước khung hiển thị và bảng dữ liệu**:
  - Khung nội dung chính trong `app/(app)/layout.tsx` đang bị giới hạn `max-w-7xl` khiến các bảng nhiều cột bị bó hẹp. Cần mở rộng vùng hiển thị bảng rộng rãi (`max-w-[1600px]` / full-width linh hoạt).
  - Rà soát và sửa các bảng (`ShipmentsTable`, `DocumentsListClient`, `AuditContent`, `ArchiveContent`, `SettingsContent`, bảng hàng hóa ở Step 2): bỏ cắt chữ quá hẹp (`max-w-40 truncate`, ẩn cột quan trọng ở breakpoint nhỏ khi còn chỗ), tăng chiều cao hàng, hỗ trợ hiển thị đầy đủ thông tin (Job/Bill, Khách hàng, Tuyến, Phương thức, ETD/ETA, Trạng thái, Tiến độ chứng từ, Thao tác) và cuộn ngang mượt mà khi màn hình nhỏ.

## 2. Lỗi OCR & Trích xuất văn bản đa định dạng
- [ ] **Sửa và nâng cấp module OCR (`lib/ocr/ocr-extractor.ts`, `lib/ocr/ocr-worker.ts`)**:
  - Hỗ trợ trích xuất văn bản từ **Word (`.doc`, `.docx`)** và **Excel (`.xls`, `.xlsx`)** ngoài **PDF** và **Ảnh**.
  - Sửa và gia cố pipeline đọc **PDF** (bao gồm cả **PDF text layer** với `pdf-parse` và **PDF scan ảnh** fallback qua Tesseract.js + nhận diện font tiếng Việt/mojibake).
  - Đảm bảo text trích xuất được lưu vào `DocumentOcrResult.rawText` và `structuredData` để phục vụ tìm kiếm đa tiêu chí (`lib/db-search.ts`).

## 3. Lỗi Bước 3 (Đính kèm chứng từ không upload được)
- [ ] **Debug và sửa triệt để lỗi upload ở Bước 3 Wizard & Upload Pipeline**:
  - **Root cause #1 (Mismatch field name)**: `components/shipments/wizard-step3-documents.tsx` đang gửi `FormData` với key `'file'` và `'type'`, trong khi `app/api/documents/upload/route.ts` lại đọc `formData.getAll('files')` và `formData.get('docType')` → dẫn đến lỗi `400 Không tìm thấy file tải lên` hoặc sai loại chứng từ thành `OTHER`.
  - **Root cause #2 (Thiếu hỗ trợ Word/Excel)**: `ALLOWED_EXTENSIONS`, `validateFileMagicBytes`, `validateComprehensiveUpload` trong `lib/storage/document-storage.ts`, `wizard-step3-documents.tsx`, `upload-dialog.tsx`, và `presign/route.ts` đang chặn `.doc`, `.docx`, `.xls`, `.xlsx`.
  - **Root cause #3 (MIME & Storage)**: Bổ sung MIME type đầy đủ cho `.doc`, `.docx`, `.xls`, `.xlsx` trong `LocalStorageProvider.get()` và `upload/route.ts` / `upload/confirm/route.ts`, đồng thời hỗ trợ tùy chọn **Convert Word → PDF** ngay tại Bước 3 và hộp thoại Upload.

## 4. Tối ưu phương thức vận chuyển
- [ ] **Chỉ giữ lại 3 phương thức chuẩn: `Air`, `Sea`, `Multimodal Transport`**:
  - Loại bỏ tùy chọn `road` (`Đường bộ`) khỏi Step 1 Wizard (`wizard-step1-basic.tsx`), schema kiểm tra (`lib/validations/shipment-wizard.ts`), type (`lib/types.ts`), bảng danh sách (`shipments-table.tsx`), chi tiết lô hàng (`shipment-detail-view.tsx`) và API (`/api/shipments/wizard/route.ts`).
  - Thay thế bằng **`multimodal`** (**Multimodal Transport** — Vận tải đa phương thức) kèm icon và checklist chứng từ phù hợp (vẫn tương thích an toàn khi hiển thị dữ liệu cũ nếu có bản ghi `road` trong DB).
  - Chuẩn hóa sinh mã hồ sơ Bước 1 sang định dạng **`TML_NĂM-THÁNG_ID(4 số)`** (VD: `TML_2026-12_0001`) và phân luồng phòng ban theo Hàng xuất / Hàng nhập.

## 5. Tối ưu hiệu năng & RAM (Xóa bỏ Intro & Outro)
- [ ] **Xóa bỏ hoàn toàn hiệu ứng/màn hình `Intro` và `Outro` gây khựng, lag và tốn RAM**:
  - Gỡ bỏ `IntroExperience`, `Folder3D`, `LoginSuccessExperience`, `LogoutExperience`, `TMLLogoScene`, `ScanningBeam` khỏi luồng đăng nhập (`app/(auth)/login/page.tsx`) và đăng xuất (`components/transitions/TransitionContext.tsx`, `app/(app)/layout.tsx`).
  - Thay thế bằng trang Đăng nhập Light Premium sạch, phản hồi tức thì (0ms delay, vẫn giữ đầy đủ form đăng nhập, 3 tài khoản demo và bảo mật session) và cơ chế Đăng xuất chuyển trang ngay lập tức sau khi thu hồi session trên server.

## 6. Đồng bộ thanh công cụ (Toolbar/Header)
- [ ] **Cập nhật thanh công cụ trang đầu (Dashboard) giống hệt trang Lô hàng**:
  - Bổ sung nút **"Tạo lô hàng mới"** (`/shipments/new`) vào thanh hành động trên trang chủ (`app/(app)/dashboard/page.tsx` / `components/dashboard/dashboard-actions.tsx`), đồng bộ bố cục và thao tác giữa Dashboard và trang Lô hàng (`/shipments`).

