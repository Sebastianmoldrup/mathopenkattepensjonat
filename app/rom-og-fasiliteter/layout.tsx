import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { getActivePricing } from '@/lib/booking/pricing'

export const metadata: Metadata = {
  title: 'Rom og fasiliteter – Kattepensjonat i Bergen | Mathopen',
  description:
    `Se våre romtyper hos Mathopen Kattepensjonat i Bergen – standard, senior & comfort og suite. Store, trygge og komfortable rom fra ${getActivePricing().standard.low[1]} kr/døgn.`,
}

export default function Layout({ children }: { children: ReactNode }) {
  return <>{children}</>
}
