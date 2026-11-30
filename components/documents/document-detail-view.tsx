'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowLeftIcon,
  PencilIcon,
  Share2Icon,
  DownloadIcon,
  PrinterIcon,
  ArchiveIcon,
  CopyIcon,
  FileType2Icon,
  ShieldCheckIcon,
  HistoryIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { QRCodeSVG } from 'qrcode.react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { useApp } from '@/components/app/app-provider'
import { AUDIT_ACTION_LABEL, DOC_TYPE_LABEL, formatAuditTimestamp, formatDate, formatDateTime, formatRelative, formatSize } from '@/lib/labels'
import type { Customer, DocumentFile, Shipment, ArchiveBox, User } from '@/lib/types'

interface DocAuditLogItem {
  id: string
  userId: string
  action: string
  status: string
  at: string
  diffJson?: string
}

interface DocumentDetailViewProps {
  document: DocumentFile
  shipment: Shipment
  customer: Customer
  archiveBox: ArchiveBox | null
  users: User[]
  auditLogs?: DocAuditLogItem[]
}

export function DocumentDetailView({
  document,
  shipment,
  customer,
  archiveBox,
  users,
  auditLogs = [],
}: DocumentDetailViewProps) {
  const router = useRouter()
  const { openShare } = useApp()
  const [converting, setConverting] = useState(false)
  const userName = (id: string) => users.find((u) => u.id === id)?.name ?? id
  const isWordDoc = /\.(docx?)$/i.test(document.fileName || '')

  const handleDownload = () => {
    window.location.href = `/api/documents/${document.id}/download`
  }

  const handleConvertToPdf = async () => {
    setConverting(true)
    try {
      const res = await fetch(`/api/documents/${document.id}/convert`, {
        method: 'POST',
        headers: { 'x-csrf-protection': '1' },
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error('Chuyển đổi Word → PDF thất bại', { description: data.error })
        return
      }
      toast.success('Chuyển đổi Word → PDF thành công!', {
        description: `Đã lưu bản PDF "${data.document?.fileName}" (${data.pageCount} trang).`,
      })
      if (data.document?.id) {
        router.push(`/documents/${data.document.id}`)
      } else {
        router.refresh()
      }
    } catch {
      toast.error('Lỗi kết nối khi chuyển đổi Word → PDF.')
    } finally {
      setConverting(false)
    }
  }

  const handlePrint = () => {
    window.print()
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Navigation */}
      <div>
        <Button
          variant="ghost"
          size="sm"
          render={<Link href={`/shipments/${shipment.id}`} />}
          nativeButton={false}
          className="-ml-2 text-muted-foreground hover:text-foreground"
        >
          <ArrowLeftIcon className="mr-1.5 size-4" />
          Quay lại hồ sơ lô hàng {shipment.jobNo}
        </Button>
      </div>

      {/* Main Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {document.title}
            </h1>
            <Badge variant="secondary">
              {document.customTypeName || DOC_TYPE_LABEL[document.type]}
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Tập tin: <span className="font-mono font-medium text-foreground">{document.fileName}</span> ·{' '}
            {formatSize(document.sizeKb)} · {document.pages} trang · Lô hàng:{' '}
            <Link href={`/shipments/${shipment.id}`} className="font-mono font-medium text-primary hover:underline">
              {shipment.jobNo}
            </Link>
          </p>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {isWordDoc && (
            <Button size="sm" onClick={handleConvertToPdf} disabled={converting}>
              <FileType2Icon data-icon="inline-start" />
              {converting ? 'Đang chuyển đổi...' : 'Convert Word → PDF'}
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            render={<Link href={`/documents/${document.id}/edit`} />}
            nativeButton={false}
          >
            <PencilIcon data-icon="inline-start" />
            Chỉnh sửa nội dung
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              openShare({
                id: document.id,
                title: document.title,
                fileName: document.fileName,
              })
            }
          >
            <Share2Icon data-icon="inline-start" />
            Chia sẻ
          </Button>
          <Button size="sm" variant="outline" onClick={handleDownload}>
            <DownloadIcon data-icon="inline-start" />
            Tải về
          </Button>
          <Button size="sm" variant="ghost" onClick={handlePrint}>
            <PrinterIcon data-icon="inline-start" />
            In
          </Button>
        </div>
      </div>

      {/* Metadata Cards */}
      <div className="grid gap-6 sm:grid-cols-3">
        {/* Document Info */}
        <Card className="sm:col-span-2">
          <CardHeader>
            <CardTitle>Thông tin chứng từ</CardTitle>
            <CardDescription>Chi tiết nguồn gốc, khách hàng và người tải lên</CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 text-sm">
            <div className="grid grid-cols-2 gap-2">
              <span className="text-muted-foreground">Loại chứng từ:</span>
              <span className="font-medium">{document.customTypeName || DOC_TYPE_LABEL[document.type]}</span>
            </div>
            <Separator />
            <div className="grid grid-cols-2 gap-2">
              <span className="text-muted-foreground">Lô hàng (Job):</span>
              <Link href={`/shipments/${shipment.id}`} className="font-mono font-medium text-primary hover:underline">
                {shipment.jobNo} ({shipment.blNo})
              </Link>
            </div>
            <Separator />
            <div className="grid grid-cols-2 gap-2">
              <span className="text-muted-foreground">Khách hàng:</span>
              <span className="font-medium">{customer.name} ({customer.shortName})</span>
            </div>
            <Separator />
            <div className="grid grid-cols-2 gap-2">
              <span className="text-muted-foreground">Ngày chứng từ:</span>
              <span className="font-medium">{formatDate(document.docDate)}</span>
            </div>
            <Separator />
            <div className="grid grid-cols-2 gap-2">
              <span className="text-muted-foreground">Người tải lên:</span>
              <span className="font-medium">{userName(document.uploadedBy)} ({formatDateTime(document.uploadedAt)})</span>
            </div>
            <Separator />
            <div className="grid grid-cols-2 gap-2">
              <span className="text-muted-foreground">Thời hạn lưu trữ (Luật HQ 2014):</span>
              <span className="font-medium">
                {formatDate(document.retentionUntil)} ({document.retentionYears || 5} năm)
              </span>
            </div>
            {(shipment.customsDeclNo || shipment.consigneeName) && (
              <>
                <Separator />
                <div className="grid grid-cols-2 gap-2">
                  <span className="text-muted-foreground">Mã tờ khai / Consignee:</span>
                  <span className="font-mono font-medium">
                    {shipment.customsDeclNo || '—'} {shipment.consigneeName ? `· ${shipment.consigneeName}` : ''}
                  </span>
                </div>
              </>
            )}
            {document.checksumSha256 && (
              <>
                <Separator />
                <div className="grid grid-cols-2 gap-2">
                  <span className="text-muted-foreground flex items-center gap-1">
                    <ShieldCheckIcon className="size-3.5 text-emerald-600" />
                    SHA-256 Checksum:
                  </span>
                  <span className="font-mono text-xs text-muted-foreground truncate" title={document.checksumSha256}>
                    {document.checksumSha256.slice(0, 24)}...
                  </span>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {/* Physical Archive Box */}
        <Card>
          <CardHeader>
            <CardTitle>Lưu trữ vật lý</CardTitle>
            <CardDescription>Vị trí kho và mã QR hộp</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col items-center gap-4 text-sm text-center">
            {archiveBox ? (
              <>
                <div className="p-3 bg-white rounded-lg border shadow-sm">
                  <QRCodeSVG value={`TML-BOX:${archiveBox.code}`} size={110} />
                </div>
                <div className="flex flex-col gap-1">
                  <span className="font-mono font-bold text-base">{archiveBox.code}</span>
                  <span className="text-xs text-muted-foreground">
                    {archiveBox.warehouse} · Kệ {archiveBox.shelf} · Hộp {archiveBox.box}
                  </span>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center gap-2 py-4 text-muted-foreground">
                <ArchiveIcon className="size-10 stroke-1 text-muted-foreground/60" />
                <p className="text-xs">Chưa gán hộp lưu trữ vật lý</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* OCR Text Preview Card */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
          <div className="flex flex-col gap-1">
            <CardTitle>Nội dung trích xuất (OCR)</CardTitle>
            <CardDescription>Văn bản nhận dạng tự động giữ nguyên bố cục bảng biểu, phân cột và dòng gốc</CardDescription>
          </div>
          {document.ocrText && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                if (typeof navigator !== 'undefined' && navigator.clipboard) {
                  navigator.clipboard.writeText(document.ocrText || '')
                  toast.success('Đã sao chép văn bản OCR vào bộ nhớ tạm!')
                }
              }}
              className="text-xs h-8"
            >
              <CopyIcon className="mr-1.5 size-3.5" />
              Sao chép văn bản
            </Button>
          )}
        </CardHeader>
        <CardContent>
          <div className="rounded-lg border bg-muted/30 p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap text-foreground/90 max-h-96 overflow-y-auto selection:bg-primary/20">
            {document.ocrText || 'Không có nội dung văn bản'}
          </div>
        </CardContent>
      </Card>

      {/* Version History */}
      {document.versions && document.versions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Lịch sử phiên bản ({document.versions.length})</CardTitle>
            <CardDescription>Các lần tải lên và chỉnh sửa tập tin</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y text-sm">
              {document.versions.map((v) => (
                <li key={v.id} className="flex items-center justify-between py-2.5">
                  <div className="flex items-center gap-3">
                    <Badge variant="outline" className="font-mono">v{v.version}</Badge>
                    <div className="flex flex-col">
                      <span className="font-medium">{v.fileName}</span>
                      <span className="text-xs text-muted-foreground">
                        {v.note} · {formatSize(v.sizeKb)} · bởi {userName(v.uploadedBy)}
                      </span>
                    </div>
                  </div>
                  <span className="text-xs text-muted-foreground">{formatRelative(v.uploadedAt)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {/* Audit Log History */}
      {auditLogs.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <HistoryIcon className="size-4 text-primary" />
              Nhật ký truy xuất &amp; lưu vết thao tác ({auditLogs.length})
            </CardTitle>
            <CardDescription>Theo dõi chi tiết ai đã xem, tải xuống, chuyển đổi hoặc chia sẻ chứng từ</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y text-xs">
              {auditLogs.map((log) => (
                <li key={log.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline" className="font-medium">
                      {AUDIT_ACTION_LABEL[log.action] || log.action}
                    </Badge>
                    <span className="font-medium text-foreground">{userName(log.userId)}</span>
                    <Badge variant={log.status === 'SUCCESS' ? 'success' : 'destructive'} className="h-4 px-1.5 text-[10px]">
                      {log.status}
                    </Badge>
                  </div>
                  <span className="text-muted-foreground tabular-nums">{formatAuditTimestamp(log.at)}</span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
