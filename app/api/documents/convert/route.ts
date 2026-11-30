import { NextResponse } from 'next/server'
import path from 'path'
import { prisma } from '@/lib/prisma'
import { getSessionUser, SESSION_COOKIE_NAME } from '@/lib/auth/auth-service'
import { PermissionService } from '@/lib/auth/permission-service'
import { validateCsrf } from '@/lib/security/csrf'
import { convertWordBufferToPdf } from '@/lib/documents/word-to-pdf'
import { calculateChecksum, MAX_FILE_SIZE, validateComprehensiveUpload } from '@/lib/storage/document-storage'
import { getStorageProvider, generateStorageKey } from '@/lib/storage/storage-provider'
import { extractLogisticsFields, generateStructuredDocumentHtml } from '@/lib/ocr/ocr-extractor'
import { DOC_TYPE_LABEL } from '@/lib/labels'
import type { DocType } from '@/lib/types'

export const dynamic = 'force-dynamic'

/**
 * POST /api/documents/convert
 * Chuyển đổi tệp Word (.doc / .docx) sang PDF.
 * - Nếu truyền `saveToShipment=true` và `shipmentId`: lưu thẳng PDF vào kho lưu trữ và gắn vào lô hàng.
 * - Ngược lại: trả về file nhị phân `application/pdf` để tải về trực tiếp.
 */
export async function POST(req: Request) {
  const csrf = validateCsrf(req)
  if (!csrf.valid) {
    return NextResponse.json({ error: csrf.error }, { status: 403 })
  }

  const authHeader = req.headers.get('authorization')
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined
  const cookieHeader = req.headers.get('cookie')
  const cookieToken = cookieHeader?.split(';').map((c) => c.trim()).find((c) => c.startsWith(`${SESSION_COOKIE_NAME}=`))?.split('=')[1]
  const sessionUser = await getSessionUser(bearerToken || cookieToken)
  if (!sessionUser) {
    return NextResponse.json({ error: 'Chưa đăng nhập.' }, { status: 401 })
  }

  try {
    const formData = await req.formData()
    const file = (formData.get('file') || formData.getAll('files')[0]) as File | null
    const saveToShipment = String(formData.get('saveToShipment') || '').toLowerCase() === 'true'
    const shipmentId = (formData.get('shipmentId') as string) || ''
    const docType = ((formData.get('docType') || formData.get('type')) as string) || 'OTHER'
    const customTypeName = (formData.get('customTypeName') as string) || ''
    const docDate = (formData.get('docDate') as string) || new Date().toISOString().slice(0, 10)

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: 'Vui lòng chọn tệp Word (.doc hoặc .docx) để chuyển đổi.' }, { status: 400 })
    }

    const ext = path.extname(file.name).toLowerCase()
    if (ext !== '.doc' && ext !== '.docx') {
      return NextResponse.json(
        { error: `Tính năng Convert Word → PDF chỉ hỗ trợ tệp .doc hoặc .docx (nhận được ${ext || 'không rõ'}).` },
        { status: 400 }
      )
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json({ error: 'Tệp Word vượt quá dung lượng tối đa 25MB.' }, { status: 400 })
    }

    const wordBuffer = Buffer.from(await file.arrayBuffer())
    const validation = validateComprehensiveUpload(wordBuffer, file.name, file.type)
    if (!validation.isValid) {
      return NextResponse.json({ error: validation.error || 'Tệp Word không hợp lệ.' }, { status: 400 })
    }

    const converted = await convertWordBufferToPdf(wordBuffer, file.name)

    if (!saveToShipment || !shipmentId) {
      const asciiFallback = converted.pdfFileName.replace(/[^a-zA-Z0-9._-]/g, '_')
      const utf8Encoded = encodeURIComponent(converted.pdfFileName)

      return new Response(new Uint8Array(converted.pdfBuffer), {
        status: 200,
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${asciiFallback}"; filename*=UTF-8''${utf8Encoded}`,
          'Content-Length': converted.pdfBuffer.length.toString(),
          'X-TML-Page-Count': String(converted.pageCount),
        },
      })
    }

    // Lưu PDF vào lô hàng
    const shipment = await prisma.shipment.findUnique({
      where: { id: shipmentId },
      include: { participants: true },
    })

    if (!shipment) {
      return NextResponse.json({ error: 'Lô hàng không tồn tại.' }, { status: 404 })
    }

    const effectiveDeptId = shipment.departmentId || sessionUser.departments?.[0]?.id || null
    const perm = await PermissionService.check(sessionUser, 'DOCUMENTS', 'UPLOAD', {
      departmentId: effectiveDeptId || undefined,
      ownerId: shipment.ownerId,
      assignedUserIds: shipment.participants.map((p) => p.userId),
    })

    if (!perm.allowed) {
      return NextResponse.json({ error: perm.reason || 'Bạn không có quyền tải chứng từ lên lô hàng này.' }, { status: 403 })
    }

    const storageKey = generateStorageKey({ extension: '.pdf' })
    const provider = getStorageProvider()
    await provider.put(storageKey, converted.pdfBuffer, 'application/pdf')

    const checksum = calculateChecksum(converted.pdfBuffer)
    const displayLabel = docType === 'OTHER' && customTypeName ? customTypeName : (DOC_TYPE_LABEL[docType as DocType] ?? docType)
    const title = `${displayLabel} ${shipment.jobNo} (PDF)`
    const extracted = extractLogisticsFields(converted.extractedText)
    const structuredHtml = generateStructuredDocumentHtml(title, converted.extractedText, extracted)
    const retentionDate = new Date(docDate)
    const validDate = isNaN(retentionDate.getTime()) ? new Date() : retentionDate
    validDate.setFullYear(validDate.getFullYear() + 5)
    const retentionUntil = validDate.toISOString().slice(0, 10)

    const docId = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
    const createdDoc = await prisma.$transaction(async (tx) => {
      const doc = await tx.document.create({
        data: {
          id: docId,
          orgId: sessionUser.orgId,
          shipmentId: shipment.id,
          customerId: shipment.customerId || null,
          departmentId: effectiveDeptId,
          type: docType,
          customTypeName: customTypeName || null,
          title,
          fileName: converted.pdfFileName,
          mimeType: 'application/pdf',
          fileSizeBytes: converted.pdfBuffer.length,
          checksumSha256: checksum,
          storageKey,
          pages: converted.pageCount,
          docDate,
          retentionYears: 5,
          retentionUntil,
          createdBy: sessionUser.id,
          updatedBy: sessionUser.id,
          editedHtml: structuredHtml,
        },
      })

      const v1 = await tx.documentVersion.create({
        data: {
          documentId: doc.id,
          versionNumber: 1,
          fileName: converted.pdfFileName,
          storageKey,
          sizeBytes: converted.pdfBuffer.length,
          uploadedBy: sessionUser.id,
          changeNote: `Chuyển đổi từ ${file.name} sang PDF`,
        },
      })

      await tx.documentOcrResult.create({
        data: {
          documentId: doc.id,
          versionId: v1.id,
          status: 'COMPLETED',
          confidenceScore: extracted.confidenceScore,
          rawText: converted.extractedText,
          structuredData: JSON.stringify({ ...extracted, formattedText: converted.extractedText }),
        },
      })

      await tx.storageObject.create({
        data: {
          storageKey,
          bucket: provider.driver === 's3' ? (process.env.S3_BUCKET || 'tml-storage-vault') : 'tml-vault',
          mimeType: 'application/pdf',
          sizeBytes: converted.pdfBuffer.length,
          checksumSha256: checksum,
        },
      })

      await tx.shipmentRequirement.updateMany({
        where: { shipmentId: shipment.id, docType },
        data: { status: 'UPLOADED' },
      })

      await tx.auditLog.create({
        data: {
          orgId: sessionUser.orgId,
          userId: sessionUser.id,
          action: 'convert',
          resourceType: 'document',
          resourceId: doc.id,
          status: 'SUCCESS',
          diffJson: JSON.stringify({
            sourceFile: file.name,
            convertedFile: converted.pdfFileName,
            pageCount: converted.pageCount,
            shipment: shipment.jobNo,
          }),
        },
      })

      return doc
    })

    return NextResponse.json({
      success: true,
      document: createdDoc,
      pageCount: converted.pageCount,
    })
  } catch (error: any) {
    console.error('Lỗi chuyển đổi Word -> PDF:', error)
    return NextResponse.json({ error: error.message || 'Lỗi xử lý chuyển đổi Word sang PDF.' }, { status: 500 })
  }
}

