// Logika inti StellarSplit: bagi rata, memo unik, link SEP-7, cek Horizon testnet.
// Semua pembayaran di Stellar testnet. Tidak ada secret key yang disentuh app ini.

export const HORIZON_TESTNET = 'https://horizon-testnet.stellar.org'
export const TESTNET_PASSPHRASE = 'Test SDF Network ; September 2015'
export const EXPLORER_TX = 'https://stellar.expert/explorer/testnet/tx/'

export interface Participant {
  name: string
  shareXlm: string
  memo: string
  sep7: string
  paid: boolean
  txHash?: string
  paidAt?: string
}

export interface Split {
  id: string
  title: string
  totalXlm: string
  destination: string
  createdAt: string
  participants: Participant[]
}

const STROOPS_PER_XLM = 10_000_000

export function isValidStellarAddress(addr: string): boolean {
  return /^G[A-Z2-7]{55}$/.test(addr.trim())
}

/** Bagi total rata dalam stroop (integer), sisa 1 stroop dibagikan ke peserta awal. */
export function splitShares(totalXlm: number, count: number): string[] {
  const totalStroops = Math.round(totalXlm * STROOPS_PER_XLM)
  const base = Math.floor(totalStroops / count)
  const remainder = totalStroops - base * count
  return Array.from({ length: count }, (_, i) => {
    const stroops = base + (i < remainder ? 1 : 0)
    return formatXlm(stroops / STROOPS_PER_XLM)
  })
}

export function formatXlm(value: number): string {
  return value.toFixed(7).replace(/\.?0+$/, '')
}

function shortId(): string {
  return (
    Date.now().toString(36).slice(-4) +
    Math.random().toString(36).slice(2, 6)
  ).toUpperCase()
}

/** Memo teks Stellar maksimal 28 byte, format SS-<id>-<nomor peserta>. */
export function makeMemo(splitId: string, index: number): string {
  return `SS-${splitId}-${index + 1}`.slice(0, 28)
}

/** Link pembayaran SEP-7 (web+stellar:pay) untuk wallet Stellar. */
export function makeSep7(destination: string, amount: string, memo: string, title: string): string {
  const params = new URLSearchParams({
    destination,
    amount,
    memo,
    memo_type: 'MEMO_TEXT',
    msg: `Patungan: ${title}`.slice(0, 300),
    network_passphrase: TESTNET_PASSPHRASE,
  })
  return `web+stellar:pay?${params.toString()}`
}

export function createSplit(
  title: string,
  totalXlm: number,
  names: string[],
  destination: string,
): Split {
  const id = shortId()
  const shares = splitShares(totalXlm, names.length)
  return {
    id,
    title,
    totalXlm: formatXlm(totalXlm),
    destination: destination.trim(),
    createdAt: new Date().toISOString(),
    participants: names.map((name, i) => {
      const memo = makeMemo(id, i)
      return {
        name,
        shareXlm: shares[i],
        memo,
        sep7: makeSep7(destination.trim(), shares[i], memo, title),
        paid: false,
      }
    }),
  }
}

/**
 * Patungan demo tetap untuk juri: peserta pertama sudah membayar 10 XLM
 * testnet dengan memo SS-DEMO21-1 (tx terverifikasi 21 Des 2026), jadi
 * sekali klik tombol demo lalu cek Horizon langsung menampilkan satu
 * peserta LUNAS dengan bukti tx, tanpa juri perlu wallet. Dua peserta
 * lain menampilkan QR dan link SEP-7 yang bisa dibayar dari wallet
 * testnet mana pun. Alamat penerima adalah wallet testnet contoh,
 * bukan wallet utama siapa pun, dan tidak ada secret di sini.
 */
export const DEMO_DESTINATION =
  'GABC3ZD2YJ5FDT4NMSICP2VT2EVVWRAWFPSE3HWR7RX46DSPNJD2QLZP'

export function createDemoSplit(): Split {
  const id = 'DEMO21'
  const title = 'Demo juri: makan malam bareng'
  const names = ['Andi (sudah lunas)', 'Budi', 'Citra']
  const shares = splitShares(30, names.length)
  return {
    id,
    title,
    totalXlm: formatXlm(30),
    destination: DEMO_DESTINATION,
    createdAt: new Date().toISOString(),
    participants: names.map((name, i) => {
      const memo = makeMemo(id, i)
      return {
        name,
        shareXlm: shares[i],
        memo,
        sep7: makeSep7(DEMO_DESTINATION, shares[i], memo, title),
        paid: false,
      }
    }),
  }
}

interface HorizonPayment {
  type: string
  to?: string
  amount?: string
  asset_type?: string
  transaction_hash: string
  created_at: string
  transaction?: { memo?: string; memo_type?: string }
}

/**
 * Cek Horizon testnet: pembayaran native masuk ke alamat penerima yang
 * memo transaksinya cocok dengan memo peserta dan jumlahnya mencukupi bagian.
 * Mengembalikan salinan split dengan status lunas + tx hash terisi.
 */
export async function checkPayments(split: Split): Promise<Split> {
  const url =
    `${HORIZON_TESTNET}/accounts/${split.destination}/payments` +
    `?order=desc&limit=100&join=transactions`
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Horizon menjawab ${res.status}`)
  const data = (await res.json()) as {
    _embedded: { records: HorizonPayment[] }
  }
  const records = data._embedded.records
  const participants = split.participants.map((p) => {
    if (p.paid) return p
    const hit = records.find(
      (r) =>
        r.type === 'payment' &&
        r.to === split.destination &&
        r.asset_type === 'native' &&
        r.transaction?.memo === p.memo &&
        Number(r.amount ?? 0) >= Number(p.shareXlm),
    )
    return hit
      ? { ...p, paid: true, txHash: hit.transaction_hash, paidAt: hit.created_at }
      : p
  })
  return { ...split, participants }
}
