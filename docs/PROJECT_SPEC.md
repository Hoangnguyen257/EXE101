# Đặc tả Hệ thống TML DocManager (`PROJECT_SPEC.md`)

> **Phiên bản:** 2.0 (Nâng cấp chuẩn EXE2)  
> **Cập nhật lần cuối:** 2026-12-01  
> **Đối tượng sử dụng:** Ban Giám đốc (ADMIN), Trưởng phòng ban (MANAGER: Xuất khẩu, Nhập khẩu, Chứng từ, Kinh doanh, Kế toán), Chuyên viên nghiệp vụ (STAFF).

---

## 1. Mục tiêu Cốt lõi

**TML DocManager** là hệ thống quản lý vòng đời chứng từ Logistics tập trung cho doanh nghiệp giao nhận vận tải (Freight Forwarding / 3PL), giải quyết triệt để tình trạng thất lạc chứng từ, tìm kiếm chậm và rủi ro tuân thủ pháp lý:

1. **Quản lý toàn bộ vòng đời chứng từ Logistics**:
   - Hỗ trợ đầy đủ bộ chứng từ Xuất Nhập Khẩu: **Booking**, **Vận đơn (B/L / AWB)**, **Packing List**, **Chứng nhận xuất xứ (C/O)**, **Commercial Invoice (C/I)**, **Hợp đồng ngoại thương (Contract)**, **Thư ủy quyền (LOA)**, **Giấy ủy quyền (POA)**, **Lệnh giao hàng (D/O / eDO)**, **Tờ khai Hải quan (TKHQ)**, **Thông báo hàng đến (Arrival Notice)** và chứng từ khác.
2. **Số hóa dữ liệu thông minh (OCR + Metadata)**:
   - Tự động trích xuất văn bản (Full-text) từ **PDF (cả PDF text layer lẫn PDF scan ảnh)**, **Word (`.doc`, `.docx`)**, **Excel (`.xls`, `.xlsx`)** và hình ảnh (`.jpg`, `.jpeg`, `.png`).
   - Tự động nhận diện và bóc tách các trường nghiệp vụ trọng yếu: `Job No`, `B/L No`, `Invoice No`, `Container No`, `Port of Loading (POL)`, `Port of Discharge (POD)`, `Vessel/Voyage`, `Document Date`, `Mã số thuế (MST)`, `Mã tờ khai`.
   - Phục vụ tìm kiếm đa tiêu chí tức thì theo Job, B/L, Khách hàng, MST, HS Code và nội dung bên trong chứng từ.
3. **Truy xuất & Lưu vết thao tác (Audit Log)**:
   - Ghi nhận toàn bộ lịch sử thao tác (`view`, `download`, `upload`, `edit`, `delete`, `share`, `convert`, `restore`, `login`, `permission_change`) kèm thông tin người thực hiện, thời gian chuẩn `Asia/Ho_Chi_Minh`, IP, thiết bị và chi tiết thay đổi (`diffJson`).
   - Hỗ trợ phân quyền RBAC + ABAC đa phòng ban (`ADMIN`, `MANAGER`, `STAFF`) theo mô hình *Responsible Staff Department Model*.
4. **Tuân thủ thời hạn lưu trữ 2–5 năm theo Luật Hải quan 2014**:
   - Tự động tính toán và theo dõi hạn lưu trữ (`retentionUntil`, mặc định 5 năm cho chứng từ hải quan/vận tải theo Điều 18 & Điều 24 Luật Hải quan 2014, tối thiểu 2 năm cho chứng từ thương mại phụ trợ).
   - Gắn kết lưu trữ số (Database + Storage Vault Local/S3) với lưu trữ vật lý (`ArchiveBox` theo Kho / Kệ / Hộp / Mã QR) và cảnh báo hạn lưu trữ / thiếu chứng từ.

---

## 2. Kiến trúc Tech Stack Hiện tại & Nâng cấp

| Tầng (Layer) | Công nghệ sử dụng |
| :--- | :--- |
| **Frontend** | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4, shadcn/ui (`@base-ui/react`), Lucide Icons, TipTap Rich Editor |
| **Backend API** | Next.js Route Handlers (`app/api/**`), JWT (`jose`), CSRF Protection, Rate Limiting |
| **Database** | Prisma ORM v6 (hỗ trợ kép SQLite cho Dev và PostgreSQL cho Production) |
| **File Storage** | `StorageProvider` (`LocalStorageProvider` tại `./storage_vault` & `S3StorageProvider` qua AWS SDK v3 / R2 / MinIO), SHA-256 Deduplication, Magic Bytes Validation |
| **OCR & Document Processing** | `pdf-parse` (PDF text & render), `tesseract.js` (OCR ảnh & PDF scan `vie+eng`), `mammoth` / XML parser (`.docx`/`.doc`), `xlsx` (`.xls`/`.xlsx`), `pdf-lib` (Convert Word → PDF) |

---

## 3. Quy trình Nghiệp vụ 3 bước (Tạo & Quản lý Lô hàng)

### Bước 1: Khởi tạo Lô hàng
- **Mã hồ sơ (Job No) tự động**: Sinh theo định dạng chuẩn **`TML_NĂM-THÁNG_ID(4 số)`** (Ví dụ: `TML_2026-12_0001`, tự động tăng ID 4 chữ số theo tháng hiện tại, vẫn cho phép điều chỉnh hợp lệ khi cần).
- **Phân luồng chiều hàng & phòng ban phụ trách**:
  - **Hàng xuất (Export)**: Phòng ban chủ trì + phối hợp gồm **Phòng Hàng xuất (`EXP`)** + **Phòng Chứng từ (`DOC`)** + **Phòng Kinh doanh (`SALES`)**.
  - **Hàng nhập (Import)**: Phòng ban chủ trì + phối hợp gồm **Phòng Hàng nhập (`IMP`)** + **Phòng Chứng từ (`DOC`)** + **Phòng Kinh doanh (`SALES`)**.
  - Cho phép chọn phòng ban chính phụ trách và tự động hiển thị/gắn kết nhóm phòng ban phối hợp theo chiều hàng.
- **Phương thức vận chuyển (Transport Mode)**: Chỉ giữ lại đúng **3 phương thức chuẩn**:
  1. `air` — **Air** (Đường hàng không)
  2. `sea` — **Sea** (Đường biển)
  3. `multimodal` — **Multimodal Transport** (Vận tải đa phương thức)
- **Tuyến hành trình**: Chọn/nhập **Điểm xuất phát (Origin)** và **Điểm đến (Destination)** (kiểm tra bắt buộc khác nhau).

### Bước 2: Thông tin Doanh nghiệp & Hàng hóa
- **Khách hàng / Doanh nghiệp**: Chọn doanh nghiệp có sẵn hoặc tạo mới inline, bắt buộc kiểm tra **Mã số thuế (MST) chuẩn Tổng cục Thuế** (10 chữ số hoặc 13 chữ số `XXXXXXXXXX-XXX` đúng thuật toán checksum).
- **Danh mục Hàng hóa & Mã HS Code**: Tối thiểu 1 dòng mô tả hàng hóa; mã HS Code tùy chọn (nếu nhập phải chuẩn hóa 4–10 chữ số).
- **Thông tin vận tải & hải quan bổ sung (nếu có)**: Số Vận đơn (`B/L No`), `ETD`, `ETA`, `Consignee`, `Mã tờ khai hải quan (Customs Declaration No)`, Hãng vận chuyển (`Carrier`), Tên tàu/Chuyến (`Vessel/Voyage`), Số Container/Seal, Incoterms, Ghi chú nghiệp vụ.

### Bước 3: Đính kèm Chứng từ & Chuyển đổi Định dạng
- **Tải lên linh hoạt**: Upload chứng từ có sẵn ngay khi tạo lô hoặc chọn **"Hoàn tất sau"** để lưu lô hàng và bổ sung chứng từ trước ngày tàu đi/đến (ETD/ETA).
- **Định dạng chính được hỗ trợ**:
  - **PDF** (`.pdf` — PDF text & PDF scan)
  - **Excel** (`.xls`, `.xlsx`)
  - **Word** (`.doc`, `.docx`)
  - Hỗ trợ thêm ảnh chụp/scan (`.jpg`, `.jpeg`, `.png`) phục vụ nghiệp vụ quét hiện trường.
- **Tính năng Convert Word → PDF**:
  - Cho phép chuyển đổi trực tiếp tệp Word (`.doc` / `.docx`) sang định dạng chuẩn lưu trữ lâu dài **PDF (`.pdf`)** ngay trong bước đính kèm chứng từ, hộp thoại tải lên và trang chi tiết chứng từ.
- **Tự động đối soát Checklist & OCR**:
  - Tự động gợi ý loại chứng từ, cập nhật trạng thái `ShipmentRequirement` (`MISSING` → `UPLOADED`), chạy trích xuất OCR/Text phục vụ tìm kiếm toàn văn và lưu vết `AuditLog`.

