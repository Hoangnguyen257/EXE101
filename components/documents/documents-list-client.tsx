'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  DownloadIcon,
  EyeIcon,
  FileTextIcon,
  FileType2Icon,
  PencilIcon,
  SearchIcon,
  Trash2Icon,
} from 'lucide-react'
import { toast } from 'sonner'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { DOC_TYPE_SHORT, formatDate, formatSize } from '@/lib/labels'
import { normalize } from '@/lib/search'
import type { ShipmentWithProgress } from '@/lib/data'
import type { Customer, DocType, DocumentFile } from '@/lib/types'
import { REQUIRED_DOC_TYPES } from '@/lib/types'

function getFileFormatBadge(fileName: string) {
  const lower = (fileName || '').toLowerCase()
  if (lower.endsWith('.pdf')) return { label: 'PDF', cls: 'border-red-200 bg-red-50 text-red-700' }
  if (lower.endsWith('.docx') || lower.endsWith('.doc')) return { label: 'WORD', cls: 'border-blue-200 bg-blue-50 text-blue-700' }
  if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) return { label: 'EXCEL', cls: 'border-emerald-200 bg-emerald-50 text-emerald-700' }
  return { label: 'IMG', cls: 'border-amber-200 bg-amber-50 text-amber-700' }
}

export function DocumentsListClient({
  shipments,
  customers,
  initialDocuments = [],
}: {
  shipments: ShipmentWithProgress[]
  customers: Customer[]
  initialDocuments?: DocumentFile[]
}) {
  const router = useRouter()
  const [q, setQ] = useState('')
  const [typeFilter, setTypeFilter] = useState<DocType | 'all'>('all')
  const [convertingId, setConvertingId] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const nq = normalize(q)
    return initialDocuments.filter((d) => {
      if (typeFilter !== 'all' && d.type !== typeFilter) return false
      if (!nq) return true
      const shipment = shipments.find((s) => s.id === d.shipmentId)
      const customer = customers.find((c) => c.id === d.customerId)
      const searchable = normalize(
        `${d.title} ${d.fileName} ${d.customTypeName ?? ''} ${shipment?.jobNo ?? ''} ${shipment?.blNo ?? ''} ${shipment?.customsDeclNo ?? ''} ${customer?.name ?? ''} ${customer?.taxCode ?? ''} ${d.ocrText}`
      )
      return searchable.includes(nq)
    })
  }, [initialDocuments, q, typeFilter, shipments, customers])

  const handleDelete = async (id: string) => {
    if (!confirm('Bạn có chắc chắn muốn xóa chứng từ này?')) return
    try {
      const res = await fetch(`/api/documents/${id}/delete`, { method: 'POST' })
      if (res.ok) {
        toast.success('Đã chuyển chứng từ vào thùng rác.')
        router.refresh()
      } else {
        const data = await res.json().catch(() => ({}))
        toast.error(data.error || 'Không thể xóa chứng từ.')
      }
    } catch {
      toast.error('Lỗi kết nối khi xóa chứng từ.')
    }
  }

  const handleConvertWordToPdf = async (doc: DocumentFile) => {
    setConvertingId(doc.id)
    try {
      const res = await fetch(`/api/documents/${doc.id}/convert`, {
        method: 'POST',
        headers: { 'x-csrf-protection': '1' },
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error('Chuyển đổi Word → PDF thất bại', { description: data.error })
        return
      }
      toast.success(`Đã chuyển đổi "${doc.fileName}" sang PDF thành công!`)
      router.refresh()
    } catch {
      toast.error('Lỗi kết nối khi chuyển đổi PDF.')
    } finally {
      setConvertingId(null)
    }
  }

  const typeItems = [
    { value: 'all', label: 'Mọi loại chứng từ' },
    ...REQUIRED_DOC_TYPES.map((t) => ({ value: t, label: DOC_TYPE_SHORT[t] })),
    { value: 'CONTRACT', label: 'Contract' },
    { value: 'LOA', label: 'LOA' },
    { value: 'POA', label: 'POA' },
    { value: 'OTHER', label: 'Khác' },
  ]

  if (initialDocuments.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-xl border border-dashed py-16 text-center">
        <FileTextIcon className="size-12 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">Chưa có chứng từ nào trong kho dữ liệu.</p>
        <Button variant="outline" render={<Link href="/scan" />} nativeButton={false}>
          Quét chứng từ đầu tiên
        </Button>
      </div>
    )
  }

  return (
    <Card className="gap-0 py-0 overflow-hidden">
      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 border-b p-4">
        <div className="relative flex-1 min-w-64 max-w-md">
          <SearchIcon className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Tìm theo tiêu đề, tên file, số Job, Bill, MST, nội dung OCR..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <Select items={typeItems} value={typeFilter} onValueChange={(v) => setTypeFilter((v as DocType | 'all') ?? 'all')}>
          <SelectTrigger className="w-52">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {typeItems.map((i) => (
                <SelectItem key={i.value} value={i.value}>
                  {i.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>

      <div className="w-full overflow-x-auto">
        <Table className="min-w-[1050px]">
          <TableHeader className="bg-muted/30">
            <TableRow>
              <TableHead className="pl-4 min-w-[260px]">Chứng từ &amp; Tệp tin</TableHead>
              <TableHead className="min-w-[120px]">Loại</TableHead>
              <TableHead className="min-w-[155px]">Lô hàng (Job / B/L)</TableHead>
              <TableHead className="min-w-[170px]">Khách hàng</TableHead>
              <TableHead className="min-w-[140px]">Ngày lập &amp; Lưu trữ</TableHead>
              <TableHead className="text-center min-w-[80px]">Trang</TableHead>
              <TableHead className="pr-4 text-right min-w-[210px]">Thao tác</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.map((doc) => {
              const shipment = shipments.find((s) => s.id === doc.shipmentId)
              const customer = customers.find((c) => c.id === doc.customerId)
              const fmt = getFileFormatBadge(doc.fileName)
              const isWord = /\.(docx?)$/i.test(doc.fileName || '')

              return (
                <TableRow key={doc.id}>
                  <TableCell className="pl-4">
                    <div className="flex flex-col gap-0.5">
                      <Link
                        href={`/documents/${doc.id}`}
                        className="font-medium text-foreground hover:text-primary hover:underline"
                      >
                        {doc.title}
                      </Link>
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Badge variant="outline" className={`h-4 px-1 text-[10px] font-mono ${fmt.cls}`}>
                          {fmt.label}
                        </Badge>
                        <span className="font-mono">{doc.fileName}</span>
                        <span>· {formatSize(doc.sizeKb)}</span>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">
                      {doc.type === 'OTHER' && doc.customTypeName ? doc.customTypeName : DOC_TYPE_SHORT[doc.type] ?? doc.type}
                    </Badge>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {shipment ? (
                      <Link href={`/shipments/${shipment.id}`} className="flex flex-col hover:text-primary hover:underline">
                        <span className="font-semibold text-foreground">{shipment.jobNo}</span>
                        {shipment.blNo && <span className="text-muted-foreground">{shipment.blNo}</span>}
                      </Link>
                    ) : (
                      doc.shipmentId
                    )}
                  </TableCell>
                  <TableCell className="text-sm">
                    <div className="flex flex-col">
                      <span className="font-medium">{customer?.shortName ?? '—'}</span>
                      {customer?.taxCode && <span className="font-mono text-xs text-muted-foreground">MST: {customer.taxCode}</span>}
                    </div>
                  </TableCell>
                  <TableCell className="text-xs text-muted-foreground">
                    <div>Lập: <span className="text-foreground">{formatDate(doc.docDate)}</span></div>
                    <div>Lưu ({doc.retentionYears || 5} năm): <span className="text-foreground">{formatDate(doc.retentionUntil)}</span></div>
                  </TableCell>
                  <TableCell className="text-center text-sm">{doc.pages}</TableCell>
                  <TableCell className="pr-4 text-right">
                    <div className="flex items-center justify-end gap-1">
                      {isWord && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={convertingId === doc.id}
                          onClick={() => handleConvertWordToPdf(doc)}
                          className="h-7 px-2 text-[11px] gap-1"
                          title="Chuyển đổi Word sang PDF"
                        >
                          <FileType2Icon className="size-3.5 text-primary" />
                          {convertingId === doc.id ? 'Đang đổi...' : '→ PDF'}
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="icon"
                        render={<Link href={`/documents/${doc.id}`} />}
                        nativeButton={false}
                        title="Xem chi tiết"
                      >
                        <EyeIcon className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => {
                          window.location.href = `/api/documents/${doc.id}/download`
                        }}
                        title="Tải xuống"
                      >
                        <DownloadIcon className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        render={<Link href={`/documents/${doc.id}/edit`} />}
                        nativeButton={false}
                        title="Chỉnh sửa nội dung"
                      >
                        <PencilIcon className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => handleDelete(doc.id)}
                        title="Xóa chứng từ"
                      >
                        <Trash2Icon className="size-4 text-destructive" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
      <div className="border-t px-4 py-3 text-sm text-muted-foreground">
        Hiển thị {filtered.length} / {initialDocuments.length} chứng từ trong kho dữ liệu
      </div>
    </Card>
  )
}
