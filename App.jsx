import { useState, useEffect, useCallback } from "react";
import { getSigner, getContract, short, tsToDate } from "./utils/ethers";

// ─── Wallet Connect ───────────────────────────────────────────────────────────
function WalletBtn({ address, onConnect }) {
  const connect = async () => {
    try {
      const signer = await getSigner();
      onConnect(await signer.getAddress());
    } catch (e) { alert(e.message); }
  };

  useEffect(() => {
    if (window.ethereum) {
      window.ethereum.request({ method: "eth_accounts" }).then(a => {
        if (a[0]) onConnect(a[0]);
      });
      window.ethereum.on("accountsChanged", a => onConnect(a[0] || ""));
    }
  }, []);

  return address
    ? <button className="wallet-btn connected">● {short(address)}</button>
    : <button className="wallet-btn" onClick={connect}>Connect MetaMask</button>;
}

// ─── My Properties ────────────────────────────────────────────────────────────
function MyProperties({ address }) {
  const [props, setProps]     = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchId, setSearch] = useState("");
  const [found, setFound]     = useState(null);
  const [err, setErr]         = useState("");

  const load = useCallback(async () => {
    if (!address) return;
    setLoading(true); setErr("");
    try {
      const s = await getSigner();
      const c = await getContract(s);
      const list = await c.getMyProperties(address);
      setProps(list.map(p => ({
        id: Number(p.id), name: p.name, location: p.location,
        area: Number(p.areaSqFt), cid: p.ipfsCID, owner: p.owner,
        registeredAt: Number(p.registeredAt)
      })));
    } catch (e) { setErr(e.reason || e.message); }
    finally { setLoading(false); }
  }, [address]);

  useEffect(() => { load(); }, [load]);

  const search = async () => {
    if (!searchId) return;
    setErr(""); setFound(null);
    try {
      const s = await getSigner();
      const c = await getContract(s);
      const p = await c.getProperty(parseInt(searchId));
      setFound({ id: Number(p.id), name: p.name, location: p.location,
        area: Number(p.areaSqFt), cid: p.ipfsCID, owner: p.owner,
        registeredAt: Number(p.registeredAt) });
    } catch { setErr("Property not found."); }
  };

  return (
    <div>
      <div className="card">
        <div className="card-title">Search by Property ID</div>
        <div className="card-subtitle">Look up any registered property by its ID.</div>
        <div style={{ display:"flex", gap:10 }}>
          <input className="form-input" type="number" placeholder="e.g. 1"
            value={searchId} onChange={e => setSearch(e.target.value)} style={{ flex:1 }} />
          <button className="btn btn-outline" onClick={search}>Search</button>
        </div>
        {err && <div className="alert alert-error mt-4">{err}</div>}
        {found && <div className="mt-4" style={{ borderTop:"1px solid #f0f0f0", paddingTop:16 }}><PropCard p={found}/></div>}
      </div>

      <div className="card">
        <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
          <div>
            <div className="card-title">My Properties</div>
            <div className="card-subtitle">Properties owned by your wallet.</div>
          </div>
          <button className="btn btn-outline btn-sm" onClick={load} disabled={loading}>
            {loading ? "Loading..." : "Refresh"}
          </button>
        </div>
        {!loading && props.length === 0 && (
          <div style={{ textAlign:"center", padding:"40px 0", color:"#888" }}>
            <div style={{ fontSize:36, marginBottom:8 }}>🏠</div>
            No properties registered to your wallet yet.
          </div>
        )}
        <div className="prop-grid">
          {props.map(p => <PropCard key={p.id} p={p} />)}
        </div>
      </div>
    </div>
  );
}

function PropCard({ p }) {
  return (
    <div className="prop-card">
      <div className="prop-id">Property #{p.id}</div>
      <div className="prop-name">{p.name}</div>
      <div className="prop-loc">{p.location} · {p.area.toLocaleString()} sq.ft.</div>
      <div style={{ marginBottom:8 }}><span className="badge badge-green">Registered</span></div>
      <div className="prop-owner">{p.owner}</div>
      <div className="text-muted mt-3">Registered: {tsToDate(p.registeredAt)}</div>
      {p.cid && <div className="mono mt-3">CID: {p.cid.slice(0,20)}...</div>}
    </div>
  );
}

// ─── Register Property ────────────────────────────────────────────────────────
function RegisterProperty({ address }) {
  const [form, setForm] = useState({ name:"", location:"", area:"", cid:"", owner: address || "" });
  const [loading, setLoading] = useState(false);
  const [status, setStatus]   = useState(null);

  useEffect(() => { setForm(f => ({ ...f, owner: address || "" })); }, [address]);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const submit = async e => {
    e.preventDefault();
    setLoading(true); setStatus(null);
    try {
      const s = await getSigner();
      const c = await getContract(s);
      setStatus({ t:"info", m:"Waiting for MetaMask confirmation..." });
      const tx = await c.registerProperty(
        form.name, form.location, parseInt(form.area),
        form.cid || "", form.owner
      );
      setStatus({ t:"info", m:"Transaction submitted, waiting for confirmation..." });
      const r = await tx.wait();
      setStatus({ t:"success", m:`Property registered! Tx: ${r.hash.slice(0,20)}...` });
      setForm({ name:"", location:"", area:"", cid:"", owner: address || "" });
    } catch (e) {
      setStatus({ t:"error", m: e.reason || e.message });
    } finally { setLoading(false); }
  };

  return (
    <div className="card">
      <div className="card-title">Register New Property</div>
      <div className="card-subtitle">Only admin (deployer account) can register. Fill all details and submit.</div>

      {status && <div className={`alert alert-${status.t === "error" ? "error" : status.t === "success" ? "success" : "info"}`}>{status.m}</div>}

      <form onSubmit={submit}>
        <div className="form-group">
          <label className="form-label">Property Name</label>
          <input className="form-input" placeholder="e.g. My House" value={form.name}
            onChange={e => set("name", e.target.value)} required />
        </div>
        <div className="form-group">
          <label className="form-label">Location / Survey Number</label>
          <input className="form-input" placeholder="e.g. Sy.No. 45/2, Mysuru, Karnataka"
            value={form.location} onChange={e => set("location", e.target.value)} required />
        </div>
        <div className="row">
          <div className="form-group">
            <label className="form-label">Area (sq.ft.)</label>
            <input className="form-input" type="number" placeholder="e.g. 1200"
              value={form.area} onChange={e => set("area", e.target.value)} required min="1" />
          </div>
          <div className="form-group">
            <label className="form-label">Owner Wallet Address</label>
            <input className="form-input" placeholder="0x..."
              value={form.owner} onChange={e => set("owner", e.target.value)} required />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">IPFS Document CID <span style={{ fontWeight:400, color:"#aaa" }}>(optional for prototype)</span></label>
          <input className="form-input" placeholder="QmXxx... or leave blank"
            value={form.cid} onChange={e => set("cid", e.target.value)} />
        </div>
        <button className="btn btn-primary btn-full" type="submit" disabled={loading}>
          {loading ? <><span className="spinner"></span> Processing...</> : "Register on Blockchain"}
        </button>
      </form>
    </div>
  );
}

// ─── Transfer Ownership ───────────────────────────────────────────────────────
function TransferOwnership() {
  const [form, setForm]     = useState({ id:"", to:"", reason:"Sale" });
  const [history, setHist]  = useState([]);
  const [histId, setHistId] = useState("");
  const [loading, setLoad]  = useState(false);
  const [status, setStatus] = useState(null);
  const reasons = ["Sale","Gift","Court Order","Auction","Government Acquisition"];

  const transfer = async e => {
    e.preventDefault();
    setLoad(true); setStatus(null);
    try {
      const s = await getSigner();
      const c = await getContract(s);
      setStatus({ t:"info", m:"Waiting for MetaMask..." });
      const tx = await c.transferOwnership(parseInt(form.id), form.to, form.reason);
      setStatus({ t:"info", m:"Transaction submitted..." });
      const r = await tx.wait();
      setStatus({ t:"success", m:`Transferred! Tx: ${r.hash.slice(0,20)}...` });
      setForm({ id:"", to:"", reason:"Sale" });
    } catch (e) { setStatus({ t:"error", m: e.reason || e.message }); }
    finally { setLoad(false); }
  };

  const fetchHistory = async () => {
    if (!histId) return;
    try {
      const s = await getSigner();
      const c = await getContract(s);
      const h = await c.getTransferHistory(parseInt(histId));
      setHist(h.map(r => ({ from:r.from, to:r.to, reason:r.reason, ts:Number(r.timestamp) })));
    } catch (e) { setStatus({ t:"error", m: e.reason || e.message }); }
  };

  return (
    <div>
      <div className="card">
        <div className="card-title">Transfer Property Ownership</div>
        <div className="card-subtitle">Only the current owner can transfer. Smart contract verifies automatically.</div>
        {status && <div className={`alert alert-${status.t === "error" ? "error" : status.t === "success" ? "success" : "info"}`}>{status.m}</div>}
        <form onSubmit={transfer}>
          <div className="row">
            <div className="form-group">
              <label className="form-label">Property ID</label>
              <input className="form-input" type="number" placeholder="e.g. 1"
                value={form.id} onChange={e => setForm(f => ({ ...f, id:e.target.value }))} required />
            </div>
            <div className="form-group">
              <label className="form-label">Reason</label>
              <select className="form-input" value={form.reason}
                onChange={e => setForm(f => ({ ...f, reason:e.target.value }))}>
                {reasons.map(r => <option key={r}>{r}</option>)}
              </select>
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">New Owner Wallet Address</label>
            <input className="form-input" placeholder="0x..."
              value={form.to} onChange={e => setForm(f => ({ ...f, to:e.target.value }))} required />
          </div>
          <div className="alert alert-warning">This action is irreversible once confirmed on the blockchain.</div>
          <button className="btn btn-danger btn-full" type="submit" disabled={loading}>
            {loading ? <><span className="spinner"></span> Transferring...</> : "Transfer Ownership"}
          </button>
        </form>
      </div>

      <div className="card">
        <div className="card-title">Transfer History</div>
        <div className="card-subtitle">Full ownership audit trail of any property.</div>
        <div style={{ display:"flex", gap:10, marginBottom:20 }}>
          <input className="form-input" type="number" placeholder="Property ID"
            value={histId} onChange={e => setHistId(e.target.value)} style={{ flex:1 }} />
          <button className="btn btn-outline" onClick={fetchHistory}>Fetch</button>
        </div>
        {history.length > 0 && (
          <div style={{ overflowX:"auto" }}>
            <table className="table">
              <thead><tr><th>#</th><th>From</th><th>To</th><th>Reason</th><th>Date</th></tr></thead>
              <tbody>
                {history.map((r,i) => (
                  <tr key={i}>
                    <td>{i+1}</td>
                    <td><span className="mono">{r.from.slice(0,10)}...</span></td>
                    <td><span className="mono">{r.to.slice(0,10)}...</span></td>
                    <td><span className="badge badge-blue">{r.reason}</span></td>
                    <td className="text-muted">{tsToDate(r.ts)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Inheritance ──────────────────────────────────────────────────────────────
function Inheritance() {
  const [tab, setTab]       = useState("nominee");
  const [loading, setLoad]  = useState(false);
  const [status, setStatus] = useState(null);
  const rels = ["Son","Daughter","Spouse","Father","Mother","Brother","Sister","Other"];

  // Nominee form
  const [nf, setNf] = useState({ id:"", wallet:"", name:"", relation:"Son" });

  // Will form
  const [wf, setWf]   = useState({ id:"", cid:"" });
  const [wHeirs, setWH] = useState([{ wallet:"", name:"", share:"", relation:"" }]);

  // Execute form
  const [ef, setEf]   = useState({ id:"" });
  const [eHeirs, setEH] = useState([{ wallet:"", name:"", share:"", relation:"" }]);

  const msg = (t, m) => setStatus({ t, m });
  const upH = (setter, i, k, v) => setter(h => h.map((x, j) => j === i ? { ...x, [k]:v } : x));
  const addH = setter => setter(h => [...h, { wallet:"", name:"", share:"", relation:"" }]);

  const assignNominee = async e => {
    e.preventDefault(); setLoad(true); setStatus(null);
    try {
      const s = await getSigner(); const c = await getContract(s);
      msg("info","Waiting for MetaMask...");
      const tx = await c.assignNominee(parseInt(nf.id), nf.wallet, nf.name, nf.relation);
      await tx.wait();
      msg("success",`Nominee assigned for Property #${nf.id}`);
      setNf({ id:"", wallet:"", name:"", relation:"Son" });
    } catch (e) { msg("error", e.reason || e.message); }
    finally { setLoad(false); }
  };

  const uploadWill = async e => {
    e.preventDefault(); setLoad(true); setStatus(null);
    const total = wHeirs.reduce((s,h) => s + parseInt(h.share||0), 0);
    if (total !== 100) { msg("error",`Shares must total 100%. Currently: ${total}%`); setLoad(false); return; }
    try {
      const s = await getSigner(); const c = await getContract(s);
      msg("info","Waiting for MetaMask...");
      const tx = await c.uploadWill(
        parseInt(wf.id), wf.cid,
        wHeirs.map(h=>h.wallet), wHeirs.map(h=>h.name),
        wHeirs.map(h=>parseInt(h.share)), wHeirs.map(h=>h.relation)
      );
      await tx.wait();
      msg("success",`Will registered for Property #${wf.id}`);
    } catch (e) { msg("error", e.reason || e.message); }
    finally { setLoad(false); }
  };

  const execute = async e => {
    e.preventDefault(); setLoad(true); setStatus(null);
    const heirs = eHeirs.filter(h => h.wallet);
    if (heirs.length > 0) {
      const total = heirs.reduce((s,h) => s + parseInt(h.share||0), 0);
      if (total !== 100) { msg("error",`Shares must total 100%. Currently: ${total}%`); setLoad(false); return; }
    }
    try {
      const s = await getSigner(); const c = await getContract(s);
      msg("info","Waiting for MetaMask...");
      const tx = await c.executeInheritance(
        parseInt(ef.id),
        heirs.map(h=>h.wallet), heirs.map(h=>h.name),
        heirs.map(h=>parseInt(h.share||0)), heirs.map(h=>h.relation)
      );
      await tx.wait();
      msg("success",`Inheritance executed for Property #${ef.id}!`);
    } catch (e) { msg("error", e.reason || e.message); }
    finally { setLoad(false); }
  };

  return (
    <div>
      <div className="tabs">
        {[["nominee","Assign Nominee"],["will","Upload Will"],["execute","Execute Inheritance (Admin)"]].map(([k,l]) => (
          <button key={k} className={`tab ${tab===k?"active":""}`} onClick={() => { setTab(k); setStatus(null); }}>{l}</button>
        ))}
      </div>

      {status && <div className={`alert alert-${status.t==="error"?"error":status.t==="success"?"success":"info"}`}>{status.m}</div>}

      {tab === "nominee" && (
        <div className="card">
          <div className="card-title">Assign Nominee</div>
          <div className="card-subtitle">Nominee receives property automatically when inheritance is executed.</div>
          <form onSubmit={assignNominee}>
            <div className="form-group">
              <label className="form-label">Property ID</label>
              <input className="form-input" type="number" placeholder="e.g. 1"
                value={nf.id} onChange={e => setNf(f=>({...f,id:e.target.value}))} required />
            </div>
            <div className="form-group">
              <label className="form-label">Nominee Wallet Address</label>
              <input className="form-input" placeholder="0x..."
                value={nf.wallet} onChange={e => setNf(f=>({...f,wallet:e.target.value}))} required />
            </div>
            <div className="row">
              <div className="form-group">
                <label className="form-label">Nominee Full Name</label>
                <input className="form-input" placeholder="e.g. Rahul Kumar"
                  value={nf.name} onChange={e => setNf(f=>({...f,name:e.target.value}))} required />
              </div>
              <div className="form-group">
                <label className="form-label">Relation</label>
                <select className="form-input" value={nf.relation} onChange={e => setNf(f=>({...f,relation:e.target.value}))}>
                  {rels.map(r => <option key={r}>{r}</option>)}
                </select>
              </div>
            </div>
            <button className="btn btn-primary btn-full" disabled={loading}>
              {loading ? <><span className="spinner"></span> Saving...</> : "Assign Nominee"}
            </button>
          </form>
        </div>
      )}

      {tab === "will" && (
        <div className="card">
          <div className="card-title">Upload Will</div>
          <div className="card-subtitle">Register IPFS CID of will and specify heirs. Shares must total 100%.</div>
          <form onSubmit={uploadWill}>
            <div className="row">
              <div className="form-group">
                <label className="form-label">Property ID</label>
                <input className="form-input" type="number" placeholder="1"
                  value={wf.id} onChange={e => setWf(f=>({...f,id:e.target.value}))} required />
              </div>
              <div className="form-group">
                <label className="form-label">Will IPFS CID</label>
                <input className="form-input" placeholder="QmXxx..."
                  value={wf.cid} onChange={e => setWf(f=>({...f,cid:e.target.value}))} required />
              </div>
            </div>
            <div style={{ fontWeight:600, fontSize:14, marginBottom:10 }}>Heirs</div>
            {wHeirs.map((h,i) => (
              <div key={i} className="heir-box">
                <div className="row">
                  <div className="form-group"><label className="form-label">Wallet</label>
                    <input className="form-input" placeholder="0x..." value={h.wallet} onChange={e=>upH(setWH,i,"wallet",e.target.value)} /></div>
                  <div className="form-group"><label className="form-label">Name</label>
                    <input className="form-input" value={h.name} onChange={e=>upH(setWH,i,"name",e.target.value)} /></div>
                </div>
                <div className="row">
                  <div className="form-group"><label className="form-label">Share %</label>
                    <input className="form-input" type="number" value={h.share} onChange={e=>upH(setWH,i,"share",e.target.value)} /></div>
                  <div className="form-group"><label className="form-label">Relation</label>
                    <select className="form-input" value={h.relation} onChange={e=>upH(setWH,i,"relation",e.target.value)}>
                      <option value="">Select</option>{rels.map(r=><option key={r}>{r}</option>)}
                    </select></div>
                </div>
              </div>
            ))}
            <button type="button" className="btn btn-outline btn-sm" onClick={() => addH(setWH)}>+ Add Heir</button>
            <div className="text-muted mt-3">Total: {wHeirs.reduce((s,h)=>s+parseInt(h.share||0),0)}% (must be 100%)</div>
            <button className="btn btn-primary btn-full mt-4" disabled={loading}>
              {loading ? <><span className="spinner"></span> Saving...</> : "Upload Will to Blockchain"}
            </button>
          </form>
        </div>
      )}

      {tab === "execute" && (
        <div className="card">
          <div className="card-title">Execute Inheritance (Admin Only)</div>
          <div className="card-subtitle">Declare owner deceased and execute inheritance. Nominee → Will → Rule-based fallback.</div>
          <div className="alert alert-warning">Only the deployer wallet (admin) can trigger this action.</div>
          <form onSubmit={execute}>
            <div className="form-group">
              <label className="form-label">Property ID</label>
              <input className="form-input" type="number" placeholder="e.g. 1"
                value={ef.id} onChange={e => setEf({ id:e.target.value })} required />
            </div>
            <div style={{ fontWeight:600, fontSize:14, marginBottom:4 }}>Legal Heirs (only for rule-based fallback)</div>
            <div className="text-muted" style={{ marginBottom:12 }}>Leave empty if nominee or will is already set for this property.</div>
            {eHeirs.map((h,i) => (
              <div key={i} className="heir-box">
                <div className="row">
                  <div className="form-group"><label className="form-label">Wallet</label>
                    <input className="form-input" placeholder="0x..." value={h.wallet} onChange={e=>upH(setEH,i,"wallet",e.target.value)} /></div>
                  <div className="form-group"><label className="form-label">Name</label>
                    <input className="form-input" value={h.name} onChange={e=>upH(setEH,i,"name",e.target.value)} /></div>
                </div>
                <div className="row">
                  <div className="form-group"><label className="form-label">Share %</label>
                    <input className="form-input" type="number" value={h.share} onChange={e=>upH(setEH,i,"share",e.target.value)} /></div>
                  <div className="form-group"><label className="form-label">Relation</label>
                    <select className="form-input" value={h.relation} onChange={e=>upH(setEH,i,"relation",e.target.value)}>
                      <option value="">Select</option>{rels.map(r=><option key={r}>{r}</option>)}
                    </select></div>
                </div>
              </div>
            ))}
            <button type="button" className="btn btn-outline btn-sm" onClick={() => addH(setEH)}>+ Add Legal Heir</button>
            <button className="btn btn-danger btn-full mt-4" disabled={loading}>
              {loading ? <><span className="spinner"></span> Executing...</> : "Execute Inheritance Now"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

// ─── Audit Log ────────────────────────────────────────────────────────────────
function AuditLog() {
  const [id, setId]         = useState("");
  const [details, setDetails] = useState(null);
  const [history, setHistory] = useState([]);
  const [inh, setInh]       = useState(null);
  const [err, setErr]       = useState("");

  const fetch = async () => {
    if (!id) return;
    setErr(""); setDetails(null); setHistory([]); setInh(null);
    try {
      const s = await getSigner(); const c = await getContract(s);
      const p = await c.getProperty(parseInt(id));
      setDetails({ id:Number(p.id), name:p.name, location:p.location,
        area:Number(p.areaSqFt), owner:p.owner, registeredAt:Number(p.registeredAt) });
      const h = await c.getTransferHistory(parseInt(id));
      setHistory(h.map(r => ({ from:r.from, to:r.to, reason:r.reason, ts:Number(r.timestamp) })));
      const [mode,,executed,,heirs] = await c.getInheritance(parseInt(id));
      setInh({ mode:["NONE","NOMINEE","WILL","RULE_BASED"][mode], executed,
        heirs: heirs.map(h => ({ wallet:h.wallet, name:h.name, share:Number(h.sharePercent), relation:h.relation })) });
    } catch (e) { setErr("Property not found or error: " + (e.reason || e.message)); }
  };

  return (
    <div className="card">
      <div className="card-title">Blockchain Audit Log</div>
      <div className="card-subtitle">View immutable on-chain history of any property.</div>
      <div style={{ display:"flex", gap:10, marginBottom:20 }}>
        <input className="form-input" type="number" placeholder="Enter Property ID"
          value={id} onChange={e => setId(e.target.value)} style={{ flex:1 }} />
        <button className="btn btn-primary" onClick={fetch}>Fetch</button>
      </div>
      {err && <div className="alert alert-error">{err}</div>}

      {details && (
        <>
          <div style={{ background:"#f8f9fa", borderRadius:10, padding:16, marginBottom:16 }}>
            <div style={{ fontWeight:600, marginBottom:8 }}>Property #{details.id} — {details.name}</div>
            <div className="text-muted">{details.location} · {details.area.toLocaleString()} sq.ft.</div>
            <div className="mono mt-3">Owner: {details.owner}</div>
            <div className="text-muted mt-3">Registered: {tsToDate(details.registeredAt)}</div>
          </div>

          {history.length > 0 && (
            <>
              <div style={{ fontWeight:600, marginBottom:10 }}>Transfer History</div>
              <table className="table" style={{ marginBottom:20 }}>
                <thead><tr><th>#</th><th>From</th><th>To</th><th>Reason</th><th>Date</th></tr></thead>
                <tbody>
                  {history.map((r,i) => (
                    <tr key={i}>
                      <td>{i+1}</td>
                      <td><span className="mono">{r.from.slice(0,10)}...</span></td>
                      <td><span className="mono">{r.to.slice(0,10)}...</span></td>
                      <td><span className="badge badge-blue">{r.reason}</span></td>
                      <td className="text-muted">{tsToDate(r.ts)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}

          {inh && inh.mode !== "NONE" && (
            <>
              <div style={{ fontWeight:600, marginBottom:10 }}>Inheritance</div>
              <div style={{ background:"#f8f9fa", borderRadius:10, padding:16 }}>
                <div className="text-muted">Mode: <span className="badge badge-purple">{inh.mode}</span></div>
                <div className="text-muted mt-3">Status: {inh.executed
                  ? <span className="badge badge-green">Executed</span>
                  : <span className="badge badge-blue">Pending</span>}
                </div>
                {inh.heirs.length > 0 && (
                  <div className="mt-3">
                    {inh.heirs.map((h,i) => (
                      <div key={i} style={{ fontSize:13, padding:"4px 0" }}>
                        {h.name} ({h.relation}) — {h.share}% — <span className="mono">{h.wallet.slice(0,12)}...</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

// ─── App ──────────────────────────────────────────────────────────────────────
const TABS = [
  ["properties","My Properties"],
  ["register","Register Property"],
  ["transfer","Transfer Ownership"],
  ["inheritance","Inheritance"],
  ["audit","Audit Log"],
];

export default function App() {
  const [wallet, setWallet] = useState("");
  const [tab, setTab]       = useState("properties");

  return (
    <div>
      <nav className="navbar">
        <div className="navbar-brand">Block<span>Property</span>
          <span style={{ fontSize:12, fontWeight:400, color:"#aaa", marginLeft:8 }}>Decentralised Registry · India</span>
        </div>
        <WalletBtn address={wallet} onConnect={setWallet} />
      </nav>

      <div className="container">
        {!wallet ? (
          <div className="connect-wrap">
            <div style={{ fontSize:56, marginBottom:16 }}>🔐</div>
            <h2>Connect Your MetaMask Wallet</h2>
            <p>No username or password. Your wallet is your identity.</p>
            <div className="alert alert-info" style={{ display:"inline-block", textAlign:"left" }}>
              <strong>MetaMask network settings:</strong><br/>
              Network Name: Hardhat Local<br/>
              RPC URL: http://127.0.0.1:8545<br/>
              Chain ID: 31337
            </div>
          </div>
        ) : (
          <>
            <div className="tabs">
              {TABS.map(([k,l]) => (
                <button key={k} className={`tab ${tab===k?"active":""}`} onClick={()=>setTab(k)}>{l}</button>
              ))}
            </div>
            {tab==="properties"   && <MyProperties address={wallet} />}
            {tab==="register"     && <RegisterProperty address={wallet} />}
            {tab==="transfer"     && <TransferOwnership />}
            {tab==="inheritance"  && <Inheritance />}
            {tab==="audit"        && <AuditLog />}
          </>
        )}
      </div>

      <footer style={{ textAlign:"center", padding:"32px 0", marginTop:40, borderTop:"1px solid #e5e7eb", color:"#aaa", fontSize:13 }}>
        PropChain · Blockchain Property Registry · VTU BE Project
      </footer>
    </div>
  );
}
