import { useState, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader, Card, Btn, Badge, Spinner, useIsMobile } from '../../shared/ui';
import { matchesSearch } from '../../shared/utils/search';
import {
    useGetCalibracionResumenQuery,
    useAplicarCodigosSusiMutation,
    useAplicarPesosConoEstandarMutation,
    usePrevisualizarResumenCsvControlGestionMutation,
    useAplicarCalibracionCsvMutation,
    type CsvPreviewResponse,
    type CsvResumenPayload,
} from '../../features/desarrollo/api/calibracion.api';

function parseCsvLineClient(line: string, sep: string): string[] {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
            if (inQuotes && line[i + 1] === '"') {
                current += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (ch === sep && !inQuotes) {
            result.push(current);
            current = '';
        } else {
            current += ch;
        }
    }
    result.push(current);
    return result;
}

function medianClient(values: number[]): number {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    const val = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
    return Math.round(val * 10) / 10;
}

async function aggregateControlGestionCsvInBrowser(file: File): Promise<CsvResumenPayload> {
    const reader = file.stream().getReader();
    const decoder = new TextDecoder('utf-8');
    let leftover = '';
    let isFirstLine = true;
    let sep = ',';
    let iSector = -1;
    let iMaquina = -1;
    let iArticulo = -1;
    let iTiempoTej = -1;
    let iTiempoStd = -1;
    let iEfTej = -1;
    let iAlim = -1;
    let iTricolor = -1;

    let filasTejeduria = 0;
    let filasConTiempoValido = 0;

    type Agg = {
        a: string;
        m: number;
        tej: number[];
        std: number[];
        efSum: number;
        efCount: number;
        min: number;
        max: number;
        n: number;
        da: boolean;
        tri: boolean;
    };
    const map = new Map<string, Agg>();

    const processLine = (rawLine: string) => {
        const line = rawLine.trim();
        if (!line) return;

        if (isFirstLine) {
            isFirstLine = false;
            const cleanHeader = line.replace(/^\uFEFF/, '');
            sep = cleanHeader.split(';').length > cleanHeader.split(',').length ? ';' : ',';
            const headers = parseCsvLineClient(cleanHeader, sep).map((h) => h.trim().toUpperCase());
            const idxOf = (...cands: string[]) => {
                for (const c of cands) {
                    const idx = headers.indexOf(c.toUpperCase());
                    if (idx !== -1) return idx;
                }
                return -1;
            };
            iSector = idxOf('SECTOR GENERICO', 'NOMBRE SECTOR');
            iMaquina = idxOf('MAQUINA');
            iArticulo = idxOf('ARTICULO');
            iTiempoTej = idxOf('TIEMPO TEJ');
            iTiempoStd = idxOf('TIEMPO');
            iEfTej = idxOf('%EFTEJ', '% EF 3', '% EF');
            iAlim = idxOf('ALIMENTACION');
            iTricolor = idxOf('TRICOLOR 2', 'TRICOLOR');

            if (iMaquina === -1 || iArticulo === -1 || iTiempoTej === -1) {
                throw new Error(
                    'El CSV no tiene las columnas esperadas (MAQUINA, ARTICULO, tiempo TEJ). Verificá que sea CONTROL DE GESTION - CARGA.csv.',
                );
            }
            return;
        }

        const cols = parseCsvLineClient(line, sep);
        const sec = iSector !== -1 ? (cols[iSector] || '').trim().toUpperCase() : 'TEJEDURIA';
        if (sec && sec !== 'TEJEDURIA') return;
        filasTejeduria++;

        const artRaw = (cols[iArticulo] || '').trim();
        if (!artRaw || artRaw.toUpperCase() === 'SIN DEFINIR') return;

        const maqNum = Number((cols[iMaquina] || '').trim());
        if (!Number.isFinite(maqNum) || maqNum <= 0) return;

        const tTej = Number((cols[iTiempoTej] || '').trim().replace(',', '.'));
        if (!Number.isFinite(tTej) || tTej <= 10 || tTej > 1200) return;
        filasConTiempoValido++;

        const tStd =
            iTiempoStd !== -1 ? Number((cols[iTiempoStd] || '').trim().replace(',', '.')) : NaN;
        const efNum =
            iEfTej !== -1
                ? Number((cols[iEfTej] || '').trim().replace('%', '').replace(',', '.'))
                : NaN;
        const alim = iAlim !== -1 ? (cols[iAlim] || '').trim().toUpperCase() : '';
        const tric = iTricolor !== -1 ? (cols[iTricolor] || '').trim().toUpperCase() : '';

        const key = `${artRaw}__${maqNum}`;
        let acc = map.get(key);
        if (!acc) {
            acc = {
                a: artRaw,
                m: maqNum,
                tej: [],
                std: [],
                efSum: 0,
                efCount: 0,
                min: tTej,
                max: tTej,
                n: 0,
                da: false,
                tri: false,
            };
            map.set(key, acc);
        }

        acc.n++;
        if (acc.tej.length < 300) acc.tej.push(tTej);
        if (Number.isFinite(tStd) && tStd > 10 && tStd <= 1200 && acc.std.length < 100) {
            acc.std.push(tStd);
        }
        if (Number.isFinite(efNum) && efNum > 0 && efNum <= 150) {
            acc.efSum += efNum;
            acc.efCount++;
        }
        if (tTej < acc.min) acc.min = tTej;
        if (tTej > acc.max) acc.max = tTej;
        if (alim === 'DOBLE') acc.da = true;
        if (tric === 'TRICOLOR') acc.tri = true;
    };

    while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        const chunk = leftover + decoder.decode(value, { stream: true });
        const lines = chunk.split(/\r?\n/);
        leftover = lines.pop() ?? '';
        for (const l of lines) processLine(l);
    }
    if (leftover.trim()) processLine(leftover);

    const grupos = Array.from(map.values()).map((acc) => ({
        a: acc.a,
        m: acc.m,
        med: medianClient(acc.tej),
        std: acc.std.length > 0 ? medianClient(acc.std) : null,
        min: acc.min,
        max: acc.max,
        n: acc.n,
        ef: acc.efCount > 0 ? Math.round((acc.efSum / acc.efCount) * 10) / 10 : null,
        da: acc.da,
        tri: acc.tri,
    }));

    return { filasTejeduria, filasConTiempoValido, grupos };
}

type ActiveTab = 'CSV_TIEMPOS' | 'SUSI' | 'PESOS_CONO' | 'BOM';

export function CalibracionDatosPage() {
    const isMobile = useIsMobile();
    const navigate = useNavigate();
    const csvInputRef = useRef<HTMLInputElement>(null);

    const { data: resumen, isLoading, isFetching, refetch } = useGetCalibracionResumenQuery();
    const [aplicarSusi, { isLoading: savingSusi }] = useAplicarCodigosSusiMutation();
    const [aplicarPesos, { isLoading: savingPesos }] = useAplicarPesosConoEstandarMutation();
    const [previsualizarResumenCsv, { isLoading: parsingCsvApi }] =
        usePrevisualizarResumenCsvControlGestionMutation();
    const [aplicarCsv, { isLoading: applyingCsv }] = useAplicarCalibracionCsvMutation();

    const [activeTab, setActiveTab] = useState<ActiveTab>('CSV_TIEMPOS');
    const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
    const [parsingLocalCsv, setParsingLocalCsv] = useState(false);
    const parsingCsv = parsingLocalCsv || parsingCsvApi;

    // --- Estado Tab 1: CSV Control de Gestión ---
    const [csvPreview, setCsvPreview] = useState<CsvPreviewResponse | null>(null);
    const [csvSearch, setCsvSearch] = useState('');
    const [csvFilterMode, setCsvFilterMode] = useState<'ALL' | 'NEW' | 'BIG_DELTA'>('ALL');
    const [selectedCsvKeys, setSelectedCsvKeys] = useState<Set<string>>(new Set());
    const [alsoApplySusiFromCsv, setAlsoApplySusiFromCsv] = useState(true);
    const [showUnmatchedCsv, setShowUnmatchedCsv] = useState(false);

    // --- Estado Tab 2: Matcheo Susi ---
    const [susiSearch, setSusiSearch] = useState('');
    const [susiEdits, setSusiEdits] = useState<Record<string, string>>({});
    const [selectedSusiIds, setSelectedSusiIds] = useState<Set<string>>(new Set());

    // --- Estado Tab 3: Pesos de Cono ---
    const [pesoEdits, setPesoEdits] = useState<Record<string, string>>({});
    const [soloSiVacio, setSoloSiVacio] = useState(true);

    // KPIs de tiempos actuales
    const tiemposStats = useMemo(() => {
        const list = resumen?.tiempos || [];
        let confirmados = 0;
        let estimados = 0;
        for (const t of list) {
            if (String(t.status).toUpperCase() === 'CONFIRMADO') confirmados += Number(t.cantidad_asignaciones || 0);
            else estimados += Number(t.cantidad_asignaciones || 0);
        }
        return { confirmados, estimados, total: confirmados + estimados };
    }, [resumen]);

    // --- Handlers Tab 1: CSV (procesamiento streaming local en navegador -> envía solo resumen ~300 KB al back) ---
    const handleUploadCsv = async (file: File) => {
        setFeedback(null);
        setParsingLocalCsv(true);
        try {
            const payload = await aggregateControlGestionCsvInBrowser(file);
            setParsingLocalCsv(false);
            const res = await previsualizarResumenCsv(payload).unwrap();
            setCsvPreview(res);
            // Seleccionar todos por defecto
            const allKeys = new Set(
                res.propuestasTiempos.map((p) => `${p.articuloId}__${p.machineTypeId}`),
            );
            setSelectedCsvKeys(allKeys);
            setFeedback({
                type: 'ok',
                text: `CSV analizado: ${res.resumen.paresDetectados} pares (Artículo × Subtipo Der Will) detectados sobre ${res.resumen.articulosMatcheados} artículos (${payload.grupos.length} pares máquina-artículo resumidos desde ${payload.filasTejeduria.toLocaleString('es-AR')} filas).`,
            });
        } catch (err: any) {
            setParsingLocalCsv(false);
            setFeedback({
                type: 'err',
                text: err?.data?.message || err?.message || 'Error al analizar el archivo CSV.',
            });
        }
    };

    const filteredCsvPropuestas = useMemo(() => {
        if (!csvPreview) return [];
        return csvPreview.propuestasTiempos.filter((p) => {
            if (csvFilterMode === 'NEW' && !p.esNuevoRegistro) return false;
            if (csvFilterMode === 'BIG_DELTA' && (p.deltaPct === null || Math.abs(p.deltaPct) < 20)) return false;
            if (!csvSearch.trim()) return true;
            return matchesSearch(
                csvSearch,
                p.codigo,
                p.codigoSusi,
                p.descripcion,
                p.machineTypeName,
                ...p.maquinasEjemplo.map((m) => `M${m}`),
            );
        });
    }, [csvPreview, csvSearch, csvFilterMode]);

    const handleAplicarCsv = async () => {
        if (!csvPreview) return;
        const selectedTiempos = csvPreview.propuestasTiempos
            .filter((p) => selectedCsvKeys.has(`${p.articuloId}__${p.machineTypeId}`))
            .map((p) => ({
                articuloId: p.articuloId,
                machineTypeId: p.machineTypeId,
                cycleTimeSeconds: p.nuevoSeg,
            }));

        const susiMatches = alsoApplySusiFromCsv
            ? csvPreview.propuestasSusi.map((s) => ({
                  articuloId: s.articuloId,
                  codigoSusi: s.codigoSusiSugerido,
              }))
            : [];

        if (selectedTiempos.length === 0 && susiMatches.length === 0) {
            setFeedback({ type: 'err', text: 'No hay filas seleccionadas para aplicar.' });
            return;
        }

        try {
            setFeedback(null);
            const res = await aplicarCsv({ tiempos: selectedTiempos, susiMatches }).unwrap();
            setFeedback({
                type: 'ok',
                text: `Calibración aplicada: ${res.tiemposProcesados} tiempos confirmados en articulo_machine_types y ${res.susiActualizados} códigos Susi guardados.`,
            });
            refetch();
        } catch (err: any) {
            setFeedback({
                type: 'err',
                text: err?.data?.message || err?.message || 'Error al guardar la calibración.',
            });
        }
    };

    // --- Handlers Tab 2: Susi ---
    const filteredSinSusi = useMemo(() => {
        const list = resumen?.susi?.pendientes || [];
        if (!susiSearch.trim()) return list;
        return list.filter((a) =>
            matchesSearch(susiSearch, a.codigo, a.descripcion, a.modelo, a.talle, a.marca, a.codigoSusiSugerido),
        );
    }, [resumen, susiSearch]);

    const handleSelectAllSusiVisible = () => {
        const next = new Set(selectedSusiIds);
        const allSelected = filteredSinSusi.every((a) => next.has(a.id));
        if (allSelected) {
            filteredSinSusi.forEach((a) => next.delete(a.id));
        } else {
            filteredSinSusi.forEach((a) => next.add(a.id));
        }
        setSelectedSusiIds(next);
    };

    const handleGuardarSusi = async () => {
        const pendientes = resumen?.susi?.pendientes || [];
        const matches = pendientes
            .filter((a) => selectedSusiIds.has(a.id))
            .map((a) => ({
                articuloId: a.id,
                codigoSusi: (susiEdits[a.id] ?? a.codigoSusiSugerido).trim(),
            }))
            .filter((m) => m.codigoSusi.length > 0);

        if (matches.length === 0) {
            setFeedback({ type: 'err', text: 'Seleccioná al menos un artículo para guardar su código Susi.' });
            return;
        }

        try {
            setFeedback(null);
            const res = await aplicarSusi({ matches }).unwrap();
            setSelectedSusiIds(new Set());
            setFeedback({
                type: 'ok',
                text: `Se actualizaron ${res.actualizados} códigos de Susi en el catálogo TEJIDO.`,
            });
            refetch();
        } catch (err: any) {
            setFeedback({
                type: 'err',
                text: err?.data?.message || err?.message || 'Error al guardar códigos Susi.',
            });
        }
    };

    // --- Handlers Tab 3: Pesos de Cono ---
    const handleAplicarPesosCono = async () => {
        const categorias = resumen?.pesosCono || [];
        const reglas = categorias
            .map((c) => {
                const rawVal = pesoEdits[c.categoria] ?? (c.pesoSugeridoKg !== null ? String(c.pesoSugeridoKg) : '');
                const num = Number(rawVal.replace(',', '.'));
                return { categoria: c.categoria, pesoConoKg: num, soloSiVacio };
            })
            .filter((r) => Number.isFinite(r.pesoConoKg) && r.pesoConoKg > 0);

        if (reglas.length === 0) {
            setFeedback({ type: 'err', text: 'Ingresá al menos un peso de cono válido.' });
            return;
        }

        try {
            setFeedback(null);
            const res = await aplicarPesos({ reglas }).unwrap();
            setFeedback({
                type: 'ok',
                text: `Se actualizó pesoConoKg en ${res.actualizados} ítems de hilado.`,
            });
            refetch();
        } catch (err: any) {
            setFeedback({
                type: 'err',
                text: err?.data?.message || err?.message || 'Error al actualizar pesos de cono.',
            });
        }
    };

    return (
        <div style={{ paddingBottom: '48px' }}>
            <input
                ref={csvInputRef}
                type="file"
                accept=".csv,text/csv"
                style={{ display: 'none' }}
                onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                        void handleUploadCsv(f);
                        e.target.value = '';
                    }
                }}
            />

            <PageHeader
                title="Calibración de Datos Técnicos (Desarrollo)"
                subtitle="Reemplazá tiempos estimados por tiempos reales de Control de Gestión (Der Will · 27 subtipos), completá códigos de Susi, pesos de cono y auditá estructuras BOM."
            >
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    <Btn variant="secondary" small onClick={() => refetch()} disabled={isFetching}>
                        {isFetching ? 'Actualizando...' : 'Actualizar auditoría'}
                    </Btn>
                    <Btn variant="primary" small onClick={() => csvInputRef.current?.click()} disabled={parsingCsv}>
                        {parsingCsv ? 'Analizando CSV...' : 'Subir CSV Control de Gestión'}
                    </Btn>
                </div>
            </PageHeader>

            {feedback && (
                <div
                    style={{
                        marginBottom: '16px',
                        padding: '12px 16px',
                        borderRadius: '10px',
                        background:
                            feedback.type === 'ok'
                                ? 'rgba(16, 185, 129, 0.14)'
                                : 'rgba(239, 68, 68, 0.14)',
                        border:
                            feedback.type === 'ok'
                                ? '1px solid rgba(16, 185, 129, 0.4)'
                                : '1px solid rgba(239, 68, 68, 0.4)',
                        color: feedback.type === 'ok' ? '#6ee7b7' : '#fca5a5',
                        fontSize: '13px',
                        fontWeight: 600,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '12px',
                    }}
                >
                    <span>{feedback.text}</span>
                    <button
                        onClick={() => setFeedback(null)}
                        style={{
                            background: 'transparent',
                            border: 'none',
                            color: 'inherit',
                            cursor: 'pointer',
                            fontWeight: 800,
                        }}
                    >
                        ✕
                    </button>
                </div>
            )}

            {isLoading && !resumen ? (
                <Card style={{ padding: '48px', textAlign: 'center' }}>
                    <Spinner />
                    <div style={{ marginTop: '12px', color: '#9ca3af', fontSize: '13px' }}>
                        Auditando base de datos...
                    </div>
                </Card>
            ) : (
                <>
                    {/* KPIs de Salud de Datos */}
                    <div
                        style={{
                            display: 'grid',
                            gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)',
                            gap: '12px',
                            marginBottom: '18px',
                        }}
                    >
                        <Card style={{ padding: '14px 16px' }}>
                            <div style={{ fontSize: '11px', color: '#9ca3af', fontWeight: 600, textTransform: 'uppercase' }}>
                                Tiempos Confirmados
                            </div>
                            <div style={{ fontSize: '24px', fontWeight: 800, color: tiemposStats.confirmados > 0 ? '#34d399' : '#f59e0b', marginTop: '4px' }}>
                                {tiemposStats.confirmados} <span style={{ fontSize: '13px', color: '#9ca3af' }}>/ {tiemposStats.total}</span>
                            </div>
                            <div style={{ fontSize: '11px', color: '#9ca3af', marginTop: '2px' }}>
                                {tiemposStats.estimados} asignaciones aún estimadas
                            </div>
                        </Card>

                        <Card style={{ padding: '14px 16px' }}>
                            <div style={{ fontSize: '11px', color: '#9ca3af', fontWeight: 600, textTransform: 'uppercase' }}>
                                Matcheo Código Susi
                            </div>
                            <div style={{ fontSize: '24px', fontWeight: 800, color: '#38bdf8', marginTop: '4px' }}>
                                {resumen?.susi.con_susi || 0}{' '}
                                <span style={{ fontSize: '13px', color: '#9ca3af' }}>
                                    / {resumen?.susi.total_tejido || 0}
                                </span>
                            </div>
                            <div style={{ fontSize: '11px', color: '#fbbf24', marginTop: '2px' }}>
                                {resumen?.susi.sin_susi || 0} artículos TEJIDO sin Susi
                            </div>
                        </Card>

                        <Card style={{ padding: '14px 16px' }}>
                            <div style={{ fontSize: '11px', color: '#9ca3af', fontWeight: 600, textTransform: 'uppercase' }}>
                                Pesos de Cono (Hilados)
                            </div>
                            <div style={{ fontSize: '24px', fontWeight: 800, color: '#a78bfa', marginTop: '4px' }}>
                                {(resumen?.pesosCono || []).reduce((acc, c) => acc + c.conPesoCono, 0)}{' '}
                                <span style={{ fontSize: '13px', color: '#9ca3af' }}>
                                    / {(resumen?.pesosCono || []).reduce((acc, c) => acc + c.totalItems, 0)}
                                </span>
                            </div>
                            <div style={{ fontSize: '11px', color: '#9ca3af', marginTop: '2px' }}>
                                {(resumen?.pesosCono || []).reduce((acc, c) => acc + c.sinPesoCono, 0)} sin pesoConoKg
                            </div>
                        </Card>

                        <Card style={{ padding: '14px 16px' }}>
                            <div style={{ fontSize: '11px', color: '#9ca3af', fontWeight: 600, textTransform: 'uppercase' }}>
                                Estructuras (BOM)
                            </div>
                            <div style={{ fontSize: '24px', fontWeight: 800, color: '#34d399', marginTop: '4px' }}>
                                {resumen?.bom.con_estructura || 0}{' '}
                                <span style={{ fontSize: '13px', color: '#9ca3af' }}>
                                    / {resumen?.bom.total_tejido || 0}
                                </span>
                            </div>
                            <div style={{ fontSize: '11px', color: '#9ca3af', marginTop: '2px' }}>
                                {resumen?.bom.sin_estructura || 0} sin BOM · {resumen?.bom.componentesSinEquivalencia.length || 0} comp. sin ítem
                            </div>
                        </Card>
                    </div>

                    {/* Navegación por Tabs */}
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '16px' }}>
                        {[
                            { id: 'CSV_TIEMPOS' as const, label: '1. Tiempos Reales (CSV Control Gestión)' },
                            { id: 'SUSI' as const, label: `2. Matcheo Susi (${resumen?.susi.sin_susi || 0} pend.)` },
                            { id: 'PESOS_CONO' as const, label: '3. Pesos de Cono' },
                            { id: 'BOM' as const, label: '4. Salud BOM y Equivalencias' },
                        ].map((tab) => (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                style={{
                                    padding: '9px 16px',
                                    borderRadius: '8px',
                                    border:
                                        activeTab === tab.id
                                            ? '1px solid #3b82f6'
                                            : '1px solid rgba(255,255,255,0.12)',
                                    background:
                                        activeTab === tab.id
                                            ? 'rgba(59, 130, 246, 0.2)'
                                            : 'rgba(255,255,255,0.03)',
                                    color: activeTab === tab.id ? '#93c5fd' : '#d1d5db',
                                    fontWeight: 700,
                                    fontSize: '13px',
                                    cursor: 'pointer',
                                }}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {/* ==================== TAB 1: CSV TIEMPOS REALES ==================== */}
                    {activeTab === 'CSV_TIEMPOS' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                            <Card style={{ padding: '18px' }}>
                                <div
                                    style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        flexWrap: 'wrap',
                                        gap: '12px',
                                    }}
                                >
                                    <div>
                                        <div style={{ fontSize: '15px', fontWeight: 700, color: '#f9fafb' }}>
                                            Calibración desde CONTROL DE GESTION - CARGA.csv
                                        </div>
                                        <div style={{ fontSize: '12px', color: '#9ca3af', marginTop: '4px' }}>
                                            Cruza cada fila de Tejeduría por número de máquina (1–190 de <strong>Der Will</strong>, sin tocar Rocotex) contra sus{' '}
                                            <strong>{resumen?.subtiposDerWill.length || 27} subtipos técnicos</strong> y calcula la mediana real de <code>tiempo TEJ</code> por (Artículo × Subtipo).
                                        </div>
                                    </div>
                                    <Btn
                                        variant="primary"
                                        onClick={() => csvInputRef.current?.click()}
                                        disabled={parsingCsv}
                                    >
                                        {parsingCsv ? 'Procesando archivo...' : 'Seleccionar CSV'}
                                    </Btn>
                                </div>

                                {!csvPreview && resumen?.tiempos && resumen.tiempos.length > 0 && (
                                    <div style={{ marginTop: '16px', paddingTop: '14px', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                                        <div style={{ fontSize: '12px', fontWeight: 700, color: '#9ca3af', marginBottom: '8px' }}>
                                            Estado actual en articulo_machine_types:
                                        </div>
                                        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                                            {resumen.tiempos.map((t, idx) => (
                                                <div
                                                    key={idx}
                                                    style={{
                                                        padding: '8px 12px',
                                                        borderRadius: '8px',
                                                        background: 'rgba(255,255,255,0.04)',
                                                        border: '1px solid rgba(255,255,255,0.08)',
                                                        fontSize: '12px',
                                                    }}
                                                >
                                                    <strong>{t.timeSource}</strong> ({t.status}):{' '}
                                                    <span style={{ color: '#93c5fd', fontWeight: 700 }}>
                                                        {t.cantidad_asignaciones}
                                                    </span>{' '}
                                                    asig. · prom.{' '}
                                                    <span style={{ color: '#fbbf24', fontWeight: 700 }}>
                                                        {t.promedio_seg} s
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </Card>

                            {csvPreview && (
                                <>
                                    {/* Resumen de la previsualización */}
                                    <Card style={{ padding: '16px' }}>
                                        <div
                                            style={{
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                alignItems: 'center',
                                                flexWrap: 'wrap',
                                                gap: '12px',
                                                marginBottom: '12px',
                                            }}
                                        >
                                            <div style={{ display: 'flex', gap: '18px', flexWrap: 'wrap', fontSize: '13px' }}>
                                                <div>
                                                    <span style={{ color: '#9ca3af' }}>Pares detectados: </span>
                                                    <strong style={{ color: '#f9fafb' }}>{csvPreview.resumen.paresDetectados}</strong>
                                                </div>
                                                <div>
                                                    <span style={{ color: '#9ca3af' }}>Artículos matcheados: </span>
                                                    <strong style={{ color: '#38bdf8' }}>{csvPreview.resumen.articulosMatcheados}</strong>
                                                </div>
                                                <div>
                                                    <span style={{ color: '#9ca3af' }}>Promedio BD actual: </span>
                                                    <strong style={{ color: '#fbbf24' }}>
                                                        {csvPreview.resumen.promedioActualSeg ?? '—'} s
                                                    </strong>
                                                </div>
                                                <div>
                                                    <span style={{ color: '#9ca3af' }}>Promedio Real CSV: </span>
                                                    <strong style={{ color: '#34d399' }}>
                                                        {csvPreview.resumen.promedioRealCsvSeg ?? '—'} s
                                                    </strong>
                                                </div>
                                                <div>
                                                    <span style={{ color: '#9ca3af' }}>Susi nuevos detectados: </span>
                                                    <strong style={{ color: '#c4b5fd' }}>{csvPreview.resumen.susiNuevosSugeridos}</strong>
                                                </div>
                                            </div>

                                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                                                {csvPreview.resumen.susiNuevosSugeridos > 0 && (
                                                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#d1d5db', cursor: 'pointer' }}>
                                                        <input
                                                            type="checkbox"
                                                            checked={alsoApplySusiFromCsv}
                                                            onChange={(e) => setAlsoApplySusiFromCsv(e.target.checked)}
                                                        />
                                                        Guardar también {csvPreview.resumen.susiNuevosSugeridos} códigos Susi
                                                    </label>
                                                )}
                                                <Btn
                                                    variant="primary"
                                                    onClick={handleAplicarCsv}
                                                    disabled={applyingCsv || selectedCsvKeys.size === 0}
                                                >
                                                    {applyingCsv
                                                        ? 'Aplicando...'
                                                        : `Aplicar ${selectedCsvKeys.size} tiempos reales a BD`}
                                                </Btn>
                                            </div>
                                        </div>

                                        {/* Filtros de tabla preview */}
                                        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                                            <input
                                                type="text"
                                                value={csvSearch}
                                                onChange={(e) => setCsvSearch(e.target.value)}
                                                placeholder="Filtrar por código, Susi, subtipo de máquina..."
                                                style={{
                                                    flex: '1 1 240px',
                                                    background: '#111827',
                                                    color: '#f9fafb',
                                                    border: '1px solid rgba(255,255,255,0.15)',
                                                    borderRadius: '8px',
                                                    padding: '7px 12px',
                                                    fontSize: '13px',
                                                }}
                                            />
                                            <select
                                                value={csvFilterMode}
                                                onChange={(e) => setCsvFilterMode(e.target.value as any)}
                                                style={{
                                                    background: '#1f2937',
                                                    color: '#f9fafb',
                                                    border: '1px solid rgba(255,255,255,0.15)',
                                                    borderRadius: '8px',
                                                    padding: '7px 12px',
                                                    fontSize: '13px',
                                                }}
                                            >
                                                <option value="ALL">Todos ({csvPreview.propuestasTiempos.length})</option>
                                                <option value="BIG_DELTA">Gran diferencia (&ge;20%)</option>
                                                <option value="NEW">Combinaciones nuevas</option>
                                            </select>
                                            {csvPreview.noMatcheadosTop.length > 0 && (
                                                <Btn
                                                    variant="secondary"
                                                    small
                                                    onClick={() => setShowUnmatchedCsv((prev) => !prev)}
                                                >
                                                    {showUnmatchedCsv
                                                        ? 'Ocultar códigos CSV sin match'
                                                        : `Ver ${csvPreview.resumen.codigosCsvSinMatch} códigos CSV sin match`}
                                                </Btn>
                                            )}
                                        </div>
                                    </Card>

                                    {showUnmatchedCsv && (
                                        <Card style={{ padding: '14px 16px' }}>
                                            <div style={{ fontSize: '13px', fontWeight: 700, color: '#fbbf24', marginBottom: '8px' }}>
                                                Top códigos del CSV que no matchearon con ningún artículo TEJIDO de la BD:
                                            </div>
                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                                                {csvPreview.noMatcheadosTop.map((u) => (
                                                    <div
                                                        key={u.codigoCsv}
                                                        style={{
                                                            padding: '5px 10px',
                                                            borderRadius: '6px',
                                                            background: 'rgba(245, 158, 11, 0.1)',
                                                            border: '1px solid rgba(245, 158, 11, 0.3)',
                                                            fontSize: '12px',
                                                            color: '#fde68a',
                                                        }}
                                                    >
                                                        <strong>{u.codigoCsv}</strong> ({u.filasEnCsv} filas · {u.tiempoMedianaSeg}s)
                                                    </div>
                                                ))}
                                            </div>
                                        </Card>
                                    )}

                                    {/* Tabla de propuestas */}
                                    <Card style={{ padding: 0, overflow: 'hidden' }}>
                                        <div style={{ overflowX: 'auto', maxHeight: '560px' }}>
                                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                                                <thead>
                                                    <tr style={{ background: '#111827', borderBottom: '1px solid rgba(255,255,255,0.1)', color: '#9ca3af', textAlign: 'left', position: 'sticky', top: 0 }}>
                                                        <th style={{ padding: '10px 10px' }}>
                                                            <input
                                                                type="checkbox"
                                                                checked={
                                                                    filteredCsvPropuestas.length > 0 &&
                                                                    filteredCsvPropuestas.every((p) =>
                                                                        selectedCsvKeys.has(`${p.articuloId}__${p.machineTypeId}`),
                                                                    )
                                                                }
                                                                onChange={() => {
                                                                    const next = new Set(selectedCsvKeys);
                                                                    const allSel = filteredCsvPropuestas.every((p) =>
                                                                        next.has(`${p.articuloId}__${p.machineTypeId}`),
                                                                    );
                                                                    filteredCsvPropuestas.forEach((p) => {
                                                                        const k = `${p.articuloId}__${p.machineTypeId}`;
                                                                        if (allSel) next.delete(k);
                                                                        else next.add(k);
                                                                    });
                                                                    setSelectedCsvKeys(next);
                                                                }}
                                                            />
                                                        </th>
                                                        <th style={{ padding: '10px 10px' }}>Artículo (BD / Susi)</th>
                                                        <th style={{ padding: '10px 10px' }}>Subtipo Técnico (Der Will)</th>
                                                        <th style={{ padding: '10px 10px', textAlign: 'right' }}>Actual BD</th>
                                                        <th style={{ padding: '10px 10px', textAlign: 'right' }}>Real CSV (Mediana)</th>
                                                        <th style={{ padding: '10px 10px', textAlign: 'right' }}>Dif. %</th>
                                                        <th style={{ padding: '10px 10px', textAlign: 'right' }}>Ef. %</th>
                                                        <th style={{ padding: '10px 10px', textAlign: 'right' }}>Doc/8h</th>
                                                        <th style={{ padding: '10px 10px', textAlign: 'right' }}>Muestras</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {filteredCsvPropuestas.slice(0, 250).map((p) => {
                                                        const k = `${p.articuloId}__${p.machineTypeId}`;
                                                        const checked = selectedCsvKeys.has(k);
                                                        const efFactor = p.eficienciaProm ? p.eficienciaProm / 100 : 0.85;
                                                        const doc8h = Math.round(((8 * 3600) / p.nuevoSeg / 24) * efFactor * 10) / 10;

                                                        return (
                                                            <tr key={k} style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                                                                <td style={{ padding: '8px 10px' }}>
                                                                    <input
                                                                        type="checkbox"
                                                                        checked={checked}
                                                                        onChange={() => {
                                                                            const next = new Set(selectedCsvKeys);
                                                                            if (checked) next.delete(k);
                                                                            else next.add(k);
                                                                            setSelectedCsvKeys(next);
                                                                        }}
                                                                    />
                                                                </td>
                                                                <td style={{ padding: '8px 10px' }}>
                                                                    <div style={{ fontWeight: 700, color: '#f9fafb' }}>{p.codigo}</div>
                                                                    <div style={{ fontSize: '11px', color: '#9ca3af' }}>
                                                                        {p.codigoSusi || 'Sin Susi'}
                                                                        {p.alimentacionDoble && ' · DA'}
                                                                        {p.tricolor && ' · Tricolor'}
                                                                    </div>
                                                                </td>
                                                                <td style={{ padding: '8px 10px', color: '#d1d5db' }}>
                                                                    <div>{p.machineTypeName.replace(/^Tejeduría\s*-\s*/i, '')}</div>
                                                                    <div style={{ fontSize: '10px', color: '#6b7280' }}>
                                                                        Máq: {p.maquinasEjemplo.map((m) => `M${m}`).join(', ')}
                                                                    </div>
                                                                </td>
                                                                <td style={{ padding: '8px 10px', textAlign: 'right', color: '#9ca3af' }}>
                                                                    {p.actualSeg !== null ? `${p.actualSeg} s` : <Badge color="#38bdf8">Nuevo</Badge>}
                                                                </td>
                                                                <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 800, color: '#34d399' }}>
                                                                    {p.nuevoSeg} s
                                                                    <div style={{ fontSize: '10px', color: '#6b7280', fontWeight: 400 }}>
                                                                        ({p.minSeg}–{p.maxSeg}s)
                                                                    </div>
                                                                </td>
                                                                <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 700, color: p.deltaPct && Math.abs(p.deltaPct) >= 20 ? '#fbbf24' : '#9ca3af' }}>
                                                                    {p.deltaPct !== null ? `${p.deltaPct > 0 ? '+' : ''}${p.deltaPct}%` : '—'}
                                                                </td>
                                                                <td style={{ padding: '8px 10px', textAlign: 'right', color: '#d1d5db' }}>
                                                                    {p.eficienciaProm !== null ? `${p.eficienciaProm}%` : '—'}
                                                                </td>
                                                                <td style={{ padding: '8px 10px', textAlign: 'right', color: '#c4b5fd', fontWeight: 700 }}>
                                                                    {doc8h}
                                                                </td>
                                                                <td style={{ padding: '8px 10px', textAlign: 'right', color: '#9ca3af' }}>
                                                                    {p.muestras}
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        </div>
                                        {filteredCsvPropuestas.length > 250 && (
                                            <div style={{ padding: '10px 14px', fontSize: '12px', color: '#9ca3af', borderTop: '1px solid rgba(255,255,255,0.08)' }}>
                                                Mostrando las primeras 250 filas ordenadas por mayor cantidad de muestras. Al aplicar se guardan todas las seleccionadas ({selectedCsvKeys.size}).
                                            </div>
                                        )}
                                    </Card>
                                </>
                            )}
                        </div>
                    )}

                    {/* ==================== TAB 2: MATCHEO CÓDIGOS SUSI ==================== */}
                    {activeTab === 'SUSI' && (
                        <Card style={{ padding: '16px' }}>
                            <div
                                style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    flexWrap: 'wrap',
                                    gap: '10px',
                                    marginBottom: '12px',
                                }}
                            >
                                <input
                                    type="text"
                                    value={susiSearch}
                                    onChange={(e) => setSusiSearch(e.target.value)}
                                    placeholder="Buscar artículo TEJIDO sin código Susi..."
                                    style={{
                                        flex: '1 1 240px',
                                        background: '#111827',
                                        color: '#f9fafb',
                                        border: '1px solid rgba(255,255,255,0.15)',
                                        borderRadius: '8px',
                                        padding: '8px 12px',
                                        fontSize: '13px',
                                    }}
                                />
                                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                    <Btn variant="secondary" small onClick={handleSelectAllSusiVisible}>
                                        Seleccionar / Deseleccionar visibles
                                    </Btn>
                                    <Btn
                                        variant="primary"
                                        small
                                        onClick={handleGuardarSusi}
                                        disabled={savingSusi || selectedSusiIds.size === 0}
                                    >
                                        {savingSusi ? 'Guardando...' : `Guardar ${selectedSusiIds.size} códigos Susi`}
                                    </Btn>
                                </div>
                            </div>

                            {filteredSinSusi.length === 0 ? (
                                <div style={{ padding: '24px', textAlign: 'center', color: '#34d399', fontWeight: 600 }}>
                                    Todos los artículos TEJIDO ya tienen código Susi cargado.
                                </div>
                            ) : (
                                <div style={{ overflowX: 'auto', maxHeight: '520px' }}>
                                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                                        <thead>
                                            <tr style={{ background: '#111827', borderBottom: '1px solid rgba(255,255,255,0.1)', color: '#9ca3af', textAlign: 'left' }}>
                                                <th style={{ padding: '9px 10px' }}>Sel.</th>
                                                <th style={{ padding: '9px 10px' }}>Código BD</th>
                                                <th style={{ padding: '9px 10px' }}>Marca / Modelo / Talle</th>
                                                <th style={{ padding: '9px 10px' }}>Código Susi sugerido (editable)</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {filteredSinSusi.map((a) => {
                                                const isSel = selectedSusiIds.has(a.id);
                                                const val = susiEdits[a.id] ?? a.codigoSusiSugerido;
                                                return (
                                                    <tr key={a.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                                                        <td style={{ padding: '8px 10px' }}>
                                                            <input
                                                                type="checkbox"
                                                                checked={isSel}
                                                                onChange={() => {
                                                                    const next = new Set(selectedSusiIds);
                                                                    if (isSel) next.delete(a.id);
                                                                    else next.add(a.id);
                                                                    setSelectedSusiIds(next);
                                                                }}
                                                            />
                                                        </td>
                                                        <td style={{ padding: '8px 10px' }}>
                                                            <strong style={{ color: '#f9fafb' }}>{a.codigo}</strong>
                                                            <div style={{ fontSize: '11px', color: '#9ca3af' }}>{a.descripcion}</div>
                                                        </td>
                                                        <td style={{ padding: '8px 10px', color: '#d1d5db' }}>
                                                            {[a.marca, a.modelo, a.talle, a.variante].filter(Boolean).join(' · ')}
                                                        </td>
                                                        <td style={{ padding: '8px 10px' }}>
                                                            <input
                                                                type="text"
                                                                value={val}
                                                                onChange={(e) => {
                                                                    setSusiEdits((prev) => ({ ...prev, [a.id]: e.target.value }));
                                                                    if (!selectedSusiIds.has(a.id)) {
                                                                        const next = new Set(selectedSusiIds);
                                                                        next.add(a.id);
                                                                        setSelectedSusiIds(next);
                                                                    }
                                                                }}
                                                                style={{
                                                                    background: '#111827',
                                                                    color: '#93c5fd',
                                                                    border: '1px solid rgba(59, 130, 246, 0.35)',
                                                                    borderRadius: '6px',
                                                                    padding: '5px 8px',
                                                                    fontSize: '12px',
                                                                    fontWeight: 700,
                                                                    width: '210px',
                                                                }}
                                                            />
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </Card>
                    )}

                    {/* ==================== TAB 3: PESOS DE CONO ==================== */}
                    {activeTab === 'PESOS_CONO' && (
                        <Card style={{ padding: '16px' }}>
                            <div
                                style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    flexWrap: 'wrap',
                                    gap: '12px',
                                    marginBottom: '14px',
                                }}
                            >
                                <div>
                                    <div style={{ fontSize: '15px', fontWeight: 700, color: '#f9fafb' }}>
                                        Pesos de Cono por Categoría de Hilado
                                    </div>
                                    <div style={{ fontSize: '12px', color: '#9ca3af', marginTop: '3px' }}>
                                        Estándar acordado: Algodón = 1,0 kg · Nylon / Poliéster = 0,8 kg · Lycra = 3,5 kg · Goma = 0,5 kg.
                                    </div>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#d1d5db', cursor: 'pointer' }}>
                                        <input
                                            type="checkbox"
                                            checked={soloSiVacio}
                                            onChange={(e) => setSoloSiVacio(e.target.checked)}
                                        />
                                        Solo completar ítems vacíos (no pisar manuales)
                                    </label>
                                    <Btn variant="primary" small onClick={handleAplicarPesosCono} disabled={savingPesos}>
                                        {savingPesos ? 'Aplicando...' : 'Aplicar pesos estándar'}
                                    </Btn>
                                </div>
                            </div>

                            <div style={{ overflowX: 'auto' }}>
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                                    <thead>
                                        <tr style={{ background: '#111827', borderBottom: '1px solid rgba(255,255,255,0.1)', color: '#9ca3af', textAlign: 'left' }}>
                                            <th style={{ padding: '10px 12px' }}>Categoría</th>
                                            <th style={{ padding: '10px 12px', textAlign: 'right' }}>Total ítems</th>
                                            <th style={{ padding: '10px 12px', textAlign: 'right' }}>Con peso cargado</th>
                                            <th style={{ padding: '10px 12px', textAlign: 'right' }}>Vacíos</th>
                                            <th style={{ padding: '10px 12px', textAlign: 'right' }}>Peso a aplicar (KG)</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {(resumen?.pesosCono || []).map((c) => {
                                            const val =
                                                pesoEdits[c.categoria] ??
                                                (c.pesoSugeridoKg !== null ? String(c.pesoSugeridoKg) : '');
                                            return (
                                                <tr key={c.categoria} style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                                                    <td style={{ padding: '9px 12px', fontWeight: 700, color: '#f9fafb' }}>
                                                        {c.categoria}
                                                    </td>
                                                    <td style={{ padding: '9px 12px', textAlign: 'right', color: '#d1d5db' }}>
                                                        {c.totalItems}
                                                    </td>
                                                    <td style={{ padding: '9px 12px', textAlign: 'right', color: '#34d399', fontWeight: 700 }}>
                                                        {c.conPesoCono}
                                                    </td>
                                                    <td style={{ padding: '9px 12px', textAlign: 'right', color: c.sinPesoCono > 0 ? '#fbbf24' : '#9ca3af' }}>
                                                        {c.sinPesoCono}
                                                    </td>
                                                    <td style={{ padding: '9px 12px', textAlign: 'right' }}>
                                                        <input
                                                            type="number"
                                                            step="0.1"
                                                            min="0.1"
                                                            value={val}
                                                            onChange={(e) =>
                                                                setPesoEdits((prev) => ({
                                                                    ...prev,
                                                                    [c.categoria]: e.target.value,
                                                                }))
                                                            }
                                                            style={{
                                                                width: '90px',
                                                                textAlign: 'right',
                                                                background: '#111827',
                                                                color: '#f9fafb',
                                                                border: '1px solid rgba(255,255,255,0.18)',
                                                                borderRadius: '6px',
                                                                padding: '5px 8px',
                                                                fontSize: '13px',
                                                                fontWeight: 700,
                                                            }}
                                                        />
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </Card>
                    )}

                    {/* ==================== TAB 4: SALUD BOM Y EQUIVALENCIAS ==================== */}
                    {activeTab === 'BOM' && (
                        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '14px' }}>
                            {/* Componentes sin equivalencia */}
                            <Card style={{ padding: '16px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                                    <div style={{ fontSize: '14px', fontWeight: 700, color: '#f9fafb' }}>
                                        Componentes BOM sin equivalencia a Item ({resumen?.bom.componentesSinEquivalencia.length || 0})
                                    </div>
                                    <Btn variant="secondary" small onClick={() => navigate('/desarrollo/equivalencias')}>
                                        Ir a Equivalencias
                                    </Btn>
                                </div>
                                <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                                    {(resumen?.bom.componentesSinEquivalencia || []).map((c) => (
                                        <div
                                            key={c.codigoComponente}
                                            style={{
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                padding: '7px 0',
                                                borderBottom: '1px solid rgba(255,255,255,0.06)',
                                                fontSize: '12px',
                                            }}
                                        >
                                            <div>
                                                <strong style={{ color: '#fbbf24' }}>{c.codigoComponente}</strong>
                                                {c.descripcionBom && (
                                                    <span style={{ color: '#9ca3af', marginLeft: '8px' }}>{c.descripcionBom}</span>
                                                )}
                                            </div>
                                            <Badge color="#f59e0b">{c.articulosAfectados} art.</Badge>
                                        </div>
                                    ))}
                                </div>
                            </Card>

                            {/* Artículos TEJIDO sin estructura */}
                            <Card style={{ padding: '16px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                                    <div style={{ fontSize: '14px', fontWeight: 700, color: '#f9fafb' }}>
                                        Artículos TEJIDO sin estructura BOM ({resumen?.bom.sinEstructura.length || 0})
                                    </div>
                                    <Btn variant="secondary" small onClick={() => navigate('/desarrollo/estructuras')}>
                                        Ir a Estructuras
                                    </Btn>
                                </div>
                                <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                                    {(resumen?.bom.sinEstructura || []).map((a) => (
                                        <div
                                            key={a.id}
                                            style={{
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                padding: '7px 0',
                                                borderBottom: '1px solid rgba(255,255,255,0.06)',
                                                fontSize: '12px',
                                            }}
                                        >
                                            <div>
                                                <strong style={{ color: '#f9fafb' }}>{a.codigo}</strong>
                                                <div style={{ fontSize: '11px', color: '#9ca3af' }}>{a.descripcion}</div>
                                            </div>
                                            <Badge color="#94a3b8">{a.marca || a.estado}</Badge>
                                        </div>
                                    ))}
                                </div>
                            </Card>

                            {/* Outliers BOM */}
                            <Card style={{ padding: '16px', gridColumn: isMobile ? undefined : '1 / -1' }}>
                                <div style={{ fontSize: '14px', fontWeight: 700, color: '#f9fafb', marginBottom: '6px' }}>
                                    Estructuras con peso atípico (&gt; 2,5 kg o &lt; 0,15 kg por docena) — ({resumen?.bom.outliers.length || 0})
                                </div>
                                <div style={{ fontSize: '12px', color: '#9ca3af', marginBottom: '10px' }}>
                                    Revisá estos artículos (ej. los siliconados <code>_S</code> de 2 niveles con 25 kg) para evitar que inflen el consumo de hilado.
                                </div>
                                <div style={{ maxHeight: '280px', overflowY: 'auto' }}>
                                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                                        <thead>
                                            <tr style={{ background: '#111827', color: '#9ca3af', textAlign: 'left' }}>
                                                <th style={{ padding: '8px 10px' }}>Código</th>
                                                <th style={{ padding: '8px 10px' }}>Susi</th>
                                                <th style={{ padding: '8px 10px' }}>Descripción</th>
                                                <th style={{ padding: '8px 10px', textAlign: 'right' }}>Comp.</th>
                                                <th style={{ padding: '8px 10px', textAlign: 'right' }}>Suma KG/Doc</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {(resumen?.bom.outliers || []).map((o) => (
                                                <tr key={o.id} style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                                                    <td style={{ padding: '7px 10px', fontWeight: 700, color: '#f9fafb' }}>{o.codigo}</td>
                                                    <td style={{ padding: '7px 10px', color: '#93c5fd' }}>{o.codigoSusi || '—'}</td>
                                                    <td style={{ padding: '7px 10px', color: '#d1d5db' }}>{o.descripcion}</td>
                                                    <td style={{ padding: '7px 10px', textAlign: 'right', color: '#9ca3af' }}>{o.cantComponentes}</td>
                                                    <td style={{ padding: '7px 10px', textAlign: 'right', fontWeight: 800, color: '#f87171' }}>
                                                        {o.sumaKgDocena} kg
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            </Card>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}

export default CalibracionDatosPage;
