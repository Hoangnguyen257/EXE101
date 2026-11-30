# Kế hoạch Nâng cấp Bắt buộc Giai đoạn EXE2 (`EXE2_ROADMAP.md`)

> Lộ trình nâng cấp kiến trúc dữ liệu, lưu trữ, giao diện và trải nghiệm End-to-End cho **TML DocManager** đạt chuẩn phần mềm Logistics doanh nghiệp.  
> Quy ước: `[ ]` Chưa thực hiện · `[x]` Đã hoàn thành & kiểm thử.

---

## Hạng mục 1: Cơ sở dữ liệu & Lưu trữ file bền vững (Ưu tiên cao nhất)
- [ ] **Mở rộng Schema & Metadata Logistics (`prisma/schema.prisma`)**:
  - Bổ sung các trường metadata nghiệp vụ chuẩn Logistics trên `Shipment` và `Document`:
    - `Shipment`: `direction` (`export` | `import`), `customsDeclNo` (Mã tờ khai hải quan), `consigneeName` (Người nhận hàng / Consignee), `shipperName` (Người gửi hàng), hỗ trợ phương thức `air`, `sea`, `multimodal`.
    - `Document`: `mimeType`, `checksumSha256`, `retentionYears` (mặc định 5 năm theo Luật Hải quan 2014, cấu hình 2–5 năm), `convertedFromDocId` / `conversionStatus` (theo dõi bản chuyển đổi Word → PDF).
  - Tạo migration đồng bộ cho cả SQLite (`prisma/migrations`) và PostgreSQL (`prisma/migrations_postgresql`), cập nhật `prisma/seed.ts`.
- [ ] **Mở rộng Storage Vault & Bảo mật tệp đa định dạng (`lib/storage/`)**:
  - Hỗ trợ lưu trữ bền vững và kiểm tra an toàn (Magic Bytes + MIME + Extension + SHA-256 Deduplication) cho **PDF (`.pdf`)**, **Word (`.doc`, `.docx`)**, **Excel (`.xls`, `.xlsx`)** và ảnh scan (`.jpg`, `.jpeg`, `.png`).
  - Hỗ trợ download nguyên bản với `Content-Type` và `Content-Disposition` chuẩn RFC 5987, lưu vết `AuditLog` mỗi lần xem (`view`), tải (`download`), xuất/chuyển đổi (`export`/`convert`), sửa (`edit`), xóa (`delete`).
- [ ] **Phân quyền truy cập & Lưu vết Audit Log đầy đủ**:
  - Ghi Audit Log đầy đủ khi xem chi tiết chứng từ (`GET` / trang chi tiết), tải xuống (`/download`), chuyển đổi Word → PDF (`/convert`), chia sẻ (`/share`), và tạo/cập nhật lô hàng.
  - Bổ sung thêm các loại chứng từ chuẩn Logistics (`CONTRACT`, `LOA`, `POA`) vào `DocType` & `DOC_TYPE_LABEL`.

---

## Hạng mục 2: Tính năng Convert Word → PDF & OCR Đa định dạng
- [ ] **Dịch vụ Convert Word (`.doc` / `.docx`) → PDF (`lib/documents/word-to-pdf.ts` & API `/api/documents/convert`, `/api/documents/[id]/convert`)**:
  - Đọc nội dung văn bản/bảng biểu từ `.docx` (qua `mammoth`) và `.doc`, render thành file **PDF chuẩn** (hỗ trợ tiếng Việt Unicode đầy đủ bằng nhúng font TrueType hoặc chuẩn hóa an toàn), trả về file PDF tải xuống hoặc lưu trực tiếp thành phiên bản/tài liệu PDF gắn vào lô hàng.
  - Tích hợp nút **"Convert Word → PDF"** ngay tại Bước 3 Wizard, Upload Dialog và trang Chi tiết chứng từ.
- [ ] **Nâng cấp OCR & Tìm kiếm đa tiêu chí (`lib/ocr/ocr-extractor.ts`, `lib/db-search.ts`)**:
  - Trích xuất text từ PDF text, PDF scan (Tesseract.js), Word (`.doc`/`.docx`), Excel (`.xls`/`.xlsx`) và Ảnh.
  - Mở rộng tìm kiếm đa tiêu chí (`dbSearch` & `/api/search` & giao diện tìm kiếm): tìm theo **Job No**, **B/L No**, **Mã tờ khai hải quan**, **Consignee**, **Tên khách hàng**, **Mã số thuế (MST)**, **HS Code**, **loại chứng từ**, **phương thức vận chuyển** và **nội dung OCR**.

---

## Hạng mục 3: Nâng cấp UI/UX Chuẩn phần mềm Logistics Chuyên nghiệp
- [ ] **Thiết kế lại & tinh chỉnh giao diện hiện đại, trực quan**:
  - Bố cục thoáng rộng cho toàn bộ bảng biểu (`ShipmentsTable`, `DocumentsListClient`, `AuditContent`, `ArchiveContent`), loại bỏ tình trạng cắt chữ hoặc che khuất dữ liệu.
  - Thanh công cụ đồng nhất trên Dashboard và trang Lô hàng với nút CTA nổi bật **"Tạo lô hàng mới"**.
  - Nâng cấp KPI Cards, bảng lô hàng, luồng trạng thái lô hàng (`ShipmentStatusBadge`), biểu diễn trực quan chiều hàng (Xuất / Nhập), phương thức (Air / Sea / Multimodal Transport), tiến độ chứng từ và hạn lưu trữ 2–5 năm theo Luật Hải quan 2014.
  - Bổ sung bộ lọc nâng cao trên trang Lô hàng & Chứng từ (theo phương thức `Air / Sea / Multimodal`, chiều hàng, MST, mã tờ khai, loại chứng từ).

---

## Hạng mục 4: Hoàn thiện luồng End-to-End (E2E)
- [ ] **Kiểm chứng xuyên suốt quy trình từ đầu đến cuối**:
  1. Đăng nhập nhanh không lag (đã gỡ Intro/Outro) → Trang chủ Dashboard (có nút **Tạo lô hàng mới**).
  2. **Bước 1**: Tự động sinh mã `TML_YYYY-MM_XXXX`, chọn chiều hàng (Xuất/Nhập → gợi ý/gắn phòng ban phối hợp), chọn phương thức (`Air` / `Sea` / `Multimodal Transport`), tuyến đường.
  3. **Bước 2**: Chọn/tạo khách hàng với MST chuẩn, khai báo hàng hóa & HS Code, nhập metadata vận tải & hải quan (B/L No, ETD/ETA, Consignee, Mã tờ khai).
  4. **Bước 3**: Upload PDF / Excel / Word, hoặc Convert Word → PDF, tự động chạy OCR & cập nhật checklist; hỗ trợ "Hoàn tất sau" hoặc "Hoàn tất lô hàng".
  5. **Theo dõi & Tìm kiếm & Hoàn tất**: Tìm kiếm đa tiêu chí (Job, Bill, MST, Consignee, Tờ khai, nội dung OCR), xem/tải/chia sẻ chứng từ, ghi Audit Log đầy đủ, theo dõi hạn lưu trữ 2–5 năm và đóng hồ sơ lô hàng.

