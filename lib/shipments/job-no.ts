import { prisma } from '@/lib/prisma'
import { formatShipmentJobNo } from '@/lib/validations/shipment-wizard'

/**
 * Sinh mã hồ sơ lô hàng tự động theo chuẩn: TML_NĂM-THÁNG_ID(4 số)
 * Ví dụ: TML_2026-12_0001
 */
export async function generateNextShipmentJobNo(orgId: string, now: Date = new Date()): Promise<string> {
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const prefix = `TML_${year}-${month}_`

  const existing = await prisma.shipment.findMany({
    where: {
      orgId,
      jobNo: { startsWith: prefix },
    },
    select: { jobNo: true },
  })

  let maxSeq = 0
  for (const row of existing) {
    const suffix = row.jobNo.slice(prefix.length)
    const num = Number.parseInt(suffix, 10)
    if (!Number.isNaN(num) && num > maxSeq) {
      maxSeq = num
    }
  }

  let candidate = formatShipmentJobNo(now, maxSeq + 1)
  // Bảo vệ phòng trường hợp xung đột hiếm
  const conflict = await prisma.shipment.findUnique({ where: { jobNo: candidate }, select: { id: true } })
  if (conflict) {
    candidate = formatShipmentJobNo(now, maxSeq + 2 + Math.floor(Math.random() * 50))
  }
  return candidate
}

