import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    useGetImportacionesRemitosQuery,
    useGetImportacionRemitoDetalleQuery,
    useTogglePosicionExcluidaMutation,
    useGetImportacionesProveedoresQuery,
    type EstadoPartidaImportacion,
    type EstadoRemitoImportacion,
} from '../../features/importaciones/api/importaciones.api';
import { PageHeader, Card, Btn, Input, Select, useIsMobile } from '../../shared/ui';
import { PaginationControls, useClientPagination } from '../../shared/pagination';
import {
    PublicOutlined,
    RefreshOutlined,
    VisibilityOutlined,
    VisibilityOffOutlined,
    Inventory2Outlined,
    LocationOnOutlined,
    CheckCircleOutline,
    PlayCircleOutline,
    PauseCircleOutline,
    CloseOutlined,
    HandshakeOutlined,
    FilterAltOffOutlined,
    SearchOutlined,
} from '@mui/icons-material';

type EstadoFilter = 'VIGENTES' | 'EN_CONSUMO' | 'EN_STOCK' | 'CONSUMIDO' | 'TODOS';
type DetailTab = 'partidas' | 'posiciones';
type PartidaFilter = 'TODAS' | EstadoPartidaImportacion;

const fmtKg = (n: number) =>
    `${Number(n || 0).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kg`;

const fmtDate = (d?: string | null) => {
    if (!d) return '—';
    const clean = String(d).slice(0, 10);
    const parts = clean.split('-');
    return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : clean;
};

const REMITO_STATUS_META: Record<
    EstadoRemitoImportacion,
    { label: string; bg: string; color: string; border: string }
> = {
    EN_CONSUMO: {
        label: 'En consumo',
        bg: 'rgba(245, 158, 11, 0.14)',
        color: '#f59e0b',
        border: 'rgba(245, 158, 11, 0.35)',
    },
    EN_STOCK: {
        label: 'En stock',
        bg: 'rgba(56, 189, 248, 0.14)',
        color: '#38bdf8',
        border: 'rgba(56, 189, 248, 0.35)',
    },
    CONSUMIDO: {
        label: 'Consumido',
        bg: 'rgba(16, 185, 129, 0.14)',
        color: '#10b981',
        border: 'rgba(16, 185, 129, 0.35)',
    },
};

const PARTIDA_STATUS_META: Record<
    EstadoPartidaImportacion,
    { label: string; bg: string; color: string; border: string }
> = {
    EN_CONSUMO: {
        label: 'En consumo',
        bg: 'rgba(245, 158, 11, 0.14)',
        color: '#f59e0b',
        border: 'rgba(245, 158, 11, 0.35)',
    },
    EN_STOCK: {
        label: 'En stock',
        bg: 'rgba(56, 189, 248, 0.14)',
        color: '#38bdf8',
        border: 'rgba(56, 189, 248, 0.35)',
    },
    CONSUMIDA: {
        label: 'Consumida',
        bg: 'rgba(16, 185, 129, 0.14)',
        color: '#10b981',
        border: 'rgba(16, 185, 129, 0.35)',
    },
};

function StatusPill({
    label,
    bg,
    color,
    border,
}: {
    label: string;
    bg: string;
    color: string;
    border: string;
}) {
    return (
        <span
            style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '3px 10px',
                borderRadius: '999px',
                fontSize: '11px',
                fontWeight: 700,
                letterSpacing: '0.2px',
                background: bg,
                color,
                border: `1px solid ${border}`,
                whiteSpace: 'nowrap',
            }}
        >
            <span
                style={{
                    width: '6px',
                    height: '6px',
                    borderRadius: '50%',
                    background: color,
                }}
            />
            {label}
        </span>
    );
}

function ProgressBar({ pct, color }: { pct: number; color: string }) {
    const safePct = Math.min(100, Math.max(0, Number(pct || 0)));
    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: '105px' }}>
            <div
                style={{
                    flex: 1,
                    height: '7px',
                    borderRadius: '999px',
                    background: 'var(--bg-hover-dynamic, rgba(148,163,184,0.16))',
                    overflow: 'hidden',
                }}
            >
                <div
                    style={{
                        width: `${safePct}%`,
                        height: '100%',
                        borderRadius: '999px',
                        background: color,
                        transition: 'width 0.3s ease',
                    }}
                />
            </div>
            <span
                style={{
                    fontSize: '11px',
                    fontWeight: 700,
                    color: 'var(--text-secondary, #d1d5db)',
                    minWidth: '38px',
                    textAlign: 'right',
                    fontVariantNumeric: 'tabular-nums',
                }}
            >
                {safePct.toFixed(0)}%
            </span>
        </div>
    );
}

export default function ImportacionesRemitosPage() {
    const isMobile = useIsMobile();
    const navigate = useNavigate();

    const [estadoFilter, setEstadoFilter] = useState<EstadoFilter>('VIGENTES');
    const [partnerId, setPartnerId] = useState('');
    const [q, setQ] = useState('');
    const [fechaDesde, setFechaDesde] = useState('');
    const [fechaHasta, setFechaHasta] = useState('');

    const [selectedRemitoId, setSelectedRemitoId] = useState<string | null>(null);
    const [detailTab, setDetailTab] = useState<DetailTab>('partidas');
    const [partidaFilter, setPartidaFilter] = useState<PartidaFilter>('TODAS');
    const [togglingPosId, setTogglingPosId] = useState<string | null>(null);

    const { data: proveedores = [] } = useGetImportacionesProveedoresQuery();
    const temporalProviders = useMemo(
        () => proveedores.filter((p) => p.origen === 'TEMPORAL'),
        [proveedores],
    );

    const {
        data,
        isLoading,
        isFetching,
        refetch,
    } = useGetImportacionesRemitosQuery({
        estado: estadoFilter,
        partnerId: partnerId || undefined,
        fechaDesde: fechaDesde || undefined,
        fechaHasta: fechaHasta || undefined,
        q: q.trim() || undefined,
    });

    const {
        data: detalle,
        isFetching: loadingDetalle,
    } = useGetImportacionRemitoDetalleQuery(selectedRemitoId!, {
        skip: !selectedRemitoId,
    });

    const [toggleExclusion] = useTogglePosicionExcluidaMutation();

    const remitos = data?.remitos ?? [];
    const resumen = data?.resumen ?? {
        totalRemitos: 0,
        vigentes: 0,
        enStock: 0,
        enConsumo: 0,
        consumidos: 0,
        kilosRemitoVigentes: 0,
        kilosActualesVigentes: 0,
        kilosVisiblesVigentes: 0,
        kilosExcluidosVigentes: 0,
    };

    const pagination = useClientPagination(remitos, 25);

    const filteredPartidas = useMemo(() => {
        if (!detalle?.partidas) return [];
        if (partidaFilter === 'TODAS') return detalle.partidas;
        return detalle.partidas.filter((p) => p.estado === partidaFilter);
    }, [detalle, partidaFilter]);

    const handleOpenDetail = (id: string) => {
        setSelectedRemitoId(id);
        setDetailTab('partidas');
        setPartidaFilter('TODAS');
    };

    const handleTogglePosicion = async (posicionId: string, currentlyExcluded: boolean) => {
        if (!selectedRemitoId) return;
        let motivo: string | undefined;
        if (!currentlyExcluded) {
            const input = window.prompt(
                'Indicá el motivo para excluir esta posición del seguimiento de importación (atención: si no queda stock visible en otras posiciones, el remito pasará a estado CONSUMIDO y dejará de verse en Vigentes):'
            );
            if (input === null) return;
            if (!input.trim()) {
                alert('Debés ingresar un motivo para excluir la posición.');
                return;
            }
            motivo = input.trim();
        } else {
            if (!window.confirm('¿Volver a incluir esta posición en el seguimiento de importación?')) return;
        }
        setTogglingPosId(posicionId);
        try {
            await toggleExclusion({
                documentoId: selectedRemitoId,
                posicionId,
                excluir: !currentlyExcluded,
                motivo,
            }).unwrap();
        } catch (err: any) {
            alert(err?.data?.message || 'No se pudo actualizar la posición.');
        } finally {
            setTogglingPosId(null);
        }
    };

    const hasActiveFilters = Boolean(partnerId || q.trim() || fechaDesde || fechaHasta);
    const clearFilters = () => {
        setPartnerId('');
        setQ('');
        setFechaDesde('');
        setFechaHasta('');
    };

    const statusTabs: { key: EstadoFilter; label: string; count: number; accent: string }[] = [
        { key: 'VIGENTES', label: 'Vigentes', count: resumen.vigentes, accent: '#6366f1' },
        { key: 'EN_CONSUMO', label: 'En consumo', count: resumen.enConsumo, accent: '#f59e0b' },
        { key: 'EN_STOCK', label: 'En stock', count: resumen.enStock, accent: '#38bdf8' },
        { key: 'CONSUMIDO', label: 'Consumidos', count: resumen.consumidos, accent: '#10b981' },
        { key: 'TODOS', label: 'Todos', count: resumen.totalRemitos, accent: '#94a3b8' },
    ];

    return (
        <div style={{ padding: isMobile ? '14px' : '24px', maxWidth: '1480px', margin: '0 auto' }}>
            <PageHeader
                title="Importaciones — Seguimiento de Remitos"
                subtitle="Control de vigencia, consumo por partida y distribución por posiciones de proveedores temporales"
            >
                <Btn variant="secondary" small onClick={() => navigate('/importaciones/proveedores')}>
                    <HandshakeOutlined sx={{ fontSize: 16 }} />
                    Proveedores Temporales ({temporalProviders.length})
                </Btn>
                <Btn variant="secondary" small onClick={() => refetch()} disabled={isFetching}>
                    <RefreshOutlined sx={{ fontSize: 16 }} />
                    {isFetching ? 'Actualizando...' : 'Actualizar'}
                </Btn>
            </PageHeader>

            {/* KPIs Ejecutivos */}
            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(5, 1fr)',
                    gap: '12px',
                    marginBottom: '18px',
                }}
            >
                <Card style={{ padding: '16px', borderTop: '3px solid #6366f1' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', color: 'var(--text-subtle, #6b7280)' }}>
                        Remitos Vigentes
                    </div>
                    <div style={{ fontSize: '26px', fontWeight: 800, color: 'var(--text-primary, #f3f4f6)', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
                        {resumen.vigentes}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted, #9ca3af)', marginTop: '4px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ color: '#f59e0b', fontWeight: 600 }}>{resumen.enConsumo} en consumo</span>
                        <span>·</span>
                        <span style={{ color: '#38bdf8', fontWeight: 600 }}>{resumen.enStock} en stock</span>
                    </div>
                </Card>

                <Card style={{ padding: '16px', borderTop: '3px solid #10b981' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', color: 'var(--text-subtle, #6b7280)' }}>
                        Consumidos
                    </div>
                    <div style={{ fontSize: '26px', fontWeight: 800, color: '#10b981', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
                        {resumen.consumidos}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted, #9ca3af)', marginTop: '4px' }}>
                        de {resumen.totalRemitos} remitos totales
                    </div>
                </Card>

                <Card style={{ padding: '16px', borderTop: '3px solid #94a3b8' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', color: 'var(--text-subtle, #6b7280)' }}>
                        Kg Remito (Vigentes)
                    </div>
                    <div style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text-primary, #f3f4f6)', marginTop: '6px', fontVariantNumeric: 'tabular-nums' }}>
                        {fmtKg(resumen.kilosRemitoVigentes)}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted, #9ca3af)', marginTop: '4px' }}>
                        Ingresado original
                    </div>
                </Card>

                <Card style={{ padding: '16px', borderTop: '3px solid #38bdf8' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', color: 'var(--text-subtle, #6b7280)' }}>
                        Kg Tenemos (Stock)
                    </div>
                    <div style={{ fontSize: '22px', fontWeight: 800, color: '#38bdf8', marginTop: '6px', fontVariantNumeric: 'tabular-nums' }}>
                        {fmtKg(resumen.kilosActualesVigentes)}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted, #9ca3af)', marginTop: '4px' }}>
                        Stock físico total en sistema
                    </div>
                </Card>

                <Card style={{ padding: '16px', borderTop: '3px solid #8b5cf6', gridColumn: isMobile ? 'span 2' : 'auto' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', color: 'var(--text-subtle, #6b7280)' }}>
                        Kg Visibles
                    </div>
                    <div style={{ fontSize: '22px', fontWeight: 800, color: '#a5b4fc', marginTop: '6px', fontVariantNumeric: 'tabular-nums' }}>
                        {fmtKg(resumen.kilosVisiblesVigentes)}
                    </div>
                    <div style={{ fontSize: '11px', color: resumen.kilosExcluidosVigentes > 0 ? '#f59e0b' : 'var(--text-muted, #9ca3af)', marginTop: '4px', fontWeight: resumen.kilosExcluidosVigentes > 0 ? 600 : 400 }}>
                        {resumen.kilosExcluidosVigentes > 0
                            ? `${fmtKg(resumen.kilosExcluidosVigentes)} en posiciones excluidas`
                            : 'Sin posiciones excluidas'}
                    </div>
                </Card>
            </div>

            {/* Aviso si aún no hay proveedores marcados como Temporal */}
            {!isLoading && temporalProviders.length === 0 && (
                <Card
                    style={{
                        padding: '20px 24px',
                        marginBottom: '18px',
                        border: '1px solid rgba(56, 189, 248, 0.35)',
                        background: 'rgba(56, 189, 248, 0.06)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '12px',
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <PublicOutlined sx={{ fontSize: 28, color: '#38bdf8' }} />
                        <div>
                            <div style={{ fontWeight: 700, fontSize: '14px', color: 'var(--text-primary, #f3f4f6)' }}>
                                Todavía no hay proveedores configurados como Importación Temporal
                            </div>
                            <div style={{ fontSize: '12px', color: 'var(--text-muted, #9ca3af)', marginTop: '2px' }}>
                                Todos los proveedores inician como Nacionales por defecto. Marcá los proveedores temporales para visualizar sus remitos aquí.
                            </div>
                        </div>
                    </div>
                    <Btn small onClick={() => navigate('/importaciones/proveedores')}>
                        Configurar Proveedores Temporales
                    </Btn>
                </Card>
            )}

            {/* Barra de Tabs de Estado + Filtros */}
            <Card style={{ padding: '14px 16px', marginBottom: '16px' }}>
                <div
                    style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '8px',
                        alignItems: 'center',
                        marginBottom: '12px',
                        paddingBottom: '12px',
                        borderBottom: '1px solid var(--border-color, #2a2d3e)',
                    }}
                >
                    {statusTabs.map((tab) => {
                        const active = estadoFilter === tab.key;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => setEstadoFilter(tab.key)}
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '7px',
                                    padding: '7px 13px',
                                    borderRadius: '8px',
                                    border: active
                                        ? `1px solid ${tab.accent}`
                                        : '1px solid var(--border-color, #2a2d3e)',
                                    background: active ? `${tab.accent}20` : 'transparent',
                                    color: active ? tab.accent : 'var(--text-muted, #9ca3af)',
                                    fontSize: '12px',
                                    fontWeight: active ? 700 : 500,
                                    cursor: 'pointer',
                                    transition: 'all 0.15s',
                                }}
                            >
                                <span>{tab.label}</span>
                                <span
                                    style={{
                                        padding: '1px 7px',
                                        borderRadius: '999px',
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        background: active ? tab.accent : 'var(--bg-hover-dynamic, rgba(148,163,184,0.14))',
                                        color: active ? '#fff' : 'var(--text-secondary, #d1d5db)',
                                    }}
                                >
                                    {tab.count}
                                </span>
                            </button>
                        );
                    })}
                </div>

                <div
                    style={{
                        display: 'grid',
                        gridTemplateColumns: isMobile ? '1fr' : '2fr 1.4fr 1fr 1fr auto',
                        gap: '10px',
                        alignItems: 'end',
                    }}
                >
                    <div style={{ position: 'relative' }}>
                        <label style={{ display: 'block', color: 'var(--text-muted, #9ca3af)', fontSize: '11px', marginBottom: '4px' }}>
                            Buscar
                        </label>
                        <div style={{ position: 'relative' }}>
                            <SearchOutlined
                                sx={{
                                    fontSize: 16,
                                    color: 'var(--text-subtle, #6b7280)',
                                    position: 'absolute',
                                    left: '10px',
                                    top: '50%',
                                    transform: 'translateY(-50%)',
                                    pointerEvents: 'none',
                                }}
                            />
                            <input
                                value={q}
                                onChange={(e) => setQ(e.target.value)}
                                placeholder="N° remito, proveedor, lote o material..."
                                style={{
                                    width: '100%',
                                    background: 'var(--bg-primary, #0f1117)',
                                    border: '1px solid var(--border-strong, #374151)',
                                    borderRadius: '8px',
                                    padding: '8px 10px 8px 32px',
                                    color: 'var(--text-primary, #f3f4f6)',
                                    fontSize: '13px',
                                    outline: 'none',
                                    boxSizing: 'border-box',
                                }}
                            />
                        </div>
                    </div>

                    <Select
                        label="Proveedor Temporal"
                        value={partnerId}
                        onChange={setPartnerId}
                        options={[
                            { value: '', label: 'Todos los proveedores temporales' },
                            ...temporalProviders.map((p) => ({ value: p.id, label: p.name })),
                        ]}
                    />

                    <Input label="Desde" type="date" value={fechaDesde} onChange={setFechaDesde} />
                    <Input label="Hasta" type="date" value={fechaHasta} onChange={setFechaHasta} />

                    {hasActiveFilters && (
                        <Btn variant="secondary" small onClick={clearFilters} style={{ height: '35px' }}>
                            <FilterAltOffOutlined sx={{ fontSize: 16 }} />
                            Limpiar
                        </Btn>
                    )}
                </div>
            </Card>

            {/* Tabla Principal de Remitos */}
            <Card>
                <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                        <thead>
                            <tr
                                style={{
                                    borderBottom: '1px solid var(--border-color, #2a2d3e)',
                                    background: 'var(--bg-hover-row, rgba(255,255,255,0.02))',
                                    textAlign: 'left',
                                }}
                            >
                                {[
                                    'Remito',
                                    'Proveedor',
                                    'Estado',
                                    'Partidas',
                                    'Kg Remito',
                                    'Kg Tenemos',
                                    'Kg Visibles',
                                    'Consumo',
                                    '',
                                ].map((h, i) => (
                                    <th
                                        key={i}
                                        style={{
                                            padding: '12px 14px',
                                            fontSize: '11px',
                                            fontWeight: 700,
                                            textTransform: 'uppercase',
                                            letterSpacing: '0.5px',
                                            color: 'var(--text-subtle, #6b7280)',
                                            textAlign: i >= 4 && i <= 6 ? 'right' : 'left',
                                            whiteSpace: 'nowrap',
                                        }}
                                    >
                                        {h}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {isLoading ? (
                                <tr>
                                    <td colSpan={9} style={{ padding: '42px', textAlign: 'center', color: 'var(--text-muted, #9ca3af)' }}>
                                        Cargando remitos de importación...
                                    </td>
                                </tr>
                            ) : pagination.pageItems.length === 0 ? (
                                <tr>
                                    <td colSpan={9} style={{ padding: '42px', textAlign: 'center', color: 'var(--text-muted, #9ca3af)' }}>
                                        No se encontraron remitos para los filtros seleccionados.
                                    </td>
                                </tr>
                            ) : (
                                pagination.pageItems.map((r) => {
                                    const meta = REMITO_STATUS_META[r.estado];
                                    return (
                                        <tr
                                            key={r.id}
                                            onClick={() => handleOpenDetail(r.id)}
                                            style={{
                                                borderBottom: '1px solid var(--border-color, #2a2d3e)',
                                                cursor: 'pointer',
                                                transition: 'background 0.12s',
                                            }}
                                            onMouseEnter={(e) => {
                                                e.currentTarget.style.background =
                                                    'var(--bg-hover-row, rgba(99, 102, 241, 0.06))';
                                            }}
                                            onMouseLeave={(e) => {
                                                e.currentTarget.style.background = 'transparent';
                                            }}
                                        >
                                            <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                                                <div style={{ fontWeight: 700, color: 'var(--text-primary, #f3f4f6)' }}>
                                                    {r.numero}
                                                </div>
                                                <div style={{ fontSize: '11px', color: 'var(--text-subtle, #6b7280)', marginTop: '2px' }}>
                                                    {fmtDate(r.fecha)}
                                                    {r.deposito?.nombre ? ` · ${r.deposito.nombre}` : ''}
                                                </div>
                                            </td>

                                            <td style={{ padding: '12px 14px' }}>
                                                <div style={{ fontWeight: 600, color: 'var(--text-secondary, #d1d5db)' }}>
                                                    {r.partner?.name || '—'}
                                                </div>
                                                {r.materialesResumen.length > 0 && (
                                                    <div
                                                        style={{
                                                            fontSize: '11px',
                                                            color: 'var(--text-subtle, #6b7280)',
                                                            marginTop: '2px',
                                                            maxWidth: '250px',
                                                            whiteSpace: 'nowrap',
                                                            overflow: 'hidden',
                                                            textOverflow: 'ellipsis',
                                                        }}
                                                        title={r.materialesResumen.join(', ')}
                                                    >
                                                        {r.materialesResumen.join(', ')}
                                                    </div>
                                                )}
                                            </td>

                                            <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                                                <StatusPill {...meta} />
                                            </td>

                                            <td style={{ padding: '12px 14px' }}>
                                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', alignItems: 'center' }}>
                                                    {r.partidasEnConsumo > 0 && (
                                                        <span
                                                            style={{
                                                                fontSize: '11px',
                                                                fontWeight: 600,
                                                                padding: '2px 7px',
                                                                borderRadius: '6px',
                                                                background: 'rgba(245, 158, 11, 0.14)',
                                                                color: '#f59e0b',
                                                            }}
                                                        >
                                                            {r.partidasEnConsumo} en consumo
                                                        </span>
                                                    )}
                                                    {r.partidasEnStock > 0 && (
                                                        <span
                                                            style={{
                                                                fontSize: '11px',
                                                                fontWeight: 600,
                                                                padding: '2px 7px',
                                                                borderRadius: '6px',
                                                                background: 'rgba(56, 189, 248, 0.14)',
                                                                color: '#38bdf8',
                                                            }}
                                                        >
                                                            {r.partidasEnStock} en stock
                                                        </span>
                                                    )}
                                                    {r.partidasConsumidas > 0 && (
                                                        <span
                                                            style={{
                                                                fontSize: '11px',
                                                                fontWeight: 600,
                                                                padding: '2px 7px',
                                                                borderRadius: '6px',
                                                                background: 'rgba(16, 185, 129, 0.14)',
                                                                color: '#10b981',
                                                            }}
                                                        >
                                                            {r.partidasConsumidas} consum.
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            <td
                                                style={{
                                                    padding: '12px 14px',
                                                    textAlign: 'right',
                                                    fontWeight: 600,
                                                    color: 'var(--text-secondary, #d1d5db)',
                                                    fontVariantNumeric: 'tabular-nums',
                                                    whiteSpace: 'nowrap',
                                                }}
                                            >
                                                {fmtKg(r.kilosRemito)}
                                            </td>

                                            <td
                                                style={{
                                                    padding: '12px 14px',
                                                    textAlign: 'right',
                                                    fontWeight: 700,
                                                    color: '#38bdf8',
                                                    fontVariantNumeric: 'tabular-nums',
                                                    whiteSpace: 'nowrap',
                                                }}
                                            >
                                                {fmtKg(r.kilosActuales)}
                                            </td>

                                            <td
                                                style={{
                                                    padding: '12px 14px',
                                                    textAlign: 'right',
                                                    fontVariantNumeric: 'tabular-nums',
                                                    whiteSpace: 'nowrap',
                                                }}
                                            >
                                                <div style={{ fontWeight: 800, color: '#a5b4fc' }}>
                                                    {fmtKg(r.kilosVisibles)}
                                                </div>
                                                {r.posicionesExcluidas > 0 && (
                                                    <div style={{ fontSize: '10px', color: '#f59e0b', marginTop: '2px' }}>
                                                        {r.posicionesExcluidas} pos. excl. (-{fmtKg(r.kilosExcluidos)})
                                                    </div>
                                                )}
                                            </td>

                                            <td style={{ padding: '12px 14px' }}>
                                                <ProgressBar pct={r.porcentajeConsumido} color={meta.color} />
                                            </td>

                                            <td style={{ padding: '12px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                <Btn
                                                    small
                                                    variant="secondary"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        handleOpenDetail(r.id);
                                                    }}
                                                >
                                                    <VisibilityOutlined sx={{ fontSize: 15 }} />
                                                    Ver detalle
                                                </Btn>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                {remitos.length > 0 && (
                    <div style={{ padding: '4px 12px', borderTop: '1px solid var(--border-color, #2a2d3e)' }}>
                        <PaginationControls
                            count={remitos.length}
                            page={pagination.page}
                            pageSize={pagination.pageSize}
                            onPageChange={pagination.setPage}
                            onPageSizeChange={pagination.setPageSize}
                        />
                    </div>
                )}
            </Card>

            {/* Modal Amplio de Detalle de Remito */}
            {selectedRemitoId && (
                <div
                    onClick={() => setSelectedRemitoId(null)}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(0, 0, 0, 0.72)',
                        backdropFilter: 'blur(4px)',
                        zIndex: 1200,
                        display: 'flex',
                        justifyContent: 'center',
                        alignItems: 'center',
                        padding: isMobile ? '8px' : '24px',
                    }}
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        style={{
                            width: '100%',
                            maxWidth: '1120px',
                            maxHeight: '90vh',
                            background: 'var(--bg-secondary, #1a1d2e)',
                            border: '1px solid var(--border-color, #2a2d3e)',
                            borderRadius: '14px',
                            display: 'flex',
                            flexDirection: 'column',
                            overflow: 'hidden',
                            boxShadow: '0 24px 60px rgba(0, 0, 0, 0.45)',
                        }}
                    >
                        {/* Header Modal */}
                        <div
                            style={{
                                padding: '18px 22px',
                                borderBottom: '1px solid var(--border-color, #2a2d3e)',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'flex-start',
                                gap: '12px',
                            }}
                        >
                            <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                                    <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: 'var(--text-primary, #f3f4f6)' }}>
                                        Remito {detalle?.numero || '...'}
                                    </h2>
                                    {detalle && <StatusPill {...REMITO_STATUS_META[detalle.estado]} />}
                                </div>
                                {detalle && (
                                    <div style={{ fontSize: '12px', color: 'var(--text-muted, #9ca3af)', marginTop: '4px', display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                                        <span><strong>Proveedor:</strong> {detalle.partner?.name || '—'}</span>
                                        <span><strong>Fecha:</strong> {fmtDate(detalle.fecha)}</span>
                                        {detalle.deposito?.nombre && (
                                            <span><strong>Depósito:</strong> {detalle.deposito.nombre}</span>
                                        )}
                                    </div>
                                )}
                                {detalle?.observaciones && (
                                    <div style={{ fontSize: '12px', color: 'var(--text-subtle, #6b7280)', marginTop: '4px', fontStyle: 'italic' }}>
                                        Obs: {detalle.observaciones}
                                    </div>
                                )}
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedRemitoId(null)}
                                style={{
                                    background: 'transparent',
                                    border: '1px solid var(--border-color, #2a2d3e)',
                                    borderRadius: '8px',
                                    color: 'var(--text-muted, #9ca3af)',
                                    cursor: 'pointer',
                                    padding: '6px',
                                    display: 'flex',
                                    alignItems: 'center',
                                }}
                            >
                                <CloseOutlined sx={{ fontSize: 18 }} />
                            </button>
                        </div>

                        {/* Body scrollable */}
                        <div style={{ flex: 1, overflowY: 'auto', padding: '18px 22px' }}>
                            {!detalle && loadingDetalle ? (
                                <div style={{ padding: '48px', textAlign: 'center', color: 'var(--text-muted, #9ca3af)' }}>
                                    Cargando detalle del remito...
                                </div>
                            ) : detalle ? (
                                <>
                                    {/* KPIs del Remito */}
                                    <div
                                        style={{
                                            display: 'grid',
                                            gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(5, 1fr)',
                                            gap: '10px',
                                            marginBottom: '18px',
                                        }}
                                    >
                                        <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'var(--bg-primary, #0f1117)', border: '1px solid var(--border-color, #2a2d3e)' }}>
                                            <div style={{ fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-subtle, #6b7280)' }}>
                                                Kilos del Remito
                                            </div>
                                            <div style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary, #f3f4f6)', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
                                                {fmtKg(detalle.kilosRemito)}
                                            </div>
                                        </div>

                                        <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'var(--bg-primary, #0f1117)', border: '1px solid var(--border-color, #2a2d3e)' }}>
                                            <div style={{ fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-subtle, #6b7280)' }}>
                                                Tenemos (Stock Real)
                                            </div>
                                            <div style={{ fontSize: '18px', fontWeight: 800, color: '#38bdf8', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
                                                {fmtKg(detalle.kilosActuales)}
                                            </div>
                                        </div>

                                        <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'rgba(99, 102, 241, 0.08)', border: '1px solid rgba(99, 102, 241, 0.35)' }}>
                                            <div style={{ fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', color: '#a5b4fc' }}>
                                                Kilos Visibles
                                            </div>
                                            <div style={{ fontSize: '18px', fontWeight: 800, color: '#a5b4fc', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
                                                {fmtKg(detalle.kilosVisibles)}
                                            </div>
                                        </div>

                                        <div style={{ padding: '12px 14px', borderRadius: '10px', background: detalle.kilosExcluidos > 0 ? 'rgba(245, 158, 11, 0.08)' : 'var(--bg-primary, #0f1117)', border: `1px solid ${detalle.kilosExcluidos > 0 ? 'rgba(245, 158, 11, 0.35)' : 'var(--border-color, #2a2d3e)'}` }}>
                                            <div style={{ fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', color: detalle.kilosExcluidos > 0 ? '#f59e0b' : 'var(--text-subtle, #6b7280)' }}>
                                                Posiciones Excluidas
                                            </div>
                                            <div style={{ fontSize: '18px', fontWeight: 800, color: detalle.kilosExcluidos > 0 ? '#f59e0b' : 'var(--text-muted, #9ca3af)', marginTop: '4px', fontVariantNumeric: 'tabular-nums' }}>
                                                {fmtKg(detalle.kilosExcluidos)}
                                            </div>
                                        </div>

                                        <div style={{ padding: '12px 14px', borderRadius: '10px', background: 'var(--bg-primary, #0f1117)', border: '1px solid var(--border-color, #2a2d3e)', gridColumn: isMobile ? 'span 2' : 'auto' }}>
                                            <div style={{ fontSize: '10px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-subtle, #6b7280)', marginBottom: '8px' }}>
                                                Avance de Consumo
                                            </div>
                                            <ProgressBar
                                                pct={detalle.porcentajeConsumido}
                                                color={REMITO_STATUS_META[detalle.estado].color}
                                            />
                                        </div>
                                    </div>

                                    {/* Tabs internos: Partidas vs Distribución por Posiciones */}
                                    <div
                                        style={{
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'center',
                                            flexWrap: 'wrap',
                                            gap: '10px',
                                            marginBottom: '14px',
                                            borderBottom: '1px solid var(--border-color, #2a2d3e)',
                                            paddingBottom: '10px',
                                        }}
                                    >
                                        <div style={{ display: 'flex', gap: '8px' }}>
                                            <button
                                                type="button"
                                                onClick={() => setDetailTab('partidas')}
                                                style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '6px',
                                                    padding: '8px 14px',
                                                    borderRadius: '8px',
                                                    border: detailTab === 'partidas' ? '1px solid #6366f1' : '1px solid var(--border-color, #2a2d3e)',
                                                    background: detailTab === 'partidas' ? 'rgba(99, 102, 241, 0.16)' : 'transparent',
                                                    color: detailTab === 'partidas' ? '#a5b4fc' : 'var(--text-muted, #9ca3af)',
                                                    fontSize: '13px',
                                                    fontWeight: 700,
                                                    cursor: 'pointer',
                                                }}
                                            >
                                                <Inventory2Outlined sx={{ fontSize: 16 }} />
                                                Partidas ({detalle.partidas.length})
                                            </button>

                                            <button
                                                type="button"
                                                onClick={() => setDetailTab('posiciones')}
                                                style={{
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    gap: '6px',
                                                    padding: '8px 14px',
                                                    borderRadius: '8px',
                                                    border: detailTab === 'posiciones' ? '1px solid #6366f1' : '1px solid var(--border-color, #2a2d3e)',
                                                    background: detailTab === 'posiciones' ? 'rgba(99, 102, 241, 0.16)' : 'transparent',
                                                    color: detailTab === 'posiciones' ? '#a5b4fc' : 'var(--text-muted, #9ca3af)',
                                                    fontSize: '13px',
                                                    fontWeight: 700,
                                                    cursor: 'pointer',
                                                }}
                                            >
                                                <LocationOnOutlined sx={{ fontSize: 16 }} />
                                                Distribución por Posiciones ({detalle.posiciones.length})
                                                {detalle.posicionesExcluidas > 0 && (
                                                    <span
                                                        style={{
                                                            padding: '1px 6px',
                                                            borderRadius: '999px',
                                                            fontSize: '10px',
                                                            background: 'rgba(245, 158, 11, 0.2)',
                                                            color: '#f59e0b',
                                                        }}
                                                    >
                                                        {detalle.posicionesExcluidas} excl.
                                                    </span>
                                                )}
                                            </button>
                                        </div>

                                        {detailTab === 'partidas' && (
                                            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                                                {(
                                                    [
                                                        { key: 'TODAS', label: `Todas (${detalle.partidas.length})` },
                                                        { key: 'EN_CONSUMO', label: `En consumo (${detalle.partidasEnConsumo})` },
                                                        { key: 'EN_STOCK', label: `En stock (${detalle.partidasEnStock})` },
                                                        { key: 'CONSUMIDA', label: `Consumidas (${detalle.partidasConsumidas})` },
                                                    ] as { key: PartidaFilter; label: string }[]
                                                ).map((f) => {
                                                    const active = partidaFilter === f.key;
                                                    return (
                                                        <button
                                                            key={f.key}
                                                            type="button"
                                                            onClick={() => setPartidaFilter(f.key)}
                                                            style={{
                                                                padding: '5px 10px',
                                                                borderRadius: '6px',
                                                                border: active ? '1px solid #6366f1' : '1px solid var(--border-color, #2a2d3e)',
                                                                background: active ? 'rgba(99, 102, 241, 0.14)' : 'transparent',
                                                                color: active ? '#a5b4fc' : 'var(--text-muted, #9ca3af)',
                                                                fontSize: '11px',
                                                                fontWeight: 600,
                                                                cursor: 'pointer',
                                                            }}
                                                        >
                                                            {f.label}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>

                                    {/* TAB 1: PARTIDAS */}
                                    {detailTab === 'partidas' && (
                                        <div style={{ overflowX: 'auto', border: '1px solid var(--border-color, #2a2d3e)', borderRadius: '10px' }}>
                                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                                                <thead>
                                                    <tr style={{ background: 'var(--bg-primary, #0f1117)', borderBottom: '1px solid var(--border-color, #2a2d3e)', textAlign: 'left' }}>
                                                        {['Partida / Lote', 'Material', 'Estado', 'Kg Remito', 'Kg Tenemos', 'Kg Visibles', 'Consumo', 'Posiciones actuales'].map((h, idx) => (
                                                            <th
                                                                key={idx}
                                                                style={{
                                                                    padding: '10px 12px',
                                                                    fontSize: '10.5px',
                                                                    fontWeight: 700,
                                                                    textTransform: 'uppercase',
                                                                    color: 'var(--text-subtle, #6b7280)',
                                                                    textAlign: idx >= 3 && idx <= 5 ? 'right' : 'left',
                                                                    whiteSpace: 'nowrap',
                                                                }}
                                                            >
                                                                {h}
                                                            </th>
                                                        ))}
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {filteredPartidas.length === 0 ? (
                                                        <tr>
                                                            <td colSpan={8} style={{ padding: '28px', textAlign: 'center', color: 'var(--text-muted, #9ca3af)' }}>
                                                                No hay partidas en este estado.
                                                            </td>
                                                        </tr>
                                                    ) : (
                                                        filteredPartidas.map((p) => {
                                                            const pMeta = PARTIDA_STATUS_META[p.estado];
                                                            return (
                                                                <tr key={p.key} style={{ borderBottom: '1px solid var(--border-color, #2a2d3e)' }}>
                                                                    <td style={{ padding: '10px 12px', fontWeight: 700, color: 'var(--text-primary, #f3f4f6)', whiteSpace: 'nowrap' }}>
                                                                        {p.lotNumber}
                                                                    </td>
                                                                    <td style={{ padding: '10px 12px' }}>
                                                                        <div style={{ fontWeight: 600, color: 'var(--text-secondary, #d1d5db)' }}>
                                                                            {p.descripcion}
                                                                        </div>
                                                                        <div style={{ fontSize: '11px', color: 'var(--text-subtle, #6b7280)' }}>
                                                                            {p.codigoInterno}{p.categoria ? ` · ${p.categoria}` : ''}
                                                                        </div>
                                                                    </td>
                                                                    <td style={{ padding: '10px 12px', whiteSpace: 'nowrap' }}>
                                                                        <StatusPill {...pMeta} />
                                                                    </td>
                                                                    <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 600, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                                                                        {fmtKg(p.kilosRemito)}
                                                                    </td>
                                                                    <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#38bdf8', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                                                                        {fmtKg(p.kilosActuales)}
                                                                    </td>
                                                                    <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 800, color: '#a5b4fc', fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
                                                                        {fmtKg(p.kilosVisibles)}
                                                                    </td>
                                                                    <td style={{ padding: '10px 12px' }}>
                                                                        <ProgressBar pct={p.porcentajeConsumido} color={pMeta.color} />
                                                                    </td>
                                                                    <td style={{ padding: '10px 12px' }}>
                                                                        {p.posiciones.length === 0 ? (
                                                                            <span style={{ fontSize: '11px', color: 'var(--text-subtle, #6b7280)' }}>Sin stock</span>
                                                                        ) : (
                                                                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                                                                                {p.posiciones.map((pos) => (
                                                                                    <span
                                                                                        key={pos.posicionId}
                                                                                        title={pos.excluida ? 'Posición excluida (no tenida en cuenta)' : `${pos.depositoNombre} — ${pos.posicionCodigo}`}
                                                                                        style={{
                                                                                            display: 'inline-flex',
                                                                                            alignItems: 'center',
                                                                                            gap: '4px',
                                                                                            padding: '2px 7px',
                                                                                            borderRadius: '6px',
                                                                                            fontSize: '11px',
                                                                                            fontWeight: 600,
                                                                                            background: pos.excluida
                                                                                                ? 'rgba(245, 158, 11, 0.12)'
                                                                                                : 'var(--bg-primary, #0f1117)',
                                                                                            border: `1px solid ${pos.excluida ? 'rgba(245, 158, 11, 0.35)' : 'var(--border-color, #2a2d3e)'}`,
                                                                                            color: pos.excluida ? '#f59e0b' : 'var(--text-secondary, #d1d5db)',
                                                                                            textDecoration: pos.excluida ? 'line-through' : 'none',
                                                                                        }}
                                                                                    >
                                                                                        {pos.excluida && <VisibilityOffOutlined sx={{ fontSize: 12 }} />}
                                                                                        {pos.posicionCodigo}: {pos.kilos.toLocaleString('es-AR', { maximumFractionDigits: 2 })} kg
                                                                                    </span>
                                                                                ))}
                                                                            </div>
                                                                        )}
                                                                    </td>
                                                                </tr>
                                                            );
                                                        })
                                                    )}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}

                                    {/* TAB 2: DISTRIBUCIÓN POR POSICIONES */}
                                    {detailTab === 'posiciones' && (
                                        <div>
                                            <div
                                                style={{
                                                    padding: '10px 14px',
                                                    borderRadius: '8px',
                                                    background: 'rgba(99, 102, 241, 0.08)',
                                                    border: '1px solid rgba(99, 102, 241, 0.25)',
                                                    fontSize: '12px',
                                                    color: 'var(--text-secondary, #d1d5db)',
                                                    marginBottom: '12px',
                                                }}
                                            >
                                                Podés marcar posiciones como <strong>«No tener en cuenta»</strong> para descontarlas de los <strong>Kilos Visibles</strong> y del estado de vigencia de este remito, sin alterar el stock físico real (<strong>Tenemos</strong>).
                                            </div>

                                            {detalle.posiciones.length === 0 ? (
                                                <div
                                                    style={{
                                                        padding: '32px',
                                                        textAlign: 'center',
                                                        color: 'var(--text-muted, #9ca3af)',
                                                        border: '1px solid var(--border-color, #2a2d3e)',
                                                        borderRadius: '10px',
                                                    }}
                                                >
                                                    Este remito no tiene stock distribuido actualmente en ninguna posición.
                                                </div>
                                            ) : (
                                                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                                                    {detalle.posiciones.map((pos) => {
                                                        const isBusy = togglingPosId === pos.posicionId;
                                                        return (
                                                            <div
                                                                key={pos.posicionId}
                                                                style={{
                                                                    padding: '14px 16px',
                                                                    borderRadius: '10px',
                                                                    background: pos.excluida
                                                                        ? 'rgba(245, 158, 11, 0.06)'
                                                                        : 'var(--bg-primary, #0f1117)',
                                                                    border: `1px solid ${pos.excluida ? 'rgba(245, 158, 11, 0.35)' : 'var(--border-color, #2a2d3e)'}`,
                                                                    display: 'flex',
                                                                    flexDirection: 'column',
                                                                    gap: '10px',
                                                                    opacity: pos.excluida ? 0.88 : 1,
                                                                }}
                                                            >
                                                                <div
                                                                    style={{
                                                                        display: 'flex',
                                                                        justifyContent: 'space-between',
                                                                        alignItems: 'center',
                                                                        flexWrap: 'wrap',
                                                                        gap: '10px',
                                                                    }}
                                                                >
                                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                                                                        <span
                                                                            style={{
                                                                                padding: '4px 10px',
                                                                                borderRadius: '7px',
                                                                                background: pos.excluida
                                                                                    ? 'rgba(245, 158, 11, 0.16)'
                                                                                    : 'rgba(99, 102, 241, 0.16)',
                                                                                color: pos.excluida ? '#f59e0b' : '#a5b4fc',
                                                                                fontWeight: 800,
                                                                                fontSize: '13px',
                                                                            }}
                                                                        >
                                                                            {pos.posicionCodigo}
                                                                        </span>
                                                                        <div>
                                                                            <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary, #f3f4f6)' }}>
                                                                                {pos.depositoNombre}
                                                                                {pos.posicionCategoria ? (
                                                                                    <span style={{ fontSize: '11px', fontWeight: 500, color: 'var(--text-subtle, #6b7280)', marginLeft: '6px' }}>
                                                                                        ({pos.posicionCategoria})
                                                                                    </span>
                                                                                ) : null}
                                                                            </div>
                                                                            <div style={{ fontSize: '11px', color: pos.excluida ? '#f59e0b' : '#10b981', fontWeight: 600, marginTop: '2px' }}>
                                                                                {pos.excluida
                                                                                    ? 'No tenida en cuenta en Kilos Visibles'
                                                                                    : 'Visible — suma a Kilos Visibles'}
                                                                            </div>
                                                                        </div>
                                                                    </div>

                                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                                                                        <div style={{ textAlign: 'right' }}>
                                                                            <div
                                                                                style={{
                                                                                    fontSize: '16px',
                                                                                    fontWeight: 800,
                                                                                    color: pos.excluida ? '#f59e0b' : '#38bdf8',
                                                                                    fontVariantNumeric: 'tabular-nums',
                                                                                    textDecoration: pos.excluida ? 'line-through' : 'none',
                                                                                }}
                                                                            >
                                                                                {fmtKg(pos.kilos)}
                                                                            </div>
                                                                            <div style={{ fontSize: '11px', color: 'var(--text-subtle, #6b7280)' }}>
                                                                                {pos.partidasCount} {pos.partidasCount === 1 ? 'partida' : 'partidas'}
                                                                            </div>
                                                                        </div>

                                                                        <Btn
                                                                            small
                                                                            variant={pos.excluida ? 'primary' : 'danger'}
                                                                            disabled={isBusy}
                                                                            onClick={() => handleTogglePosicion(pos.posicionId, pos.excluida)}
                                                                        >
                                                                            {pos.excluida ? (
                                                                                <>
                                                                                    <VisibilityOutlined sx={{ fontSize: 15 }} />
                                                                                    {isBusy ? 'Guardando...' : 'Volver a incluir'}
                                                                                </>
                                                                            ) : (
                                                                                <>
                                                                                    <VisibilityOffOutlined sx={{ fontSize: 15 }} />
                                                                                    {isBusy ? 'Guardando...' : 'No tener en cuenta'}
                                                                                </>
                                                                            )}
                                                                        </Btn>
                                                                    </div>
                                                                </div>

                                                                {pos.partidas.length > 0 && (
                                                                    <div
                                                                        style={{
                                                                            display: 'flex',
                                                                            flexWrap: 'wrap',
                                                                            gap: '6px',
                                                                            paddingTop: '8px',
                                                                            borderTop: '1px dashed var(--border-color, #2a2d3e)',
                                                                        }}
                                                                    >
                                                                        {pos.partidas.map((pt, idx) => (
                                                                            <span
                                                                                key={`${pt.itemId}-${pt.lotId}-${idx}`}
                                                                                style={{
                                                                                    fontSize: '11.5px',
                                                                                    padding: '4px 9px',
                                                                                    borderRadius: '6px',
                                                                                    background: 'var(--bg-secondary, #1a1d2e)',
                                                                                    border: '1px solid var(--border-color, #2a2d3e)',
                                                                                    color: 'var(--text-secondary, #d1d5db)',
                                                                                }}
                                                                            >
                                                                                <strong>{pt.lotNumber}</strong> · {pt.descripcion} — <strong>{fmtKg(pt.kilos)}</strong>
                                                                            </span>
                                                                        ))}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </>
                            ) : null}
                        </div>

                        {/* Footer Modal */}
                        <div
                            style={{
                                padding: '12px 22px',
                                borderTop: '1px solid var(--border-color, #2a2d3e)',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                background: 'var(--bg-primary, #0f1117)',
                            }}
                        >
                            <div style={{ fontSize: '11px', color: 'var(--text-subtle, #6b7280)', display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    <PlayCircleOutline sx={{ fontSize: 14, color: '#f59e0b' }} /> En consumo
                                </span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    <PauseCircleOutline sx={{ fontSize: 14, color: '#38bdf8' }} /> En stock
                                </span>
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                                    <CheckCircleOutline sx={{ fontSize: 14, color: '#10b981' }} /> Consumida
                                </span>
                            </div>
                            <Btn small variant="secondary" onClick={() => setSelectedRemitoId(null)}>
                                Cerrar
                            </Btn>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
