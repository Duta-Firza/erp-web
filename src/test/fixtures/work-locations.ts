/*
 * Work locations (ORG-04) for the MSW handlers and the Playwright API mock. Relative imports only.
 */
import type { WorkLocation } from '../../api/generated/model'
import { ids } from './index'

function location(
  id: string,
  code: string,
  name: string,
  address: string | null,
  latitude: number,
  longitude: number,
  radiusM: number,
  timezone: WorkLocation['timezone'],
): WorkLocation {
  return {
    id,
    code,
    name,
    address,
    latitude,
    longitude,
    radiusM,
    timezone,
    archivedAt: null,
    createdAt: '2026-12-02T02:00:00Z',
    createdBy: null,
    updatedAt: '2026-12-02T02:00:00Z',
    updatedBy: null,
  }
}

export const workLocationIds = {
  jakarta: '01938000-0000-7000-8000-0000000010a1',
  bekasi: '01938000-0000-7000-8000-0000000010a2',
  makassar: '01938000-0000-7000-8000-0000000010b1',
} as const

/** Locations by company ID: two in DF, one in DF18. A fresh copy each call. */
export function workLocationFixtures(): Map<string, WorkLocation[]> {
  return new Map([
    [
      ids.df,
      [
        location(
          workLocationIds.jakarta,
          'JKT-HQ',
          'Kantor Pusat Jakarta',
          'Jl. Medan Merdeka Barat No. 1, Jakarta Pusat',
          -6.175392,
          106.827153,
          100,
          'Asia/Jakarta',
        ),
        location(
          workLocationIds.bekasi,
          'BKS-WH',
          'Gudang Bekasi',
          null,
          -6.238263,
          106.975573,
          150,
          'Asia/Jakarta',
        ),
      ],
    ],
    [
      ids.df18,
      [
        location(
          workLocationIds.makassar,
          'MKS-01',
          'Kantor Makassar',
          'Jl. Jenderal Sudirman, Makassar',
          -5.147665,
          119.432731,
          100,
          'Asia/Makassar',
        ),
      ],
    ],
  ])
}
