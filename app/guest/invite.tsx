"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { joinPath } from "./shared";

export function InviteCard({
  token,
  mode,
  names,
  alias,
  weddingId,
}: {
  token: string;
  names?: string;
  alias?:string;
  weddingId?:string;
  mode: "Demo" | "Rehearsal" | "Wedding Edition";
}) {
  const [style,setStyle]=useState("press");
  const [message,setMessage]=useState("Make the front page");
  const [description,setDescription]=useState("Scan, choose a photo and tell us the story.");
  const [stationeryReady,setStationeryReady]=useState(false);
  const stationeryKey=weddingId?"guestpaper:stationery:"+weddingId:"";
  useEffect(()=>{
    if(!stationeryKey)return;
    try{
      const saved=JSON.parse(localStorage.getItem(stationeryKey)??"null");
      if(saved){
        if(["press","botanical","ribbon","modern"].includes(saved.style))setStyle(saved.style);
        if(typeof saved.message==="string")setMessage(saved.message.slice(0,50));
        if(typeof saved.description==="string")setDescription(saved.description.slice(0,110));
      }
    }catch{}
    setStationeryReady(true);
  },[stationeryKey]);
  useEffect(()=>{
    if(!stationeryKey||!stationeryReady)return;
    try{localStorage.setItem(stationeryKey,JSON.stringify({style,message,description}));}catch{}
  },[stationeryKey,stationeryReady,style,message,description]);
  const [url, setUrl] = useState("");
  const [qr, setQr] = useState("");
  const [status, setStatus] = useState("");
  const [loopback, setLoopback] = useState(false);

  useEffect(() => {
    let active = true;
    const link = new URL(alias?"/w/"+alias:joinPath(token), location.origin);
    setUrl(link.href);
    setLoopback(["localhost", "127.0.0.1", "[::1]"].includes(link.hostname));
    setQr("");
    setStatus("");
    QRCode.toDataURL(link.href, { width: 1024, margin: 4, errorCorrectionLevel: "M" })
      .then((data) => {
        if (active) setQr(data);
      })
      .catch(() => {
        if (active) setStatus("We couldn't draw the QR code. Use the guest link.");
      });
    return () => {
      active = false;
    };
  }, [token,alias]);

  return (
    <div className="invite-card">
      <div className="invite-code">
        {qr && <img alt={mode + " guest QR code"} src={qr} width={158} height={158} />}
        <strong>{mode}</strong>
      </div>
      <div className="invite-link">
        <label>
          Guest link <input type="url" value={url} readOnly onFocus={(event) => event.target.select()} />
        </label>
        <div className="invite-actions">
          <button
            type="button"
            className="link"
            disabled={!url}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(url);
                setStatus("Guest link copied.");
              } catch {
                setStatus("Select and copy the guest link above.");
              }
            }}
          >
            Copy guest link
          </button>
          {url && (
            <a className="link" href={url} target="_blank" rel="noreferrer">
              Open guest page
            </a>
          )}
        </div>
        {qr && (
          <div className="invite-actions">
            <a download={"guestpaper-" + mode.toLowerCase() + "-qr.png"} className="link" href={qr}>
              Download QR image
            </a>
            {names && (
              <button className="link" onClick={() => window.print()}>
                Print table card
              </button>
            )}
          </div>
        )}
        {names && qr && (
          <details className="stationery-design">
            <summary>Customize table card</summary>
            <label>Design <select value={style} onChange={e=>setStyle(e.target.value)}>
              <option value="press">Broadsheet</option><option value="botanical">Botanical</option><option value="ribbon">Rose ribbon</option><option value="modern">Modern</option>
            </select></label>
            <label>Card title <input maxLength={50} value={message} onChange={e=>setMessage(e.target.value)}/></label>
            <label>Instructions <textarea maxLength={110} rows={2} value={description} onChange={e=>setDescription(e.target.value)}/></label>
          </details>
        )}
        {names && qr && (
          <div className={"print-card card-"+style}>
            <strong>{mode}</strong>
            <h2>{names}</h2>
            <p>{message}</p>
            <img src={qr} alt="" />
            <p>{description}</p>
            <small>{url}</small>
          </div>
        )}
        {loopback && (
          <p>
            This address only works on this computer. Use the deployed app or a local network address to scan from
            a phone.
          </p>
        )}
        {status && <p role="status">{status}</p>}
      </div>
    </div>
  );
}
