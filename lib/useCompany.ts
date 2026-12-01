'use client'

import { useEffect, useState } from 'react'
import { COMPANY } from './company'

/** Campi modificabili da /admin/agenzia, salvati in site_translations con chiave "agency.<nome>". */
export const AGENCY_FIELDS = [
  'legalName', 'vatNumber', 'reaNumber', 'address', 'ownerName', 'bio', 'bioEn', 'photo', 'googleUrl',
] as const

export type AgencyField = (typeof AGENCY_FIELDS)[number]
export type Agency = typeof COMPANY & Record<AgencyField, string>

const EMPTY: Agency = { ownerName: '', bio: '', bioEn: '', photo: '', googleUrl: '', ...COMPANY }

export async function fetchAgency(): Promise<Agency> {
  const res = await fetch('/api/translations?lang=it', { cache: 'no-store' })
  const data = (await res.json()) as Record<string, string>
  const out: Agency = { ...EMPTY }
  for (const key of AGENCY_FIELDS) {
    const value = data[`agency.${key}`]
    if (typeof value === 'string') out[key] = value
  }
  return out
}

export function useCompany(): Agency {
  const [agency, setAgency] = useState<Agency>(EMPTY)
  useEffect(() => {
    fetchAgency().then(setAgency).catch(() => {})
  }, [])
  return agency
}
