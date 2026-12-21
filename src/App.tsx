import { useCallback, useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import {
  createSplit,
  createDemoSplit,
  checkPayments,
  isValidStellarAddress,
  EXPLORER_TX,
  type Split,
} from './lib'

const STORAGE_KEY = 'stellar-split-splits-v1'

function loadSplits(): Split[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Split[]) : []
  } catch {
    return []
  }
}

function QrImage({ value }: { value: string }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    QRCode.toDataURL(value, { width: 180, margin: 1 })
      .then(setSrc)
      .catch(() => setSrc(''))
  }, [value])
  return src ? <img className="qr" src={src} alt="QR bayar SEP-7" /> : <div className="qr" />
}

export default function App() {
  const [splits, setSplits] = useState<Split[]>(loadSplits)
  const [activeId, setActiveId] = useState<string>('')
  const [title, setTitle] = useState('')
  const [total, setTotal] = useState('')
  const [names, setNames] = useState('')
  const [destination, setDestination] = useState('')
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [copied, setCopied] = useState('')
  const checking = useRef(false)

  const active = splits.find((s) => s.id === activeId) ?? splits[0]

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(splits))
  }, [splits])

  const refresh = useCallback(
    async (split: Split, silent = false) => {
      if (checking.current) return
      checking.current = true
      if (!silent) setStatus('Mengecek Horizon testnet...')
      try {
        const updated = await checkPayments(split)
        setSplits((prev) => prev.map((s) => (s.id === updated.id ? updated : s)))
        const paidCount = updated.participants.filter((p) => p.paid).length
        setStatus(
          `Cek Horizon selesai ${new Date().toLocaleTimeString('id-ID')}: ` +
            `${paidCount}/${updated.participants.length} lunas.`,
        )
      } catch (e) {
        setStatus(`Gagal cek Horizon: ${e instanceof Error ? e.message : 'jaringan'}. Coba lagi.`)
      } finally {
        checking.current = false
      }
    },
    [],
  )

  // Polling otomatis tiap 15 detik selama masih ada yang belum lunas.
  useEffect(() => {
    if (!active || active.participants.every((p) => p.paid)) return
    const timer = setInterval(() => void refresh(active, true), 15000)
    return () => clearInterval(timer)
  }, [active, refresh])

  function handleCreate(e: React.FormEvent) {
    e.preventDefault()
    const nameList = names.split(/[\n,]/).map((n) => n.trim()).filter(Boolean)
    const totalNum = Number(total)
    if (!title.trim()) return setError('Judul patungan wajib diisi.')
    if (!Number.isFinite(totalNum) || totalNum <= 0) return setError('Total XLM harus angka di atas 0.')
    if (nameList.length < 2) return setError('Isi minimal 2 nama peserta, satu per baris.')
    if (!isValidStellarAddress(destination))
      return setError('Alamat penerima harus alamat Stellar testnet valid (diawali G, 56 karakter).')
    setError('')
    const split = createSplit(title.trim(), totalNum, nameList, destination)
    setSplits((prev) => [split, ...prev])
    setActiveId(split.id)
    setStatus(`Patungan "${split.title}" dibuat. Bagikan QR atau link SEP-7 ke tiap peserta.`)
  }

  function loadJudgeDemo() {
    const demo = createDemoSplit()
    setSplits((prev) => [demo, ...prev.filter((s) => s.id !== demo.id)])
    setActiveId(demo.id)
    setError('')
    setStatus('Demo juri dimuat, mengecek Horizon testnet...')
    void refresh(demo)
  }

  function fillExample() {
    setTitle('Makan malam bareng')
    setTotal('30')
    setNames('Andi\nBudi\nCitra')
    setError('')
    setStatus('Contoh terisi. Tempel alamat penerima testnet kamu, lalu buat patungan.')
  }

  function exportJson() {
    const blob = new Blob([JSON.stringify(splits, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'stellar-split-export.json'
    a.click()
    URL.revokeObjectURL(url)
  }

  async function copyLink(link: string, memo: string) {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(memo)
      setTimeout(() => setCopied(''), 2000)
    } catch {
      setStatus('Clipboard ditolak browser, salin linknya manual dari tombol buka wallet.')
    }
  }

  const paidTotal = active
    ? active.participants.filter((p) => p.paid).reduce((sum, p) => sum + Number(p.shareXlm), 0)
    : 0
  const progress = active ? Math.min(100, (paidTotal / Number(active.totalXlm)) * 100) : 0

  return (
    <main>
      <header>
        <h1>StellarSplit</h1>
        <p>
          Patungan tanpa ribet: buat patungan, tiap peserta dapat QR dan link bayar XLM
          testnet dengan memo unik, dashboard menandai lunas otomatis dari Horizon.
        </p>
        <p className="badge">Stellar testnet saja, XLM gratis dari Friendbot</p>
        <div className="row">
          <button type="button" onClick={loadJudgeDemo}>
            Demo juri satu klik
          </button>
          <span>
            Langsung memuat patungan contoh 30 XLM, peserta pertama sudah lunas
            on-chain dan terbukti dari Horizon, tanpa perlu wallet.
          </span>
        </div>
      </header>

      <section className="card">
        <h2>Buat patungan</h2>
        <form onSubmit={handleCreate}>
          <label>
            Judul
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Makan malam bareng" />
          </label>
          <label>
            Total (XLM testnet)
            <input value={total} onChange={(e) => setTotal(e.target.value)} inputMode="decimal" placeholder="30" />
          </label>
          <label>
            Nama peserta (satu per baris)
            <textarea value={names} onChange={(e) => setNames(e.target.value)} rows={4} placeholder={'Andi\nBudi\nCitra'} />
          </label>
          <label>
            Alamat penerima testnet (G...)
            <input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="G..." spellCheck={false} />
          </label>
          {error && <p className="error">{error}</p>}
          <div className="row">
            <button type="submit">Buat patungan</button>
            <button type="button" className="ghost" onClick={fillExample}>Isi contoh</button>
          </div>
        </form>
      </section>

      {splits.length > 0 && (
        <section className="card">
          <div className="row wrap">
            <h2>Dashboard</h2>
            <select value={active?.id ?? ''} onChange={(e) => setActiveId(e.target.value)}>
              {splits.map((s) => (
                <option key={s.id} value={s.id}>{s.title} ({s.totalXlm} XLM)</option>
              ))}
            </select>
            <button type="button" className="ghost" onClick={() => active && void refresh(active)}>
              Cek Horizon sekarang
            </button>
            <button type="button" className="ghost" onClick={exportJson}>Ekspor JSON</button>
          </div>
          {status && <p className="status">{status}</p>}
          {active && (
            <>
              <p>
                Terkumpul <strong>{paidTotal.toFixed(7).replace(/\.?0+$/, '')} / {active.totalXlm} XLM</strong>{' '}
                ke <code>{active.destination.slice(0, 8)}...{active.destination.slice(-4)}</code>
              </p>
              <div className="progress"><div style={{ width: `${progress}%` }} /></div>
              <div className="grid">
                {active.participants.map((p) => (
                  <article key={p.memo} className={p.paid ? 'person paid' : 'person'}>
                    <h3>{p.name}</h3>
                    <p className="share">{p.shareXlm} XLM</p>
                    <p>Memo: <code>{p.memo}</code></p>
                    {p.paid ? (
                      <>
                        <p className="lunas">LUNAS</p>
                        {p.txHash && (
                          <p>
                            <a href={EXPLORER_TX + p.txHash} target="_blank" rel="noreferrer">
                              Bukti tx {p.txHash.slice(0, 10)}...
                            </a>
                          </p>
                        )}
                      </>
                    ) : (
                      <>
                        <QrImage value={p.sep7} />
                        <p className="belum">Belum bayar, scan QR dengan wallet Stellar testnet</p>
                        <div className="row">
                          <a className="button" href={p.sep7}>Buka wallet</a>
                          <button type="button" className="ghost" onClick={() => void copyLink(p.sep7, p.memo)}>
                            {copied === p.memo ? 'Tersalin' : 'Salin link SEP-7'}
                          </button>
                        </div>
                      </>
                    )}
                  </article>
                ))}
              </div>
            </>
          )}
        </section>
      )}

      <footer>
        <p>
          Cara kerja: pembayaran masuk dicocokkan dari memo transaksi di Horizon testnet,
          jadi memo tidak boleh diubah saat membayar. Data tersimpan lokal di browser ini.
        </p>
      </footer>
    </main>
  )
}
