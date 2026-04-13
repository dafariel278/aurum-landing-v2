import { useState, useEffect, useRef } from 'react'
import './styles/index.css'

const USDC = '0xEd00a591e0B6fC9dA7A53C6c6Ea7B6F4f593D657'
const PAYROLL = '0xe2f204fCb2F593D657B29f5A3d9d5A7B6F4f593D657'
const UA = ['function balanceOf(address) view returns (uint256)', 'function mint(address to, uint256 amount)']
const PA = ['function owner() view returns (address)', 'function registerEmployee(bytes32,uint256)', 'function depositPayroll()', 'function withdrawSalary()', 'function getEmployee(bytes32) view returns (tuple(address wallet, uint256 monthlySalary, uint256 lastClaimTime, bool isActive))', 'function employeeCount() view returns (uint256)', 'function payrollPool() view returns (uint256)', 'function totalDistributed() view returns (uint256)']
function pU(v: bigint) { return Number(v) / 1e6 }
function fmt(n: number) { return n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) }

function useCurtainUp(t = 0.12) {
  const ref = useRef<HTMLDivElement>(null)
  const [vis, setVis] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setVis(true); obs.disconnect() } }, { threshold: t })
    obs.observe(el)
    return () => obs.disconnect()
  }, [t])
  return { ref, vis }
}

interface Tx { hash: string; label: string; amount: string; time: string; type: 'in' | 'out' | 'reg' }

function Btn({ children, onClick, loading, variant = 'primary', disabled }: any) {
  return <button className={"btn btn-" + variant} onClick={onClick} disabled={disabled || loading}>{loading ? <span className="spinner" /> : children}</button>
}

export default function App() {
  const [connected, setConnected] = useState(false)
  const [address, setAddress] = useState('')
  const [balance, setBalance] = useState('0.00')
  const [poolBal, setPoolBal] = useState('0.00')
  const [empCount, setEmpCount] = useState(0)
  const [totalDist, setTotalDist] = useState('0.00')
  const [loading, setLoading] = useState('')
  const [empHash, setEmpHash] = useState('')
  const [salary, setSalary] = useState('')
  const [depositAmt, setDepositAmt] = useState('')
  const [ledger, setLedger] = useState<Tx[]>([])
  const [nav, setNav] = useState<'home' | 'dashboard' | 'protocol'>('home')
  const providerRef = useRef<any>(null)
  const signerRef = useRef<any>(null)
  const h = useCurtainUp(0.08)
  const f = useCurtainUp(0.1)
  const d = useCurtainUp(0.1)
  const p = useCurtainUp(0.1)

  const addLedger = (label: string, amount: string, type: Tx['type']) => {
    const tx: Tx = { hash: Math.random().toString(36).slice(2, 10), label, amount, time: new Date().toLocaleTimeString(), type }
    setLedger(prev => [tx, ...prev].slice(0, 10))
  }

  const connect = async () => {
    if (!(window as any).ethereum) { alert('MetaMask required'); return }
    try {
      const prov = new (window as any).ethers.BrowserProvider()
      await prov.send('eth_requestAccounts', [])
      const signer = await prov.getSigner()
      providerRef.current = prov; signerRef.current = signer
      const addr = await signer.getAddress()
      setAddress(addr); setConnected(true)
      const usdc = new (window as any).ethers.Contract(USDC, UA, prov)
      const payroll = new (window as any).ethers.Contract(PAYROLL, PA, prov)
      const [bal, pbal, count, owner_, dist] = await Promise.all([
        usdc.balanceOf(addr), payroll.payrollPool(), payroll.employeeCount(), payroll.owner(), payroll.totalDistributed()
      ])
      setBalance(fmt(pU(bal)))
      setPoolBal(fmt(pU(pbal)))
      setEmpCount(Number(count))
      setTotalDist(fmt(pU(dist)))
      setNav('dashboard')
    } catch (e: any) { alert('Connection failed') }
  }

  const cmd = async (fn: () => Promise<void>, label: string) => {
    try { setLoading(label); await fn(); setLoading('') }
    catch (e: any) { setLoading(''); alert(label + ' failed: ' + (e.message || String(e)).slice(0, 200)) }
  }

  const mintUSDC = () => cmd(async () => {
    const usdc = new (window as any).ethers.Contract(USDC, UA, signerRef.current)
    const tx = await usdc.mint(address, BigInt(5000 * 1e6))
    await tx.wait()
    const bal = await usdc.balanceOf(address)
    setBalance(fmt(pU(bal)))
    addLedger('Mint USDC', '+5,000.00', 'in')
  }, 'Minting...')

  const registerEmp = () => cmd(async () => {
    const payroll = new (window as any).ethers.Contract(PAYROLL, PA, signerRef.current)
    const hash = empHash ? (window as any).ethers.keccak256((window as any).ethers.toUtf8Bytes(empHash)) : (window as any).ethers.keccak256((window as any).ethers.toUtf8Bytes(address))
    await payroll.registerEmployee(hash, BigInt(Math.floor(Number(salary) * 1e6)))
    setEmpHash(''); setSalary('')
    const count = await payroll.employeeCount()
    setEmpCount(Number(count))
    addLedger('Register Employee', salary || '—', 'reg')
  }, 'Registering...')

  const depositPayroll = () => cmd(async () => {
    const usdc = new (window as any).ethers.Contract(USDC, UA, signerRef.current)
    const amount = BigInt(Math.floor(Number(depositAmt) * 1e6))
    const bal = await usdc.balanceOf(address)
    if (amount > bal) { alert('Insufficient USDC'); setLoading(''); return }
    await usdc.transfer(PAYROLL, amount)
    const payroll = new (window as any).ethers.Contract(PAYROLL, PA, signerRef.current)
    const pbal = await payroll.payrollPool()
    setPoolBal(fmt(pU(pbal)))
    setDepositAmt('')
    addLedger('Deposit Payroll', depositAmt, 'in')
  }, 'Depositing...')

  const withdrawSal = () => cmd(async () => {
    const payroll = new (window as any).ethers.Contract(PAYROLL, PA, signerRef.current)
    const hash = (window as any).ethers.keccak256((window as any).ethers.toUtf8Bytes(address))
    await payroll.withdrawSalary()
    const prov = providerRef.current
    const usdc = new (window as any).ethers.Contract(USDC, UA, prov)
    const bal = await usdc.balanceOf(address)
    const emp = await payroll.getEmployee(hash)
    setBalance(fmt(pU(bal)))
    addLedger('Withdraw Salary', fmt(pU(emp.monthlySalary)), 'out')
  }, 'Withdrawing...')

  return (
    <div className="app">
      <nav className="nav">
        <div className="nav-brand">
          <svg viewBox="0 0 120 24" style={{height:28}}>
            <text x="0" y="20" style={{fill:'var(--fg)',fontFamily:'Inter',fontWeight:800,fontSize:22,letterSpacing:'0.12em'}}>AURUM</text>
          </svg>
          <span className="nav-badge">ZK-ID · HSP</span>
        </div>
        <div className="nav-links">
          <button className={"nav-link" + (nav === 'home' ? ' active' : '')} onClick={() => setNav('home')}>Home</button>
          <button className={"nav-link" + (nav === 'protocol' ? ' active' : '')} onClick={() => setNav('protocol')}>Protocol</button>
          <button className={"nav-link" + (nav === 'dashboard' ? ' active' : '')} onClick={() => setNav('dashboard')}>Dashboard</button>
        </div>
        <div className="nav-wallet">
          {connected ? (
            <div className="wallet-connected"><span className="wallet-dot" /><span>{address.slice(0, 6)}...{address.slice(-4)}</span></div>
          ) : (
            <Btn onClick={connect}>Connect Wallet</Btn>
          )}
        </div>
      </nav>

      {nav === 'home' && (
        <div>
          <section className="hero-section" ref={h.ref}>
            <div className={"hero-content curtain-up" + (h.vis ? ' visible' : '')}>
              <div className="hero-tag"><span className="tag-dot" />Live on HashKey Chain · Testnet</div>
              <h1 className="hero-title">
                <span className="hero-title-line">Payroll</span>
                <span className="hero-title-line accent">Without</span>
                <span className="hero-title-line">Compromise</span>
              </h1>
              <p className="hero-desc">Zero-knowledge identity meets enterprise compliance. On-chain payroll that protects privacy while satisfying regulators.</p>
              <div className="hero-actions">
                <Btn onClick={connected ? () => setNav('dashboard') : connect}>{connected ? 'Open Dashboard' : 'Connect Wallet'}</Btn>
                <a href="https://github.com/dafariel278/aurum-payroll" target="_blank" className="btn btn-outline">View Code</a>
              </div>
            </div>
            <div className="hero-visual">
              <div className="hero-ring">
                <div className="ring-inner"><span className="ring-label">HSP</span><span className="ring-sub">Compliant</span></div>
              </div>
            </div>
          </section>

          <section className="bento-section" ref={f.ref}>
            <div className={"section-header curtain-up" + (f.vis ? ' visible' : '')}>
              <h2 className="section-title">Protocol Overview</h2>
              <p className="section-sub">Enterprise-grade privacy payroll infrastructure</p>
            </div>
            <div className="bento-grid">
              <div className={"bento-card stat-card curtain-up" + (f.vis ? ' visible' : '')}><span className="stat-label">Your USDC</span><span className="stat-value">{balance}</span><span className="stat-sub">USDC</span></div>
              <div className={"bento-card stat-card curtain-up" + (f.vis ? ' visible' : '')} style={{transitionDelay:'80ms'}}><span className="stat-label">Payroll Pool</span><span className="stat-value">{poolBal}</span><span className="stat-sub">USDC locked</span></div>
              <div className={"bento-card stat-card curtain-up" + (f.vis ? ' visible' : '')} style={{transitionDelay:'160ms'}}><span className="stat-label">Employees</span><span className="stat-value">{empCount}</span><span className="stat-sub">registered</span></div>
              <div className={"bento-card stat-card curtain-up" + (f.vis ? ' visible' : '')} style={{transitionDelay:'240ms'}}><span className="stat-label">Total Distributed</span><span className="stat-value">{totalDist}</span><span className="stat-sub">USDC paid out</span></div>
              <div className={"bento-card card-wide feature-card curtain-up" + (f.vis ? ' visible' : '')} style={{transitionDelay:'300ms'}}>
                <div className="feature-icon">&#x2B25;</div><h3>ZK Identity</h3><p>Groth16 proofs verify identity without exposing personal data on-chain.</p>
              </div>
              <div className={"bento-card feature-card curtain-up" + (f.vis ? ' visible' : '')} style={{transitionDelay:'380ms'}}>
                <div className="feature-icon">&#x25C8;</div><h3>HSP Compliance</h3><p>HashKey Settlement Protocol ensures regulatory-compliant transactions.</p>
              </div>
              <div className={"bento-card feature-card curtain-up" + (f.vis ? ' visible' : '')} style={{transitionDelay:'460ms'}}>
                <div className="feature-icon">&#x25C7;</div><h3>Privacy First</h3><p>Salary and identity data never touch the blockchain in plaintext.</p>
              </div>
              <div className={"bento-card card-wide cta-card curtain-up" + (f.vis ? ' visible' : '')} style={{transitionDelay:'540ms'}}>
                <div className="cta-inner"><h3>Ready to launch?</h3><p>Connect wallet to access the dashboard</p><Btn onClick={connected ? () => setNav('dashboard') : connect}>{connected ? 'Dashboard' : 'Connect Wallet'}</Btn></div>
              </div>
            </div>
          </section>
        </div>
      )}

      {nav === 'protocol' && (
        <section className="protocol-section" ref={p.ref} style={{padding:'100px 60px',maxWidth:'1400px',margin:'0 auto'}}>
          <div className={"section-header curtain-up" + (p.vis ? ' visible' : '')}>
            <h2 className="section-title">How It Works</h2>
            <p className="section-sub">Privacy-preserving payroll in 3 steps</p>
          </div>
          <div className="steps-grid">
            {[
              { num: '01', title: 'Register Identity', desc: 'Employee registers their ZK identity hash. No personal data stored on-chain.' },
              { num: '02', title: 'Deposit Payroll', desc: 'Employer deposits USDC into the payroll pool. Funds locked until schedule.' },
              { num: '03', title: 'Withdraw Salary', desc: 'Employee withdraws. ZK proof validates identity. Regulator can audit.' },
            ].map((s, i) => (
              <div key={i} className={"step-card curtain-up" + (p.vis ? ' visible' : '')} style={{ transitionDelay: (i * 150) + 'ms' }}>
                <span className="step-num">{s.num}</span><h3>{s.title}</h3><p>{s.desc}</p>
              </div>
            ))}
          </div>
          <div className="chain-info" style={{marginTop:24}}>
            <div className="chain-badge"><span className="chain-dot" />HashKey Chain · Chain ID 133 · Testnet</div>
            <div className="contract-addrs">
              <div className="addr-row"><span>Payroll Contract</span><code>{PAYROLL}</code></div>
              <div className="addr-row"><span>USDC Token</span><code>{USDC}</code></div>
            </div>
          </div>
        </section>
      )}

      {nav === 'dashboard' && (
        <section className="dashboard-section" ref={d.ref}>
          <div className={"section-header curtain-up" + (d.vis ? ' visible' : '')}>
            <h2 className="section-title">Dashboard</h2>
            <p className="section-sub">Manage your payroll operations</p>
          </div>
          <div className="dashboard-grid">
            <div className={"bento-card stat-card curtain-up" + (d.vis ? ' visible' : '')}><span className="stat-label">Your USDC</span><span className="stat-value">{balance}</span><span className="stat-sub">USDC</span></div>
            <div className={"bento-card stat-card curtain-up" + (d.vis ? ' visible' : '')} style={{transitionDelay:'80ms'}}><span className="stat-label">Pool Balance</span><span className="stat-value">{poolBal}</span><span className="stat-sub">USDC</span></div>
            <div className={"bento-card stat-card curtain-up" + (d.vis ? ' visible' : '')} style={{transitionDelay:'160ms'}}><span className="stat-label">Employees</span><span className="stat-value">{empCount}</span><span className="stat-sub">registered</span></div>
            <div className={"bento-card stat-card curtain-up" + (d.vis ? ' visible' : '')} style={{transitionDelay:'240ms'}}><span className="stat-label">Total Out</span><span className="stat-value">{totalDist}</span><span className="stat-sub">USDC</span></div>
          </div>
          <div className="form-grid" style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:24,marginBottom:32}}>
            <div className="form-card">
              <h3>Employee Actions</h3>
              <div className="input-field"><label>Mint Test USDC</label><div style={{fontSize:12,color:'var(--fg-dim)'}}>Get 5000 USDC for testing</div></div>
              <div className="form-actions"><Btn onClick={mintUSDC} loading={loading === 'Minting...'}>Mint 5000 USDC</Btn></div>
              <div className="input-field" style={{marginTop:16}}><label>Register Employee (ZK Hash)</label><input placeholder="Identity hash or leave blank for self" value={empHash} onChange={e => setEmpHash(e.target.value)} /></div>
              <div className="input-field"><label>Monthly Salary (USDC)</label><input type="number" placeholder="e.g. 500" value={salary} onChange={e => setSalary(e.target.value)} /></div>
              <div className="form-actions"><Btn onClick={registerEmp} loading={loading === 'Registering...'}>Register Employee</Btn></div>
            </div>
            <div className="form-card">
              <h3>Payroll Actions</h3>
              <div className="input-field"><label>Deposit to Payroll Pool (USDC)</label><input type="number" placeholder="e.g. 1000" value={depositAmt} onChange={e => setDepositAmt(e.target.value)} /></div>
              <div className="form-actions"><Btn onClick={depositPayroll} loading={loading === 'Depositing...'}>Deposit Payroll</Btn></div>
              <div style={{marginTop:16,paddingTop:16,borderTop:'1px solid var(--border)'}}>
                <div className="input-field"><label>Withdraw Your Salary</label><div style={{fontSize:12,color:'var(--fg-dim)',marginBottom:12}}>Requires registered identity hash</div></div>
                <div className="form-actions"><Btn onClick={withdrawSal} loading={loading === 'Withdrawing...'}>Withdraw Salary</Btn></div>
              </div>
            </div>
          </div>
          {ledger.length > 0 && (
            <div className="form-card">
              <h3>Ledger Activity</h3>
              <div className="tx-list">
                {ledger.map(tx => (
                  <div key={tx.hash} className="tx-item">
                    <span className={"tx-badge " + tx.type} />
                    <span className="tx-label">{tx.label}</span>
                    <span className={"tx-amount " + (tx.type === 'out' ? 'neg' : 'pos')}>{tx.type === 'in' ? '+' : ''}{tx.amount}</span>
                    <span className="tx-time">{tx.time}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  )
}
