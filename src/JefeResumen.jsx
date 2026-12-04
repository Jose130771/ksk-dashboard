import { useState, useEffect, useCallback } from "react";
import { getToken, sessionExpired } from "./auth";
import { callClaude, ERR } from "./claude";
import { calcularReclamaciones, diasDesde } from "./Seguimiento";

// RESUMEN DEL JEFE: el panel del "agente central".
//
// Idea de Iosif: el jefe tiene que poder verlo todo desde un sitio. Hoy solo existe el
// agente de logística, así que aquí se junta lo que guarda su seguimiento (órdenes,
// coches, puntos intermedios) en una sola pantalla, y una caja para preguntarle al
// agente central. Cuando haya más agentes (campa, contabilidad, personal), cada uno
// añade aquí su parte.
//
// Esta pantalla solo LEE: no cambia nada. El agente central contesta con los datos
// guardados y propone, pero no envía ni toca nada por su cuenta.

const UI = {
  fr: {
    title: "👔 Vue du patron",
    sub: "Tout ce que font les agents, sur un seul écran.",
    refresh: "↻ Actualiser",
    loading: "Chargement…",
    noBase: "La base de données n'est pas encore connectée : le résumé apparaîtra dès qu'elle le sera.",
    empty: "Aucun ordre enregistré pour l'instant. Ils apparaissent après chaque contrôle ordre + CMR.",
    kOpen: "Ordres ouverts", kCars: "Véhicules non clôturés", kClaims: "À réclamer",
    kRelay: "En point relais", kRelayRed: (n) => `${n} depuis 3 j ou plus`, kDone: "Livrés (7 derniers jours)",
    urgent: "🔴 Urgent aujourd'hui", nothingUrgent: "Rien d'urgent. 🟢",
    claimLine: (o, n, sig) => `Ordre ${o.numero} (camion ${o.camion}) : ${n} véhicule(s) non clôturé(s), alors que le camion a déjà l'ordre ${sig}.`,
    relayLine: (c, o, n) => `${c.modelo || "?"} ${c.vin ? `(${String(c.vin).slice(-8)})` : ""} attend depuis ${n} jours à ${c.espera_lugar || "?"} (ordre ${o.numero}).`,
    copy: "📋 Copier le résumé du jour", copied: "Copié",
    dayHead: (d) => `Résumé KSK du ${d}`,
    dayCounts: (a, b, c, d) => `Ordres ouverts : ${a} · Véhicules non clôturés : ${b} · À réclamer : ${c} · En point relais : ${d}`,
    trucks: "🚛 Par camion", tTruck: "Camion", tOrders: "Ordres ouverts", tCars: "Véhicules en attente", tLast: "Dernier ordre",
    agent: "🤖 Demander à l'agent central",
    agentSub: "Il répond avec les données enregistrées. Il propose, mais n'envoie et ne modifie rien.",
    ask: "Demander", thinking: "L'agent réfléchit…", placeholder: "Ex. : quels camions ont des ordres non clôturés ?",
    chips: ["Qu'est-ce qui est urgent aujourd'hui ?", "Quels véhicules attendent depuis le plus longtemps ?", "Quel camion a le plus de retard ?"],
    depts: "🏢 Agents de l'entreprise", active: "actif", soon: "à venir",
    dLog: "Logistique", dLogInfo: (n) => `${n} ordre(s) suivi(s)`,
    dYard: "Parc de véhicules", dAcc: "Comptabilité", dHr: "Personnel",
  },
  es: {
    title: "👔 Resumen del jefe",
    sub: "Todo lo que hacen los agentes, en una sola pantalla.",
    refresh: "↻ Actualizar",
    loading: "Cargando…",
    noBase: "La base de datos aún no está conectada: el resumen saldrá en cuanto lo esté.",
    empty: "Todavía no hay órdenes guardadas. Aparecen después de cada cotejo orden + CMR.",
    kOpen: "Órdenes abiertas", kCars: "Coches sin cerrar", kClaims: "A reclamar",
    kRelay: "En punto intermedio", kRelayRed: (n) => `${n} con 3 días o más`, kDone: "Entregados (últimos 7 días)",
    urgent: "🔴 Lo urgente hoy", nothingUrgent: "Nada urgente. 🟢",
    claimLine: (o, n, sig) => `Orden ${o.numero} (camión ${o.camion}): ${n} coche(s) sin cerrar, y el camión ya tiene la orden ${sig}.`,
    relayLine: (c, o, n) => `${c.modelo || "?"} ${c.vin ? `(${String(c.vin).slice(-8)})` : ""} lleva ${n} días esperando en ${c.espera_lugar || "?"} (orden ${o.numero}).`,
    copy: "📋 Copiar resumen del día", copied: "Copiado",
    dayHead: (d) => `Resumen KSK del ${d}`,
    dayCounts: (a, b, c, d) => `Órdenes abiertas: ${a} · Coches sin cerrar: ${b} · A reclamar: ${c} · En punto intermedio: ${d}`,
    trucks: "🚛 Por camión", tTruck: "Camión", tOrders: "Órdenes abiertas", tCars: "Coches pendientes", tLast: "Última orden",
    agent: "🤖 Preguntar al agente central",
    agentSub: "Contesta con los datos guardados. Propone, pero no envía ni cambia nada.",
    ask: "Preguntar", thinking: "El agente está pensando…", placeholder: "Ej.: ¿qué camiones tienen órdenes sin cerrar?",
    chips: ["¿Qué es lo urgente hoy?", "¿Qué coches llevan más tiempo esperando?", "¿Qué camión va más retrasado?"],
    depts: "🏢 Agentes de la empresa", active: "activo", soon: "próximamente",
    dLog: "Logística", dLogInfo: (n) => `${n} orden(es) en seguimiento`,
    dYard: "Campa de coches", dAcc: "Contabilidad", dHr: "Personal",
  },
  en: {
    title: "👔 Boss overview",
    sub: "Everything the agents do, on one screen.",
    refresh: "↻ Refresh",
    loading: "Loading…",
    noBase: "The database is not connected yet: the overview will show up as soon as it is.",
    empty: "No orders saved yet. They show up after each order + CMR check.",
    kOpen: "Open orders", kCars: "Vehicles not closed", kClaims: "To claim",
    kRelay: "At a relay point", kRelayRed: (n) => `${n} for 3 days or more`, kDone: "Delivered (last 7 days)",
    urgent: "🔴 Urgent today", nothingUrgent: "Nothing urgent. 🟢",
    claimLine: (o, n, sig) => `Order ${o.numero} (truck ${o.camion}): ${n} vehicle(s) not closed, and the truck already has order ${sig}.`,
    relayLine: (c, o, n) => `${c.modelo || "?"} ${c.vin ? `(${String(c.vin).slice(-8)})` : ""} has been waiting ${n} days at ${c.espera_lugar || "?"} (order ${o.numero}).`,
    copy: "📋 Copy today's summary", copied: "Copied",
    dayHead: (d) => `KSK summary for ${d}`,
    dayCounts: (a, b, c, d) => `Open orders: ${a} · Vehicles not closed: ${b} · To claim: ${c} · At a relay point: ${d}`,
    trucks: "🚛 By truck", tTruck: "Truck", tOrders: "Open orders", tCars: "Pending vehicles", tLast: "Latest order",
    agent: "🤖 Ask the central agent",
    agentSub: "It answers from the saved data. It suggests, but sends and changes nothing.",
    ask: "Ask", thinking: "The agent is thinking…", placeholder: "E.g.: which trucks have open orders?",
    chips: ["What is urgent today?", "Which vehicles have been waiting longest?", "Which truck is furthest behind?"],
    depts: "🏢 Company agents", active: "active", soon: "coming soon",
    dLog: "Logistics", dLogInfo: (n) => `${n} order(s) tracked`,
    dYard: "Vehicle yard", dAcc: "Accounting", dHr: "Staff",
  },
};

const fechaOrden = (o) => o.fecha_emision || (o.creada || "").slice(0, 10);
const ddmm = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : "");

// Todo lo que enseña la pantalla, sacado del seguimiento guardado.
export function resumir(datos) {
  const todas = Object.values(datos?.ordenes || {});
  const abiertas = todas.filter(o => !o.archivada);
  const sinCerrar = abiertas.flatMap(o => (o.coches || []).filter(c => c.estado !== "entregado").map(c => ({ o, c })));
  const enEspera = sinCerrar.filter(x => x.c.estado === "intermedio")
    .map(x => ({ ...x, dias: diasDesde(x.c.espera_desde) }))
    .sort((a, b) => b.dias - a.dias);
  const reclamaciones = calcularReclamaciones(datos);
  const hace7 = Date.now() - 7 * 86400000;
  const entregados7 = todas.flatMap(o => o.coches || [])
    .filter(c => c.estado === "entregado" && c.actualizado && new Date(c.actualizado).getTime() >= hace7).length;

  const camiones = {};
  for (const o of abiertas) {
    const k = String(o.camion || "?").toUpperCase();
    const cam = camiones[k] || (camiones[k] = { camion: o.camion || "?", ordenes: 0, pendientes: 0, ultima: "" });
    cam.ordenes += 1;
    cam.pendientes += (o.coches || []).filter(c => c.estado !== "entregado").length;
    if (fechaOrden(o) > cam.ultima) cam.ultima = fechaOrden(o);
  }
  const porCamion = Object.values(camiones).sort((a, b) => b.pendientes - a.pendientes || b.ultima.localeCompare(a.ultima));

  return { abiertas, sinCerrar, enEspera, reclamaciones, entregados7, porCamion };
}

// Lo que se le pasa al agente central: solo lo necesario, sin fotos ni textos largos.
function datosParaAgente(datos) {
  return Object.values(datos?.ordenes || {})
    .filter(o => !o.archivada)
    .sort((a, b) => fechaOrden(b).localeCompare(fechaOrden(a)))
    .slice(0, 80)
    .map(o => ({
      orden: o.numero, camion: o.camion, fecha: fechaOrden(o),
      coches: (o.coches || []).map(c => ({
        modelo: c.modelo, bastidor: c.vin, destino: c.destino, estado: c.estado,
        ...(c.estado === "intermedio" ? { espera_en: c.espera_lugar, espera_dias: diasDesde(c.espera_desde) } : {}),
      })),
    }));
}

export default function JefeResumen({ lang = "fr" }) {
  const u = UI[lang] || UI.fr;
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [sinBase, setSinBase] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const [pregunta, setPregunta] = useState("");
  const [respuesta, setRespuesta] = useState("");
  const [pensando, setPensando] = useState(false);

  const cargar = useCallback(async () => {
    const token = getToken();
    if (!token) { sessionExpired(); return; }
    setCargando(true);
    setError("");
    try {
      const res = await fetch("/api/seguimiento", { headers: { Authorization: `Bearer ${token}` } });
      if (res.status === 401) { sessionExpired(); return; }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.sinBase) setSinBase(true);
        else setError(data.error || `HTTP ${res.status}`);
        return;
      }
      setSinBase(false);
      setDatos(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const r = datos ? resumir(datos) : null;
  const hoy = new Date().toLocaleDateString(lang === "en" ? "en-GB" : lang === "es" ? "es-ES" : "fr-FR");
  const rojos = r ? r.enEspera.filter(x => x.dias >= 3) : [];

  const textoDia = () => [
    u.dayHead(hoy),
    u.dayCounts(r.abiertas.length, r.sinCerrar.length, r.reclamaciones.length, r.enEspera.length),
    "",
    ...r.reclamaciones.map(x => `🔴 ${u.claimLine(x.orden, x.faltan.length, x.siguiente)}`),
    ...rojos.map(x => `🔴 ${u.relayLine(x.c, x.o, x.dias)}`),
    ...(!r.reclamaciones.length && !rojos.length ? [u.nothingUrgent] : []),
  ].join("\n");

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(textoDia());
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1500);
    } catch (e) { /* sin permiso de portapapeles */ }
  };

  const preguntar = async (texto) => {
    const q = (texto || pregunta).trim();
    if (!q || !datos) return;
    setPregunta(q);
    setPensando(true);
    setRespuesta("");
    const contexto = JSON.stringify({ hoy: new Date().toISOString().slice(0, 10), ordenes_abiertas: datosParaAgente(datos) });
    const res = await callClaude(
      `Datos guardados por el agente de logística (órdenes abiertas de KSK):\n${contexto}\n\nPregunta del jefe: ${q}`,
      lang,
      {
        model: "claude-sonnet-5-5",
        maxTokens: 1200,
        system: `Eres el agente central de KSK Transport, una empresa de transporte de coches en portacoches. Ayudas al jefe a tener controlado lo que hacen los agentes de la empresa (de momento solo el de logística).
Reglas:
- Contesta SOLO con los datos que se te dan. Si algo no está en los datos, dilo claramente; nunca te inventes órdenes, coches, fechas ni cifras.
- Estados de un coche: "pendiente" = sin información, "cargado" = cargado pero sin foto del CMR de descarga, "intermedio" = dejado en un punto intermedio esperando que otro camión lo recoja, "entregado" = descargado con foto.
- Sé breve y directo: primero lo importante, en una lista corta. Cita el número de orden y el camión.
- Puedes proponer qué hacer (a quién reclamar, qué mirar), pero tú no envías ni cambias nada.
- Responde SIEMPRE en ${lang === "es" ? "español" : lang === "en" ? "English" : "français"}, en texto plano sin markdown.`,
      }
    );
    setRespuesta(res);
    setPensando(false);
  };

  const card = { padding: 16, borderRadius: 12, background: "#0f172a", border: "1px solid rgba(255,255,255,0.08)", marginBottom: 16 };
  const h = { fontSize: 14, fontWeight: 700, color: "#e2e8f0", marginBottom: 10 };
  const tile = (color) => ({ flex: "1 1 150px", padding: "12px 14px", borderRadius: 10, background: "#0f172a", border: `1px solid ${color}55` });

  const Kpi = ({ n, label, color, extra }) => (
    <div style={tile(color)}>
      <div style={{ fontSize: 26, fontWeight: 700, color, fontFamily: "'Rajdhani', sans-serif" }}>{n}</div>
      <div style={{ fontSize: 12, color: "#94a3b8" }}>{label}</div>
      {extra && <div style={{ fontSize: 11, color: "#fca5a5", marginTop: 2 }}>{extra}</div>}
    </div>
  );

  const Dept = ({ icon, name, on, info }) => (
    <div style={{ flex: "1 1 180px", padding: "10px 12px", borderRadius: 10, border: `1px solid ${on ? "#22c55e66" : "rgba(255,255,255,0.08)"}`, opacity: on ? 1 : 0.55 }}>
      <div style={{ fontSize: 13, color: "#e2e8f0", fontWeight: 600 }}>{icon} {name}</div>
      <div style={{ fontSize: 11, color: on ? "#22c55e" : "#64748b", marginTop: 2 }}>{on ? `● ${u.active}${info ? ` · ${info}` : ""}` : u.soon}</div>
    </div>
  );

  return (
    <div>
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
        <div>
          <h2 style={{ color: "#facc15", fontSize: 20, fontWeight: 700 }}>{u.title}</h2>
          <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 2 }}>{u.sub} · {hoy}</div>
        </div>
        <button onClick={cargar} disabled={cargando} style={{ padding: "6px 12px", borderRadius: 8, background: "transparent", border: "1px solid #facc1588", color: "#facc15", fontSize: 12, cursor: "pointer" }}>
          {cargando ? u.loading : u.refresh}
        </button>
      </div>

      {sinBase && <div style={{ ...card, color: "#f59e0b", fontSize: 13 }}>⚠️ {u.noBase}</div>}
      {error && <div style={{ ...card, color: "#f59e0b", fontSize: 13 }}>⚠️ {error}</div>}

      {r && (
        <>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 16 }}>
            <Kpi n={r.abiertas.length} label={u.kOpen} color="#38bdf8" />
            <Kpi n={r.sinCerrar.length} label={u.kCars} color="#f59e0b" />
            <Kpi n={r.reclamaciones.length} label={u.kClaims} color={r.reclamaciones.length ? "#ef4444" : "#22c55e"} />
            <Kpi n={r.enEspera.length} label={u.kRelay} color={rojos.length ? "#ef4444" : "#f59e0b"} extra={rojos.length ? u.kRelayRed(rojos.length) : ""} />
            <Kpi n={r.entregados7} label={u.kDone} color="#22c55e" />
          </div>

          {!r.abiertas.length && <div style={{ ...card, fontSize: 13, color: "#94a3b8" }}>{u.empty}</div>}

          <div style={card}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <div style={{ ...h, marginBottom: 0 }}>{u.urgent}</div>
              <button onClick={copiar} style={{ padding: "4px 10px", borderRadius: 6, background: "transparent", border: "1px solid #25d366", color: "#25d366", fontSize: 12, cursor: "pointer" }}>
                {copiado ? u.copied : u.copy}
              </button>
            </div>
            <div style={{ marginTop: 10, fontSize: 13, color: "#e2e8f0", lineHeight: 1.6 }}>
              {r.reclamaciones.map(x => <div key={x.orden.numero}>🔴 {u.claimLine(x.orden, x.faltan.length, x.siguiente)}</div>)}
              {rojos.map(x => <div key={x.o.numero + x.c.vin}>🔴 {u.relayLine(x.c, x.o, x.dias)}</div>)}
              {!r.reclamaciones.length && !rojos.length && <div style={{ color: "#22c55e" }}>{u.nothingUrgent}</div>}
            </div>
          </div>

          {r.porCamion.length > 0 && (
            <div style={card}>
              <div style={h}>{u.trucks}</div>
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                  <thead>
                    <tr style={{ color: "#94a3b8", textAlign: "left" }}>
                      {[u.tTruck, u.tOrders, u.tCars, u.tLast].map(t => <th key={t} style={{ padding: "6px 8px", fontWeight: 500, borderBottom: "1px solid rgba(255,255,255,0.08)" }}>{t}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {r.porCamion.map(c => (
                      <tr key={c.camion} style={{ color: "#e2e8f0" }}>
                        <td style={{ padding: "6px 8px", fontFamily: "monospace" }}>{c.camion}</td>
                        <td style={{ padding: "6px 8px" }}>{c.ordenes}</td>
                        <td style={{ padding: "6px 8px", color: c.pendientes ? "#f59e0b" : "#22c55e" }}>{c.pendientes}</td>
                        <td style={{ padding: "6px 8px" }}>{ddmm(c.ultima)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div style={{ ...card, border: "1px solid #facc1555" }}>
            <div style={h}>{u.agent}</div>
            <div style={{ fontSize: 12, color: "#94a3b8", marginTop: -6, marginBottom: 10 }}>{u.agentSub}</div>
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 10 }}>
              {u.chips.map(c => (
                <button key={c} onClick={() => preguntar(c)} disabled={pensando} style={{ padding: "4px 10px", borderRadius: 14, background: "rgba(250,204,21,0.08)", border: "1px solid #facc1555", color: "#fde68a", fontSize: 12, cursor: "pointer" }}>{c}</button>
              ))}
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <input value={pregunta} onChange={e => setPregunta(e.target.value)} onKeyDown={e => { if (e.key === "Enter") preguntar(); }}
                placeholder={u.placeholder}
                style={{ flex: 1, padding: "9px 12px", borderRadius: 8, background: "#1a2332", border: "1px solid rgba(255,255,255,0.12)", color: "#fff", fontSize: 13 }} />
              <button onClick={() => preguntar()} disabled={pensando || !pregunta.trim()} style={{ padding: "9px 16px", borderRadius: 8, background: "#facc15", border: "none", color: "#111", fontWeight: 700, fontSize: 13, cursor: "pointer", opacity: pensando || !pregunta.trim() ? 0.5 : 1 }}>
                {u.ask}
              </button>
            </div>
            {pensando && <div style={{ marginTop: 10, fontSize: 12, color: "#94a3b8" }}>{u.thinking}</div>}
            {respuesta && (
              <div style={{ marginTop: 12, padding: 12, borderRadius: 8, background: respuesta.startsWith(ERR) ? "rgba(239,68,68,0.08)" : "rgba(250,204,21,0.06)", whiteSpace: "pre-wrap", fontSize: 13, lineHeight: 1.6, color: "#e2e8f0" }}>
                {respuesta}
              </div>
            )}
          </div>
        </>
      )}

      <div style={card}>
        <div style={h}>{u.depts}</div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <Dept icon="🚛" name={u.dLog} on info={r ? u.dLogInfo(r.abiertas.length) : ""} />
          <Dept icon="🅿️" name={u.dYard} />
          <Dept icon="💶" name={u.dAcc} />
          <Dept icon="👥" name={u.dHr} />
        </div>
      </div>
    </div>
  );
}
