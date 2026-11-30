import { NextResponse } from 'next/server'
import path from 'path'
import { prisma } from '@/lib/prisma'
import { getSessionUser, SESSION_COOKIE_NAME } from '@/lib/auth/auth-service'
import { PermissionService } from '@/lib/auth/permission-service'
import { validateCsrf } from '@/lib/security/csrf'
import { getStorageProvider, generateStorageKey } from '@/lib/storage/storage-provider'
import { calculateChecksum } from '@/lib/storage/document-storage'
import { convertWordBufferToPdf } from '@/lib/documents/word-to-pdf'
import { extractLogisticsFields, generateStructuredDocumentHtml } from '@/lib/ocr/ocr-extractor'

export const dynamic = 'force-dynamic'

/**
 * POST /api/documents/[id]/convert
 * Chuyển đổi chứng từ Word (.doc / .docx) đã lưu trong hệ thống sang bản PDF lưu trữ bền vững.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const csrf = validateCsrf(req)
  if (!csrf.valid) {
    return NextResponse.json({ error: csrf.error }, { status: 403 })
  }

  const { id } = await params
  const authHeader = req.headers.get('authorization')
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined
  const cookieHeader = req.headers.get('cookie')
  const cookieToken = cookieHeader?.split(';').map((c) => c.trim()).find((c) => c.startsWith(`${SESSION_COOKIE_NAME}=`))?.split('=')[1]
  const sessionUser = await getSessionUser(bearerToken || cookieToken)
  if (!sessionUser) {
    return NextResponse.json({ error: 'Chưa đăng nhập.' }, { status: 401 })
  }

  const sourceDoc = await prisma.document.findUnique({
    where: { id },
    include: { shipment: { include: { participants: true } } },
  })

  if (!sourceDoc || sourceDoc.isDeleted) {
    return NextResponse.json({ error: 'Chứng từ không tồn tại.' }, { status: 404 })
  }

  const perm = await PermissionService.check(sessionUser, 'DOCUMENTS', 'EDIT', {
    id: sourceDoc.id,
    departmentId: sourceDoc.departmentId,
    createdBy: sourceDoc.createdBy,
    ownerId: sourceDoc.shipment?.ownerId,
    assignedUserIds: sourceDoc.shipment?.participants?.map((p) => p.userId),
  })

  if (!perm.allowed) {
    return NextResponse.json({ error: perm.reason || 'Bạn không có quyền chuyển đổi chứng từ này.' }, { status: 403 })
  }

  const ext = path.extname(sourceDoc.fileName).toLowerCase()
  if (ext !== '.doc' && ext !== '.docx') {
    return NextResponse.json(
      { error: `Chỉ có thể chuyển đổi chứng từ Word (.doc / .docx) sang PDF.` },
      { status: 400 }
    )
  }

  try {
    const provider = getStorageProvider()
    const sourceData = await provider.get(sourceDoc.storageKey)
    const converted = await convertWordBufferToPdf(sourceData.buffer, sourceDoc.fileName)

    const newStorageKey = generateStorageKey({ extension: '.pdf' })
    await provider.put(newStorageKey, converted.pdfBuffer, 'application/pdf')
    const checksum = calculateChecksum(converted.pdfBuffer)

    const extracted = extractLogisticsFields(converted.extractedText)
    const newTitle = sourceDoc.title.includes('(PDF)') ? sourceDoc.title : `${sourceDoc.title} (PDF)`
    const structuredHtml = generateStructuredDocumentHtml(newTitle, converted.extractedText, extracted)
    const newDocId = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`

    const pdfDoc = await prisma.$transaction(async (tx) => {
      const created = await tx.document.create({
        data: {
          id: newDocId,
          orgId: sourceDoc.orgId,
          shipmentId: sourceDoc.shipmentId,
          customerId: sourceDoc.customerId,
          departmentId: sourceDoc.departmentId,
          type: sourceDoc.type,
          customTypeName: sourceDoc.customTypeName,
          title: newTitle,
          fileName: converted.pdfFileName,
          mimeType: 'application/pdf',
          fileSizeBytes: converted.pdfBuffer.length,
          checksumSha256: checksum,
          storageKey: newStorageKey,
          pages: converted.pageCount,
          docDate: sourceDoc.docDate,
          retentionYears: sourceDoc.retentionYears,
          retentionUntil: sourceDoc.retentionUntil,
          convertedFromDocId: sourceDoc.id,
          createdBy: sessionUser.id,
          updatedBy: sessionUser.id,
          editedHtml: structuredHtml,
        },
      })

      const v1 = await tx.documentVersion.create({
        data: {
          documentId: created.id,
          versionNumber: 1,
          fileName: converted.pdfFileName,
          storageKey: newStorageKey,
          sizeBytes: converted.pdfBuffer.length,
          uploadedBy: sessionUser.id,
          changeNote: `Chuyển đổi sang PDF từ chứng từ ${sourceDoc.fileName}`,
        },
      })

      await tx.documentOcrResult.create({
        data: {
          documentId: created.id,
          versionId: v1.id,
          status: 'COMPLETED',
          confidenceScore: extracted.confidenceScore,
          rawText: converted.extractedText,
          structuredData: JSON.stringify({ ...extracted, formattedText: converted.extractedText }),
        },
      })

      await tx.storageObject.create({
        data: {
          storageKey: newStorageKey,
          bucket: provider.driver === 's3' ? (process.env.S3_BUCKET || 'tml-storage-vault') : 'tml-vault',
          mimeType: 'application/pdf',
          sizeBytes: converted.pdfBuffer.length,
          checksumSha256: checksum,
        },
      })

      await tx.auditLog.create({
        data: {
          orgId: sessionUser.orgId,
          userId: sessionUser.id,
          action: 'convert',
          resourceType: 'document',
          resourceId: created.id,
          status: 'SUCCESS',
          diffJson: JSON.stringify({
            sourceDocumentId: sourceDoc.id,
            sourceFileName: sourceDoc.fileName,
            convertedFileName: converted.pdfFileName,
            pageCount: converted.pageCount,
          }),
        },
      })

      return created
    })

    return NextResponse.json({
      success: true,
      document: pdfDoc,
      pageCount: converted.pageCount,
    })
  } catch (error: any) {
    console.error('Lỗi chuyển đổi tài liệu sang PDF:', error)
    return NextResponse.json({ error: error.message || 'Lỗi xử lý chuyển đổi PDF.' }, { status: 500 })
  }
}

