import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { prisma } from '@/lib/prisma'
import { getSessionUser } from '@/lib/auth/auth-service'
import { PermissionService } from '@/lib/auth/permission-service'
import { AccessDenied } from '@/components/app/access-denied'
import { ShipmentWizardView } from '@/components/shipments/shipment-wizard-view'
import { generateNextShipmentJobNo } from '@/lib/shipments/job-no'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Khởi tạo lô hàng mới (Wizard)',
  description: 'Quy trình khởi tạo lô hàng, khai báo hàng hóa & HS Code và đính kèm chứng từ vận tải TML.',
}

export default async function NewShipmentPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>
}) {
  const sessionUser = await getSessionUser()
  if (!sessionUser) {
    redirect('/login')
  }

  // Phân quyền theo ma trận Việc 3: STAFF không có quyền tạo lô hàng
  const perm = await PermissionService.check(sessionUser, 'SHIPMENTS', 'CREATE')
  if (!perm.allowed) {
    return (
      <AccessDenied
        title="Không có quyền tạo lô hàng"
        description="Chỉ Quản trị viên (ADMIN) hoặc Quản lý phòng ban (MANAGER) mới được cấp quyền khởi tạo lô hàng."
        reason={perm.reason}
      />
    )
  }

  const { id: shipmentId } = await searchParams

  // Lấy danh sách phòng ban mà người dùng được phép phụ trách + danh mục phòng ban phối hợp
  const [orgDepartments, customers] = await Promise.all([
    prisma.department.findMany({
      where: { orgId: sessionUser.orgId, isActive: true },
      select: { id: true, name: true, code: true },
      orderBy: { name: 'asc' },
    }),
    prisma.customer.findMany({
      where: { orgId: sessionUser.orgId },
      select: { id: true, name: true, shortName: true, taxCode: true },
      orderBy: { name: 'asc' },
    }),
  ])

  const allowedDepartments =
    sessionUser.role === 'ADMIN'
      ? orgDepartments
      : sessionUser.departments.map((d) => ({
          id: d.id,
          name: d.name,
          code: d.code,
        }))

  // Nếu có id bản nháp truyền vào qua URL
  let initialShipment: any = null
  if (shipmentId) {
    initialShipment = await prisma.shipment.findUnique({
      where: { id: shipmentId },
      include: {
        customer: true,
        goods: { orderBy: { orderIndex: 'asc' } },
        requirements: true,
        documents: {
          where: { isDeleted: false },
          include: { versions: { orderBy: { versionNumber: 'desc' } } },
        },
      },
    })
  }

  // Sinh mã Job gợi ý chuẩn TML_NĂM-THÁNG_ID(4 số)
  const suggestedJobNo = await generateNextShipmentJobNo(sessionUser.orgId)

  return (
    <ShipmentWizardView
      allowedDepartments={allowedDepartments}
      allDepartments={orgDepartments}
      customers={customers}
      suggestedJobNo={suggestedJobNo}
      initialShipment={initialShipment}
    />
  )
}

