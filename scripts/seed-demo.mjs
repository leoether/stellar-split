// Seed demo testnet: buat 2 wallet sekali pakai, fund Friendbot, kirim 1
// pembayaran patungan bermemo, lalu verifikasi lewat Horizon payments join
// transactions, persis logika dashboard. Secret key tidak pernah disimpan
// atau dicetak, hanya alamat publik + tx hash yang ditulis ke proof.local.json
// (file itu di-gitignore). Testnet saja, XLM-nya tidak bernilai.
import { Keypair, Horizon, TransactionBuilder, Networks, Operation, Asset, Memo } from '@stellar/stellar-sdk'
import { writeFileSync } from 'node:fs'

const server = new Horizon.Server('https://horizon-testnet.stellar.org')
const payer = Keypair.random()
const receiver = Keypair.random()
const memo = 'SS-DEMO21-1'
const amount = '10'

async function fund(address) {
  const res = await fetch(`https://friendbot.stellar.org/?addr=${address}`)
  if (!res.ok) throw new Error(`Friendbot gagal untuk ${address}: ${res.status}`)
}

await fund(payer.publicKey())
await fund(receiver.publicKey())
console.log('Friendbot OK, payer', payer.publicKey())
console.log('Friendbot OK, receiver', receiver.publicKey())

const account = await server.loadAccount(payer.publicKey())
const tx = new TransactionBuilder(account, {
  fee: '100',
  networkPassphrase: Networks.TESTNET,
})
  .addOperation(Operation.payment({ destination: receiver.publicKey(), asset: Asset.native(), amount }))
  .addMemo(Memo.text(memo))
  .setTimeout(120)
  .build()
tx.sign(payer)
const txHash = Buffer.from(tx.hash()).toString('hex')
const envelope = tx.toXDR()
// POST submit Horizon testnet kadang timeout walau GET cepat, jadi submit
// envelope yang sama diulang (idempoten, hash sama) lalu diverifikasi by hash.
let submitted = false
for (let attempt = 1; attempt <= 3 && !submitted; attempt++) {
  try {
    const res = await fetch('https://horizon-testnet.stellar.org/transactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ tx: envelope }),
      signal: AbortSignal.timeout(45000),
    })
    const body = await res.json().catch(() => ({}))
    console.log(`Submit attempt ${attempt}: HTTP ${res.status}`, body.hash ?? body.title ?? '')
    submitted = res.ok || body.title === 'Transaction Failed'
  } catch (e) {
    console.log(`Submit attempt ${attempt} timeout/error: ${e.name}, cek by hash...`)
  }
  if (!submitted) {
    const check = await fetch(`https://horizon-testnet.stellar.org/transactions/${txHash}`)
    submitted = check.ok
    if (submitted) console.log('Tx ternyata sudah mendarat, hash', txHash)
  }
}
if (!submitted) throw new Error(`Tx ${txHash} tidak mendarat setelah 3 attempt`)
console.log('Payment submitted, tx hash', txHash)

// Verifikasi dengan cara yang sama seperti dashboard (src/lib.ts checkPayments)
const url =
  `https://horizon-testnet.stellar.org/accounts/${receiver.publicKey()}/payments` +
  `?order=desc&limit=100&join=transactions`
const data = await (await fetch(url)).json()
const hit = data._embedded.records.find(
  (r) =>
    r.type === 'payment' &&
    r.to === receiver.publicKey() &&
    r.asset_type === 'native' &&
    r.transaction?.memo === memo &&
    Number(r.amount) >= Number(amount),
)
if (!hit) throw new Error('Pembayaran tidak ketemu di Horizon, verifikasi GAGAL')
console.log('Horizon verification OK, memo cocok, tx', hit.transaction_hash)

writeFileSync(
  new URL('../proof.local.json', import.meta.url),
  JSON.stringify(
    {
      network: 'testnet',
      payer: payer.publicKey(),
      receiver: receiver.publicKey(),
      amountXlm: amount,
      memo,
      txHash: hit.transaction_hash,
      explorer: `https://stellar.expert/explorer/testnet/tx/${hit.transaction_hash}`,
      createdAt: new Date().toISOString(),
    },
    null,
    2,
  ),
)
console.log('Bukti publik ditulis ke proof.local.json (tanpa secret)')
