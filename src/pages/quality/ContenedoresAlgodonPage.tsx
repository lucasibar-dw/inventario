import { useMemo, useState, useEffect } from 'react';
import {
    type CottonContainer,
    type CottonContainerBatch,
    useGetCottonContainersQuery,
    useUpdateBatchConsumptionOrderMutation,
} from '../../features/quality/lots/quality-lots.api';
import { PageHeader, Card, Btn, Badge, SearchBar, Spinner, useIsMobile } from '../../shared/ui';
import {
    ArrowUpwardOutlined,
    ArrowDownwardOutlined,
    SaveOutlined,
    RestartAltOutlined,
    ExpandMoreOutlined,
    ExpandLessOutlined,
    DragIndicatorOutlined,
} from '@mui/icons-material';

type ColorFilter = 'ALL' | 'BLANCO' | 'NEGRO';

const INSPECTION_LABELS: Record<string, { label: string; color: string }> = {
    SIN_TESTEAR: { label: 'Sin testear', color: '#94a3b8' },
    EN_PROCESO: { label: 'En proceso', color: '#38bdf8' },
    APROBADO: { label: 'Aprobado', color: '#10b981' },
    OBSERVADO: { label: 'Observado', color: '#f59e0b' },
    RECHAZADO: { label: 'Rechazado', color: '#ef4444' },
    IGNORADO: { label: 'Ignorado', color: '#6b7280' },
};

export default function ContenedoresAlgodonPage() {
    const isMobile = useIsMobile();
    const [colorFilter, setColorFilter] = useState<ColorFilter>('ALL');
    const [search, setSearch] = useState('');
    const [expandedKeys, setExpandedKeys] = useState<Record<string, boolean>>({});
    const [draftOrders, setDraftOrders] = useState<Record<string, CottonContainerBatch[]>>({});
    const [savingKey, setSavingKey] = useState<string | null>(null);
    const [dragState, setDragState] = useState<{ containerKey: string; index: number } | null>(null);

    const { data: containers = [], isLoading, isFetching } = useGetCottonContainersQuery({
        color: colorFilter,
        q: search.trim() || undefined,
    });

    const [updateOrder] = useUpdateBatchConsumptionOrderMutation();

    // Auto-expandir los primeros 2 contenedores si aún no hay ninguno abierto
    useEffect(() => {
        if (containers.length > 0 && Object.keys(expandedKeys).length === 0) {
            const initial: Record<string, boolean> = {};
            containers.slice(0, 2).forEach((c) => {
                initial[c.key] = true;
            });
            setExpandedKeys(initial);
        }
    }, [containers]);

    const metrics = useMemo(() => {
        let blancoCount = 0;
        let blancoKg = 0;
        let negroCount = 0;
        let negroKg = 0;
        for (const c of containers) {
            if (c.color === 'BLANCO') {
                blancoCount++;
                blancoKg += c.totalKilos;
            } else {
                negroCount++;
                negroKg += c.totalKilos;
            }
        }
        return {
            total: containers.length,
            blancoCount,
            blancoKg,
            negroCount,
            negroKg,
        };
    }, [containers]);

    const getBatchesForContainer = (container: CottonContainer): CottonContainerBatch[] => {
        return draftOrders[container.key] ?? container.batches;
    };

    const isDirty = (container: CottonContainer): boolean => {
        return Boolean(draftOrders[container.key]);
    };

    const moveBatch = (container: CottonContainer, fromIdx: number, toIdx: number) => {
        const list = [...getBatchesForContainer(container)];
        if (toIdx < 0 || toIdx >= list.length || fromIdx === toIdx) return;
        const [moved] = list.splice(fromIdx, 1);
        list.splice(toIdx, 0, moved);
        setDraftOrders((prev) => ({ ...prev, [container.key]: list }));
    };

    const handleSaveOrder = async (container: CottonContainer) => {
        const list = getBatchesForContainer(container);
        if (list.length === 0) return;
        setSavingKey(container.key);
        try {
            await updateOrder({
                items: list.map((b, idx) => ({
                    batchId: b.batchId,
                    consumptionOrder: idx + 1,
                })),
            }).unwrap();
            setDraftOrders((prev) => {
                const next = { ...prev };
                delete next[container.key];
                return next;
            });
        } catch (err: any) {
            alert(err?.data?.message || 'Error al guardar el orden de consumo.');
        } finally {
            setSavingKey(null);
        }
    };

    const handleClearOrder = async (container: CottonContainer) => {
        if (!window.confirm(`¿Limpiar el orden manual de las partidas del contenedor ${container.containerNumber}?`)) return;
        setSavingKey(container.key);
        try {
            await updateOrder({
                items: container.batches.map((b) => ({
                    batchId: b.batchId,
                    consumptionOrder: null,
                })),
            }).unwrap();
            setDraftOrders((prev) => {
                const next = { ...prev };
                delete next[container.key];
                return next;
            });
        } catch (err: any) {
            alert(err?.data?.message || 'Error al limpiar el orden.');
        } finally {
            setSavingKey(null);
        }
    };

    const toggleExpand = (key: string) => {
        setExpandedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
    };

    return (
        <div style={{ padding: isMobile ? '14px' : '24px', maxWidth: '1360px', margin: '0 auto' }}>
            <PageHeader
                title="Contenedores de Algodón (FIFO)"
                subtitle="Seguimiento FIFO de contenedores de algodón blanco y negro y orden de consumo de partidas definido por Calidad"
            />

            {/* KPIs */}
            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)',
                    gap: '12px',
                    marginBottom: '16px',
                }}
            >
                <Card style={{ padding: '16px', borderTop: '3px solid #38bdf8' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-subtle, #6b7280)' }}>
                        Contenedores Activos
                    </div>
                    <div style={{ fontSize: '26px', fontWeight: 800, color: '#38bdf8', marginTop: '4px' }}>
                        {metrics.total}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted, #9ca3af)', marginTop: '2px' }}>
                        Ordenados del más antiguo al más reciente (FIFO)
                    </div>
                </Card>

                <Card style={{ padding: '16px', borderTop: '3px solid #e2e8f0' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-subtle, #6b7280)' }}>
                        Algodón Blanco
                    </div>
                    <div style={{ fontSize: '26px', fontWeight: 800, color: 'var(--text-primary, #f3f4f6)', marginTop: '4px' }}>
                        {metrics.blancoCount}{' '}
                        <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-muted, #9ca3af)' }}>
                            ({metrics.blancoKg.toLocaleString('es-AR', { minimumFractionDigits: 1 })} kg)
                        </span>
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted, #9ca3af)', marginTop: '2px' }}>
                        Contenedores con stock disponible
                    </div>
                </Card>

                <Card style={{ padding: '16px', borderTop: '3px solid #6366f1' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-subtle, #6b7280)' }}>
                        Algodón Negro
                    </div>
                    <div style={{ fontSize: '26px', fontWeight: 800, color: '#a5b4fc', marginTop: '4px' }}>
                        {metrics.negroCount}{' '}
                        <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-muted, #9ca3af)' }}>
                            ({metrics.negroKg.toLocaleString('es-AR', { minimumFractionDigits: 1 })} kg)
                        </span>
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted, #9ca3af)', marginTop: '2px' }}>
                        Contenedores con stock disponible
                    </div>
                </Card>
            </div>

            {/* Filtros */}
            <Card style={{ padding: '14px 16px', marginBottom: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        {(
                            [
                                { key: 'ALL', label: 'Todos', accent: '#38bdf8' },
                                { key: 'BLANCO', label: 'Algodón Blanco', accent: '#e2e8f0' },
                                { key: 'NEGRO', label: 'Algodón Negro', accent: '#818cf8' },
                            ] as { key: ColorFilter; label: string; accent: string }[]
                        ).map((tab) => {
                            const active = colorFilter === tab.key;
                            return (
                                <button
                                    key={tab.key}
                                    type="button"
                                    onClick={() => setColorFilter(tab.key)}
                                    style={{
                                        padding: '7px 14px',
                                        borderRadius: '8px',
                                        border: active ? `1px solid ${tab.accent}` : '1px solid var(--border-color, #2a2d3e)',
                                        background: active ? `${tab.accent}22` : 'transparent',
                                        color: active ? tab.accent : 'var(--text-muted, #9ca3af)',
                                        fontSize: '12px',
                                        fontWeight: active ? 700 : 500,
                                        cursor: 'pointer',
                                    }}
                                >
                                    {tab.label}
                                </button>
                            );
                        })}
                    </div>

                    <SearchBar value={search} onChange={setSearch} />
                </div>
            </Card>

            {/* Lista de contenedores FIFO */}
            {isLoading ? (
                <div style={{ textAlign: 'center', padding: '80px' }}>
                    <Spinner />
                </div>
            ) : containers.length === 0 ? (
                <Card style={{ padding: '48px', textAlign: 'center', color: 'var(--text-muted, #9ca3af)' }}>
                    No se encontraron contenedores de algodón blanco o negro con stock activo.
                </Card>
            ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', opacity: isFetching ? 0.75 : 1 }}>
                    {containers.map((container) => {
                        const expanded = Boolean(expandedKeys[container.key]);
                        const batches = getBatchesForContainer(container);
                        const dirty = isDirty(container);
                        const saving = savingKey === container.key;
                        const hasManualOrder = container.batches.some((b) => b.consumptionOrder !== null);
                        const isBlanco = container.color === 'BLANCO';

                        return (
                            <Card
                                key={container.key}
                                style={{
                                    padding: 0,
                                    overflow: 'hidden',
                                    borderLeft: `4px solid ${container.fifoRank === 1 ? '#10b981' : isBlanco ? '#e2e8f0' : '#6366f1'}`,
                                }}
                            >
                                {/* Header Contenedor */}
                                <div
                                    onClick={() => toggleExpand(container.key)}
                                    style={{
                                        padding: '14px 18px',
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        flexWrap: 'wrap',
                                        gap: '12px',
                                        cursor: 'pointer',
                                        background: 'var(--bg-alt-row, rgba(255,255,255,0.02))',
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                                        <span style={{ color: 'var(--text-muted, #9ca3af)', display: 'flex', alignItems: 'center' }}>
                                            {expanded ? <ExpandLessOutlined /> : <ExpandMoreOutlined />}
                                        </span>

                                        <Badge color={container.fifoRank === 1 ? '#10b981' : '#f59e0b'}>
                                            {container.fifoRank}° FIFO {isBlanco ? 'Blanco' : 'Negro'}
                                        </Badge>

                                        <span
                                            style={{
                                                background: 'rgba(56, 189, 248, 0.16)',
                                                border: '1px solid rgba(56, 189, 248, 0.4)',
                                                color: '#38bdf8',
                                                borderRadius: '8px',
                                                padding: '3px 10px',
                                                fontSize: '14px',
                                                fontWeight: 800,
                                                letterSpacing: '0.03em',
                                            }}
                                        >
                                            Cont: {container.containerNumber}
                                        </span>

                                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                                            <span style={{ fontWeight: 700, fontSize: '14px', color: 'var(--text-primary, #f3f4f6)' }}>
                                                {container.supplierName} · Remito {container.remitoNumero}
                                            </span>
                                            <span style={{ fontSize: '12px', color: 'var(--text-muted, #9ca3af)' }}>
                                                Ingreso: <strong style={{ color: 'var(--text-secondary, #d1d5db)' }}>{container.remitoFecha}</strong> ·{' '}
                                                {container.batchesCount} {container.batchesCount === 1 ? 'partida' : 'partidas'} con stock
                                            </span>
                                        </div>
                                    </div>

                                    <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                                        {hasManualOrder && !dirty && (
                                            <Badge color="#10b981">Orden Calidad Activo</Badge>
                                        )}
                                        {dirty && <Badge color="#f59e0b">Cambios sin guardar</Badge>}
                                        <div style={{ textAlign: 'right' }}>
                                            <div style={{ fontWeight: 800, fontSize: '18px', color: '#6366f1' }}>
                                                {container.totalKilos.toLocaleString('es-AR', { minimumFractionDigits: 1 })}{' '}
                                                <small style={{ fontSize: '11px', fontWeight: 500 }}>kg</small>
                                            </div>
                                            {container.totalUnits > 0 && (
                                                <div style={{ fontSize: '11px', color: '#10b981', fontWeight: 700 }}>
                                                    {container.totalUnits.toLocaleString('es-AR')} un
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {/* Partidas dentro del contenedor */}
                                {expanded && (
                                    <div style={{ borderTop: '1px solid var(--border-color, #2a2d3e)' }}>
                                        <div
                                            style={{
                                                padding: '10px 18px',
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                alignItems: 'center',
                                                flexWrap: 'wrap',
                                                gap: '8px',
                                                background: 'rgba(99, 102, 241, 0.04)',
                                                borderBottom: '1px solid var(--border-color, #2a2d3e)',
                                            }}
                                        >
                                            <span style={{ fontSize: '12px', color: 'var(--text-muted, #9ca3af)' }}>
                                                Arrastrá las filas o usá las flechas para definir qué partida se consume <strong>1°, 2°, 3°...</strong>
                                            </span>
                                            <div style={{ display: 'flex', gap: '8px' }}>
                                                {hasManualOrder && (
                                                    <Btn
                                                        small
                                                        variant="secondary"
                                                        disabled={saving}
                                                        onClick={() => handleClearOrder(container)}
                                                    >
                                                        <RestartAltOutlined sx={{ fontSize: 15 }} />
                                                        Limpiar orden
                                                    </Btn>
                                                )}
                                                <Btn
                                                    small
                                                    disabled={saving || (!dirty && hasManualOrder)}
                                                    onClick={() => handleSaveOrder(container)}
                                                >
                                                    <SaveOutlined sx={{ fontSize: 15 }} />
                                                    {saving ? 'Guardando...' : dirty ? 'Guardar orden' : 'Fijar orden actual'}
                                                </Btn>
                                            </div>
                                        </div>

                                        <div style={{ overflowX: 'auto' }}>
                                            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                                                <thead>
                                                    <tr
                                                        style={{
                                                            borderBottom: '1px solid var(--border-color, #2a2d3e)',
                                                            textAlign: 'left',
                                                            color: 'var(--text-subtle, #6b7280)',
                                                            fontSize: '11px',
                                                            textTransform: 'uppercase',
                                                        }}
                                                    >
                                                        <th style={{ padding: '10px 14px', width: '90px' }}>Orden</th>
                                                        <th style={{ padding: '10px 12px' }}>Partida / Lote</th>
                                                        <th style={{ padding: '10px 12px' }}>Material</th>
                                                        <th style={{ padding: '10px 12px' }}>Ubicaciones</th>
                                                        <th style={{ padding: '10px 12px' }}>Inspección</th>
                                                        <th style={{ padding: '10px 12px', textAlign: 'right' }}>Stock</th>
                                                        <th style={{ padding: '10px 14px', textAlign: 'right', width: '110px' }}>Mover</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {batches.map((b, idx) => {
                                                        const insp = INSPECTION_LABELS[b.inspectionStatus] || {
                                                            label: b.inspectionStatus,
                                                            color: '#94a3b8',
                                                        };
                                                        const isFirst = idx === 0;
                                                        return (
                                                            <tr
                                                                key={b.batchId}
                                                                draggable
                                                                onDragStart={() => setDragState({ containerKey: container.key, index: idx })}
                                                                onDragOver={(e) => e.preventDefault()}
                                                                onDrop={() => {
                                                                    if (dragState && dragState.containerKey === container.key) {
                                                                        moveBatch(container, dragState.index, idx);
                                                                    }
                                                                    setDragState(null);
                                                                }}
                                                                style={{
                                                                    borderBottom: '1px solid var(--border-color, #23263a)',
                                                                    background: isFirst
                                                                        ? 'rgba(16, 185, 129, 0.06)'
                                                                        : 'transparent',
                                                                    cursor: 'grab',
                                                                }}
                                                            >
                                                                <td style={{ padding: '10px 14px' }}>
                                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                                        <DragIndicatorOutlined
                                                                            sx={{ fontSize: 16, color: 'var(--text-subtle, #6b7280)' }}
                                                                        />
                                                                        <span
                                                                            style={{
                                                                                display: 'inline-flex',
                                                                                alignItems: 'center',
                                                                                justifyContent: 'center',
                                                                                minWidth: '28px',
                                                                                height: '22px',
                                                                                borderRadius: '6px',
                                                                                fontSize: '12px',
                                                                                fontWeight: 800,
                                                                                background: isFirst
                                                                                    ? 'rgba(16, 185, 129, 0.2)'
                                                                                    : 'rgba(99, 102, 241, 0.14)',
                                                                                color: isFirst ? '#34d399' : '#a5b4fc',
                                                                                border: `1px solid ${isFirst ? 'rgba(16, 185, 129, 0.45)' : 'rgba(99, 102, 241, 0.3)'}`,
                                                                            }}
                                                                        >
                                                                            {idx + 1}°
                                                                        </span>
                                                                    </div>
                                                                </td>

                                                                <td style={{ padding: '10px 12px', fontWeight: 800, color: isFirst ? '#fbbf24' : 'var(--text-primary, #f3f4f6)' }}>
                                                                    {b.lotNumber}
                                                                    {b.observaciones && (
                                                                        <div style={{ fontSize: '11px', fontWeight: 400, color: 'var(--text-muted, #9ca3af)', marginTop: '2px' }}>
                                                                            {b.observaciones}
                                                                        </div>
                                                                    )}
                                                                </td>

                                                                <td style={{ padding: '10px 12px', color: 'var(--text-secondary, #d1d5db)' }}>
                                                                    <div style={{ fontWeight: 600 }}>{b.itemDescription}</div>
                                                                    <div style={{ fontSize: '11px', color: 'var(--text-subtle, #6b7280)' }}>{b.itemCode}</div>
                                                                </td>

                                                                <td style={{ padding: '10px 12px' }}>
                                                                    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                                                                        {b.positions.map((pos) => (
                                                                            <span
                                                                                key={`${pos.positionId}-${pos.depotId}`}
                                                                                style={{
                                                                                    fontSize: '11px',
                                                                                    fontWeight: 700,
                                                                                    padding: '2px 6px',
                                                                                    borderRadius: '5px',
                                                                                    background: 'rgba(99, 102, 241, 0.12)',
                                                                                    color: '#a5b4fc',
                                                                                    border: '1px solid rgba(99, 102, 241, 0.25)',
                                                                                }}
                                                                                title={`${pos.depotName} · ${pos.kilos.toFixed(1)} ${b.unidadPrincipal}`}
                                                                            >
                                                                                {pos.positionCode} ({pos.kilos.toFixed(0)} kg)
                                                                            </span>
                                                                        ))}
                                                                    </div>
                                                                </td>

                                                                <td style={{ padding: '10px 12px' }}>
                                                                    <Badge color={insp.color}>{insp.label}</Badge>
                                                                </td>

                                                                <td style={{ padding: '10px 12px', textAlign: 'right' }}>
                                                                    <div style={{ fontWeight: 800, color: 'var(--text-primary, #f3f4f6)' }}>
                                                                        {b.totalKilos.toLocaleString('es-AR', { minimumFractionDigits: 1 })}{' '}
                                                                        <small style={{ opacity: 0.7 }}>{b.unidadPrincipal}</small>
                                                                    </div>
                                                                    {b.totalUnits > 0 && (
                                                                        <div style={{ fontSize: '11px', color: '#10b981', fontWeight: 700 }}>
                                                                            {b.totalUnits.toLocaleString('es-AR')} {b.unidadSecundaria}
                                                                        </div>
                                                                    )}
                                                                </td>

                                                                <td style={{ padding: '10px 14px', textAlign: 'right' }}>
                                                                    <div style={{ display: 'inline-flex', gap: '4px' }}>
                                                                        <button
                                                                            type="button"
                                                                            disabled={idx === 0 || saving}
                                                                            onClick={() => moveBatch(container, idx, idx - 1)}
                                                                            title="Subir prioridad"
                                                                            style={{
                                                                                background: 'var(--bg-primary, #0f1117)',
                                                                                border: '1px solid var(--border-color, #2a2d3e)',
                                                                                color: idx === 0 ? 'var(--text-subtle, #4b5563)' : 'var(--text-primary, #f3f4f6)',
                                                                                borderRadius: '6px',
                                                                                padding: '4px 6px',
                                                                                cursor: idx === 0 ? 'not-allowed' : 'pointer',
                                                                                display: 'inline-flex',
                                                                                alignItems: 'center',
                                                                            }}
                                                                        >
                                                                            <ArrowUpwardOutlined sx={{ fontSize: 15 }} />
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            disabled={idx === batches.length - 1 || saving}
                                                                            onClick={() => moveBatch(container, idx, idx + 1)}
                                                                            title="Bajar prioridad"
                                                                            style={{
                                                                                background: 'var(--bg-primary, #0f1117)',
                                                                                border: '1px solid var(--border-color, #2a2d3e)',
                                                                                color: idx === batches.length - 1 ? 'var(--text-subtle, #4b5563)' : 'var(--text-primary, #f3f4f6)',
                                                                                borderRadius: '6px',
                                                                                padding: '4px 6px',
                                                                                cursor: idx === batches.length - 1 ? 'not-allowed' : 'pointer',
                                                                                display: 'inline-flex',
                                                                                alignItems: 'center',
                                                                            }}
                                                                        >
                                                                            <ArrowDownwardOutlined sx={{ fontSize: 15 }} />
                                                                        </button>
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        </div>
                                    </div>
                                )}
                            </Card>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
