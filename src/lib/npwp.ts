/** NPWP for display: 15 digits as `01.234.567.8-901.000`, 16 digits in groups of four. */
export function formatTaxId(taxId: string): string {
  const digits = taxId.replace(/\D/g, '')
  if (digits.length === 15) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}.${digits.slice(8, 9)}-${digits.slice(9, 12)}.${digits.slice(12)}`
  }
  if (digits.length === 16) return digits.replace(/(\d{4})(?=\d)/g, '$1 ')
  return taxId
}

/** NPWP input with dots, dashes and spaces stripped, as the API stores it. */
export function normalizeTaxId(input: string): string {
  return input.replace(/[.\-\s]/g, '')
}
