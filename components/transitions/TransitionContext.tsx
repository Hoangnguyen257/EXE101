'use client'

import React, { createContext, useContext, useState, useCallback } from 'react'

interface TransitionContextType {
  isLoggingOut: boolean
  startLogout: () => Promise<void>
}

const TransitionContext = createContext<TransitionContextType>({
  isLoggingOut: false,
  startLogout: async () => {},
})

export function useTransitionContext() {
  return useContext(TransitionContext)
}

export function TransitionProvider({ children }: { children: React.ReactNode }) {
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  const startLogout = useCallback(async () => {
    setIsLoggingOut(true)
    try {
      await fetch('/api/auth/logout', { method: 'POST' }).catch(() => {})
    } finally {
      window.location.replace('/login')
    }
  }, [])

  return (
    <TransitionContext.Provider value={{ isLoggingOut, startLogout }}>
      {children}
    </TransitionContext.Provider>
  )
}
