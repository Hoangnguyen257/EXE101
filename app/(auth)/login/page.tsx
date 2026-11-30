'use client'

import React, { useState } from 'react'
import Image from 'next/image'
import {
  MailIcon,
  LockIcon,
  EyeIcon,
  EyeOffIcon,
  ShieldCheckIcon,
  CheckCircle2Icon,
  UserCheckIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'

const DEMO_ACCOUNTS = [
  { role: 'ADMIN', email: 'admin@tml.vn', label: 'Nguyễn Hoàng (Admin/Giám đốc)', color: 'bg-red-500/10 text-red-600 border-red-200' },
  { role: 'MANAGER', email: 'ha.tran@tml.vn', label: 'Trần Thu Hà (Manager Chứng từ)', color: 'bg-amber-500/10 text-amber-600 border-amber-200' },
  { role: 'STAFF', email: 'lan.pham@tml.vn', label: 'Phạm Ngọc Lan (Staff Chứng từ)', color: 'bg-blue-500/10 text-blue-600 border-blue-200' },
]

export default function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  const [loading, setLoading] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const [errorMessage, setErrorMessage] = useState('')

  const handleLogin = async (e?: React.FormEvent, customEmail?: string, customPass?: string) => {
    if (e) e.preventDefault()
    setErrorMessage('')
    setLoading(true)

    const loginEmail = customEmail ?? email
    const loginPass = customPass ?? password

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: loginEmail, password: loginPass }),
      })

      const data = await res.json()

      if (res.ok && data.success) {
        setIsSuccess(true)
        toast.success(`Xác thực thành công. Chào mừng ${data.user?.name || 'Quý khách'}!`)
        window.location.replace(data.targetUrl || '/dashboard')
      } else {
        setErrorMessage(data.error || 'Email hoặc mật khẩu không chính xác.')
        toast.error(data.error || 'Đăng nhập không thành công.')
        setLoading(false)
      }
    } catch {
      setErrorMessage('Không thể kết nối đến máy chủ bảo mật. Vui lòng thử lại.')
      toast.error('Lỗi kết nối')
      setLoading(false)
    }
  }

  const fillAccountEmail = (accEmail: string) => {
    setEmail(accEmail)
    setPassword('Tml@2026!')
    handleLogin(undefined, accEmail, 'Tml@2026!')
  }

  return (
    <main className="relative flex min-h-screen w-full items-center justify-center bg-[#F5F8FC] dark:bg-[#040b17] p-4">
      <div className="w-full max-w-[440px] rounded-2xl border border-slate-200/90 dark:border-blue-900/40 bg-white dark:bg-[#07182F] text-slate-800 dark:text-slate-100 shadow-lg overflow-hidden">
        <div className="h-1.5 w-full bg-gradient-to-r from-[#07182F] via-[#0875E8] to-[#F59E0B]" />

        <div className="p-6 sm:p-7">
          {/* Header */}
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-blue-900/30 pb-4 mb-5">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-xl overflow-hidden border border-slate-200 bg-white shadow-xs">
                <Image src="/tml-logo.jpg" alt="TML DocManager" width={38} height={38} className="object-contain" priority />
              </div>
              <div>
                <h1 className="text-base font-bold text-slate-900 dark:text-white tracking-tight">TML DocManager</h1>
                <p className="text-[11px] font-medium text-[#0875E8] tracking-wide uppercase">
                  Logistics Document Vault
                </p>
              </div>
            </div>
            <Badge
              variant="outline"
              className="text-[10px] font-mono border-emerald-300 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 gap-1"
            >
              <ShieldCheckIcon className="size-3" />
              SECURE
            </Badge>
          </div>

          <div className="mb-5">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">Đăng nhập hệ thống</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Quản lý chứng từ xuất nhập khẩu, OCR và lưu trữ tuân thủ Luật Hải quan 2014.
            </p>
          </div>

          {errorMessage && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/40 dark:border-red-900 dark:text-red-300">
              {errorMessage}
            </div>
          )}

          {isSuccess && (
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
              <CheckCircle2Icon className="size-4 shrink-0" />
              <span>Xác thực thành công · Đang chuyển vào không gian làm việc...</span>
            </div>
          )}

          <form onSubmit={(e) => handleLogin(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="login-email" className="text-xs font-semibold">
                Email công việc
              </Label>
              <div className="relative">
                <MailIcon className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
                <Input
                  id="login-email"
                  type="email"
                  placeholder="ten.ban@tml.vn"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  disabled={loading}
                  className="pl-9 h-10"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="login-password" className="text-xs font-semibold">
                Mật khẩu
              </Label>
              <div className="relative">
                <LockIcon className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-slate-400" />
                <Input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  disabled={loading}
                  className="pl-9 pr-10 h-10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  aria-label="Hiện/ẩn mật khẩu"
                >
                  {showPassword ? <EyeOffIcon className="size-4" /> : <EyeIcon className="size-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between text-xs">
              <label className="flex items-center gap-2 cursor-pointer text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-slate-300 text-[#0875E8] focus:ring-[#0875E8]"
                />
                <span>Ghi nhớ phiên làm việc</span>
              </label>
              <a href="/reset-password" className="text-[#0875E8] hover:underline font-medium">
                Quên mật khẩu?
              </a>
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="w-full h-10 bg-[#0875E8] hover:bg-[#0661c4] text-white font-semibold shadow-sm"
            >
              {loading ? 'Đang xác thực...' : 'Đăng nhập'}
            </Button>
          </form>

          {/* Tài khoản dùng thử nhanh */}
          <div className="mt-5 pt-4 border-t border-slate-100 dark:border-blue-900/30">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5">
              <UserCheckIcon className="size-3.5" />
              Đăng nhập nhanh (Môi trường Demo · MK: Tml@2026!)
            </p>
            <div className="flex flex-col gap-1.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={loading}
                  onClick={() => fillAccountEmail(acc.email)}
                  className="flex items-center justify-between rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-left text-xs hover:bg-slate-50 dark:hover:bg-slate-900/60 transition-colors"
                >
                  <span className="font-medium text-slate-700 dark:text-slate-200 truncate pr-2">{acc.label}</span>
                  <Badge variant="outline" className={`text-[10px] shrink-0 ${acc.color}`}>
                    {acc.role}
                  </Badge>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}
