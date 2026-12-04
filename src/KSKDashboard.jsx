import { useState, useMemo, createContext, useContext } from "react";
import CarHunter from "./CarHunter";
import { LANGS, makeT, getSavedLang } from "./i18n";
import { getToken, sessionExpired } from "./auth";
import { callClaude, ERR } from "./claude";
import PickupCheck from "./PickupCheck";
import CmrCheck from "./CmrCheck";
import CmrPrint from "./CmrPrint";
import JefeResumen from "./JefeResumen";

// Contexto de idioma: cualquier componente puede leer { lang, t }
const LangContext = createContext({ lang: "fr", t: (k) => k });
const useLang = () => useContext(LangContext);

const TABS = [
  // Primera: el resumen del jefe (agente central), lo que ve al entrar
  { id: "boss", icon: "👔" },
  { id: "cargo", icon: "🚗" },
  { id: "route", icon: "🗺️" },
  { id: "notify", icon: "📱" },
  { id: "pickup", icon: "🛠️" },
  { id: "cmrcheck", icon: "🔎" },
  { id: "cmrmake", icon: "🖨️" },
  { id: "address", icon: "📍" },
  { id: "loading", icon: "🚛" },
  // Car Hunter escondido: sin búsqueda web, los "chollos" que da son inventados.
  // { id: "carhunter", icon: "🚗" },
];

const TRUCK_TYPES = [
  { id: "standard", name: "Camión Estándar", capacity: 8, maxWeight: 18000, maxHeight: 1.65, maxLength: 4.8, icon: "🚛" },
  { id: "jumbo", name: "Camión Jumbo", capacity: 10, maxWeight: 22000, maxHeight: 1.80, maxLength: 5.2, icon: "🚚" },
  { id: "lowloader", name: "Plataforma Baja", capacity: 6, maxWeight: 30000, maxHeight: 2.10, maxLength: 5.5, icon: "🏗️" },
];

const CAR_MODELS = [
  { brand: "Toyota", model: "Yaris", height: 1.50, length: 3.94, weight: 1050, type: "Urbano" },
  { brand: "VW", model: "Golf", height: 1.46, length: 4.28, weight: 1350, type: "Compacto" },
  { brand: "BMW", model: "Serie 3", height: 1.44, length: 4.71, weight: 1550, type: "Berlina" },
  { brand: "Mercedes", model: "Clase C", height: 1.44, length: 4.75, weight: 1600, type: "Berlina" },
  { brand: "Audi", model: "A4", height: 1.43, length: 4.76, weight: 1490, type: "Berlina" },
  { brand: "Ford", model: "Focus", height: 1.47, length: 4.38, weight: 1280, type: "Compacto" },
  { brand: "Seat", model: "Ibiza", height: 1.44, length: 4.06, weight: 1080, type: "Urbano" },
  { brand: "BMW", model: "X5", height: 1.75, length: 4.93, weight: 2175, type: "SUV Grande" },
  { brand: "Mercedes", model: "GLE", height: 1.77, length: 4.92, weight: 2100, type: "SUV Grande" },
  { brand: "VW", model: "Tiguan", height: 1.67, length: 4.51, weight: 1615, type: "SUV Mediano" },
  { brand: "Toyota", model: "RAV4", height: 1.68, length: 4.60, weight: 1695, type: "SUV Mediano" },
  { brand: "Porsche", model: "911", height: 1.29, length: 4.52, weight: 1475, type: "Deportivo" },
  { brand: "Tesla", model: "Model 3", height: 1.44, length: 4.69, weight: 1752, type: "Electrico" },
  { brand: "Tesla", model: "Model X", height: 1.68, length: 5.04, weight: 2268, type: "SUV Electrico" },
  { brand: "Ford", model: "Transit", height: 1.97, length: 5.53, weight: 1980, type: "Furgoneta" },
  { brand: "VW", model: "Transporter", height: 1.97, length: 4.91, weight: 1860, type: "Furgoneta" },
  { brand: "Mercedes", model: "Sprinter", height: 2.37, length: 5.91, weight: 2100, type: "Furgoneta Grande" },
  { brand: "Range Rover", model: "Sport", height: 1.78, length: 4.88, weight: 2200, type: "SUV Lujo" },
];

function CargoCalculator() {
  const { t, lang } = useLang();
  const [selectedTruck, setSelectedTruck] = useState(TRUCK_TYPES[0]);
  const [selectedCars, setSelectedCars] = useState([]);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const addCar = (car) => {
    setSelectedCars([...selectedCars, { ...car, id: Date.now() }]);
    setResult(null);
  };

  const removeCar = (id) => {
    setSelectedCars(selectedCars.filter(c => c.id !== id));
    setResult(null);
  };

  const calculate = async () => {
    if (selectedCars.length === 0) return;
    setLoading(true);
    const totalWeight = selectedCars.reduce((sum, c) => sum + c.weight, 0);
    const oversized = selectedCars.filter(c => c.height > selectedTruck.maxHeight || c.length > selectedTruck.maxLength);
    const fits = selectedCars.length <= selectedTruck.capacity && totalWeight <= selectedTruck.maxWeight && oversized.length === 0;

    const prompt = `Tengo un ${selectedTruck.name} con capacidad para ${selectedTruck.capacity} vehículos, peso máximo ${selectedTruck.maxWeight}kg, altura máxima ${selectedTruck.maxHeight}m.

Vehículos a cargar:
${selectedCars.map((c, i) => `${i + 1}. ${c.brand} ${c.model} (${c.type}) - Altura: ${c.height}m, Longitud: ${c.length}m, Peso: ${c.weight}kg`).join('\n')}

Total: ${selectedCars.length} vehículos, ${totalWeight}kg

${fits ? '¿Cómo distribuyo óptimamente estos vehículos en el camión (nivel superior e inferior)? Da instrucciones específicas de carga.' : '¿Cómo puedo adaptar esta carga? ¿Qué vehículos debo separar o qué camión alternativo necesito?'}`;

    const res = await callClaude(prompt, lang);
    setResult({ fits, totalWeight, oversized, text: res });
    setLoading(false);
  };

  return (
    <div>
      <h2 style={{ color: "#f59e0b", marginBottom: 20, fontFamily: "'Rajdhani', sans-serif", fontSize: 22 }}>{t("cargo_title")}</h2>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20, marginBottom: 20 }}>
        <div>
          <label style={{ color: "#9ca3af", fontSize: 13, display: "block", marginBottom: 8 }}>{t("cargo_truckType")}</label>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {TRUCK_TYPES.map(tk => (
              <button key={tk.id} onClick={() => setSelectedTruck(tk)} style={{
                padding: "10px 14px", borderRadius: 8, textAlign: "left",
                background: selectedTruck.id === tk.id ? "rgba(245,158,11,0.15)" : "rgba(255,255,255,0.04)",
                border: selectedTruck.id === tk.id ? "1px solid #f59e0b" : "1px solid rgba(255,255,255,0.08)",
                color: selectedTruck.id === tk.id ? "#f59e0b" : "#9ca3af",
                cursor: "pointer", fontSize: 13,
              }}>
                {tk.icon} {t(`truck_${tk.id}`)} — {t("cargo_maxVeh", { n: tk.capacity })}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label style={{ color: "#9ca3af", fontSize: 13, display: "block", marginBottom: 8 }}>
            {t("cargo_carsToLoad", { x: selectedCars.length, y: selectedTruck.capacity })}
          </label>
          <div style={{ maxHeight: 160, overflowY: "auto", marginBottom: 8 }}>
            {selectedCars.map(c => (
              <div key={c.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 10px", background: "rgba(255,255,255,0.04)", borderRadius: 6, marginBottom: 4, fontSize: 12 }}>
                <span>{c.brand} {c.model}</span>
                <button onClick={() => removeCar(c.id)} style={{ background: "transparent", border: "none", color: "#ef4444", cursor: "pointer", fontSize: 14 }}>✕</button>
              </div>
            ))}
          </div>
          <select onChange={e => { if (e.target.value) { addCar(CAR_MODELS[parseInt(e.target.value)]); e.target.value = ""; }}}
            style={{ width: "100%", padding: "8px 12px", background: "#1a2332", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, color: "#fff", fontSize: 13 }}>
            <option value="">{t("cargo_addVehicle")}</option>
            {CAR_MODELS.map((c, i) => (
              <option key={i} value={i}>{c.brand} {c.model} ({c.type})</option>
            ))}
          </select>
        </div>
      </div>

      <button onClick={calculate} disabled={loading || selectedCars.length === 0} style={{
        padding: "12px 24px", borderRadius: 8, border: "none", cursor: "pointer",
        background: selectedCars.length > 0 ? "linear-gradient(135deg, #f59e0b, #d97706)" : "rgba(255,255,255,0.05)",
        color: selectedCars.length > 0 ? "#000" : "#666", fontWeight: 700, fontSize: 14,
      }}>
        {loading ? t("cargo_calculating") : t("cargo_calc")}
      </button>

      {result && (
        <div style={{ marginTop: 20, padding: 20, borderRadius: 10, background: result.fits ? "rgba(16,185,129,0.08)" : "rgba(239,68,68,0.08)", border: `1px solid ${result.fits ? "#10b981" : "#ef4444"}` }}>
          <div style={{ display: "flex", gap: 16, marginBottom: 12, flexWrap: "wrap" }}>
            <span style={{ padding: "4px 12px", borderRadius: 20, background: result.fits ? "#10b981" : "#ef4444", color: "#000", fontSize: 12, fontWeight: 700 }}>
              {result.fits ? t("cargo_valid") : t("cargo_invalid")}
            </span>
            <span style={{ color: "#9ca3af", fontSize: 13 }}>{t("cargo_totalWeight")}: {result.totalWeight.toLocaleString()}kg / {selectedTruck.maxWeight.toLocaleString()}kg</span>
            {result.oversized.length > 0 && <span style={{ color: "#f87171", fontSize: 13 }}>⚠️ {t("cargo_oversized", { n: result.oversized.length })}</span>}
          </div>
          <div style={{ whiteSpace: "pre-wrap", fontSize: 13, lineHeight: 1.7, color: "#e2e8f0" }}>{result.text}</div>
        </div>
      )}
    </div>
  );
}

function RoutePlanner() {
  const { t, lang } = useLang();
  const [origin, setOrigin] = useState("");
  const [destination, setDestination] = useState("");
  const [vehicles, setVehicles] = useState(6);
  const [result, setResult] = useState("");
  const [loading, setLoading] = useState(false);

  const plan = async () => {
    if (!origin || !destination) return;
    setLoading(true);
    const prompt = `Planifica una ruta de transporte de automóviles en camión portacoches de ${origin} a ${destination} con ${vehicles} vehículos.

Incluye:
1. RUTA ÓPTIMA: autopistas principales, distancia km, tiempo estimado
2. PARADAS OBLIGATORIAS: según reglamento 561/2006 (tiempos conducción/descanso)
3. RESTRICCIONES: por países, fines de semana, túneles/puentes con límites altura
4. PEAJES: estimación por países
5. DOCUMENTACIÓN: CMR y documentos necesarios por frontera
6. ALERTAS: condiciones especiales, pasos de montaña, zonas ZBE
7. COSTE ESTIMADO: combustible, peajes, dietas conductor`;

    const res = await callClaude(prompt, lang);
    setResult(res);
    setLoading(false);
  };

  return (
    <div>
      <h2 style={{ color: "#3b82f6", marginBottom: 20, fontFamily: "'Rajdhani', sans-serif", fontSize: 22 }}>{t("route_title")}</h2>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 120px", gap: 12, marginBottom: 16 }}>
        <div>
          <label style={{ color: "#9ca3af", fontSize: 12, display: "block", marginBottom: 6 }}>{t("route_origin")}</label>
          <input value={origin} onChange={e => setOrigin(e.target.value)} placeholder={t("route_originPh")}
            style={{ width: "100%", padding: "10px 14px", background: "#1a2332", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, color: "#fff", fontSize: 14, boxSizing: "border-box" }} />
        </div>
        <div>
          <label style={{ color: "#9ca3af", fontSize: 12, display: "block", marginBottom: 6 }}>{t("route_dest")}</label>
          <input value={destination} onChange={e => setDestination(e.target.value)} placeholder={t("route_destPh")}
            style={{ width: "100%", padding: "10px 14px", background: "#1a2332", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, color: "#fff", fontSize: 14, boxSizing: "border-box" }} />
        </div>
        <div>
          <label style={{ color: "#9ca3af", fontSize: 12, display: "block", marginBottom: 6 }}>{t("route_vehicles")}</label>
          <input type="number" value={vehicles} onChange={e => setVehicles(e.target.value)} min={1} max={10}
            style={{ width: "100%", padding: "10px 14px", background: "#1a2332", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, color: "#fff", fontSize: 14, boxSizing: "border-box" }} />
        </div>
      </div>
      <button onClick={plan} disabled={loading || !origin || !destination} style={{
        padding: "12px 24px", borderRadius: 8, border: "none", cursor: "pointer",
        background: origin && destination ? "linear-gradient(135deg, #3b82f6, #1d4ed8)" : "rgba(255,255,255,0.05)",
        color: origin && destination ? "#fff" : "#666", fontWeight: 700, fontSize: 14,
      }}>
        {loading ? t("route_planning") : t("route_plan")}
      </button>
      {result && (
        <div style={{ marginTop: 20, padding: 20, borderRadius: 10, background: "rgba(59,130,246,0.08)", border: "1px solid #3b82f6", whiteSpace: "pre-wrap", fontSize: 13, lineHeight: 1.7, color: "#e2e8f0" }}>
          {result}
        </div>
      )}
    </div>
  );
}

function ClientNotifier() {
  const { t, lang } = useLang();
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [vehicle, setVehicle] = useState("");
  const [eta, setEta] = useState("");
  const [address, setAddress] = useState("");
  const [language, setLanguage] = useState("fr");
  const [result, setResult] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);


  const sendEmail = async () => {
    if (sending) return; // evita el doble envío si se pulsa dos veces
    if (!clientEmail) { alert(t("notify_alertEmail")); return; }
    if (!result) { alert(t("notify_alertGenFirst")); return; }
    if (result.startsWith(ERR)) { alert(t("notify_alertGenFailed")); return; }

    const token = getToken();
    if (!token) { sessionExpired(t("session_expired")); return; }

    const ls = result.split('\n');
    const subjectLine = ls.find(l => /asunto:|objet\s*:|subject:/i.test(l)) || '';
    const subject = subjectLine.replace(/.*(asunto|objet|subject)\s*:\s*/i, '').trim() || 'KSK Transport';

    setSending(true);
    try {
      const res = await fetch('/api/send-email', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ to: clientEmail, subject, body: result }) });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) { sessionExpired(t("session_expired")); return; }
      if (res.ok && data.success) alert(t("notify_sentTo") + ' ' + clientEmail);
      // Motivo real del fallo (credenciales de Gmail, dirección inválida...) en vez de "undefined"
      else alert(t("notify_error") + ' ' + (data.error || `HTTP ${res.status}`));
    } catch (e) {
      alert(t("notify_error") + ' ' + e.message);
    } finally {
      setSending(false);
    }
  };

  const generate = async () => {
    if (!clientName || !vehicle || !eta) return;
    setLoading(true);
    const langs = { es: "español", en: "inglés", de: "alemán", fr: "francés", it: "italiano", ro: "rumano" };
    const prompt = `Genera un email profesional de aviso de entrega de vehículo para KSK Transport en ${langs[language]}.

Datos:
- Cliente: ${clientName}
- Email: ${clientEmail || "no indicado"}
- Vehículo: ${vehicle}
- Llegada estimada: ${eta}
- Dirección de entrega: ${address || "según CMR"}

El email debe:
1. Ser profesional y cordial
2. Informar de la llegada estimada del camión portacoches
3. Pedir confirmación de disponibilidad del cliente
4. Indicar que necesitan espacio para maniobrar un camión de gran tonelaje
5. Dar un número de contacto del transportista (usar 612 XXX XXX como placeholder)
6. Incluir instrucciones para la entrega

Genera SOLO el email, sin explicaciones adicionales.`;

    const res = await callClaude(prompt, lang);
    setResult(res);
    setLoading(false);
  };

  const fields = [
    { key: "notify_name", value: clientName, set: setClientName, ph: "notify_namePh" },
    { key: "notify_email", value: clientEmail, set: setClientEmail, ph: "notify_emailPh" },
    { key: "notify_vehicle", value: vehicle, set: setVehicle, ph: "notify_vehiclePh" },
    { key: "notify_eta", value: eta, set: setEta, ph: "notify_etaPh" },
  ];

  return (
    <div>
      <h2 style={{ color: "#10b981", marginBottom: 20, fontFamily: "'Rajdhani', sans-serif", fontSize: 22 }}>{t("notify_title")}</h2>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 12 }}>
        {fields.map(f => (
          <div key={f.key}>
            <label style={{ color: "#9ca3af", fontSize: 12, display: "block", marginBottom: 6 }}>{t(f.key)}:</label>
            <input value={f.value} onChange={e => f.set(e.target.value)} placeholder={t(f.ph)}
              style={{ width: "100%", padding: "10px 14px", background: "#1a2332", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, color: "#fff", fontSize: 13, boxSizing: "border-box" }} />
          </div>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12, marginBottom: 16 }}>
        <div>
          <label style={{ color: "#9ca3af", fontSize: 12, display: "block", marginBottom: 6 }}>{t("notify_address")}:</label>
          <input value={address} onChange={e => setAddress(e.target.value)} placeholder={t("notify_addressPh")}
            style={{ width: "100%", padding: "10px 14px", background: "#1a2332", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, color: "#fff", fontSize: 13, boxSizing: "border-box" }} />
        </div>
        <div>
          <label style={{ color: "#9ca3af", fontSize: 12, display: "block", marginBottom: 6 }}>{t("notify_emailLang")}:</label>
          <select value={language} onChange={e => setLanguage(e.target.value)}
            style={{ width: "100%", padding: "10px 14px", background: "#1a2332", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, color: "#fff", fontSize: 13 }}>
            <option value="fr">🇫🇷 Français</option>
            <option value="es">🇪🇸 Español</option>
            <option value="en">🇬🇧 English</option>
            <option value="de">🇩🇪 Deutsch</option>
            <option value="it">🇮🇹 Italiano</option>
            <option value="ro">🇷🇴 Română</option>
          </select>
        </div>
      </div>
      <button onClick={generate} disabled={loading || !clientName || !vehicle || !eta} style={{
        padding: "12px 24px", borderRadius: 8, border: "none", cursor: "pointer",
        background: clientName && vehicle && eta ? "linear-gradient(135deg, #10b981, #059669)" : "rgba(255,255,255,0.05)",
        color: clientName && vehicle && eta ? "#000" : "#666", fontWeight: 700, fontSize: 14,
      }}>
        {loading ? t("notify_generating") : t("notify_generate")}
      </button>
      {result && (
        <div style={{ marginTop: 20, padding: 20, borderRadius: 10, background: "rgba(16,185,129,0.08)", border: "1px solid #10b981" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <span style={{ color: "#10b981", fontWeight: 700, fontSize: 13 }}>{t("notify_generated")}</span>
            <div>
              <button onClick={() => navigator.clipboard.writeText(result)} style={{
                padding: "4px 12px", borderRadius: 6, background: "rgba(16,185,129,0.2)", border: "1px solid #10b981",
                color: "#10b981", fontSize: 12, cursor: "pointer",
              }}>{t("notify_copy")}</button>
              <button onClick={sendEmail} disabled={sending} style={{ padding: "4px 12px", borderRadius: 6, background: sending ? "rgba(255,255,255,0.06)" : "rgba(59,130,246,0.2)", border: sending ? "1px solid #475569" : "1px solid #3b82f6", color: sending ? "#94a3b8" : "#3b82f6", fontSize: 12, cursor: sending ? "not-allowed" : "pointer", marginLeft: 8 }}>{sending ? t("notify_sending") : t("notify_sendGmail")}</button>
            </div>
          </div>
          <div style={{ whiteSpace: "pre-wrap", fontSize: 13, lineHeight: 1.7, color: "#e2e8f0" }}>{result}</div>
        </div>
      )}
    </div>
  );
}


function LoadingAssistant() {
  const { t } = useLang();
  const [counts, setCounts] = useState({});
  const [result, setResult] = useState(null);

  const VEHICLES = [
    { id:'berlingo', name:'Berlingo/Combo', type:'Monovolumen alto', height:180 },
    { id:'corsa', name:'Opel Corsa', type:'Berlina compacta', height:148 },
    { id:'kamiq', name:'Skoda Kamiq', type:'SUV urbano', height:158 },
    { id:'jimny', name:'Suzuki Jimny', type:'4x4 + rueda repuesto', height:173, spare:true },
    { id:'suv', name:'SUV grande', type:'SUV alto', height:175 },
    { id:'sedan', name:'Berlina/Sedan', type:'Berlina estandar', height:145 },
    { id:'van', name:'Furgoneta', type:'Van mediana', height:195 },
    { id:'pickup', name:'Pickup', type:'Pickup doble cab.', height:178 },
  ];

  const change = (id, d) => setCounts(prev => ({ ...prev, [id]: Math.max(0,(prev[id]||0)+d) }));
  const total = Object.values(counts).reduce((a,b)=>a+b,0);

  const calculate = () => {
    const list = [];
    VEHICLES.forEach(v => { for(let i=0;i<(counts[v.id]||0);i++) list.push({...v}); });
    if(!list.length) { alert(t("loading_addAlert")); return; }

    const berlingos = list.filter(v=>v.id==='berlingo'||v.id==='van');
    const bajos = list.filter(v=>['corsa','sedan'].includes(v.id));
    const suv = list.filter(v=>['kamiq','suv'].includes(v.id));
    const jimny = list.filter(v=>v.id==='jimny');
    let bi=0,ci=0,si=0,ji=0;
    const slots = [];

    const add = (pos,zona,v,dir,note,warn) => slots.push({pos,zona,v,dir,note,warn});

    if(berlingos[bi]) add(1,'Camion sup (trasera)',berlingos[bi++],'MA — de cara','Picado baja parte trasera, crea hueco abajo');
    else if(suv[si]) add(1,'Camion sup (trasera)',suv[si++],'MA','Verificar altura total');
    if(berlingos[bi]) add(2,'Camion sup (delantera)',berlingos[bi++],'MA — de cara','Picado levanta parte delantera');
    else if(suv[si]) add(2,'Camion sup (delantera)',suv[si++],'MA','Verificar altura total');
    if(bajos[ci]) add(3,'Camion inf (bajo plaza 1)',bajos[ci++],'Marcha atras','Habitaculo encaja en hueco picado plaza 1');
    if(bajos[ci]) add(4,'Camion inf (bajo plaza 2)',bajos[ci++],'Marcha atras','Habitaculo encaja en hueco picado plaza 2');
    if(berlingos[bi]) add(5,'Remolque sup (1a)',berlingos[bi++],'MA — pozas','Abrir pozas, medir ejes. -15cm altura');
    if(berlingos[bi]) add(6,'Remolque sup (2a)',berlingos[bi++],'MA — pozas','Nuevas pozas ajustadas al eje');
    if(bajos[ci]) add(7,'Remolque inf (lado lanza)',bajos[ci++],'MA','Posicion delantera, picado levanta morro');
    if(suv[si]) add(8,'Remolque inf (centro)',suv[si++],'MA','Bocadillo: morro bajo plaza 7');
    else if(bajos[ci]) add(8,'Remolque inf (centro)',bajos[ci++],'MA','Bocadillo con plaza 7');
    if(jimny[ji]) add(9,'Remolque inf (trasera)',jimny[ji++],'MA de cara','V-60 si rueda sobresale. Carga dificil.',true);

    const alerts = [];
    if(jimny.length) alerts.push('V-60 obligatoria — Jimny con rueda de repuesto puede sobresalir.');
    if(slots.filter(s=>s.zona.includes('inf')&&s.zona.includes('Remolque')).length>=3) alerts.push('3 coches piso inf remolque: piso sup elevado, altura considerable.');

    setResult({slots, alerts, unloaded: list.length - slots.length});
  };

  return (
    <div style={{maxWidth:900,margin:'0 auto',padding:'0 8px'}}>
      <h2 style={{color:'#0ea5e9',marginBottom:20,fontFamily:"'Rajdhani',sans-serif",fontSize:22}}>{t("loading_title")}</h2>
      <p style={{color:'#9ca3af',fontSize:12,marginBottom:12}}>{t("loading_toLoad")} ({total})</p>
      <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(150px,1fr))',gap:8,marginBottom:20}}>
        {VEHICLES.map(v=>(
          <div key={v.id} style={{background:(counts[v.id]||0)>0?'rgba(14,165,233,0.1)':'#1a2332',border:(counts[v.id]||0)>0?'1px solid #0ea5e9':'1px solid rgba(255,255,255,0.08)',borderRadius:8,padding:'10px 12px'}}>
            <div style={{fontSize:13,fontWeight:600,color:'#e2e8f0'}}>{v.name}</div>
            <div style={{fontSize:11,color:'#9ca3af',marginTop:2}}>{v.height}cm</div>
            <div style={{display:'flex',alignItems:'center',gap:8,marginTop:8}}>
              <button onClick={()=>change(v.id,-1)} style={{width:22,height:22,borderRadius:4,border:'1px solid rgba(255,255,255,0.15)',background:'rgba(255,255,255,0.05)',color:'#e2e8f0',cursor:'pointer',fontSize:14}}>-</button>
              <span style={{fontSize:14,fontWeight:600,color:'#e2e8f0',minWidth:18,textAlign:'center'}}>{counts[v.id]||0}</span>
              <button onClick={()=>change(v.id,+1)} style={{width:22,height:22,borderRadius:4,border:'1px solid rgba(255,255,255,0.15)',background:'rgba(255,255,255,0.05)',color:'#e2e8f0',cursor:'pointer',fontSize:14}}>+</button>
            </div>
          </div>
        ))}
      </div>
      <button onClick={calculate} style={{width:'100%',padding:12,background:total>0?'#0ea5e9':'#374151',border:'none',borderRadius:8,color:'white',fontSize:14,fontWeight:600,cursor:total>0?'pointer':'not-allowed',marginBottom:24}}>
        {t("loading_calc")}
      </button>
      {result && (
        <div>
          {result.alerts.map((a,i)=>(
            <div key={i} style={{background:'rgba(234,179,8,0.1)',border:'1px solid rgba(234,179,8,0.3)',borderRadius:8,padding:'10px 12px',marginBottom:8,fontSize:12,color:'#fbbf24'}}>⚠ {a}</div>
          ))}
          <p style={{color:'#9ca3af',fontSize:12,marginBottom:4}}>{t("loading_instructions")}</p>
          <p style={{color:'#6b7280',fontSize:10,marginBottom:12,fontStyle:'italic'}}>{t("loading_note")}</p>
          {result.slots.map((s,i)=>(
            <div key={i} style={{background:s.warn?'rgba(234,179,8,0.06)':'#1a2332',border:s.warn?'1px solid rgba(234,179,8,0.25)':'1px solid rgba(255,255,255,0.06)',borderRadius:8,padding:'12px 16px',marginBottom:6,display:'flex',gap:12,alignItems:'flex-start'}}>
              <div style={{minWidth:28,height:28,borderRadius:'50%',background:s.warn?'#854F0B':'#0ea5e9',display:'flex',alignItems:'center',justifyContent:'center',fontSize:13,fontWeight:700,color:'white',flexShrink:0}}>{s.pos}</div>
              <div>
                <div style={{fontSize:11,color:'#9ca3af',marginBottom:2}}>{s.zona}</div>
                <div style={{fontSize:13,fontWeight:600,color:'#e2e8f0'}}>{s.v.name} <span style={{color:'#0ea5e9',fontWeight:400}}>— {s.dir}</span></div>
                <div style={{fontSize:11,color:s.warn?'#fbbf24':'#6b7280',marginTop:3}}>{s.note}</div>
              </div>
              <div style={{fontSize:11,color:'#9ca3af',flexShrink:0,marginLeft:'auto'}}>{s.v.height}cm</div>
            </div>
          ))}
          {result.unloaded>0&&<div style={{background:'rgba(239,68,68,0.08)',border:'1px solid rgba(239,68,68,0.2)',borderRadius:8,padding:'10px 16px',marginTop:8,fontSize:12,color:'#f87171'}}>⚠ {t("loading_noSlot", { n: result.unloaded })}</div>}
        </div>
      )}
    </div>
  );
}

function AddressVerifier() {
  const { t, lang } = useLang();
  const [address, setAddress] = useState("");
  const [result, setResult] = useState("");
  const [loading, setLoading] = useState(false);

  const verify = async () => {
    if (!address) return;
    setLoading(true);
    const prompt = `Soy transportista con un camión portacoches (remolque de 19 metros de longitud total, 4 metros de altura, necesita radio de giro de al menos 25 metros).

Necesito entregar vehículos en esta dirección: "${address}"

Analiza:
1. ¿Es accesible esta dirección para un camión de gran tonelaje? (calles estrechas, centros históricos, zonas peatonales, etc.)
2. ¿Hay restricciones conocidas en esa zona? (ZBE, horarios, peso máximo)
3. Si NO es accesible, sugiere 2-3 puntos alternativos de entrega cercanos (polígonos industriales, grandes aparcamientos, gasolineras con espacio)
4. Instrucciones específicas para llegar con el camión si es posible
5. Recomendación final clara: ✅ ACCESIBLE / ⚠️ ACCESO DIFÍCIL / ❌ NO ACCESIBLE`;

    const res = await callClaude(prompt, lang);
    setResult(res);
    setLoading(false);
  };

  return (
    <div>
      <h2 style={{ color: "#a855f7", marginBottom: 20, fontFamily: "'Rajdhani', sans-serif", fontSize: 22 }}>{t("address_title")}</h2>
      <p style={{ color: "#6b7280", fontSize: 13, marginBottom: 16 }}>{t("address_desc")}</p>
      <div style={{ marginBottom: 16 }}>
        <label style={{ color: "#9ca3af", fontSize: 12, display: "block", marginBottom: 6 }}>{t("address_label")}</label>
        <input value={address} onChange={e => setAddress(e.target.value)}
          placeholder={t("address_ph")}
          style={{ width: "100%", padding: "12px 16px", background: "#1a2332", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 8, color: "#fff", fontSize: 14, boxSizing: "border-box" }} />
      </div>
      <button onClick={verify} disabled={loading || !address} style={{
        padding: "12px 24px", borderRadius: 8, border: "none", cursor: "pointer",
        background: address ? "linear-gradient(135deg, #a855f7, #7c3aed)" : "rgba(255,255,255,0.05)",
        color: address ? "#fff" : "#666", fontWeight: 700, fontSize: 14,
      }}>
        {loading ? t("address_verifying") : t("address_verify")}
      </button>

      <div style={{ display: "flex", gap: 10, marginTop: 12, flexWrap: "wrap" }}>
        {["Calle Sierpes 10, Sevilla", "Polígono Industrial, Leganés", "Gran Vía 1, Madrid", "Rambla Catalunya, Barcelona"].map(ex => (
          <button key={ex} onClick={() => setAddress(ex)} style={{
            padding: "6px 12px", borderRadius: 16, background: "rgba(168,85,247,0.1)", border: "1px solid rgba(168,85,247,0.3)",
            color: "#a855f7", fontSize: 11, cursor: "pointer",
          }}>{ex}</button>
        ))}
      </div>

      {result && (
        <div style={{ marginTop: 20, padding: 20, borderRadius: 10, background: "rgba(168,85,247,0.08)", border: "1px solid #a855f7", whiteSpace: "pre-wrap", fontSize: 13, lineHeight: 1.7, color: "#e2e8f0" }}>
          {result}
        </div>
      )}
    </div>
  );
}

export default function KSKDashboard() {
  const [activeTab, setActiveTab] = useState("boss");
  const [lang, setLang] = useState(getSavedLang);
  const t = useMemo(() => makeT(lang), [lang]);

  const changeLang = (l) => { setLang(l); localStorage.setItem("ui_lang", l); };

  const tabColors = { boss: "#facc15", cargo: "#f59e0b", route: "#3b82f6", notify: "#10b981", pickup: "#f97316", cmrcheck: "#22c55e", cmrmake: "#38bdf8", address: "#a855f7", loading: "#0ea5e9", carhunter: "#16a34a" };

  return (
    <LangContext.Provider value={{ lang, t }}>
    <div style={{ minHeight: "100vh", background: "#080c14", fontFamily: "'DM Sans', sans-serif", color: "#fff" }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700&family=Rajdhani:wght@600;700&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        input, select { outline: none; }
        button { font-family: inherit; }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.1); border-radius: 2px; }
      `}</style>

      {/* Header */}
      <div style={{ background: "rgba(8,12,20,0.95)", borderBottom: "1px solid rgba(255,255,255,0.06)", padding: "14px 28px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
          <div style={{ background: "linear-gradient(135deg, #3b82f6, #1d4ed8)", borderRadius: 10, padding: "8px 14px", fontFamily: "'Rajdhani', sans-serif", fontSize: 18, fontWeight: 700, letterSpacing: 1 }}>
            🚛 KSK TRANSPORT
          </div>
          <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>{t("hdr_tagline")}</div>
        </div>
        <div style={{ display: "flex", gap: 16, fontSize: 11, color: "rgba(255,255,255,0.3)", alignItems: "center" }}>
          <span>🇪🇺 {t("hdr_europe")}</span>
          <span>📋 {t("hdr_cmr")}</span>
          <span>⚡ {t("hdr_ai")}</span>
          <select value={lang} onChange={e => changeLang(e.target.value)} title={t("hdr_lang")}
            style={{ background: "#1a2332", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 6, color: "#fff", fontSize: 12, padding: "4px 8px", cursor: "pointer" }}>
            {LANGS.map(l => (
              <option key={l.code} value={l.code}>{l.flag} {l.label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ background: "rgba(8,12,20,0.9)", borderBottom: "1px solid rgba(255,255,255,0.05)", display: "flex", overflowX: "auto", padding: "0 28px" }}>
        {TABS.map(tab => (
          <button key={tab.id} onClick={() => setActiveTab(tab.id)} style={{
            padding: "14px 20px", background: "transparent", border: "none",
            borderBottom: activeTab === tab.id ? `2px solid ${tabColors[tab.id]}` : "2px solid transparent",
            color: activeTab === tab.id ? tabColors[tab.id] : "rgba(255,255,255,0.4)",
            fontSize: 13, fontWeight: activeTab === tab.id ? 600 : 400,
            cursor: "pointer", display: "flex", alignItems: "center", gap: 8, flexShrink: 0,
            transition: "all 0.2s",
          }}>
            <span>{tab.icon}</span> {t(`menu_${tab.id}`)}
          </button>
        ))}
      </div>

      {/* Content */}
      <div style={{ padding: 28, maxWidth: 1000, margin: "0 auto" }}>
        {activeTab === "boss" && <JefeResumen lang={lang} />}
        {activeTab === "cargo" && <CargoCalculator />}
        {activeTab === "route" && <RoutePlanner />}
        {activeTab === "notify" && <ClientNotifier />}
        {activeTab === "pickup" && <PickupCheck lang={lang} />}
        {activeTab === "cmrcheck" && <CmrCheck lang={lang} />}
        {activeTab === "cmrmake" && <CmrPrint lang={lang} />}
        {activeTab === "address" && <AddressVerifier />}
        {activeTab === "loading" && <LoadingAssistant/>}
        {activeTab === "carhunter" && <CarHunter />}
      </div>
    </div>
    </LangContext.Provider>
  );
}
