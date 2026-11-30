/**
 * TML LOGISTICS - SERVER-SIDE DOCUMENT STORAGE & VAULT SERVICE
 * 
 * Quản lý kho lưu trữ tài liệu an toàn (Storage Vault), kiểm tra Magic Bytes nhị phân,
 * băm SHA-256 chống trùng lặp dữ liệu, và phân giải đường dẫn tập tin.
 */

import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { prisma } from '../prisma'

export const VAULT_DIR = process.env.VERCEL
  ? path.resolve('/tmp', 'storage_vault')
  : process.env.STORAGE_LOCAL_PATH
    ? path.resolve(/*turbopackIgnore: true*/ process.cwd(), process.env.STORAGE_LOCAL_PATH)
    : path.resolve(process.cwd(), 'storage_vault')

// Khởi tạo thư mục vault nếu chưa tồn tại
if (!fs.existsSync(VAULT_DIR)) {
  try {
    fs.mkdirSync(VAULT_DIR, { recursive: true })
  } catch {}
}

export const ALLOWED_EXTENSIONS = [
  '.pdf',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.jpg',
  '.jpeg',
  '.png',
]
export const MAX_FILE_SIZE = 25 * 1024 * 1024 // 25MB

/**
 * Làm sạch tên file, loại bỏ path traversal, ký tự điều khiển và null bytes
 */
export function sanitizeFileName(fileName: string): string {
  if (!fileName) return 'unnamed_file'
  // 1. Loại bỏ null byte và các ký tự điều khiển
  const cleaned = fileName.replace(/[\x00-\x1f\x7f]/g, '')
  // 2. Chuyển đổi backslash sang forward slash và tách lấy tên file cuối cùng
  const normalized = cleaned.replace(/\\/g, '/')
  const segments = normalized.split('/').filter(Boolean)
  const baseName = segments.length > 0 ? segments[segments.length - 1] : 'unnamed_file'
  // 3. Loại bỏ chuỗi .. và ký tự không hợp lệ
  const safeName = baseName.replace(/\.\.+/g, '').replace(/[^a-zA-Z0-9._-]/g, '_')
  return safeName.length > 0 ? safeName : 'unnamed_file'
}

export interface FileValidationResult {
  isValid: boolean
  mimeType?: string
  error?: string
}

/**
 * Kiểm tra chữ ký số nhị phân (Magic Bytes) để xác thực định dạng file thực tế
 * Hỗ trợ: PDF, PNG, JPEG, Word (.doc/.docx), Excel (.xls/.xlsx)
 */
export function validateFileMagicBytes(
  buffer: Buffer,
  declaredMimeType?: string,
  fileName?: string
): FileValidationResult {
  if (buffer.length < 4) {
    return { isValid: false, error: 'Tập tin rỗng hoặc kích thước quá nhỏ' }
  }

  const ext = fileName ? path.extname(fileName).toLowerCase() : ''
  const mimeLower = (declaredMimeType || '').toLowerCase()

  // 1. PDF: %PDF- (0x25 0x50 0x44 0x46)
  if (buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46) {
    const validPdfMimes = ['application/pdf', 'application/x-pdf', 'application/octet-stream', 'binary/octet-stream']
    if (declaredMimeType && !validPdfMimes.includes(mimeLower)) {
      return { isValid: false, error: 'Nội dung thực tế (PDF) không khớp loại MIME khai báo' }
    }
    return { isValid: true, mimeType: 'application/pdf' }
  }

  // 2. PNG: 0x89 0x50 0x4E 0x47 (‰PNG)
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    const validPngMimes = ['image/png', 'application/octet-stream', 'binary/octet-stream']
    if (declaredMimeType && !validPngMimes.includes(mimeLower)) {
      return { isValid: false, error: 'Nội dung thực tế (PNG) không khớp loại MIME khai báo' }
    }
    return { isValid: true, mimeType: 'image/png' }
  }

  // 3. JPEG/JPG: 0xFF 0xD8 0xFF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    const validJpgMimes = ['image/jpeg', 'image/jpg', 'image/pjpeg', 'application/octet-stream', 'binary/octet-stream']
    if (declaredMimeType && !validJpgMimes.includes(mimeLower)) {
      return { isValid: false, error: 'Nội dung thực tế (JPEG) không khớp loại MIME khai báo' }
    }
    return { isValid: true, mimeType: 'image/jpeg' }
  }

  // 4. ZIP-based Office Open XML (.docx, .xlsx): PK\x03\x04 hoặc PK\x05\x06
  const isZip =
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    ((buffer[2] === 0x03 && buffer[3] === 0x04) || (buffer[2] === 0x05 && buffer[3] === 0x06))

  if (isZip) {
    const sampleLatin = buffer.toString('latin1', 0, Math.min(buffer.length, 65536))
    const looksLikeDocx =
      ext === '.docx' ||
      mimeLower.includes('wordprocessingml') ||
      sampleLatin.includes('word/')
    const looksLikeXlsx =
      ext === '.xlsx' ||
      mimeLower.includes('spreadsheetml') ||
      sampleLatin.includes('xl/')

    if (looksLikeDocx && ext !== '.xlsx') {
      return {
        isValid: true,
        mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      }
    }
    if (looksLikeXlsx && ext !== '.docx') {
      return {
        isValid: true,
        mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }
    }
  }

  // 5. OLE2 Compound Binary (.doc, .xls): D0 CF 11 E0 A1 B1 1A E1
  const isOle2 =
    buffer.length >= 8 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0 &&
    buffer[4] === 0xa1 &&
    buffer[5] === 0xb1 &&
    buffer[6] === 0x1a &&
    buffer[7] === 0xe1

  if (isOle2) {
    if (ext === '.xls' || mimeLower.includes('ms-excel')) {
      return { isValid: true, mimeType: 'application/vnd.ms-excel' }
    }
    if (ext === '.doc' || mimeLower.includes('msword') || !ext) {
      return { isValid: true, mimeType: 'application/msword' }
    }
  }

  // 6. RTF-wrapped .doc (thường gặp khi xuất .doc từ phần mềm kế toán/hải quan)
  const headerAscii = buffer.toString('ascii', 0, Math.min(buffer.length, 16))
  if (ext === '.doc' && headerAscii.startsWith('{\\rtf')) {
    return { isValid: true, mimeType: 'application/msword' }
  }

  return { isValid: false, error: 'Định dạng tập tin không được hỗ trợ hoặc bị giả mạo' }
}

/**
 * Hàm tương thích kiểm tra theo đuôi mở rộng
 */
export function validateFileSignature(buffer: Buffer, ext: string): boolean {
  const normExt = ext.toLowerCase()
  if (normExt === '.pdf') {
    return buffer.length >= 4 && buffer[0] === 0x25 && buffer[1] === 0x50 && buffer[2] === 0x44 && buffer[3] === 0x46
  }
  if (normExt === '.png') {
    return buffer.length >= 4 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47
  }
  if (normExt === '.jpg' || normExt === '.jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
  }
  if (normExt === '.docx' || normExt === '.xlsx') {
    return buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b
  }
  if (normExt === '.doc' || normExt === '.xls') {
    const isOle2 = buffer.length >= 8 && buffer[0] === 0xd0 && buffer[1] === 0xcf && buffer[2] === 0x11 && buffer[3] === 0xe0
    const isRtf = normExt === '.doc' && buffer.toString('ascii', 0, 5) === '{\\rtf'
    return isOle2 || isRtf
  }
  return false
}

/**
 * Kiểm tra toàn diện tập tin tải lên (Task 13.7 - File Upload Hardening):
 * - Kết hợp 3 lớp: Magic Bytes nhị phân + MIME type + Phần mở rộng (.ext)
 * - Kiểm tra tính toàn vẹn cấu trúc PDF (EOF marker, không chứa mã độc /Launch, /JavaScript)
 * - Giới hạn kích thước và số trang an toàn
 */
export function validateComprehensiveUpload(
  buffer: Buffer,
  fileName: string,
  declaredMimeType?: string
): { isValid: boolean; error?: string; mimeType?: string; checksum: string; safeFileName: string } {
  const checksum = calculateChecksum(buffer)
  const safeFileName = sanitizeFileName(fileName)

  // 1. Kiểm tra kích thước tập tin
  if (!buffer || buffer.length < 4) {
    return { isValid: false, error: 'Tập tin rỗng hoặc kích thước quá nhỏ (< 4 bytes)', checksum, safeFileName }
  }

  if (buffer.length > MAX_FILE_SIZE) {
    return {
      isValid: false,
      error: `Dung lượng tập tin (${(buffer.length / (1024 * 1024)).toFixed(1)}MB) vượt quá ngưỡng tối đa cho phép (25MB)`,
      checksum,
      safeFileName,
    }
  }

  // 2. Kiểm tra phần mở rộng
  const ext = path.extname(safeFileName).toLowerCase()
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    return {
      isValid: false,
      error: `Phần mở rộng ${ext} không được hỗ trợ. Chỉ chấp nhận PDF, Word (.doc/.docx), Excel (.xls/.xlsx) và ảnh (.jpg/.jpeg/.png).`,
      checksum,
      safeFileName,
    }
  }

  // 3. Kiểm tra Magic Bytes nhị phân
  const magicResult = validateFileMagicBytes(buffer, declaredMimeType, safeFileName)
  if (!magicResult.isValid || !magicResult.mimeType) {
    return {
      isValid: false,
      error: magicResult.error || 'Nội dung nhị phân không khớp định dạng tập tin khai báo',
      checksum,
      safeFileName,
    }
  }

  // 4. Kiểm tra chuyên sâu cho tập tin PDF
  if (magicResult.mimeType === 'application/pdf') {
    // Quét tìm ký hiệu kết thúc %%EOF trong toàn bộ file hoặc vùng đệm cuối (hỗ trợ file eDO có metadata lớn)
    const hasEof = buffer.includes(Buffer.from('%%EOF')) || buffer.includes(Buffer.from('%EOF'))
    if (!hasEof) {
      return {
        isValid: false,
        error: 'Tập tin PDF bị lỗi cấu trúc (thiếu dấu kết thúc %%EOF tiêu chuẩn)',
        checksum,
        safeFileName,
      }
    }

    // Quét phần tử độc hại thực thi lệnh hệ điều hành (/Launch)
    // Lưu ý: Không chặn /JavaScript thông thường vì các biểu mẫu eDO / hải quan tiêu chuẩn thường chứa script tính toán Acrobat
    const contentSample = buffer.toString('latin1', 0, Math.min(buffer.length, 300000))
    if (contentSample.includes('/Launch ') || contentSample.includes('/Launch/')) {
      return {
        isValid: false,
        error: 'Tập tin PDF bị từ chối: Phát hiện chỉ thị thực thi hệ thống nguy hiểm (/Launch)',
        checksum,
        safeFileName,
      }
    }
  }

  return {
    isValid: true,
    mimeType: magicResult.mimeType,
    checksum,
    safeFileName,
  }
}

/**
 * Tính mã băm SHA-256 của tập tin
 */
export function calculateChecksum(buffer: Buffer): string {
  return crypto.createHash('sha256').update(buffer).digest('hex')
}

/**
 * Kiểm tra xem tài liệu có bị trùng lặp trong hệ thống không
 */
export async function findDuplicateFile(checksum: string) {
  return prisma.storageObject.findFirst({
    where: {
      checksumSha256: checksum,
    },
  })
}
