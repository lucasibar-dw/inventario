import { useState, useEffect, useMemo } from 'react';
import {
    ResponsiveContainer,
    ComposedChart,
    Bar,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
} from 'recharts';
import { PageHeader, Card, Btn, Select, Spinner, useIsMobile } from '../../shared/ui';
import {
    useGetPlantsQuery,
    useGetMachineTypesQuery,
    useGetDisponibilidadHistoricaQuery,
} from '../../entities/maintenance/api/maintenance.api';
import type { DisponibilidadMachineRow } from '../../entities/maintenance/api/maintenance.api';
import {
    CHANGE_TYPES,
    CHANGE_TYPE_COLORS,
    MAINTENANCE_STATUS_COLORS,
    MAINTENANCE_STATUS_LABELS,
} from '../../features/maintenance/constants/maintenanceConstants';

type SortKey = 'number' | 'availabilityPct' | 'downtimeFailuresMs' | 'changeDeviationMs' | 'changeCount';

function getTodayArg(): string {
    const now = new Date();
    const arg = new Date(now.getTime() - 3 * 60 * 60 * 1000);
    return arg.toISOString().slice(0, 10);
}

function addDays(dateStr: string, deltaDays: number): string {
    const d = new Date(`${dateStr}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + deltaDays);
    return d.toISOString().slice(0, 10);
}

function formatDurationMs(ms: number): string {
    const abs = Math.abs(ms);
    if (abs < 60000) return '0m';
    const totalMinutes = Math.round(abs / 60000);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (hours === 0) return `${minutes}m`;
    if (minutes === 0) return `${hours}h`;
    return `${hours}h ${minutes}m`;
}

function formatSignedDurationMs(ms: number): string {
    const totalMinutes = Math.round(ms / 60000);
    if (totalMinutes === 0) return '0m';
    const sign = totalMinutes > 0 ? '+' : '−';
    return `${sign}${formatDurationMs(Math.abs(totalMinutes) * 60000)}`;
}

function getAvailColor(pct: number): string {
    if (pct >= 90) return '#10b981';
    if (pct >= 75) return '#f59e0b';
    return '#ef4444';
}

function getDeviationMeta(deviationMs: number): { color: string; bg: string; label: string } {
    const mins = Math.round(deviationMs / 60000);
    if (mins > 0) {
        return {
            color: mins >= 30 ? '#ef4444' : '#f59e0b',
            bg: mins >= 30 ? 'rgba(239,68,68,0.14)' : 'rgba(245,158,11,0.14)',
            label: `${formatSignedDurationMs(deviationMs)} más lento`,
        };
    }
    if (mins < 0) {
        return {
            color: '#10b981',
            bg: 'rgba(16,185,129,0.14)',
            label: `${formatSignedDurationMs(deviationMs)} más rápido`,
        };
    }
    return {
        color: 'var(--text-muted, #9ca3af)',
        bg: 'rgba(148,163,184,0.12)',
        label: 'En mediana',
    };
}

function formatShortDate(isoDate: string): string {
    const parts = isoDate.split('-');
    if (parts.length !== 3) return isoDate;
    return `${parts[2]}/${parts[1]}`;
}

function formatDateTime(iso: string): string {
    const d = new Date(iso);
    return d.toLocaleString('es-AR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    });
}

function getChangeLabel(code: string): string {
    return CHANGE_TYPES.find((c) => c.value === code)?.label || code;
}

export default function DisponibilidadPage() {
    const isMobile = useIsMobile();
    const today = useMemo(() => getTodayArg(), []);

    const [activeTab, setActiveTab] = useState<'historico' | 'proyectado'>('historico');
    const [startDate, setStartDate] = useState<string>(() => addDays(today, -6));
    const [endDate, setEndDate] = useState<string>(today);
    const [plantId, setPlantId] = useState<string>('');
    const [typeId, setTypeId] = useState<string>('');
    const [selectedMachineId, setSelectedMachineId] = useState<string>('ALL');

    const [machineSearch, setMachineSearch] = useState<string>('');
    const [sortBy, setSortBy] = useState<SortKey>('availabilityPct');
    const [sortAsc, setSortAsc] = useState<boolean>(true);
    const [showMedians, setShowMedians] = useState<boolean>(false);

    const { data: plants = [] } = useGetPlantsQuery();
    const { data: machineTypes = [] } = useGetMachineTypesQuery();

    useEffect(() => {
        if (plants.length > 0 && !plantId) {
            const derWill = plants.find(
                (p: any) => p.name.toLowerCase().includes('der will') || p.name.toLowerCase().includes('derwill')
            );
            setPlantId(derWill?.id || plants[0].id);
        }
    }, [plants, plantId]);

    useEffect(() => {
        if (machineTypes.length > 0 && !typeId) {
            const tejeduria =
                machineTypes.find((t: any) => t.name.trim().toLowerCase() === 'tejeduría' || t.name.trim().toLowerCase() === 'tejeduria') ||
                machineTypes.find((t: any) => t.category === 'TEJEDURIA' || t.name.toLowerCase().includes('tejedur'));
            setTypeId(tejeduria?.id || machineTypes[0].id);
        }
    }, [machineTypes, typeId]);

    const filtersReady = Boolean(plantId && typeId && startDate && endDate && startDate <= endDate);

    const { data, isLoading, isFetching, refetch } = useGetDisponibilidadHistoricaQuery(
        {
            startDate,
            endDate,
            plantId,
            typeId,
            machineId: selectedMachineId,
        },
        { skip: activeTab !== 'historico' || !filtersReady }
    );

    // Query sin machineId para poblar el selector de máquinas cuando hay una máquina elegida
    const { data: sectorData } = useGetDisponibilidadHistoricaQuery(
        { startDate, endDate, plantId, typeId, machineId: 'ALL' },
        { skip: activeTab !== 'historico' || selectedMachineId === 'ALL' || !filtersReady }
    );

    const machineOptionsSource = selectedMachineId === 'ALL'
        ? (data?.machines || [])
        : (sectorData?.machines || data?.machines || []);

    const selectedMachine: DisponibilidadMachineRow | null = useMemo(() => {
        if (selectedMachineId === 'ALL' || !data?.machines?.length) return null;
        return data.machines.find((m) => m.machineId === selectedMachineId) || data.machines[0] || null;
    }, [selectedMachineId, data]);

    const applyPreset = (preset: 'today' | '7d' | '30d' | 'month') => {
        const nowStr = getTodayArg();
        if (preset === 'today') {
            setStartDate(nowStr);
            setEndDate(nowStr);
        } else if (preset === '7d') {
            setStartDate(addDays(nowStr, -6));
            setEndDate(nowStr);
        } else if (preset === '30d') {
            setStartDate(addDays(nowStr, -29));
            setEndDate(nowStr);
        } else if (preset === 'month') {
            setStartDate(`${nowStr.slice(0, 7)}-01`);
            setEndDate(nowStr);
        }
    };

    const handleSort = (key: SortKey) => {
        if (sortBy === key) {
            setSortAsc(!sortAsc);
        } else {
            setSortBy(key);
            setSortAsc(key === 'availabilityPct' || key === 'number');
        }
    };

    const filteredMachines = useMemo(() => {
        const list = data?.machines || [];
        const q = machineSearch.trim().toLowerCase();
        const filtered = q
            ? list.filter(
                  (m) =>
                      String(m.number).includes(q) ||
                      m.nombre.toLowerCase().includes(q) ||
                      m.codigoInterno.toLowerCase().includes(q) ||
                      m.typeName.toLowerCase().includes(q)
              )
            : list;

        return [...filtered].sort((a, b) => {
            const diff = (a[sortBy] as number) - (b[sortBy] as number);
            return sortAsc ? diff : -diff;
        });
    }, [data?.machines, machineSearch, sortBy, sortAsc]);

    const summary = data?.summary;
    const availColor = getAvailColor(summary?.availabilityPct ?? 0);
    const deviationMeta = getDeviationMeta(summary?.changeDeviationMs ?? 0);

    // Porcentajes para la barra de descomposición del tiempo calendario
    const breakdown = useMemo(() => {
        if (!summary || summary.calendarMs <= 0) {
            return { uptimePct: 0, failuresPct: 0, changesPct: 0 };
        }
        const total = summary.calendarMs;
        const uptimePct = Math.round((summary.actualUptimeMs / total) * 1000) / 10;
        const changesPct = Math.round((summary.expectedChangesMs / total) * 1000) / 10;
        const failuresPct = Math.max(0, Math.round((100 - uptimePct - changesPct) * 10) / 10);
        return { uptimePct, failuresPct, changesPct };
    }, [summary]);

    // Dominio dinámico del eje derecho de Disponibilidad (%) para que las caídas se vean claras
    const availAxisMin = useMemo(() => {
        const series = data?.dailySeries || [];
        if (series.length === 0) return 0;
        const minVal = Math.min(...series.map((d) => d.availabilityPct));
        return Math.max(0, Math.min(90, Math.floor((minVal - 4) / 5) * 5));
    }, [data?.dailySeries]);

    const inputStyle: React.CSSProperties = {
        background: 'var(--bg-primary, #0f1117)',
        border: '1px solid var(--border-strong, #374151)',
        borderRadius: '8px',
        color: 'var(--text-primary, #f3f4f6)',
        padding: '8px 10px',
        fontSize: '13px',
        outline: 'none',
        width: '100%',
        boxSizing: 'border-box',
    };

    const labelStyle: React.CSSProperties = {
        display: 'block',
        fontSize: '11px',
        fontWeight: 700,
        color: 'var(--text-subtle, #6b7280)',
        textTransform: 'uppercase',
        letterSpacing: '0.5px',
        marginBottom: '5px',
    };

    return (
        <div style={{ padding: isMobile ? '12px' : '20px 24px', maxWidth: '1600px', margin: '0 auto' }}>
            <PageHeader
                title="Disponibilidad de Máquinas"
                subtitle="Tiempo real funcionado vs. tiempo esperado (24h menos mediana histórica de cambios)"
            >
                <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <Btn
                        variant={activeTab === 'historico' ? 'primary' : 'secondary'}
                        small
                        onClick={() => setActiveTab('historico')}
                    >
                        Histórico
                    </Btn>
                    <Btn
                        variant={activeTab === 'proyectado' ? 'primary' : 'secondary'}
                        small
                        onClick={() => setActiveTab('proyectado')}
                    >
                        Proyectado
                    </Btn>
                    {activeTab === 'historico' && (
                        <Btn variant="secondary" small onClick={() => refetch()} disabled={isFetching}>
                            {isFetching ? 'Actualizando...' : 'Actualizar'}
                        </Btn>
                    )}
                </div>
            </PageHeader>

            {activeTab === 'proyectado' ? (
                <Card style={{ padding: '40px 24px', textAlign: 'center' }}>
                    <div style={{ fontSize: '28px', marginBottom: '10px' }}>📅</div>
                    <h2 style={{ margin: '0 0 8px', fontSize: '18px', color: 'var(--text-primary, #f3f4f6)' }}>
                        Disponibilidad Proyectada — Próximamente
                    </h2>
                    <p style={{ margin: '0 auto', maxWidth: '520px', fontSize: '13px', color: 'var(--text-muted, #9ca3af)', lineHeight: 1.5 }}>
                        Cuando se cargue el proyectado de cambios por máquina, esta vista aplicará las medianas históricas por tipo de cambio para estimar las horas disponibles futuras del parque.
                    </p>
                </Card>
            ) : (
                <>
                    {/* FILTROS */}
                    <Card style={{ padding: '16px', marginBottom: '16px' }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '14px', alignItems: 'center' }}>
                            <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-subtle, #6b7280)', textTransform: 'uppercase', marginRight: '4px' }}>
                                Período rápido:
                            </span>
                            <Btn variant="secondary" small onClick={() => applyPreset('today')}>Hoy</Btn>
                            <Btn variant="secondary" small onClick={() => applyPreset('7d')}>Últimos 7 días</Btn>
                            <Btn variant="secondary" small onClick={() => applyPreset('30d')}>Últimos 30 días</Btn>
                            <Btn variant="secondary" small onClick={() => applyPreset('month')}>Mes actual</Btn>
                            {selectedMachineId !== 'ALL' && (
                                <Btn
                                    variant="secondary"
                                    small
                                    onClick={() => setSelectedMachineId('ALL')}
                                    style={{ marginLeft: 'auto', color: '#818cf8', borderColor: 'rgba(99,102,241,0.4)' }}
                                >
                                    ← Volver a vista general
                                </Btn>
                            )}
                        </div>

                        <div
                            style={{
                                display: 'grid',
                                gridTemplateColumns: isMobile ? '1fr' : 'repeat(5, minmax(0, 1fr))',
                                gap: '12px',
                            }}
                        >
                            <div>
                                <label style={labelStyle}>Desde</label>
                                <input
                                    type="date"
                                    value={startDate}
                                    max={endDate}
                                    onChange={(e) => setStartDate(e.target.value)}
                                    style={inputStyle}
                                />
                            </div>

                            <div>
                                <label style={labelStyle}>Hasta</label>
                                <input
                                    type="date"
                                    value={endDate}
                                    min={startDate}
                                    max={today}
                                    onChange={(e) => setEndDate(e.target.value)}
                                    style={inputStyle}
                                />
                            </div>

                            <div>
                                <label style={labelStyle}>Planta</label>
                                <Select
                                    value={plantId}
                                    onChange={(val) => {
                                        setPlantId(val);
                                        setSelectedMachineId('ALL');
                                    }}
                                    options={plants.map((p: any) => ({ value: p.id, label: p.name }))}
                                />
                            </div>

                            <div>
                                <label style={labelStyle}>Sector / Tipo de Máquina</label>
                                <Select
                                    value={typeId}
                                    onChange={(val) => {
                                        setTypeId(val);
                                        setSelectedMachineId('ALL');
                                    }}
                                    options={[
                                        { value: 'ALL', label: 'Todos los sectores' },
                                        ...machineTypes.map((t: any) => ({ value: t.id, label: t.name })),
                                    ]}
                                />
                            </div>

                            <div>
                                <label style={labelStyle}>Vista (General / Máquina)</label>
                                <Select
                                    value={selectedMachineId}
                                    onChange={(val) => setSelectedMachineId(val)}
                                    options={[
                                        { value: 'ALL', label: `General (${machineOptionsSource.length} máquinas)` },
                                        ...machineOptionsSource.map((m) => ({
                                            value: m.machineId,
                                            label: `Máquina #${m.number}${m.nombre ? ` — ${m.nombre}` : ''}`,
                                        })),
                                    ]}
                                />
                            </div>
                        </div>
                    </Card>

                    {startDate > endDate ? (
                        <Card style={{ padding: '24px', textAlign: 'center', color: '#f87171' }}>
                            La fecha "Desde" no puede ser posterior a la fecha "Hasta".
                        </Card>
                    ) : !filtersReady || isLoading ? (
                        <Card style={{ padding: '48px', display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '12px' }}>
                            <Spinner />
                            <span style={{ color: 'var(--text-muted, #9ca3af)', fontSize: '13px' }}>
                                Calculando disponibilidad histórica...
                            </span>
                        </Card>
                    ) : !summary || summary.totalMachines === 0 ? (
                        <Card style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted, #9ca3af)' }}>
                            No se encontraron máquinas para los filtros seleccionados.
                        </Card>
                    ) : (
                        <>
                            {/* 5 KPIS PRINCIPALES */}
                            <div
                                style={{
                                    display: 'grid',
                                    gridTemplateColumns: isMobile ? '1fr' : 'repeat(5, minmax(0, 1fr))',
                                    gap: '12px',
                                    marginBottom: '16px',
                                }}
                            >
                                {/* KPI 1: Disponibilidad Real */}
                                <Card style={{ padding: '16px', borderTop: `3px solid ${availColor}` }}>
                                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-subtle, #6b7280)', textTransform: 'uppercase' }}>
                                        Disponibilidad Real
                                    </div>
                                    <div style={{ fontSize: '28px', fontWeight: 900, color: availColor, marginTop: '6px', lineHeight: 1.1 }}>
                                        {summary.availabilityPct.toFixed(1)}%
                                    </div>
                                    <div style={{ height: '6px', background: 'var(--bg-primary, #0f1117)', borderRadius: '999px', overflow: 'hidden', marginTop: '10px' }}>
                                        <div
                                            style={{
                                                width: `${Math.min(100, Math.max(0, summary.availabilityPct))}%`,
                                                height: '100%',
                                                background: availColor,
                                                borderRadius: '999px',
                                            }}
                                        />
                                    </div>
                                    <div style={{ fontSize: '11px', color: 'var(--text-muted, #9ca3af)', marginTop: '8px' }}>
                                        {selectedMachine
                                            ? `Máquina #${selectedMachine.number} (${selectedMachine.typeName || 'Sin tipo'})`
                                            : `Promedio ponderado de ${summary.totalMachines} máquinas`}
                                    </div>
                                </Card>

                                {/* KPI 2: Tiempo Esperado */}
                                <Card style={{ padding: '16px', borderTop: '3px solid #6366f1' }}>
                                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-subtle, #6b7280)', textTransform: 'uppercase' }}>
                                        Tiempo Esperado
                                    </div>
                                    <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-primary, #f3f4f6)', marginTop: '6px', lineHeight: 1.1 }}>
                                        {formatDurationMs(summary.expectedUptimeMs)}
                                    </div>
                                    <div style={{ fontSize: '11px', color: 'var(--text-muted, #9ca3af)', marginTop: '8px', lineHeight: 1.4 }}>
                                        Calendario: <strong>{formatDurationMs(summary.calendarMs)}</strong>
                                        <br />
                                        − Mediana cambios: <strong>{formatDurationMs(summary.expectedChangesMs)}</strong>
                                    </div>
                                </Card>

                                {/* KPI 3: Tiempo Real Funcionado */}
                                <Card style={{ padding: '16px', borderTop: '3px solid #10b981' }}>
                                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-subtle, #6b7280)', textTransform: 'uppercase' }}>
                                        Tiempo Real Funcionado
                                    </div>
                                    <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--text-primary, #f3f4f6)', marginTop: '6px', lineHeight: 1.1 }}>
                                        {formatDurationMs(summary.actualUptimeMs)}
                                    </div>
                                    <div style={{ fontSize: '11px', color: 'var(--text-muted, #9ca3af)', marginTop: '8px', lineHeight: 1.4 }}>
                                        Diferencia vs esperado:{' '}
                                        <strong style={{ color: summary.actualUptimeMs < summary.expectedUptimeMs ? '#f87171' : '#10b981' }}>
                                            {formatSignedDurationMs(summary.actualUptimeMs - summary.expectedUptimeMs)}
                                        </strong>
                                    </div>
                                </Card>

                                {/* KPI 4: Paradas por Fallas */}
                                <Card style={{ padding: '16px', borderTop: '3px solid #ef4444' }}>
                                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-subtle, #6b7280)', textTransform: 'uppercase' }}>
                                        Paradas por Fallas
                                    </div>
                                    <div style={{ fontSize: '24px', fontWeight: 800, color: summary.downtimeFailuresMs > 0 ? '#f87171' : 'var(--text-primary, #f3f4f6)', marginTop: '6px', lineHeight: 1.1 }}>
                                        {formatDurationMs(summary.downtimeFailuresMs)}
                                    </div>
                                    <div style={{ fontSize: '11px', color: 'var(--text-muted, #9ca3af)', marginTop: '8px', lineHeight: 1.4 }}>
                                        {summary.totalFailures} {summary.totalFailures === 1 ? 'evento de parada' : 'eventos de parada'}
                                    </div>
                                </Card>

                                {/* KPI 5: Desvío en Cambios (Real vs Mediana) */}
                                <Card style={{ padding: '16px', borderTop: `3px solid ${deviationMeta.color}` }}>
                                    <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-subtle, #6b7280)', textTransform: 'uppercase' }}>
                                        Desvío en Cambios
                                    </div>
                                    <div style={{ marginTop: '6px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                        <span style={{ fontSize: '22px', fontWeight: 800, color: deviationMeta.color, lineHeight: 1.1 }}>
                                            {formatSignedDurationMs(summary.changeDeviationMs)}
                                        </span>
                                        <span
                                            style={{
                                                fontSize: '10px',
                                                fontWeight: 700,
                                                padding: '2px 7px',
                                                borderRadius: '999px',
                                                background: deviationMeta.bg,
                                                color: deviationMeta.color,
                                            }}
                                        >
                                            {Math.round(summary.changeDeviationMs / 60000) > 0
                                                ? 'Más lento'
                                                : Math.round(summary.changeDeviationMs / 60000) < 0
                                                ? 'Más rápido'
                                                : 'En mediana'}
                                        </span>
                                    </div>
                                    <div style={{ fontSize: '11px', color: 'var(--text-muted, #9ca3af)', marginTop: '8px', lineHeight: 1.4 }}>
                                        Real: <strong>{formatDurationMs(summary.actualChangesMs)}</strong> · Mediana:{' '}
                                        <strong>{formatDurationMs(summary.expectedChangesMs)}</strong>
                                        <br />
                                        {summary.totalChanges} {summary.totalChanges === 1 ? 'cambio' : 'cambios'} en el período
                                    </div>
                                </Card>
                            </div>

                            {/* BARRA DE DESCOMPOSICIÓN DEL TIEMPO CALENDARIO */}
                            <Card style={{ padding: '14px 16px', marginBottom: '16px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '8px' }}>
                                    <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary, #f3f4f6)' }}>
                                        Distribución del Tiempo Calendario ({formatDurationMs(summary.calendarMs)})
                                    </span>
                                    <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', fontSize: '11px', color: 'var(--text-muted, #9ca3af)' }}>
                                        <span>
                                            <span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: '#10b981', marginRight: 5 }} />
                                            Funcionó: <strong>{breakdown.uptimePct}%</strong>
                                        </span>
                                        <span>
                                            <span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: '#ef4444', marginRight: 5 }} />
                                            Fallas: <strong>{breakdown.failuresPct}%</strong>
                                        </span>
                                        <span>
                                            <span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 2, background: '#a855f7', marginRight: 5 }} />
                                            Cambios (mediana): <strong>{breakdown.changesPct}%</strong>
                                        </span>
                                    </div>
                                </div>
                                <div style={{ display: 'flex', height: '12px', borderRadius: '6px', overflow: 'hidden', background: 'var(--bg-primary, #0f1117)' }}>
                                    <div style={{ width: `${breakdown.uptimePct}%`, background: '#10b981', transition: 'width 0.3s' }} />
                                    <div style={{ width: `${breakdown.failuresPct}%`, background: '#ef4444', transition: 'width 0.3s' }} />
                                    <div style={{ width: `${breakdown.changesPct}%`, background: '#a855f7', transition: 'width 0.3s' }} />
                                </div>
                            </Card>

                            {/* GRÁFICO DE EVOLUCIÓN DIARIA */}
                            {data?.dailySeries && data.dailySeries.length > 1 && (
                                <Card style={{ padding: '16px', marginBottom: '16px' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
                                        <div>
                                            <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 800, color: 'var(--text-primary, #f3f4f6)' }}>
                                                Evolución Diaria de Disponibilidad y Pérdidas
                                            </h3>
                                            <span style={{ fontSize: '11px', color: 'var(--text-subtle, #6b7280)' }}>
                                                Disponibilidad (%) vs. horas perdidas por fallas y cambios reales
                                            </span>
                                        </div>
                                    </div>
                                    <div style={{ width: '100%', height: 260 }}>
                                        <ResponsiveContainer width="100%" height="100%">
                                            <ComposedChart data={data.dailySeries} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                                                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                                                <XAxis
                                                    dataKey="date"
                                                    tickFormatter={formatShortDate}
                                                    tick={{ fill: '#9ca3af', fontSize: 11 }}
                                                    stroke="rgba(148,163,184,0.2)"
                                                />
                                                <YAxis
                                                    yAxisId="hours"
                                                    tick={{ fill: '#9ca3af', fontSize: 11 }}
                                                    stroke="rgba(148,163,184,0.2)"
                                                    unit="h"
                                                />
                                                <YAxis
                                                    yAxisId="pct"
                                                    orientation="right"
                                                    domain={[availAxisMin, 100]}
                                                    tick={{ fill: '#10b981', fontSize: 11 }}
                                                    stroke="rgba(16,185,129,0.3)"
                                                    unit="%"
                                                />
                                                <Tooltip
                                                    content={({ active, payload, label }) => {
                                                        if (!active || !payload || payload.length === 0) return null;
                                                        const point = payload[0]?.payload;
                                                        if (!point) return null;
                                                        const devMin = point.changeDeviationMinutes || 0;
                                                        const devStr = devMin === 0 ? '0m (en mediana)' : `${devMin > 0 ? '+' : '−'}${Math.abs(devMin)}m`;
                                                        return (
                                                            <div
                                                                style={{
                                                                    background: '#111827',
                                                                    border: '1px solid #374151',
                                                                    borderRadius: '8px',
                                                                    padding: '10px 12px',
                                                                    fontSize: '12px',
                                                                    color: '#f3f4f6',
                                                                    lineHeight: 1.6,
                                                                }}
                                                            >
                                                                <div style={{ fontWeight: 800, marginBottom: '4px', color: '#e5e7eb' }}>
                                                                    Fecha: {formatShortDate(String(label))}
                                                                </div>
                                                                <div style={{ color: '#10b981', fontWeight: 700 }}>
                                                                    Disponibilidad: {point.availabilityPct}%
                                                                </div>
                                                                <div style={{ color: '#f87171' }}>
                                                                    Fallas: {point.failuresHours} h
                                                                </div>
                                                                <div style={{ color: '#c084fc' }}>
                                                                    Cambios reales: {point.actualChangesHours} h (mediana: {point.expectedChangesHours} h)
                                                                </div>
                                                                <div style={{ color: devMin > 0 ? '#f59e0b' : devMin < 0 ? '#10b981' : '#9ca3af' }}>
                                                                    Desvío cambios: {devStr}
                                                                </div>
                                                            </div>
                                                        );
                                                    }}
                                                />
                                                <Bar yAxisId="hours" dataKey="failuresHours" name="Fallas (h)" stackId="loss" fill="#ef4444" radius={[0, 0, 0, 0]} maxBarSize={28} />
                                                <Bar yAxisId="hours" dataKey="actualChangesHours" name="Cambios reales (h)" stackId="loss" fill="#a855f7" radius={[4, 4, 0, 0]} maxBarSize={28} />
                                                <Line
                                                    yAxisId="pct"
                                                    type="monotone"
                                                    dataKey="availabilityPct"
                                                    name="Disponibilidad"
                                                    stroke="#10b981"
                                                    strokeWidth={2.5}
                                                    dot={{ r: 3, fill: '#10b981' }}
                                                />
                                            </ComposedChart>
                                        </ResponsiveContainer>
                                    </div>
                                </Card>
                            )}

                            {/* DETALLE DE CAMBIOS DE MÁQUINA SELECCIONADA O TABLA GENERAL DE MÁQUINAS */}
                            {selectedMachine ? (
                                <Card style={{ padding: '16px', marginBottom: '16px' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '8px' }}>
                                        <div>
                                            <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 800, color: 'var(--text-primary, #f3f4f6)' }}>
                                                Cambios registrados — Máquina #{selectedMachine.number}
                                            </h3>
                                            <span style={{ fontSize: '11px', color: 'var(--text-subtle, #6b7280)' }}>
                                                Comparación de duración real vs. mediana histórica por combinación de cambio
                                            </span>
                                        </div>
                                        <span
                                            style={{
                                                fontSize: '11px',
                                                fontWeight: 700,
                                                padding: '4px 10px',
                                                borderRadius: '999px',
                                                background: `${MAINTENANCE_STATUS_COLORS[selectedMachine.currentStatus] || '#6b7280'}22`,
                                                color: MAINTENANCE_STATUS_COLORS[selectedMachine.currentStatus] || '#9ca3af',
                                            }}
                                        >
                                            Estado actual: {MAINTENANCE_STATUS_LABELS[selectedMachine.currentStatus] || selectedMachine.currentStatus}
                                        </span>
                                    </div>

                                    {selectedMachine.changes.length === 0 ? (
                                        <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted, #9ca3af)', fontSize: '13px' }}>
                                            Esta máquina no registró cambios en el período seleccionado.
                                        </div>
                                    ) : (
                                        <div style={{ overflowX: 'auto' }}>
                                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                                                <thead>
                                                    <tr style={{ borderBottom: '1px solid var(--border-color, #2a2d3e)', color: 'var(--text-subtle, #6b7280)', fontSize: '11px', textTransform: 'uppercase' }}>
                                                        <th style={{ textAlign: 'left', padding: '10px 8px' }}>Tipo de Cambio</th>
                                                        <th style={{ textAlign: 'left', padding: '10px 8px' }}>Inicio</th>
                                                        <th style={{ textAlign: 'left', padding: '10px 8px' }}>Fin</th>
                                                        <th style={{ textAlign: 'right', padding: '10px 8px' }}>Mediana Esperada</th>
                                                        <th style={{ textAlign: 'right', padding: '10px 8px' }}>Duración Real</th>
                                                        <th style={{ textAlign: 'right', padding: '10px 8px' }}>Desvío</th>
                                                        <th style={{ textAlign: 'left', padding: '10px 8px' }}>Responsable</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {selectedMachine.changes.map((ch) => {
                                                        const dev = getDeviationMeta(ch.deviationMs);
                                                        return (
                                                            <tr key={ch.id} style={{ borderBottom: '1px solid var(--border-color, #2a2d3e)' }}>
                                                                <td style={{ padding: '10px 8px' }}>
                                                                    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                                                                        {ch.changeTypes.map((ct) => (
                                                                            <span
                                                                                key={ct}
                                                                                style={{
                                                                                    fontSize: '11px',
                                                                                    fontWeight: 700,
                                                                                    padding: '2px 7px',
                                                                                    borderRadius: '6px',
                                                                                    background: `${CHANGE_TYPE_COLORS[ct] || '#6b7280'}25`,
                                                                                    color: CHANGE_TYPE_COLORS[ct] || '#d1d5db',
                                                                                }}
                                                                            >
                                                                                {getChangeLabel(ct)}
                                                                            </span>
                                                                        ))}
                                                                    </div>
                                                                </td>
                                                                <td style={{ padding: '10px 8px', color: 'var(--text-muted, #9ca3af)' }}>
                                                                    {formatDateTime(ch.startTime)}
                                                                </td>
                                                                <td style={{ padding: '10px 8px', color: ch.isOngoing ? '#f59e0b' : 'var(--text-muted, #9ca3af)' }}>
                                                                    {ch.endTime ? formatDateTime(ch.endTime) : 'En curso'}
                                                                </td>
                                                                <td style={{ padding: '10px 8px', textAlign: 'right', color: 'var(--text-muted, #9ca3af)' }}>
                                                                    {formatDurationMs(ch.expectedMs)}
                                                                </td>
                                                                <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 700, color: 'var(--text-primary, #f3f4f6)' }}>
                                                                    {formatDurationMs(ch.actualMs)}
                                                                </td>
                                                                <td style={{ padding: '10px 8px', textAlign: 'right' }}>
                                                                    <span
                                                                        style={{
                                                                            fontSize: '11px',
                                                                            fontWeight: 700,
                                                                            padding: '3px 8px',
                                                                            borderRadius: '999px',
                                                                            background: dev.bg,
                                                                            color: dev.color,
                                                                            whiteSpace: 'nowrap',
                                                                        }}
                                                                    >
                                                                        {dev.label}
                                                                    </span>
                                                                </td>
                                                                <td style={{ padding: '10px 8px', color: 'var(--text-muted, #9ca3af)' }}>
                                                                    {ch.generatedBy || '—'}
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}
                                </Card>
                            ) : (
                                <Card style={{ padding: '16px', marginBottom: '16px' }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', gap: '10px' }}>
                                        <div>
                                            <h3 style={{ margin: 0, fontSize: '14px', fontWeight: 800, color: 'var(--text-primary, #f3f4f6)' }}>
                                                Detalle por Máquina ({filteredMachines.length})
                                            </h3>
                                            <span style={{ fontSize: '11px', color: 'var(--text-subtle, #6b7280)' }}>
                                                Hacé click en una máquina para ver el detalle de sus cambios y desvíos
                                            </span>
                                        </div>
                                        <input
                                            type="text"
                                            placeholder="Buscar máquina por número o nombre..."
                                            value={machineSearch}
                                            onChange={(e) => setMachineSearch(e.target.value)}
                                            style={{ ...inputStyle, width: isMobile ? '100%' : '260px' }}
                                        />
                                    </div>

                                    <div style={{ overflowX: 'auto' }}>
                                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                                            <thead>
                                                <tr style={{ borderBottom: '1px solid var(--border-color, #2a2d3e)', color: 'var(--text-subtle, #6b7280)', fontSize: '11px', textTransform: 'uppercase' }}>
                                                    <th style={{ textAlign: 'left', padding: '10px 8px', cursor: 'pointer' }} onClick={() => handleSort('number')}>
                                                        Máquina {sortBy === 'number' ? (sortAsc ? '↑' : '↓') : ''}
                                                    </th>
                                                    <th style={{ textAlign: 'right', padding: '10px 8px', cursor: 'pointer' }} onClick={() => handleSort('availabilityPct')}>
                                                        Disponibilidad {sortBy === 'availabilityPct' ? (sortAsc ? '↑' : '↓') : ''}
                                                    </th>
                                                    <th style={{ textAlign: 'right', padding: '10px 8px' }}>T. Esperado</th>
                                                    <th style={{ textAlign: 'right', padding: '10px 8px' }}>T. Real</th>
                                                    <th style={{ textAlign: 'right', padding: '10px 8px', cursor: 'pointer' }} onClick={() => handleSort('downtimeFailuresMs')}>
                                                        Fallas {sortBy === 'downtimeFailuresMs' ? (sortAsc ? '↑' : '↓') : ''}
                                                    </th>
                                                    <th style={{ textAlign: 'right', padding: '10px 8px', cursor: 'pointer' }} onClick={() => handleSort('changeCount')}>
                                                        Cambios (Real / Med.) {sortBy === 'changeCount' ? (sortAsc ? '↑' : '↓') : ''}
                                                    </th>
                                                    <th style={{ textAlign: 'right', padding: '10px 8px', cursor: 'pointer' }} onClick={() => handleSort('changeDeviationMs')}>
                                                        Desvío Cambios {sortBy === 'changeDeviationMs' ? (sortAsc ? '↑' : '↓') : ''}
                                                    </th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {filteredMachines.map((m) => {
                                                    const mColor = getAvailColor(m.availabilityPct);
                                                    const dev = getDeviationMeta(m.changeDeviationMs);
                                                    return (
                                                        <tr
                                                            key={m.machineId}
                                                            onClick={() => setSelectedMachineId(m.machineId)}
                                                            style={{
                                                                borderBottom: '1px solid var(--border-color, #2a2d3e)',
                                                                cursor: 'pointer',
                                                                transition: 'background 0.15s',
                                                            }}
                                                            onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(99,102,241,0.06)')}
                                                            onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                                                        >
                                                            <td style={{ padding: '10px 8px' }}>
                                                                <div style={{ fontWeight: 700, color: 'var(--text-primary, #f3f4f6)' }}>
                                                                    #{m.number} <span style={{ fontWeight: 400, color: 'var(--text-muted, #9ca3af)', fontSize: '12px' }}>{m.typeName}</span>
                                                                </div>
                                                                {m.plantName && (
                                                                    <div style={{ fontSize: '11px', color: 'var(--text-subtle, #6b7280)' }}>
                                                                        {m.plantName}
                                                                    </div>
                                                                )}
                                                            </td>
                                                            <td style={{ padding: '10px 8px', textAlign: 'right' }}>
                                                                <span
                                                                    style={{
                                                                        fontWeight: 800,
                                                                        color: mColor,
                                                                        background: `${mColor}1a`,
                                                                        padding: '3px 8px',
                                                                        borderRadius: '999px',
                                                                        fontSize: '12px',
                                                                    }}
                                                                >
                                                                    {m.availabilityPct.toFixed(1)}%
                                                                </span>
                                                            </td>
                                                            <td style={{ padding: '10px 8px', textAlign: 'right', color: 'var(--text-muted, #9ca3af)' }}>
                                                                {formatDurationMs(m.expectedUptimeMs)}
                                                            </td>
                                                            <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: 600, color: 'var(--text-primary, #f3f4f6)' }}>
                                                                {formatDurationMs(m.actualUptimeMs)}
                                                            </td>
                                                            <td style={{ padding: '10px 8px', textAlign: 'right', color: m.downtimeFailuresMs > 0 ? '#f87171' : 'var(--text-subtle, #6b7280)' }}>
                                                                {formatDurationMs(m.downtimeFailuresMs)}
                                                                {m.failureCount > 0 && (
                                                                    <span style={{ fontSize: '11px', marginLeft: '4px', opacity: 0.8 }}>
                                                                        ({m.failureCount})
                                                                    </span>
                                                                )}
                                                            </td>
                                                            <td style={{ padding: '10px 8px', textAlign: 'right', color: 'var(--text-muted, #9ca3af)', whiteSpace: 'nowrap' }}>
                                                                {m.changeCount > 0 ? (
                                                                    <>
                                                                        <strong style={{ color: 'var(--text-primary, #f3f4f6)' }}>{formatDurationMs(m.actualChangesMs)}</strong>
                                                                        {' / '}
                                                                        {formatDurationMs(m.expectedChangesMs)}
                                                                        <span style={{ fontSize: '11px', marginLeft: '4px', opacity: 0.75 }}>({m.changeCount})</span>
                                                                    </>
                                                                ) : (
                                                                    '—'
                                                                )}
                                                            </td>
                                                            <td style={{ padding: '10px 8px', textAlign: 'right' }}>
                                                                {m.changeCount > 0 ? (
                                                                    <span
                                                                        style={{
                                                                            fontSize: '11px',
                                                                            fontWeight: 700,
                                                                            padding: '3px 8px',
                                                                            borderRadius: '999px',
                                                                            background: dev.bg,
                                                                            color: dev.color,
                                                                            whiteSpace: 'nowrap',
                                                                        }}
                                                                    >
                                                                        {formatSignedDurationMs(m.changeDeviationMs)}
                                                                    </span>
                                                                ) : (
                                                                    <span style={{ color: 'var(--text-subtle, #6b7280)' }}>—</span>
                                                                )}
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                            </tbody>
                                        </table>
                                    </div>
                                </Card>
                            )}

                            {/* PANEL COLAPSABLE DE MEDIANAS HISTÓRICAS DE REFERENCIA */}
                            <Card style={{ padding: '14px 16px' }}>
                                <button
                                    type="button"
                                    onClick={() => setShowMedians(!showMedians)}
                                    style={{
                                        width: '100%',
                                        background: 'transparent',
                                        border: 'none',
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        cursor: 'pointer',
                                        padding: 0,
                                        color: 'var(--text-primary, #f3f4f6)',
                                    }}
                                >
                                    <div style={{ textAlign: 'left' }}>
                                        <span style={{ fontSize: '13px', fontWeight: 700 }}>
                                            Referencia: Medianas históricas por tipo de cambio ({data?.changeMedians?.length || 0} combinaciones)
                                        </span>
                                        <div style={{ fontSize: '11px', color: 'var(--text-subtle, #6b7280)', marginTop: '2px' }}>
                                            Tiempo estándar descontado a las 24h para calcular el Tiempo Esperado
                                        </div>
                                    </div>
                                    <span style={{ fontSize: '12px', color: '#818cf8', fontWeight: 700 }}>
                                        {showMedians ? 'Ocultar ▲' : 'Ver tabla ▼'}
                                    </span>
                                </button>

                                {showMedians && (
                                    <div style={{ marginTop: '14px', overflowX: 'auto' }}>
                                        {!data?.changeMedians || data.changeMedians.length === 0 ? (
                                            <div style={{ fontSize: '12px', color: 'var(--text-muted, #9ca3af)' }}>
                                                Aún no hay cambios finalizados en el historial para calcular medianas.
                                            </div>
                                        ) : (
                                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                                                <thead>
                                                    <tr style={{ borderBottom: '1px solid var(--border-color, #2a2d3e)', color: 'var(--text-subtle, #6b7280)', fontSize: '11px', textTransform: 'uppercase' }}>
                                                        <th style={{ textAlign: 'left', padding: '8px' }}>Combinación de Cambio</th>
                                                        <th style={{ textAlign: 'right', padding: '8px' }}>Mediana Histórica</th>
                                                        <th style={{ textAlign: 'right', padding: '8px' }}>Muestras</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {data.changeMedians.map((cm) => (
                                                        <tr key={cm.key} style={{ borderBottom: '1px solid var(--border-color, #2a2d3e)' }}>
                                                            <td style={{ padding: '8px' }}>
                                                                <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                                                                    {cm.combination.map((ct) => (
                                                                        <span
                                                                            key={ct}
                                                                            style={{
                                                                                fontSize: '11px',
                                                                                fontWeight: 700,
                                                                                padding: '2px 7px',
                                                                                borderRadius: '6px',
                                                                                background: `${CHANGE_TYPE_COLORS[ct] || '#6b7280'}25`,
                                                                                color: CHANGE_TYPE_COLORS[ct] || '#d1d5db',
                                                                            }}
                                                                        >
                                                                            {getChangeLabel(ct)}
                                                                        </span>
                                                                    ))}
                                                                </div>
                                                            </td>
                                                            <td style={{ padding: '8px', textAlign: 'right', fontWeight: 700, color: '#a855f7' }}>
                                                                {formatDurationMs(cm.medianMs)}
                                                            </td>
                                                            <td style={{ padding: '8px', textAlign: 'right', color: 'var(--text-muted, #9ca3af)' }}>
                                                                {cm.sampleCount}
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        )}
                                    </div>
                                )}
                            </Card>
                        </>
                    )}
                </>
            )}
        </div>
    );
}
