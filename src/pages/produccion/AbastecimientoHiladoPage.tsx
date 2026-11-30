import React, { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { PageHeader, Card, Btn, Badge, Spinner, useIsMobile } from '../../shared/ui';
import { matchesSearch } from '../../shared/utils/search';
import {
    useGetUltimaPlanillaProduccionQuery,
    useListarPlanillasProduccionQuery,
    useLazyGetPlanillaProduccionByIdQuery,
} from '../../features/quality/ordenes-produccion/api/ordenesProduccion.api';
import type {
    ProduccionParseResult,
    ParsedMachineEntry,
    HiladoPlanillaItem,
} from '../../features/quality/ordenes-produccion/types/ordenesProduccion.types';

interface HiladoMaquinaConsolidado {
    codigoItem: string;
    codigoComponente: string;
    descripcion: string;
    consumoTotalKg: number;
    consumoMananaKg: number;
    consumoNocheKg: number;
    conosEstimados: number;
    posicionesPicking: string[];
    stockPickingKg: number | null;
    stockTotalKg: number | null;
    tipoMaterialCono: string;
}

interface MaquinaAbastecimientoView {
    machine: number;
    area: string;
    machineTypeName: string | null;
    machineStatus: string | null;
    entries: ParsedMachineEntry[];
    hasChangeover: boolean;
    turnos: string[];
    totalKg: number;
    totalKgManana: number;
    totalKgNoche: number;
    totalConos: number;
    totalDocenas: number;
    totalHoras: number;
    sinEstructura: boolean;
    hilados: HiladoMaquinaConsolidado[];
}

interface HiladoResumenFiltrado {
    codigoItem: string;
    codigoComponente: string;
    descripcion: string;
    tipoMaterialCono: string;
    categoria: string;
    posicionesPicking: string[];
    stockPickingKg: number | null;
    stockTotalKg: number | null;
    consumoTotalKg: number;
    consumoMananaKg: number;
    consumoNocheKg: number;
    conosEstimados: number;
    maquinas: number[];
    detalleMaquinas: {
        machine: number;
        area: string;
        shift: string;
        articuloCodigo: string;
        articuloDesc: string;
        consumoKg: number;
        conos: number;
    }[];
}

const TIPO_HILADO_COLORS: Record<string, string> = {
    ALGODON: '#38bdf8',
    NYLON: '#a78bfa',
    LYCRA: '#f472b6',
    GOMA: '#fbbf24',
    OTRO: '#94a3b8',
};

const formatKg = (val: number) =>
    Number(val || 0).toLocaleString('es-AR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    });

const formatNum = (val: number) =>
    Number(val || 0).toLocaleString('es-AR', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 1,
    });

export default function AbastecimientoHiladoPage() {
    const isMobile = useIsMobile();
    const navigate = useNavigate();

    // Contexto de planta y sector (igual que Carga de Producción del Día)
    const [plantaSeleccionada, setPlantaSeleccionada] = useState<string>('Der Will');
    const [sectorSeleccionado, setSectorSeleccionado] = useState<string>('TEJEDURIA');

    const {
        data: ultimaPlanilla,
        isLoading: loadingPlanilla,
        isFetching: fetchingPlanilla,
        refetch: refetchPlanilla,
    } = useGetUltimaPlanillaProduccionQuery({
        plantaId: plantaSeleccionada,
        sector: sectorSeleccionado,
    });

    const { data: historialPlanillas = [] } = useListarPlanillasProduccionQuery();
    const [fetchPlanillaById, { isFetching: loadingHistorica }] = useLazyGetPlanillaProduccionByIdQuery();
    const [selectedPlanilla, setSelectedPlanilla] = useState<ProduccionParseResult | null>(null);
    const [selectedPlanillaId, setSelectedPlanillaId] = useState<string>('');

    const activePlanilla = selectedPlanilla || ultimaPlanilla;

    // Pestañas y vista
    const [activeTab, setActiveTab] = useState<'MAQUINAS' | 'HILADOS'>('MAQUINAS');
    const [viewMode, setViewMode] = useState<'CARDS' | 'TABLE'>('CARDS');

    // Filtros
    const [searchText, setSearchText] = useState('');
    const [filterArea, setFilterArea] = useState<string>('TODAS');
    const [filterTurno, setFilterTurno] = useState<'TODOS' | 'M' | 'N'>('TODOS');
    const [onlyChangeovers, setOnlyChangeovers] = useState(false);
    const [filterTipoHilado, setFilterTipoHilado] = useState<string>('TODOS');
    const [expandedHiladoCode, setExpandedHiladoCode] = useState<string | null>(null);

    const handleSelectPlanillaHistorica = async (id: string) => {
        setSelectedPlanillaId(id);
        if (!id) {
            setSelectedPlanilla(null);
            return;
        }
        try {
            const data = await fetchPlanillaById(id).unwrap();
            if (data) setSelectedPlanilla(data);
        } catch {
            alert('No se pudo cargar la planilla seleccionada.');
        }
    };

    const plantasOpciones = useMemo(() => {
        const disponibles = activePlanilla?.contextoPlanta?.plantasDisponibles || [];
        if (disponibles.length > 0) return disponibles;
        return [{ id: 'Der Will', nombre: 'Der Will' }];
    }, [activePlanilla]);

    const sectoresOpciones = useMemo(() => {
        const disponibles = activePlanilla?.contextoPlanta?.sectoresDisponibles || [];
        if (disponibles.length > 0) return disponibles;
        return ['TEJEDURIA'];
    }, [activePlanilla]);

    const fechaDiaFormateada = useMemo(() => {
        const currentYear = new Date().getFullYear();
        const rawDates = activePlanilla?.fechas || [];
        if (rawDates.length === 0) return 'Sin fecha';
        return rawDates
            .map((d) => {
                const parts = d.split('-');
                if (parts.length === 2) return `${parts[0]}/${parts[1]}/${currentYear}`;
                return d;
            })
            .join(', ');
    }, [activePlanilla]);

    // Mapa rápido de información global de hilado (stock, picking, tipo de cono)
    const hiladoInfoMap = useMemo(() => {
        const map = new Map<string, HiladoPlanillaItem>();
        const listado = activePlanilla?.listadoHilado || [];
        for (const h of listado) {
            if (h.codigoHilado) map.set(h.codigoHilado, h);
            if (h.codigoComponenteBom) map.set(h.codigoComponenteBom, h);
        }
        return map;
    }, [activePlanilla]);

    // Áreas disponibles en la planilla
    const areasDisponibles = useMemo(() => {
        const set = new Set<string>();
        (activePlanilla?.maquinas || []).forEach((m) => {
            if (m.area) set.add(String(m.area));
        });
        return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    }, [activePlanilla]);

    // 1. Construir vista agrupada por Máquina (respetando filtros de Área y Turno)
    const maquinasAgrupadas: MaquinaAbastecimientoView[] = useMemo(() => {
        const rawEntries = activePlanilla?.maquinas || [];
        const byMachine = new Map<number, ParsedMachineEntry[]>();

        for (const entry of rawEntries) {
            if (filterArea !== 'TODAS' && String(entry.area || '') !== filterArea) continue;
            if (filterTurno !== 'TODOS' && (entry.shift || 'M') !== filterTurno) continue;

            if (!byMachine.has(entry.machine)) {
                byMachine.set(entry.machine, []);
            }
            byMachine.get(entry.machine)!.push(entry);
        }

        const result: MaquinaAbastecimientoView[] = [];

        for (const [machineNum, entries] of byMachine.entries()) {
            // Ordenar entradas: Mañana antes que Noche, y orden dentro del turno
            entries.sort((a, b) => {
                const sA = a.shift === 'M' ? 0 : 1;
                const sB = b.shift === 'M' ? 0 : 1;
                if (sA !== sB) return sA - sB;
                return (a.orderInShift || 0) - (b.orderInShift || 0);
            });

            const hiladosMap = new Map<string, HiladoMaquinaConsolidado>();
            let totalKg = 0;
            let totalKgManana = 0;
            let totalKgNoche = 0;
            let totalConos = 0;
            let totalDocenas = 0;
            let totalHoras = 0;
            let hasChangeover = false;
            let sinEstructura = false;
            const turnosSet = new Set<string>();

            for (const e of entries) {
                const turno = e.shift || 'M';
                turnosSet.add(turno);
                if (e.hasChangeover) hasChangeover = true;
                totalDocenas += Number(e.docenasEstimadas || 0);
                totalHoras += Number(e.netHours || 0);

                const hiladosEntry = e.hiladosMaquina || [];
                if (hiladosEntry.length === 0) {
                    sinEstructura = true;
                }

                for (const h of hiladosEntry) {
                    const key = h.codigoItem || h.codigoComponente;
                    const globalInfo =
                        hiladoInfoMap.get(h.codigoItem) || hiladoInfoMap.get(h.codigoComponente);

                    if (!hiladosMap.has(key)) {
                        hiladosMap.set(key, {
                            codigoItem: h.codigoItem || h.codigoComponente,
                            codigoComponente: h.codigoComponente,
                            descripcion: globalInfo?.descripcionHilado || h.descripcion || h.codigoItem,
                            consumoTotalKg: 0,
                            consumoMananaKg: 0,
                            consumoNocheKg: 0,
                            conosEstimados: 0,
                            posicionesPicking: globalInfo?.posicionesPicking || [],
                            stockPickingKg: globalInfo ? globalInfo.stockPickingKg : null,
                            stockTotalKg: globalInfo ? globalInfo.stockTotalKg : null,
                            tipoMaterialCono: globalInfo?.tipoMaterialCono || 'OTRO',
                        });
                    }

                    const acc = hiladosMap.get(key)!;
                    const kg = Number(h.consumoKg || 0);
                    const conos = Number(h.conosEstimados || 0);

                    acc.consumoTotalKg = Math.round((acc.consumoTotalKg + kg) * 100) / 100;
                    if (turno === 'N') {
                        acc.consumoNocheKg = Math.round((acc.consumoNocheKg + kg) * 100) / 100;
                        totalKgNoche += kg;
                    } else {
                        acc.consumoMananaKg = Math.round((acc.consumoMananaKg + kg) * 100) / 100;
                        totalKgManana += kg;
                    }
                    acc.conosEstimados += conos;
                    totalKg += kg;
                    totalConos += conos;
                }
            }

            const hiladosList = Array.from(hiladosMap.values()).sort(
                (a, b) => b.consumoTotalKg - a.consumoTotalKg,
            );

            const first = entries[0];
            result.push({
                machine: machineNum,
                area: first.area ? String(first.area) : '-',
                machineTypeName: first.machineTypeName || null,
                machineStatus: first.machineStatus || null,
                entries,
                hasChangeover,
                turnos: Array.from(turnosSet),
                totalKg: Math.round(totalKg * 100) / 100,
                totalKgManana: Math.round(totalKgManana * 100) / 100,
                totalKgNoche: Math.round(totalKgNoche * 100) / 100,
                totalConos,
                totalDocenas: Math.round(totalDocenas * 100) / 100,
                totalHoras: Math.round(totalHoras * 10) / 10,
                sinEstructura,
                hilados: hiladosList,
            });
        }

        return result.sort((a, b) => a.machine - b.machine);
    }, [activePlanilla, filterArea, filterTurno, hiladoInfoMap]);

    // Filtrado final de máquinas por búsqueda, cambio y tipo de hilado
    const filteredMaquinas = useMemo(() => {
        return maquinasAgrupadas.filter((m) => {
            if (onlyChangeovers && !m.hasChangeover) return false;
            if (
                filterTipoHilado !== 'TODOS' &&
                !m.hilados.some((h) => h.tipoMaterialCono === filterTipoHilado)
            ) {
                return false;
            }
            if (!searchText.trim()) return true;

            return matchesSearch(
                searchText,
                String(m.machine),
                `M${m.machine}`,
                `Maquina ${m.machine}`,
                `Area ${m.area}`,
                m.machineTypeName,
                ...m.entries.flatMap((e) => [
                    e.articleCode,
                    e.articleRaw,
                    e.matchedArticle?.codigo,
                    e.matchedArticle?.descripcion,
                    e.descRaw,
                    e.colorRaw,
                    e.talle,
                ]),
                ...m.hilados.flatMap((h) => [
                    h.codigoItem,
                    h.codigoComponente,
                    h.descripcion,
                    ...h.posicionesPicking,
                ]),
            );
        });
    }, [maquinasAgrupadas, onlyChangeovers, filterTipoHilado, searchText]);

    // 2. Construir Resumen Consolidado por Hilado (derivado de las máquinas filtradas por área/turno)
    const hiladosResumen: HiladoResumenFiltrado[] = useMemo(() => {
        const map = new Map<string, HiladoResumenFiltrado>();

        for (const m of maquinasAgrupadas) {
            if (onlyChangeovers && !m.hasChangeover) continue;

            for (const e of m.entries) {
                const turno = e.shift || 'M';
                const artCod = e.matchedArticle?.codigo || e.articleCode || e.articleRaw || '-';
                const artDesc = e.matchedArticle?.descripcion || e.descRaw || '';

                for (const h of e.hiladosMaquina || []) {
                    const key = h.codigoItem || h.codigoComponente;
                    const globalInfo =
                        hiladoInfoMap.get(h.codigoItem) || hiladoInfoMap.get(h.codigoComponente);

                    if (!map.has(key)) {
                        map.set(key, {
                            codigoItem: h.codigoItem || h.codigoComponente,
                            codigoComponente: h.codigoComponente,
                            descripcion: globalInfo?.descripcionHilado || h.descripcion || key,
                            tipoMaterialCono: globalInfo?.tipoMaterialCono || 'OTRO',
                            categoria: globalInfo?.categoria || 'HILADO',
                            posicionesPicking: globalInfo?.posicionesPicking || [],
                            stockPickingKg: globalInfo ? globalInfo.stockPickingKg : null,
                            stockTotalKg: globalInfo ? globalInfo.stockTotalKg : null,
                            consumoTotalKg: 0,
                            consumoMananaKg: 0,
                            consumoNocheKg: 0,
                            conosEstimados: 0,
                            maquinas: [],
                            detalleMaquinas: [],
                        });
                    }

                    const acc = map.get(key)!;
                    const kg = Number(h.consumoKg || 0);
                    const conos = Number(h.conosEstimados || 0);

                    acc.consumoTotalKg = Math.round((acc.consumoTotalKg + kg) * 100) / 100;
                    if (turno === 'N') {
                        acc.consumoNocheKg = Math.round((acc.consumoNocheKg + kg) * 100) / 100;
                    } else {
                        acc.consumoMananaKg = Math.round((acc.consumoMananaKg + kg) * 100) / 100;
                    }
                    acc.conosEstimados += conos;
                    if (!acc.maquinas.includes(m.machine)) {
                        acc.maquinas.push(m.machine);
                    }
                    acc.detalleMaquinas.push({
                        machine: m.machine,
                        area: m.area,
                        shift: turno,
                        articuloCodigo: artCod,
                        articuloDesc: artDesc,
                        consumoKg: kg,
                        conos,
                    });
                }
            }
        }

        let list = Array.from(map.values()).map((item) => ({
            ...item,
            maquinas: item.maquinas.sort((a, b) => a - b),
            detalleMaquinas: item.detalleMaquinas.sort(
                (a, b) => a.machine - b.machine || a.shift.localeCompare(b.shift),
            ),
        }));

        if (filterTipoHilado !== 'TODOS') {
            list = list.filter((h) => h.tipoMaterialCono === filterTipoHilado);
        }

        if (searchText.trim()) {
            list = list.filter((h) =>
                matchesSearch(
                    searchText,
                    h.codigoItem,
                    h.codigoComponente,
                    h.descripcion,
                    h.categoria,
                    ...h.posicionesPicking,
                    ...h.maquinas.map((m) => `M${m}`),
                    ...h.detalleMaquinas.flatMap((d) => [d.articuloCodigo, d.articuloDesc]),
                ),
            );
        }

        return list.sort((a, b) => b.consumoTotalKg - a.consumoTotalKg);
    }, [maquinasAgrupadas, onlyChangeovers, filterTipoHilado, searchText, hiladoInfoMap]);

    // KPIs globales sobre la vista filtrada
    const kpis = useMemo(() => {
        const totalMaquinas = filteredMaquinas.length;
        const maquinasConCambio = filteredMaquinas.filter((m) => m.hasChangeover).length;
        const maquinasSinEstructura = filteredMaquinas.filter((m) => m.sinEstructura).length;
        const totalKg = filteredMaquinas.reduce((acc, m) => acc + m.totalKg, 0);
        const totalKgM = filteredMaquinas.reduce((acc, m) => acc + m.totalKgManana, 0);
        const totalKgN = filteredMaquinas.reduce((acc, m) => acc + m.totalKgNoche, 0);
        const totalConos = filteredMaquinas.reduce((acc, m) => acc + m.totalConos, 0);
        const hiladosUnicos = new Set(
            filteredMaquinas.flatMap((m) => m.hilados.map((h) => h.codigoItem)),
        ).size;

        return {
            totalMaquinas,
            maquinasConCambio,
            maquinasSinEstructura,
            totalKg: Math.round(totalKg * 100) / 100,
            totalKgM: Math.round(totalKgM * 100) / 100,
            totalKgN: Math.round(totalKgN * 100) / 100,
            totalConos,
            hiladosUnicos,
        };
    }, [filteredMaquinas]);

    const handleExportExcel = () => {
        const wb = XLSX.utils.book_new();

        // Hoja 1: Por Máquina
        const rowsMaquinas: Record<string, any>[] = [];
        for (const m of filteredMaquinas) {
            const artsText = Array.from(
                new Set(
                    m.entries.map(
                        (e) =>
                            `${e.shift || 'M'}: ${e.matchedArticle?.codigo || e.articleCode || e.articleRaw}`,
                    ),
                ),
            ).join(' | ');

            if (m.hilados.length === 0) {
                rowsMaquinas.push({
                    'Máquina': `M${m.machine}`,
                    'Área': `Área ${m.area}`,
                    'Cambio': m.hasChangeover ? 'SÍ' : 'NO',
                    'Artículos': artsText,
                    'Código Hilado': 'SIN ESTRUCTURA',
                    'Descripción Hilado': 'Completar en Carga de Producción del Día',
                    'Ubicación Picking': '-',
                    'KG Mañana': 0,
                    'KG Noche': 0,
                    'KG Planeado Total': 0,
                    'Conos Estimados': 0,
                });
            } else {
                for (const h of m.hilados) {
                    rowsMaquinas.push({
                        'Máquina': `M${m.machine}`,
                        'Área': `Área ${m.area}`,
                        'Cambio': m.hasChangeover ? 'SÍ' : 'NO',
                        'Artículos': artsText,
                        'Código Hilado': h.codigoItem,
                        'Descripción Hilado': h.descripcion,
                        'Ubicación Picking': h.posicionesPicking.join(', ') || '-',
                        'KG Mañana': h.consumoMananaKg,
                        'KG Noche': h.consumoNocheKg,
                        'KG Planeado Total': h.consumoTotalKg,
                        'Conos Estimados': h.conosEstimados,
                    });
                }
            }
        }
        const ws1 = XLSX.utils.json_to_sheet(rowsMaquinas);
        XLSX.utils.book_append_sheet(wb, ws1, 'Por Máquina');

        // Hoja 2: Resumen por Hilado
        const rowsHilados = hiladosResumen.map((h) => ({
            'Código Hilado': h.codigoItem,
            'Descripción': h.descripcion,
            'Material': h.tipoMaterialCono,
            'Ubicación Picking': h.posicionesPicking.join(', ') || '-',
            'Stock Picking (KG)': h.stockPickingKg ?? '-',
            'KG Mañana': h.consumoMananaKg,
            'KG Noche': h.consumoNocheKg,
            'KG Planeado Total': h.consumoTotalKg,
            'Conos Estimados': h.conosEstimados,
            'Cant. Máquinas': h.maquinas.length,
            'Máquinas': h.maquinas.map((m) => `M${m}`).join(', '),
        }));
        const ws2 = XLSX.utils.json_to_sheet(rowsHilados);
        XLSX.utils.book_append_sheet(wb, ws2, 'Resumen por Hilado');

        const safeDate = fechaDiaFormateada.replace(/[/,\s]+/g, '_');
        XLSX.writeFile(wb, `abastecimiento_hilado_${safeDate}.xlsx`);
    };

    const handleJumpToMachine = (machineNum: number) => {
        setSearchText(`M${machineNum}`);
        setActiveTab('MAQUINAS');
    };

    const selectStyle: React.CSSProperties = {
        background: '#1f2937',
        color: '#f9fafb',
        border: '1px solid rgba(255,255,255,0.15)',
        borderRadius: '8px',
        padding: '7px 12px',
        fontSize: '13px',
        fontWeight: 600,
        cursor: 'pointer',
    };

    return (
        <div style={{ paddingBottom: '48px' }}>
            <PageHeader
                title="Abastecimiento de Hilado"
                subtitle="Vista del abastecedor: máquinas activas, hilados en uso y consumo planeado a partir de la Carga de Producción del Día."
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontSize: '12px', color: '#9ca3af', fontWeight: 600 }}>Planta:</span>
                        <select
                            value={plantaSeleccionada}
                            onChange={(e) => {
                                setPlantaSeleccionada(e.target.value);
                                setSelectedPlanilla(null);
                                setSelectedPlanillaId('');
                            }}
                            style={selectStyle}
                        >
                            {plantasOpciones.map((p) => (
                                <option key={p.id || p.nombre} value={p.nombre}>
                                    {p.nombre}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontSize: '12px', color: '#9ca3af', fontWeight: 600 }}>Sector:</span>
                        <select
                            value={sectorSeleccionado}
                            onChange={(e) => {
                                setSectorSeleccionado(e.target.value);
                                setSelectedPlanilla(null);
                                setSelectedPlanillaId('');
                            }}
                            style={selectStyle}
                        >
                            {sectoresOpciones.map((sec) => (
                                <option key={sec} value={sec}>
                                    {sec === 'TEJEDURIA' ? 'Tejeduría' : sec}
                                </option>
                            ))}
                        </select>
                    </div>

                    {historialPlanillas.length > 0 && (
                        <select
                            value={selectedPlanillaId}
                            onChange={(e) => handleSelectPlanillaHistorica(e.target.value)}
                            style={{ ...selectStyle, maxWidth: '210px' }}
                            title="Seleccionar otra planilla cargada"
                        >
                            <option value="">Última planilla ({fechaDiaFormateada})</option>
                            {historialPlanillas.slice(0, 15).map((p: any) => (
                                <option key={p.id} value={p.id}>
                                    {(p.fechas || []).join(', ') || 'Planilla'} —{' '}
                                    {p.creadoEn
                                        ? new Date(p.creadoEn).toLocaleDateString('es-AR')
                                        : p.id.slice(0, 6)}
                                </option>
                            ))}
                        </select>
                    )}

                    <Btn
                        variant="secondary"
                        small
                        onClick={() => refetchPlanilla()}
                        disabled={fetchingPlanilla || loadingHistorica}
                    >
                        {fetchingPlanilla || loadingHistorica ? 'Actualizando...' : 'Actualizar'}
                    </Btn>

                    {activePlanilla && (
                        <Btn variant="primary" small onClick={handleExportExcel}>
                            Exportar Excel
                        </Btn>
                    )}
                </div>
            </PageHeader>

            {/* Estado de carga */}
            {loadingPlanilla && !activePlanilla ? (
                <Card style={{ padding: '48px', textAlign: 'center' }}>
                    <Spinner />
                    <div style={{ marginTop: '12px', color: '#9ca3af', fontSize: '14px' }}>
                        Cargando datos de producción diaria...
                    </div>
                </Card>
            ) : !activePlanilla || (activePlanilla.maquinas || []).length === 0 ? (
                <Card style={{ padding: '42px 24px', textAlign: 'center' }}>
                    <div style={{ fontSize: '36px', marginBottom: '10px' }}>🧵</div>
                    <div style={{ fontSize: '16px', fontWeight: 700, color: '#f3f4f6', marginBottom: '6px' }}>
                        Todavía no hay una planilla diaria cargada
                    </div>
                    <div
                        style={{
                            fontSize: '13px',
                            color: '#9ca3af',
                            maxWidth: '480px',
                            margin: '0 auto 18px',
                            lineHeight: 1.5,
                        }}
                    >
                        Los datos de máquinas, hilados y consumo planeado se generan automáticamente desde la{' '}
                        <strong>Carga de Producción del Día</strong>.
                    </div>
                    <Btn variant="primary" onClick={() => navigate('/produccion/planificacion')}>
                        Ir a Carga de Producción del Día
                    </Btn>
                </Card>
            ) : (
                <>
                    {/* Banner de contexto de la planilla */}
                    <div
                        style={{
                            marginBottom: '16px',
                            padding: '10px 16px',
                            borderRadius: '10px',
                            background: 'rgba(59, 130, 246, 0.08)',
                            border: '1px solid rgba(59, 130, 246, 0.22)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                            gap: '10px',
                            fontSize: '13px',
                        }}
                    >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                            <span style={{ fontWeight: 700, color: '#93c5fd' }}>
                                Planilla activa: {fechaDiaFormateada}
                            </span>
                            <span style={{ color: '#9ca3af' }}>•</span>
                            <span style={{ color: '#d1d5db' }}>
                                Planta <strong>{plantaSeleccionada}</strong> (
                                {sectorSeleccionado === 'TEJEDURIA' ? 'Tejeduría' : sectorSeleccionado})
                            </span>
                            {activePlanilla.turnos?.length > 0 && (
                                <>
                                    <span style={{ color: '#9ca3af' }}>•</span>
                                    <span style={{ color: '#d1d5db' }}>
                                        Turnos:{' '}
                                        {activePlanilla.turnos
                                            .map((t) => (t === 'M' ? 'Mañana (M)' : t === 'N' ? 'Noche (N)' : t))
                                            .join(' / ')}
                                    </span>
                                </>
                            )}
                        </div>
                        {kpis.maquinasSinEstructura > 0 && (
                            <button
                                onClick={() => navigate('/produccion/planificacion')}
                                style={{
                                    background: 'rgba(245, 158, 11, 0.16)',
                                    border: '1px solid rgba(245, 158, 11, 0.4)',
                                    color: '#fbbf24',
                                    borderRadius: '6px',
                                    padding: '4px 10px',
                                    fontSize: '12px',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                }}
                            >
                                ⚠️ {kpis.maquinasSinEstructura}{' '}
                                {kpis.maquinasSinEstructura === 1
                                    ? 'máquina sin estructura de hilado'
                                    : 'máquinas sin estructura de hilado'}{' '}
                                → Revisar en Planilla
                            </button>
                        )}
                    </div>

                    {/* KPIs principales */}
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
                                Máquinas en vista
                            </div>
                            <div style={{ fontSize: '24px', fontWeight: 800, color: '#f9fafb', marginTop: '4px' }}>
                                {kpis.totalMaquinas}
                            </div>
                            <div style={{ fontSize: '11px', color: '#9ca3af', marginTop: '2px' }}>
                                {kpis.maquinasConCambio > 0
                                    ? `${kpis.maquinasConCambio} con cambio programado`
                                    : 'Sin cambios en esta vista'}
                            </div>
                        </Card>

                        <Card style={{ padding: '14px 16px' }}>
                            <div style={{ fontSize: '11px', color: '#9ca3af', fontWeight: 600, textTransform: 'uppercase' }}>
                                Hilados distintos
                            </div>
                            <div style={{ fontSize: '24px', fontWeight: 800, color: '#38bdf8', marginTop: '4px' }}>
                                {kpis.hiladosUnicos}
                            </div>
                            <div style={{ fontSize: '11px', color: '#9ca3af', marginTop: '2px' }}>
                                Según receta (BOM) de los artículos
                            </div>
                        </Card>

                        <Card style={{ padding: '14px 16px' }}>
                            <div style={{ fontSize: '11px', color: '#9ca3af', fontWeight: 600, textTransform: 'uppercase' }}>
                                Total planeado (KG)
                            </div>
                            <div style={{ fontSize: '24px', fontWeight: 800, color: '#34d399', marginTop: '4px' }}>
                                {formatKg(kpis.totalKg)} <span style={{ fontSize: '13px', fontWeight: 600 }}>kg</span>
                            </div>
                            <div style={{ fontSize: '11px', color: '#9ca3af', marginTop: '2px' }}>
                                M: {formatKg(kpis.totalKgM)} kg · N: {formatKg(kpis.totalKgN)} kg
                            </div>
                        </Card>

                        <Card style={{ padding: '14px 16px' }}>
                            <div style={{ fontSize: '11px', color: '#9ca3af', fontWeight: 600, textTransform: 'uppercase' }}>
                                Conos estimados
                            </div>
                            <div style={{ fontSize: '24px', fontWeight: 800, color: '#a78bfa', marginTop: '4px' }}>
                                {kpis.totalConos}
                            </div>
                            <div style={{ fontSize: '11px', color: '#9ca3af', marginTop: '2px' }}>
                                Suma estimada para abastecer
                            </div>
                        </Card>
                    </div>

                    {/* Barra de Tabs + Filtros */}
                    <Card style={{ padding: '14px 16px', marginBottom: '16px' }}>
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                flexWrap: 'wrap',
                                gap: '12px',
                                marginBottom: '12px',
                                borderBottom: '1px solid rgba(255,255,255,0.08)',
                                paddingBottom: '12px',
                            }}
                        >
                            {/* Tabs */}
                            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                <button
                                    onClick={() => setActiveTab('MAQUINAS')}
                                    style={{
                                        padding: '8px 16px',
                                        borderRadius: '8px',
                                        border:
                                            activeTab === 'MAQUINAS'
                                                ? '1px solid #3b82f6'
                                                : '1px solid rgba(255,255,255,0.12)',
                                        background:
                                            activeTab === 'MAQUINAS'
                                                ? 'rgba(59, 130, 246, 0.2)'
                                                : 'rgba(255,255,255,0.03)',
                                        color: activeTab === 'MAQUINAS' ? '#93c5fd' : '#d1d5db',
                                        fontWeight: 700,
                                        fontSize: '13px',
                                        cursor: 'pointer',
                                    }}
                                >
                                    Por Máquina ({filteredMaquinas.length})
                                </button>
                                <button
                                    onClick={() => setActiveTab('HILADOS')}
                                    style={{
                                        padding: '8px 16px',
                                        borderRadius: '8px',
                                        border:
                                            activeTab === 'HILADOS'
                                                ? '1px solid #3b82f6'
                                                : '1px solid rgba(255,255,255,0.12)',
                                        background:
                                            activeTab === 'HILADOS'
                                                ? 'rgba(59, 130, 246, 0.2)'
                                                : 'rgba(255,255,255,0.03)',
                                        color: activeTab === 'HILADOS' ? '#93c5fd' : '#d1d5db',
                                        fontWeight: 700,
                                        fontSize: '13px',
                                        cursor: 'pointer',
                                    }}
                                >
                                    Resumen por Hilado ({hiladosResumen.length})
                                </button>
                            </div>

                            {/* Selector Tarjetas vs Tabla (solo en tab Por Máquina) */}
                            {activeTab === 'MAQUINAS' && !isMobile && (
                                <div style={{ display: 'flex', gap: '6px' }}>
                                    <button
                                        onClick={() => setViewMode('CARDS')}
                                        style={{
                                            padding: '6px 12px',
                                            borderRadius: '6px',
                                            border: '1px solid rgba(255,255,255,0.14)',
                                            background:
                                                viewMode === 'CARDS'
                                                    ? 'rgba(99, 102, 241, 0.25)'
                                                    : 'transparent',
                                            color: viewMode === 'CARDS' ? '#c7d2fe' : '#9ca3af',
                                            fontSize: '12px',
                                            fontWeight: 600,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        Tarjetas
                                    </button>
                                    <button
                                        onClick={() => setViewMode('TABLE')}
                                        style={{
                                            padding: '6px 12px',
                                            borderRadius: '6px',
                                            border: '1px solid rgba(255,255,255,0.14)',
                                            background:
                                                viewMode === 'TABLE'
                                                    ? 'rgba(99, 102, 241, 0.25)'
                                                    : 'transparent',
                                            color: viewMode === 'TABLE' ? '#c7d2fe' : '#9ca3af',
                                            fontSize: '12px',
                                            fontWeight: 600,
                                            cursor: 'pointer',
                                        }}
                                    >
                                        Tabla compacta
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* Controles de Filtro */}
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '10px',
                                flexWrap: 'wrap',
                            }}
                        >
                            <input
                                type="text"
                                value={searchText}
                                onChange={(e) => setSearchText(e.target.value)}
                                placeholder="Buscar máquina (ej. M12), artículo o hilado..."
                                style={{
                                    flex: '1 1 240px',
                                    minWidth: '200px',
                                    background: '#111827',
                                    color: '#f9fafb',
                                    border: '1px solid rgba(255,255,255,0.15)',
                                    borderRadius: '8px',
                                    padding: '8px 12px',
                                    fontSize: '13px',
                                    outline: 'none',
                                }}
                            />

                            <select
                                value={filterArea}
                                onChange={(e) => setFilterArea(e.target.value)}
                                style={selectStyle}
                            >
                                <option value="TODAS">Todas las áreas</option>
                                {areasDisponibles.map((area) => (
                                    <option key={area} value={area}>
                                        Área {area}
                                    </option>
                                ))}
                            </select>

                            <select
                                value={filterTurno}
                                onChange={(e) => setFilterTurno(e.target.value as 'TODOS' | 'M' | 'N')}
                                style={selectStyle}
                            >
                                <option value="TODOS">Todos los turnos (M + N)</option>
                                <option value="M">Turno Mañana (M)</option>
                                <option value="N">Turno Noche (N)</option>
                            </select>

                            <select
                                value={filterTipoHilado}
                                onChange={(e) => setFilterTipoHilado(e.target.value)}
                                style={selectStyle}
                            >
                                <option value="TODOS">Todos los materiales</option>
                                <option value="ALGODON">Algodón</option>
                                <option value="NYLON">Nylon / Poliamida</option>
                                <option value="LYCRA">Lycra</option>
                                <option value="GOMA">Goma</option>
                                <option value="OTRO">Otros</option>
                            </select>

                            <button
                                onClick={() => setOnlyChangeovers((prev) => !prev)}
                                style={{
                                    padding: '7px 12px',
                                    borderRadius: '8px',
                                    border: onlyChangeovers
                                        ? '1px solid #f59e0b'
                                        : '1px solid rgba(255,255,255,0.15)',
                                    background: onlyChangeovers
                                        ? 'rgba(245, 158, 11, 0.2)'
                                        : '#1f2937',
                                    color: onlyChangeovers ? '#fcd34d' : '#d1d5db',
                                    fontSize: '12px',
                                    fontWeight: 600,
                                    cursor: 'pointer',
                                }}
                            >
                                {onlyChangeovers ? '✓ Solo con cambio' : 'Solo con cambio'}
                            </button>

                            {(searchText ||
                                filterArea !== 'TODAS' ||
                                filterTurno !== 'TODOS' ||
                                filterTipoHilado !== 'TODOS' ||
                                onlyChangeovers) && (
                                <button
                                    onClick={() => {
                                        setSearchText('');
                                        setFilterArea('TODAS');
                                        setFilterTurno('TODOS');
                                        setFilterTipoHilado('TODOS');
                                        setOnlyChangeovers(false);
                                    }}
                                    style={{
                                        padding: '7px 10px',
                                        borderRadius: '8px',
                                        border: 'none',
                                        background: 'rgba(239, 68, 68, 0.15)',
                                        color: '#fca5a5',
                                        fontSize: '12px',
                                        fontWeight: 600,
                                        cursor: 'pointer',
                                    }}
                                >
                                    Limpiar filtros
                                </button>
                            )}
                        </div>
                    </Card>

                    {/* CONTENIDO TAB 1: POR MÁQUINA */}
                    {activeTab === 'MAQUINAS' && (
                        <>
                            {filteredMaquinas.length === 0 ? (
                                <Card style={{ padding: '32px', textAlign: 'center', color: '#9ca3af' }}>
                                    No se encontraron máquinas que coincidan con los filtros seleccionados.
                                </Card>
                            ) : viewMode === 'CARDS' || isMobile ? (
                                <div
                                    style={{
                                        display: 'grid',
                                        gridTemplateColumns: isMobile
                                            ? '1fr'
                                            : 'repeat(auto-fill, minmax(430px, 1fr))',
                                        gap: '14px',
                                    }}
                                >
                                    {filteredMaquinas.map((m) => (
                                        <Card
                                            key={m.machine}
                                            style={{
                                                padding: '16px',
                                                border: m.hasChangeover
                                                    ? '1px solid rgba(245, 158, 11, 0.4)'
                                                    : m.sinEstructura
                                                      ? '1px solid rgba(239, 68, 68, 0.35)'
                                                      : undefined,
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: '12px',
                                            }}
                                        >
                                            {/* Cabecera de Máquina */}
                                            <div
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'flex-start',
                                                    justifyContent: 'space-between',
                                                    gap: '10px',
                                                }}
                                            >
                                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                                    <span
                                                        style={{
                                                            fontSize: '17px',
                                                            fontWeight: 800,
                                                            color: '#f9fafb',
                                                            background: 'rgba(59, 130, 246, 0.2)',
                                                            border: '1px solid rgba(59, 130, 246, 0.45)',
                                                            borderRadius: '8px',
                                                            padding: '3px 10px',
                                                        }}
                                                    >
                                                        M{m.machine}
                                                    </span>
                                                    <Badge color="#94a3b8">Área {m.area}</Badge>
                                                    {m.machineTypeName && (
                                                        <span style={{ fontSize: '11px', color: '#9ca3af' }}>
                                                            {m.machineTypeName}
                                                        </span>
                                                    )}
                                                    {m.hasChangeover && (
                                                        <Badge color="#f59e0b">Cambio hoy</Badge>
                                                    )}
                                                </div>

                                                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                                                    <div style={{ fontSize: '16px', fontWeight: 800, color: '#34d399' }}>
                                                        {formatKg(m.totalKg)} kg
                                                    </div>
                                                    <div style={{ fontSize: '11px', color: '#a78bfa', fontWeight: 600 }}>
                                                        {m.totalConos} {m.totalConos === 1 ? 'cono' : 'conos'} est.
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Artículos en la máquina */}
                                            <div
                                                style={{
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    gap: '6px',
                                                    padding: '8px 10px',
                                                    borderRadius: '8px',
                                                    background: 'rgba(255,255,255,0.03)',
                                                    border: '1px solid rgba(255,255,255,0.06)',
                                                }}
                                            >
                                                {m.entries.map((e, idx) => {
                                                    const artCod =
                                                        e.matchedArticle?.codigo || e.articleCode || e.articleRaw || '-';
                                                    const artDesc = e.matchedArticle?.descripcion || e.descRaw || '';
                                                    const isMorning = (e.shift || 'M') === 'M';
                                                    return (
                                                        <div
                                                            key={`${m.machine}-${e.shift}-${idx}`}
                                                            style={{
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'space-between',
                                                                gap: '8px',
                                                                fontSize: '12px',
                                                                flexWrap: 'wrap',
                                                            }}
                                                        >
                                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                                                <span
                                                                    style={{
                                                                        fontSize: '10px',
                                                                        fontWeight: 700,
                                                                        padding: '2px 6px',
                                                                        borderRadius: '4px',
                                                                        background: isMorning
                                                                            ? 'rgba(251, 191, 36, 0.16)'
                                                                            : 'rgba(129, 140, 248, 0.18)',
                                                                        color: isMorning ? '#fcd34d' : '#a5b4fc',
                                                                    }}
                                                                >
                                                                    {isMorning ? 'M' : 'N'}
                                                                </span>
                                                                {e.hasChangeover && e.changeoverRole === 'SALIENTE_08AM' && (
                                                                    <span style={{ fontSize: '10px', color: '#f87171', fontWeight: 700 }}>
                                                                        SALE
                                                                    </span>
                                                                )}
                                                                {e.hasChangeover && e.changeoverRole === 'ENTRANTE_08AM' && (
                                                                    <span style={{ fontSize: '10px', color: '#4ade80', fontWeight: 700 }}>
                                                                        ENTRA
                                                                    </span>
                                                                )}
                                                                <strong style={{ color: '#f3f4f6' }}>{artCod}</strong>
                                                                {artDesc && (
                                                                    <span style={{ color: '#9ca3af' }}>
                                                                        {artDesc.length > 34
                                                                            ? `${artDesc.slice(0, 34)}…`
                                                                            : artDesc}
                                                                    </span>
                                                                )}
                                                                {(e.talle || e.colorRaw) && (
                                                                    <span style={{ color: '#6b7280', fontSize: '11px' }}>
                                                                        ({[e.talle, e.colorRaw].filter(Boolean).join(' · ')})
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div style={{ fontSize: '11px', color: '#9ca3af', whiteSpace: 'nowrap' }}>
                                                                {e.netHours ? `${formatNum(e.netHours)}h` : ''}
                                                                {e.docenasEstimadas
                                                                    ? ` · ${formatNum(e.docenasEstimadas)} doc`
                                                                    : ''}
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>

                                            {/* Lista de hilados de la máquina */}
                                            {m.hilados.length === 0 ? (
                                                <div
                                                    style={{
                                                        padding: '10px 12px',
                                                        borderRadius: '8px',
                                                        background: 'rgba(239, 68, 68, 0.08)',
                                                        border: '1px solid rgba(239, 68, 68, 0.25)',
                                                        color: '#fca5a5',
                                                        fontSize: '12px',
                                                    }}
                                                >
                                                    Sin estructura de hilado cargada para este artículo. Completala en{' '}
                                                    <span
                                                        onClick={() => navigate('/produccion/planificacion')}
                                                        style={{ textDecoration: 'underline', cursor: 'pointer', fontWeight: 700 }}
                                                    >
                                                        Carga de Producción del Día
                                                    </span>
                                                    .
                                                </div>
                                            ) : (
                                                <div style={{ overflowX: 'auto' }}>
                                                    <table
                                                        style={{
                                                            width: '100%',
                                                            borderCollapse: 'collapse',
                                                            fontSize: '12px',
                                                        }}
                                                    >
                                                        <thead>
                                                            <tr
                                                                style={{
                                                                    borderBottom: '1px solid rgba(255,255,255,0.1)',
                                                                    color: '#9ca3af',
                                                                    textAlign: 'left',
                                                                    fontSize: '11px',
                                                                }}
                                                            >
                                                                <th style={{ padding: '5px 4px' }}>Hilado</th>
                                                                <th style={{ padding: '5px 4px' }}>Picking</th>
                                                                <th style={{ padding: '5px 4px', textAlign: 'right' }}>Planeado</th>
                                                                <th style={{ padding: '5px 4px', textAlign: 'right' }}>Conos</th>
                                                            </tr>
                                                        </thead>
                                                        <tbody>
                                                            {m.hilados.map((h) => {
                                                                const typeColor =
                                                                    TIPO_HILADO_COLORS[h.tipoMaterialCono] || '#94a3b8';
                                                                return (
                                                                    <tr
                                                                        key={h.codigoItem}
                                                                        style={{
                                                                            borderBottom:
                                                                                '1px solid rgba(255,255,255,0.05)',
                                                                        }}
                                                                    >
                                                                        <td style={{ padding: '6px 4px' }}>
                                                                            <div
                                                                                style={{
                                                                                    display: 'flex',
                                                                                    alignItems: 'center',
                                                                                    gap: '6px',
                                                                                    flexWrap: 'wrap',
                                                                                }}
                                                                            >
                                                                                <span
                                                                                    style={{
                                                                                        fontWeight: 700,
                                                                                        color: '#f3f4f6',
                                                                                    }}
                                                                                >
                                                                                    {h.codigoItem}
                                                                                </span>
                                                                                <span
                                                                                    style={{
                                                                                        fontSize: '9px',
                                                                                        fontWeight: 700,
                                                                                        color: typeColor,
                                                                                        background: `${typeColor}1a`,
                                                                                        border: `1px solid ${typeColor}44`,
                                                                                        padding: '1px 5px',
                                                                                        borderRadius: '4px',
                                                                                    }}
                                                                                >
                                                                                    {h.tipoMaterialCono}
                                                                                </span>
                                                                            </div>
                                                                            <div
                                                                                style={{
                                                                                    fontSize: '11px',
                                                                                    color: '#9ca3af',
                                                                                    marginTop: '1px',
                                                                                }}
                                                                            >
                                                                                {h.descripcion}
                                                                            </div>
                                                                        </td>
                                                                        <td
                                                                            style={{
                                                                                padding: '6px 4px',
                                                                                color: '#cbd5e1',
                                                                                fontSize: '11px',
                                                                                whiteSpace: 'nowrap',
                                                                            }}
                                                                        >
                                                                            {h.posicionesPicking.length > 0
                                                                                ? h.posicionesPicking.slice(0, 2).join(', ')
                                                                                : '—'}
                                                                        </td>
                                                                        <td
                                                                            style={{
                                                                                padding: '6px 4px',
                                                                                textAlign: 'right',
                                                                                whiteSpace: 'nowrap',
                                                                            }}
                                                                        >
                                                                            <div style={{ fontWeight: 700, color: '#34d399' }}>
                                                                                {formatKg(h.consumoTotalKg)} kg
                                                                            </div>
                                                                            {filterTurno === 'TODOS' &&
                                                                                h.consumoMananaKg > 0 &&
                                                                                h.consumoNocheKg > 0 && (
                                                                                    <div
                                                                                        style={{
                                                                                            fontSize: '10px',
                                                                                            color: '#9ca3af',
                                                                                        }}
                                                                                    >
                                                                                        M: {formatKg(h.consumoMananaKg)} · N:{' '}
                                                                                        {formatKg(h.consumoNocheKg)}
                                                                                    </div>
                                                                                )}
                                                                        </td>
                                                                        <td
                                                                            style={{
                                                                                padding: '6px 4px',
                                                                                textAlign: 'right',
                                                                                fontWeight: 700,
                                                                                color: '#c4b5fd',
                                                                                whiteSpace: 'nowrap',
                                                                            }}
                                                                        >
                                                                            {h.conosEstimados}
                                                                        </td>
                                                                    </tr>
                                                                );
                                                            })}
                                                        </tbody>
                                                    </table>
                                                </div>
                                            )}
                                        </Card>
                                    ))}
                                </div>
                            ) : (
                                /* Vista Tabla Compacta por Máquina */
                                <Card style={{ padding: '0', overflow: 'hidden' }}>
                                    <div style={{ overflowX: 'auto' }}>
                                        <table
                                            style={{
                                                width: '100%',
                                                borderCollapse: 'collapse',
                                                fontSize: '13px',
                                            }}
                                        >
                                            <thead>
                                                <tr
                                                    style={{
                                                        background: 'rgba(255,255,255,0.04)',
                                                        borderBottom: '1px solid rgba(255,255,255,0.1)',
                                                        color: '#9ca3af',
                                                        textAlign: 'left',
                                                        fontSize: '12px',
                                                    }}
                                                >
                                                    <th style={{ padding: '10px 12px' }}>Máquina</th>
                                                    <th style={{ padding: '10px 12px' }}>Área</th>
                                                    <th style={{ padding: '10px 12px' }}>Artículo(s)</th>
                                                    <th style={{ padding: '10px 12px' }}>Hilado</th>
                                                    <th style={{ padding: '10px 12px' }}>Picking</th>
                                                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Mañana (KG)</th>
                                                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Noche (KG)</th>
                                                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Total (KG)</th>
                                                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Conos</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {filteredMaquinas.flatMap((m) => {
                                                    const artsResumen = Array.from(
                                                        new Set(
                                                            m.entries.map(
                                                                (e) =>
                                                                    `${e.shift || 'M'}: ${e.matchedArticle?.codigo || e.articleCode || e.articleRaw}`,
                                                            ),
                                                        ),
                                                    ).join(' | ');

                                                    if (m.hilados.length === 0) {
                                                        return (
                                                            <tr
                                                                key={`m-${m.machine}-empty`}
                                                                style={{
                                                                    borderBottom: '1px solid rgba(255,255,255,0.06)',
                                                                    background: 'rgba(239, 68, 68, 0.05)',
                                                                }}
                                                            >
                                                                <td style={{ padding: '9px 12px', fontWeight: 800, color: '#f9fafb' }}>
                                                                    M{m.machine}
                                                                </td>
                                                                <td style={{ padding: '9px 12px', color: '#9ca3af' }}>
                                                                    Área {m.area}
                                                                </td>
                                                                <td style={{ padding: '9px 12px', color: '#d1d5db' }}>
                                                                    {artsResumen}
                                                                </td>
                                                                <td colSpan={6} style={{ padding: '9px 12px', color: '#fca5a5' }}>
                                                                    Sin estructura de hilado cargada
                                                                </td>
                                                            </tr>
                                                        );
                                                    }

                                                    return m.hilados.map((h, idx) => (
                                                        <tr
                                                            key={`m-${m.machine}-${h.codigoItem}`}
                                                            style={{
                                                                borderBottom:
                                                                    idx === m.hilados.length - 1
                                                                        ? '1px solid rgba(255,255,255,0.12)'
                                                                        : '1px solid rgba(255,255,255,0.04)',
                                                            }}
                                                        >
                                                            <td style={{ padding: '8px 12px', fontWeight: 800, color: '#93c5fd' }}>
                                                                {idx === 0 ? `M${m.machine}` : ''}
                                                                {idx === 0 && m.hasChangeover && (
                                                                    <span
                                                                        style={{
                                                                            marginLeft: '6px',
                                                                            fontSize: '10px',
                                                                            color: '#fbbf24',
                                                                        }}
                                                                    >
                                                                        🔄
                                                                    </span>
                                                                )}
                                                            </td>
                                                            <td style={{ padding: '8px 12px', color: '#9ca3af' }}>
                                                                {idx === 0 ? `Área ${m.area}` : ''}
                                                            </td>
                                                            <td style={{ padding: '8px 12px', color: '#d1d5db', fontSize: '12px' }}>
                                                                {idx === 0 ? artsResumen : ''}
                                                            </td>
                                                            <td style={{ padding: '8px 12px' }}>
                                                                <span style={{ fontWeight: 700, color: '#f3f4f6' }}>
                                                                    {h.codigoItem}
                                                                </span>{' '}
                                                                <span style={{ color: '#9ca3af', fontSize: '12px' }}>
                                                                    {h.descripcion}
                                                                </span>
                                                            </td>
                                                            <td style={{ padding: '8px 12px', color: '#cbd5e1', fontSize: '12px' }}>
                                                                {h.posicionesPicking.slice(0, 2).join(', ') || '—'}
                                                            </td>
                                                            <td style={{ padding: '8px 12px', textAlign: 'right', color: '#d1d5db' }}>
                                                                {formatKg(h.consumoMananaKg)}
                                                            </td>
                                                            <td style={{ padding: '8px 12px', textAlign: 'right', color: '#d1d5db' }}>
                                                                {formatKg(h.consumoNocheKg)}
                                                            </td>
                                                            <td
                                                                style={{
                                                                    padding: '8px 12px',
                                                                    textAlign: 'right',
                                                                    fontWeight: 700,
                                                                    color: '#34d399',
                                                                }}
                                                            >
                                                                {formatKg(h.consumoTotalKg)}
                                                            </td>
                                                            <td
                                                                style={{
                                                                    padding: '8px 12px',
                                                                    textAlign: 'right',
                                                                    fontWeight: 700,
                                                                    color: '#c4b5fd',
                                                                }}
                                                            >
                                                                {h.conosEstimados}
                                                            </td>
                                                        </tr>
                                                    ));
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                </Card>
                            )}
                        </>
                    )}

                    {/* CONTENIDO TAB 2: RESUMEN POR HILADO */}
                    {activeTab === 'HILADOS' && (
                        <Card style={{ padding: '0', overflow: 'hidden' }}>
                            {hiladosResumen.length === 0 ? (
                                <div style={{ padding: '32px', textAlign: 'center', color: '#9ca3af' }}>
                                    No se encontraron hilados que coincidan con los filtros seleccionados.
                                </div>
                            ) : (
                                <div style={{ overflowX: 'auto' }}>
                                    <table
                                        style={{
                                            width: '100%',
                                            borderCollapse: 'collapse',
                                            fontSize: '13px',
                                        }}
                                    >
                                        <thead>
                                            <tr
                                                style={{
                                                    background: 'rgba(255,255,255,0.04)',
                                                    borderBottom: '1px solid rgba(255,255,255,0.1)',
                                                    color: '#9ca3af',
                                                    textAlign: 'left',
                                                    fontSize: '12px',
                                                }}
                                            >
                                                <th style={{ padding: '10px 12px' }}>Hilado</th>
                                                <th style={{ padding: '10px 12px' }}>Picking / Stock</th>
                                                <th style={{ padding: '10px 12px', textAlign: 'right' }}>Mañana (KG)</th>
                                                <th style={{ padding: '10px 12px', textAlign: 'right' }}>Noche (KG)</th>
                                                <th style={{ padding: '10px 12px', textAlign: 'right' }}>Total Planeado</th>
                                                <th style={{ padding: '10px 12px', textAlign: 'right' }}>Conos est.</th>
                                                <th style={{ padding: '10px 12px' }}>Máquinas que lo usan</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {hiladosResumen.map((h) => {
                                                const isExpanded = expandedHiladoCode === h.codigoItem;
                                                const typeColor =
                                                    TIPO_HILADO_COLORS[h.tipoMaterialCono] || '#94a3b8';

                                                return (
                                                    <React.Fragment key={h.codigoItem}>
                                                        <tr
                                                            onClick={() =>
                                                                setExpandedHiladoCode(isExpanded ? null : h.codigoItem)
                                                            }
                                                            style={{
                                                                borderBottom: '1px solid rgba(255,255,255,0.06)',
                                                                cursor: 'pointer',
                                                                background: isExpanded
                                                                    ? 'rgba(59, 130, 246, 0.08)'
                                                                    : 'transparent',
                                                            }}
                                                        >
                                                            <td style={{ padding: '10px 12px' }}>
                                                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                                    <span style={{ color: '#9ca3af', fontSize: '11px' }}>
                                                                        {isExpanded ? '▼' : '▶'}
                                                                    </span>
                                                                    <div>
                                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                                            <strong style={{ color: '#f9fafb' }}>
                                                                                {h.codigoItem}
                                                                            </strong>
                                                                            <span
                                                                                style={{
                                                                                    fontSize: '10px',
                                                                                    fontWeight: 700,
                                                                                    color: typeColor,
                                                                                    background: `${typeColor}1a`,
                                                                                    border: `1px solid ${typeColor}44`,
                                                                                    padding: '1px 5px',
                                                                                    borderRadius: '4px',
                                                                                }}
                                                                            >
                                                                                {h.tipoMaterialCono}
                                                                            </span>
                                                                        </div>
                                                                        <div style={{ fontSize: '12px', color: '#9ca3af' }}>
                                                                            {h.descripcion}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </td>
                                                            <td style={{ padding: '10px 12px', fontSize: '12px' }}>
                                                                <div style={{ color: '#e5e7eb', fontWeight: 600 }}>
                                                                    {h.posicionesPicking.length > 0
                                                                        ? h.posicionesPicking.join(', ')
                                                                        : 'Sin ubicación'}
                                                                </div>
                                                                {h.stockPickingKg !== null && (
                                                                    <div style={{ fontSize: '11px', color: '#9ca3af' }}>
                                                                        Picking: {formatKg(h.stockPickingKg)} kg
                                                                        {h.stockTotalKg !== null
                                                                            ? ` · Total: ${formatKg(h.stockTotalKg)} kg`
                                                                            : ''}
                                                                    </div>
                                                                )}
                                                            </td>
                                                            <td style={{ padding: '10px 12px', textAlign: 'right', color: '#d1d5db' }}>
                                                                {formatKg(h.consumoMananaKg)}
                                                            </td>
                                                            <td style={{ padding: '10px 12px', textAlign: 'right', color: '#d1d5db' }}>
                                                                {formatKg(h.consumoNocheKg)}
                                                            </td>
                                                            <td
                                                                style={{
                                                                    padding: '10px 12px',
                                                                    textAlign: 'right',
                                                                    fontWeight: 800,
                                                                    color: '#34d399',
                                                                    whiteSpace: 'nowrap',
                                                                }}
                                                            >
                                                                {formatKg(h.consumoTotalKg)} kg
                                                            </td>
                                                            <td
                                                                style={{
                                                                    padding: '10px 12px',
                                                                    textAlign: 'right',
                                                                    fontWeight: 700,
                                                                    color: '#c4b5fd',
                                                                }}
                                                            >
                                                                {h.conosEstimados}
                                                            </td>
                                                            <td style={{ padding: '10px 12px' }}>
                                                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                                                                    {h.maquinas.map((mNum) => (
                                                                        <button
                                                                            key={mNum}
                                                                            onClick={(e) => {
                                                                                e.stopPropagation();
                                                                                handleJumpToMachine(mNum);
                                                                            }}
                                                                            title={`Ver detalle de máquina M${mNum}`}
                                                                            style={{
                                                                                padding: '2px 7px',
                                                                                borderRadius: '5px',
                                                                                border: '1px solid rgba(59, 130, 246, 0.35)',
                                                                                background: 'rgba(59, 130, 246, 0.14)',
                                                                                color: '#93c5fd',
                                                                                fontSize: '11px',
                                                                                fontWeight: 700,
                                                                                cursor: 'pointer',
                                                                            }}
                                                                        >
                                                                            M{mNum}
                                                                        </button>
                                                                    ))}
                                                                </div>
                                                            </td>
                                                        </tr>

                                                        {isExpanded && (
                                                            <tr style={{ background: 'rgba(17, 24, 39, 0.65)' }}>
                                                                <td colSpan={7} style={{ padding: '12px 20px' }}>
                                                                    <div
                                                                        style={{
                                                                            fontSize: '11px',
                                                                            fontWeight: 700,
                                                                            color: '#9ca3af',
                                                                            textTransform: 'uppercase',
                                                                            marginBottom: '8px',
                                                                        }}
                                                                    >
                                                                        Desglose por máquina ({h.detalleMaquinas.length}{' '}
                                                                        asignaciones)
                                                                    </div>
                                                                    <div
                                                                        style={{
                                                                            display: 'grid',
                                                                            gridTemplateColumns: isMobile
                                                                                ? '1fr'
                                                                                : 'repeat(auto-fill, minmax(280px, 1fr))',
                                                                            gap: '8px',
                                                                        }}
                                                                    >
                                                                        {h.detalleMaquinas.map((d, idx) => (
                                                                            <div
                                                                                key={`${h.codigoItem}-${d.machine}-${d.shift}-${idx}`}
                                                                                onClick={() => handleJumpToMachine(d.machine)}
                                                                                style={{
                                                                                    padding: '8px 10px',
                                                                                    borderRadius: '7px',
                                                                                    background: 'rgba(255,255,255,0.04)',
                                                                                    border: '1px solid rgba(255,255,255,0.08)',
                                                                                    display: 'flex',
                                                                                    justifyContent: 'space-between',
                                                                                    alignItems: 'center',
                                                                                    gap: '8px',
                                                                                    cursor: 'pointer',
                                                                                }}
                                                                            >
                                                                                <div>
                                                                                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#f3f4f6' }}>
                                                                                        M{d.machine} · Área {d.area} ({d.shift})
                                                                                    </div>
                                                                                    <div style={{ fontSize: '11px', color: '#9ca3af' }}>
                                                                                        {d.articuloCodigo}
                                                                                    </div>
                                                                                </div>
                                                                                <div style={{ textAlign: 'right' }}>
                                                                                    <div style={{ fontSize: '12px', fontWeight: 700, color: '#34d399' }}>
                                                                                        {formatKg(d.consumoKg)} kg
                                                                                    </div>
                                                                                    <div style={{ fontSize: '11px', color: '#c4b5fd' }}>
                                                                                        {d.conos} {d.conos === 1 ? 'cono' : 'conos'}
                                                                                    </div>
                                                                                </div>
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        )}
                                                    </React.Fragment>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </Card>
                    )}
                </>
            )}
        </div>
    );
}
