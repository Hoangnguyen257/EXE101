'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowDownLeftIcon,
  ArrowUpRightIcon,
  LayersIcon,
  PackageSearchIcon,
  PlaneIcon,
  SearchIcon,
  ShipIcon,
  XIcon,
} from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { InputGroup, InputGroupAddon, InputGroupInput } from '@/components/ui/input-group'
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '@/components/ui/empty'
import { ShipmentStatusBadge } from '@/components/app/status-badges'
import { DOC_TYPE_SHORT, SHIPMENT_STATUS_LABEL, TRANSPORT_MODE_LABEL, formatDate } from '@/lib/labels'
import { normalize } from '@/lib/search'
import type { ShipmentWithProgress } from '@/lib/data'
import type { Customer, ShipmentStatus } from '@/lib/types'

const MODE_ICON: Record<string, typeof ShipIcon> = {
  sea: ShipIcon,
  air: PlaneIcon,
  multimodal: LayersIcon,
  road: LayersIcon,
}

export function ShipmentsTable({
  shipments,
  customers,
  initialMissingOnly,
}: {
  shipments: ShipmentWithProgress[]
  customers: Customer[]
  initialMissingOnly: boolean
}) {
  const router = useRouter()
  const [q, setQ] = useState('')
  const [customer, setCustomer] = useState('all')
  const [modeFilter, setModeFilter] = useState('all')
  const [directionFilter, setDirectionFilter] = useState('all')
  const [status, setStatus] = useState('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [missingOnly, setMissingOnly] = useState(initialMissingOnly)

  const customerItems = [{ value: 'all', label: 'Tất cả khách hàng' }, ...customers.map((c) => ({ value: c.id, label: c.shortName }))]
  const modeItems = [
    { value: 'all', label: 'Mọi phương thức' },
    { value: 'air', label: 'Air' },
    { value: 'sea', label: 'Sea' },
    { value: 'multimodal', label: 'Multimodal Transport' },
  ]
  const directionItems = [
    { value: 'all', label: 'Xuất & Nhập' },
    { value: 'export', label: 'Hàng xuất' },
    { value: 'import', label: 'Hàng nhập' },
  ]
  const statusItems = [
    { value: 'all', label: 'Mọi trạng thái' },
    ...(Object.keys(SHIPMENT_STATUS_LABEL) as ShipmentStatus[]).map((s) => ({ value: s, label: SHIPMENT_STATUS_LABEL[s] })),
  ]

  const filtered = useMemo(() => {
    const nq = normalize(q)
    return shipments.filter((s) => {
      const cust = customers.find((c) => c.id === s.customerId)
      if (
        nq &&
        !normalize(
          `${s.jobNo} ${s.blNo} ${s.customsDeclNo ?? ''} ${s.consigneeName ?? ''} ${s.customerName} ${cust?.taxCode ?? ''} ${s.origin} ${s.destination}`
        ).includes(nq)
      ) {
        return false
      }
      if (customer !== 'all' && s.customerId !== customer) return false
      if (modeFilter !== 'all' && s.mode !== modeFilter) return false
      const effectiveDir = s.direction || (s.origin.toUpperCase().includes('VN') ? 'export' : 'import')
      if (directionFilter !== 'all' && effectiveDir !== directionFilter) return false
      if (status !== 'all' && s.status !== status) return false
      if (from && s.etd < from) return false
      if (to && s.etd > to) return false
      if (missingOnly && s.missingTypes.length === 0) return false
      return true
    })
  }, [shipments, customers, q, customer, modeFilter, directionFilter, status, from, to, missingOnly])

  const hasFilters = q || customer !== 'all' || modeFilter !== 'all' || directionFilter !== 'all' || status !== 'all' || from || to || missingOnly
  const reset = () => {
    setQ('')
    setCustomer('all')
    setModeFilter('all')
    setDirectionFilter('all')
    setStatus('all')
    setFrom('')
    setTo('')
    setMissingOnly(false)
  }

  return (
    <Card className="gap-0 py-0 overflow-hidden">
      <div className="flex flex-col gap-3 border-b p-4">
        <div className="flex flex-wrap items-center gap-3">
          <InputGroup className="min-w-64 flex-1 lg:max-w-sm">
            <InputGroupAddon>
              <SearchIcon />
            </InputGroupAddon>
            <InputGroupInput
              placeholder="Tìm số Job, B/L, Mã tờ khai, MST, Consignee, cảng..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Lọc lô hàng"
            />
          </InputGroup>

          <Select items={directionItems} value={directionFilter} onValueChange={(v) => setDirectionFilter((v as string) ?? 'all')}>
            <SelectTrigger className="w-36" aria-label="Lọc chiều hàng">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {directionItems.map((d) => (
                  <SelectItem key={d.value} value={d.value}>
                    {d.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>

          <Select items={modeItems} value={modeFilter} onValueChange={(v) => setModeFilter((v as string) ?? 'all')}>
            <SelectTrigger className="w-48" aria-label="Lọc phương thức vận chuyển">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {modeItems.map((m) => (
                  <SelectItem key={m.value} value={m.value}>
                    {m.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>

          <Select items={customerItems} value={customer} onValueChange={(v) => setCustomer((v as string) ?? 'all')}>
            <SelectTrigger className="w-48" aria-label="Lọc theo khách hàng">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {customerItems.map((c) => (
                  <SelectItem key={c.value} value={c.value}>
                    {c.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>

          <Select items={statusItems} value={status} onValueChange={(v) => setStatus((v as string) ?? 'all')}>
            <SelectTrigger className="w-40" aria-label="Lọc theo trạng thái">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                {statusItems.map((s) => (
                  <SelectItem key={s.value} value={s.value}>
                    {s.label}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">ETD:</span>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="ETD từ ngày" className="h-8 w-36 text-xs" />
            <span className="text-xs text-muted-foreground">→</span>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="ETD đến ngày" className="h-8 w-36 text-xs" />
          </div>

          <div className="flex items-center gap-3 sm:ml-auto">
            <div className="flex items-center gap-2">
              <Switch id="missing-only" checked={missingOnly} onCheckedChange={setMissingOnly} />
              <Label htmlFor="missing-only" className="text-xs cursor-pointer">Chỉ lô thiếu chứng từ</Label>
            </div>
            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={reset}>
                <XIcon data-icon="inline-start" />
                Xóa lọc
              </Button>
            )}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <Empty className="py-16">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <PackageSearchIcon />
            </EmptyMedia>
            <EmptyTitle>Không có lô hàng phù hợp</EmptyTitle>
            <EmptyDescription>Thử bỏ bớt bộ lọc hoặc tìm theo số Bill, MST, Mã tờ khai thay vì số Job.</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" onClick={reset}>
              Xóa tất cả bộ lọc
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="w-full overflow-x-auto">
          <Table className="min-w-[1080px]">
            <TableHeader className="bg-muted/30">
              <TableRow>
                <TableHead className="pl-4 min-w-[180px]">Job / B/L / Tờ khai</TableHead>
                <TableHead className="min-w-[100px]">Chiều hàng</TableHead>
                <TableHead className="min-w-[200px]">Khách hàng &amp; MST</TableHead>
                <TableHead className="min-w-[220px]">Phương thức &amp; Tuyến</TableHead>
                <TableHead className="min-w-[155px]">ETD / ETA</TableHead>
                <TableHead className="min-w-[125px]">Trạng thái</TableHead>
                <TableHead className="min-w-[220px] pr-4">Bộ chứng từ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((s) => {
                const ModeIcon = MODE_ICON[s.mode] || ShipIcon
                const modeLabel = TRANSPORT_MODE_LABEL[s.mode] || 'Sea'
                const effectiveDir = s.direction || (s.origin.toUpperCase().includes('VN') ? 'export' : 'import')
                const cust = customers.find((c) => c.id === s.customerId)
                const targetUrl = s.status === 'draft' ? `/shipments/new?id=${s.id}&step=${s.draftStep || 1}` : `/shipments/${s.id}`
                const missingDocs = s.missingTypes.filter((t) => (t as string) !== 'ARRIVAL_NOTICE')

                return (
                  <TableRow key={s.id} className="cursor-pointer" onClick={() => router.push(targetUrl)}>
                    <TableCell className="pl-4">
                      <Link href={targetUrl} className="flex flex-col gap-0.5 hover:text-primary" onClick={(e) => e.stopPropagation()}>
                        <span className="font-mono text-sm font-semibold">{s.jobNo}</span>
                        <span className="font-mono text-xs text-muted-foreground">
                          B/L: {s.blNo || (s.status === 'draft' ? 'Đang soạn nháp' : 'Chưa có')}
                        </span>
                        {s.customsDeclNo && (
                          <span className="font-mono text-[11px] text-primary/90">TK: {s.customsDeclNo}</span>
                        )}
                      </Link>
                    </TableCell>
                    <TableCell>
                      {effectiveDir === 'export' ? (
                        <Badge variant="outline" className="gap-1 border-blue-200 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:border-blue-900 dark:text-blue-300 text-[11px]">
                          <ArrowUpRightIcon className="size-3" />
                          Xuất khẩu
                        </Badge>
                      ) : (
                        <Badge variant="outline" className="gap-1 border-amber-200 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:border-amber-900 dark:text-amber-300 text-[11px]">
                          <ArrowDownLeftIcon className="size-3" />
                          Nhập khẩu
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-0.5">
                        <span className="font-medium text-sm text-foreground">{s.customerName || 'Chưa xác định'}</span>
                        {cust?.taxCode && (
                          <span className="font-mono text-xs text-muted-foreground">MST: {cust.taxCode}</span>
                        )}
                        {s.consigneeName && (
                          <span className="text-xs text-muted-foreground">CNEE: {s.consigneeName}</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-primary">
                          <ModeIcon className="size-3.5 shrink-0" aria-label={modeLabel} />
                          <span>{modeLabel}</span>
                        </div>
                        <span className="text-xs text-muted-foreground">
                          {s.origin || '—'} → {s.destination || '—'}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground tabular-nums">
                      <div>ETD: <span className="text-foreground font-medium">{formatDate(s.etd)}</span></div>
                      <div>ETA: <span className="text-foreground font-medium">{formatDate(s.eta)}</span></div>
                    </TableCell>
                    <TableCell>
                      <ShipmentStatusBadge status={s.status} />
                    </TableCell>
                    <TableCell className="pr-4">
                      <div className="flex flex-col gap-1.5 min-w-[180px]">
                        <div className="flex items-center gap-2">
                          <Progress value={s.progress} className="flex-1" aria-label={`Đủ ${s.progress}% chứng từ`} />
                          <span className="w-9 text-right text-xs tabular-nums text-muted-foreground font-medium">{s.progress}%</span>
                        </div>
                        {missingDocs.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {missingDocs.map((t) => (
                              <Badge key={t} variant="destructive" className="h-4 px-1.5 text-[10px]">
                                {DOC_TYPE_SHORT[t]}
                              </Badge>
                            ))}
                          </div>
                        ) : (
                          <span className="text-xs font-medium text-success">Đủ bộ chứng từ</span>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}
      <div className="border-t px-4 py-3 text-sm text-muted-foreground">
        Hiển thị {filtered.length} / {shipments.length} lô hàng
      </div>
    </Card>
  )
}
