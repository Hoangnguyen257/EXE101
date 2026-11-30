'use client'

import { useState } from 'react'
import {
  ShipIcon,
  PlaneIcon,
  LayersIcon,
  RefreshCwIcon,
  ArrowRightIcon,
  SaveIcon,
  ArrowUpRightIcon,
  ArrowDownLeftIcon,
  UsersIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { DIRECTION_DEPARTMENT_CODES, formatShipmentJobNo } from '@/lib/validations/shipment-wizard'
import { cn } from '@/lib/utils'

interface DepartmentItem {
  id: string
  name: string
  code: string
}

export interface Step1Data {
  jobNo: string
  departmentId: string
  direction: 'export' | 'import'
  mode: 'air' | 'sea' | 'multimodal'
  origin: string
  destination: string
}

interface WizardStep1BasicProps {
  initialData: Step1Data
  allowedDepartments: DepartmentItem[]
  allDepartments?: DepartmentItem[]
  loading: boolean
  onNext: (data: Step1Data) => void
  onSaveDraft: (data: Step1Data) => void
}

const MODES = [
  { id: 'air', label: 'Air', icon: PlaneIcon, desc: 'Vận tải hàng không (Air Cargo)' },
  { id: 'sea', label: 'Sea', icon: ShipIcon, desc: 'Vận tải đường biển (FCL / LCL)' },
  { id: 'multimodal', label: 'Multimodal Transport', icon: LayersIcon, desc: 'Vận tải đa phương thức' },
] as const

const DIRECTIONS = [
  {
    id: 'export' as const,
    label: 'Hàng xuất (Export)',
    icon: ArrowUpRightIcon,
    deptDesc: 'Phòng Hàng xuất + Chứng từ + Kinh doanh',
  },
  {
    id: 'import' as const,
    label: 'Hàng nhập (Import)',
    icon: ArrowDownLeftIcon,
    deptDesc: 'Phòng Hàng nhập + Chứng từ + Kinh doanh',
  },
] as const

const COMMON_PORTS = [
  'Cát Lái, Việt Nam (VNSGN)',
  'Hải Phòng, Việt Nam (VNHPH)',
  'Đà Nẵng, Việt Nam (VNDAD)',
  'Cái Mép, Việt Nam (VNCMT)',
  'Tân Sơn Nhất, Việt Nam (SGN)',
  'Nội Bài, Việt Nam (HAN)',
  'Singapore Port (SGSIN)',
  'Rotterdam, Hà Lan (NLRTM)',
  'Shanghai, Trung Quốc (CNSHA)',
  'Los Angeles, Hoa Kỳ (USLAX)',
  'Hamburg, Đức (DEHAM)',
  'Busan, Hàn Quốc (KRPUS)',
]

export function WizardStep1Basic({
  initialData,
  allowedDepartments,
  allDepartments = [],
  loading,
  onNext,
  onSaveDraft,
}: WizardStep1BasicProps) {
  const [data, setData] = useState<Step1Data>(initialData)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [generatingJobNo, setGeneratingJobNo] = useState(false)

  const validate = (): boolean => {
    const errs: Record<string, string> = {}
    if (!data.jobNo || !data.jobNo.trim()) {
      errs.jobNo = 'Mã hồ sơ lô hàng (Job No) không được để trống.'
    }
    if (!data.departmentId) {
      errs.departmentId = 'Vui lòng chọn phòng ban phụ trách lô hàng.'
    }
    if (!data.origin || !data.origin.trim()) {
      errs.origin = 'Điểm xuất phát (Origin) không được để trống.'
    }
    if (!data.destination || !data.destination.trim()) {
      errs.destination = 'Điểm đến (Destination) không được để trống.'
    }
    if (
      data.origin &&
      data.destination &&
      data.origin.trim().toLowerCase() === data.destination.trim().toLowerCase()
    ) {
      errs.destination = 'Điểm đến không được trùng với điểm xuất phát.'
    }

    setErrors(errs)
    return Object.keys(errs).length === 0
  }

  const handleGenerateJobNo = async () => {
    setGeneratingJobNo(true)
    try {
      const res = await fetch('/api/shipments/wizard?generateJobNo=1')
      if (res.ok) {
        const json = await res.json()
        if (json.suggestedJobNo) {
          setData((prev) => ({ ...prev, jobNo: json.suggestedJobNo }))
          if (errors.jobNo) setErrors((prev) => ({ ...prev, jobNo: '' }))
          return
        }
      }
    } catch {
      // Fallback
    } finally {
      setGeneratingJobNo(false)
    }

    const fallbackSeq = Math.floor(1 + Math.random() * 99)
    setData((prev) => ({ ...prev, jobNo: formatShipmentJobNo(new Date(), fallbackSeq) }))
    if (errors.jobNo) setErrors((prev) => ({ ...prev, jobNo: '' }))
  }

  const handleDirectionChange = (dir: 'export' | 'import') => {
    const preferredCode = dir === 'export' ? 'EXP' : 'IMP'
    const matchedDept = allowedDepartments.find((d) => d.code === preferredCode)
    setData((prev) => ({
      ...prev,
      direction: dir,
      departmentId: matchedDept ? matchedDept.id : prev.departmentId,
    }))
  }

  const collabCodes = DIRECTION_DEPARTMENT_CODES[data.direction]
  const deptPool = allDepartments.length > 0 ? allDepartments : allowedDepartments
  const collabDepts = collabCodes
    .map((code) => deptPool.find((d) => d.code === code))
    .filter((d): d is DepartmentItem => Boolean(d))

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (validate()) {
      onNext(data)
    }
  }

  return (
    <Card className="border-border/60 shadow-sm">
      <CardHeader>
        <CardTitle className="text-lg">Bước 1: Khởi tạo thông tin cơ sở lô hàng</CardTitle>
        <CardDescription>
          Sinh mã hồ sơ chuẩn TML_NĂM-THÁNG_ID, phân luồng chiều hàng &amp; phòng ban phụ trách, phương thức vận chuyển và tuyến hành trình.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Hàng 0: Phân luồng Hàng xuất / Hàng nhập */}
          <div className="space-y-2.5">
            <Label>
              Chiều hàng &amp; Phân luồng phòng ban <span className="text-destructive">*</span>
            </Label>
            <div className="grid gap-3 sm:grid-cols-2">
              {DIRECTIONS.map((dir) => {
                const Icon = dir.icon
                const isSelected = data.direction === dir.id
                return (
                  <button
                    key={dir.id}
                    type="button"
                    onClick={() => handleDirectionChange(dir.id)}
                    disabled={loading}
                    className={cn(
                      'flex items-start gap-3 rounded-lg border p-3.5 text-left transition-all',
                      isSelected
                        ? 'border-primary bg-primary/5 text-primary shadow-sm'
                        : 'border-border hover:bg-muted/40 text-muted-foreground'
                    )}
                  >
                    <div
                      className={cn(
                        'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md border',
                        isSelected ? 'border-primary/30 bg-primary/10 text-primary' : 'border-border bg-background'
                      )}
                    >
                      <Icon className="size-4" />
                    </div>
                    <div className="min-w-0">
                      <div className={cn('text-sm font-semibold', isSelected ? 'text-foreground' : '')}>
                        {dir.label}
                      </div>
                      <div className="text-xs text-muted-foreground">{dir.deptDesc}</div>
                    </div>
                  </button>
                )
              })}
            </div>

            {collabDepts.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/20 px-3 py-2 text-xs">
                <span className="flex items-center gap-1.5 font-medium text-muted-foreground">
                  <UsersIcon className="size-3.5 text-primary" />
                  Luồng phối hợp:
                </span>
                {collabDepts.map((dept) => (
                  <Badge key={dept.id} variant="secondary" className="text-[11px] font-medium">
                    {dept.name} ({dept.code})
                  </Badge>
                ))}
              </div>
            )}
          </div>

          {/* Hàng 1: Mã Job & Phòng ban chủ trì */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="jobNo">
                  Mã hồ sơ lô hàng (Job No) <span className="text-destructive">*</span>
                </Label>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleGenerateJobNo}
                  disabled={loading || generatingJobNo}
                  className="h-7 text-xs text-primary gap-1"
                >
                  <RefreshCwIcon className={cn('size-3', generatingJobNo && 'animate-spin')} />
                  Sinh mã tự động
                </Button>
              </div>
              <Input
                id="jobNo"
                placeholder="TML_2026-12_0001"
                value={data.jobNo}
                onChange={(e) => {
                  setData({ ...data, jobNo: e.target.value })
                  if (errors.jobNo) setErrors({ ...errors, jobNo: '' })
                }}
                disabled={loading}
                className={cn('font-mono', errors.jobNo && 'border-destructive focus-visible:ring-destructive')}
              />
              <p className="text-[11px] text-muted-foreground">Định dạng chuẩn: TML_NĂM-THÁNG_ID(4 số)</p>
              {errors.jobNo && <p className="text-xs text-destructive">{errors.jobNo}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="departmentId">
                Phòng ban chủ trì <span className="text-destructive">*</span>
              </Label>
              <Select
                value={data.departmentId}
                onValueChange={(val) => {
                  const safeVal = val || ''
                  setData({ ...data, departmentId: safeVal })
                  if (errors.departmentId) setErrors({ ...errors, departmentId: '' })
                }}
                disabled={loading}
              >
                <SelectTrigger id="departmentId" className={cn('w-full', errors.departmentId && 'border-destructive')}>
                  <SelectValue placeholder="Chọn phòng ban phụ trách" />
                </SelectTrigger>
                <SelectContent>
                  {allowedDepartments.map((dept) => (
                    <SelectItem key={dept.id} value={dept.id}>
                      {dept.name} ({dept.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.departmentId && <p className="text-xs text-destructive">{errors.departmentId}</p>}
            </div>
          </div>

          {/* Hàng 2: Phương thức vận chuyển (Chỉ giữ 3 phương thức: Air, Sea, Multimodal Transport) */}
          <div className="space-y-2">
            <Label>
              Phương thức vận chuyển <span className="text-destructive">*</span>
            </Label>
            <div className="grid gap-3 sm:grid-cols-3">
              {MODES.map((m) => {
                const Icon = m.icon
                const isSelected = data.mode === m.id
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setData({ ...data, mode: m.id })}
                    disabled={loading}
                    className={cn(
                      'flex items-start gap-3 rounded-lg border p-3.5 text-left transition-all',
                      isSelected
                        ? 'border-primary bg-primary/5 text-primary shadow-sm'
                        : 'border-border hover:bg-muted/40 text-muted-foreground'
                    )}
                  >
                    <div
                      className={cn(
                        'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md border',
                        isSelected ? 'border-primary/30 bg-primary/10 text-primary' : 'border-border bg-background'
                      )}
                    >
                      <Icon className="size-4" />
                    </div>
                    <div>
                      <div className={cn('text-sm font-semibold', isSelected ? 'text-foreground' : '')}>{m.label}</div>
                      <div className="text-xs text-muted-foreground">{m.desc}</div>
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Hàng 3: Điểm xuất phát & Điểm đích */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="origin">
                Điểm xuất phát (Origin / Cảng đi) <span className="text-destructive">*</span>
              </Label>
              <Input
                id="origin"
                list="ports-list"
                placeholder="Ví dụ: Cát Lái, Việt Nam (VNSGN)"
                value={data.origin}
                onChange={(e) => {
                  setData({ ...data, origin: e.target.value })
                  if (errors.origin) setErrors({ ...errors, origin: '' })
                }}
                disabled={loading}
                className={cn(errors.origin && 'border-destructive')}
              />
              {errors.origin && <p className="text-xs text-destructive">{errors.origin}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="destination">
                Điểm đến (Destination / Cảng dỡ) <span className="text-destructive">*</span>
              </Label>
              <Input
                id="destination"
                list="ports-list"
                placeholder="Ví dụ: Rotterdam, Hà Lan (NLRTM)"
                value={data.destination}
                onChange={(e) => {
                  setData({ ...data, destination: e.target.value })
                  if (errors.destination) setErrors({ ...errors, destination: '' })
                }}
                disabled={loading}
                className={cn(errors.destination && 'border-destructive')}
              />
              {errors.destination && <p className="text-xs text-destructive">{errors.destination}</p>}
            </div>

            <datalist id="ports-list">
              {COMMON_PORTS.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </div>

          {/* Nút hành động */}
          <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-3 pt-4 border-t">
            <Button
              type="button"
              variant="outline"
              onClick={() => onSaveDraft(data)}
              disabled={loading || !data.jobNo}
              className="w-full sm:w-auto gap-2"
            >
              <SaveIcon className="size-4" />
              Lưu nháp bước 1
            </Button>

            <Button type="submit" disabled={loading} className="w-full sm:w-auto gap-2">
              Tiếp tục bước 2
              <ArrowRightIcon className="size-4" />
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}
