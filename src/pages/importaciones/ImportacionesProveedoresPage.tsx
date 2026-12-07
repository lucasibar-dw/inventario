import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useGetImportacionesProveedoresQuery } from '../../features/importaciones/api/importaciones.api';
import { useUpdatePartnerMutation } from '../../features/config/partners/api/partners.api';
import { PageHeader, Card, Btn, Badge, SearchBar, useIsMobile } from '../../shared/ui';
import { matchesSearch } from '../../shared/utils/search';
import {
    PublicOutlined,
    DescriptionOutlined,
    SwapHorizOutlined,
} from '@mui/icons-material';

type OrigenFilter = 'TODOS' | 'TEMPORAL' | 'NACIONAL';

export default function ImportacionesProveedoresPage() {
    const isMobile = useIsMobile();
    const navigate = useNavigate();
    const { data: proveedores = [], isLoading } = useGetImportacionesProveedoresQuery();
    const [updatePartner] = useUpdatePartnerMutation();

    const [q, setQ] = useState('');
    const [origenFilter, setOrigenFilter] = useState<OrigenFilter>('TODOS');
    const [busyId, setBusyId] = useState<string | null>(null);

    const counts = useMemo(() => {
        let temporal = 0;
        let nacional = 0;
        for (const p of proveedores) {
            if (p.origen === 'TEMPORAL') temporal++;
            else nacional++;
        }
        return { total: proveedores.length, temporal, nacional };
    }, [proveedores]);

    const filtered = useMemo(() => {
        return proveedores.filter((p) => {
            if (origenFilter !== 'TODOS' && p.origen !== origenFilter) return false;
            if (!q.trim()) return true;
            return matchesSearch(q, p.name, p.taxId, p.email, p.phone, p.origen);
        });
    }, [proveedores, q, origenFilter]);

    const handleToggleOrigen = async (id: string, currentOrigen: 'NACIONAL' | 'TEMPORAL') => {
        const nextOrigen = currentOrigen === 'TEMPORAL' ? 'NACIONAL' : 'TEMPORAL';
        const prov = proveedores.find((p) => p.id === id);
        if (currentOrigen === 'TEMPORAL') {
            const remCount = prov?.remitosCount || 0;
            const msg = remCount > 0
                ? `⚠ "${prov?.name || 'Este proveedor'}" tiene ${remCount} remito(s) registrado(s). Al pasarlo a NACIONAL, todos sus remitos dejarán de mostrarse en el módulo de Importaciones. ¿Confirmás el cambio?`
                : `¿Pasar a "${prov?.name || 'este proveedor'}" de TEMPORAL a NACIONAL?`;
            if (!window.confirm(msg)) return;
        } else {
            if (!window.confirm(`¿Marcar a "${prov?.name || 'este proveedor'}" como proveedor de Importación TEMPORAL?`)) return;
        }
        setBusyId(id);
        try {
            await updatePartner({ id, data: { origen: nextOrigen } }).unwrap();
        } catch (err: any) {
            alert(err?.data?.message || 'Error al actualizar el origen del proveedor.');
        } finally {
            setBusyId(null);
        }
    };

    return (
        <div style={{ padding: isMobile ? '14px' : '24px', maxWidth: '1320px', margin: '0 auto' }}>
            <PageHeader
                title="Proveedores Temporales"
                subtitle="Definí qué proveedores operan bajo régimen de importación temporal para hacer seguimiento de sus remitos"
            >
                <Btn variant="secondary" small onClick={() => navigate('/importaciones/remitos')}>
                    <DescriptionOutlined sx={{ fontSize: 16 }} />
                    Ir a Seguimiento de Remitos
                </Btn>
            </PageHeader>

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
                        Proveedores Temporales
                    </div>
                    <div style={{ fontSize: '26px', fontWeight: 800, color: '#38bdf8', marginTop: '4px' }}>
                        {counts.temporal}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted, #9ca3af)', marginTop: '2px' }}>
                        Sus remitos aparecen en Importaciones
                    </div>
                </Card>

                <Card style={{ padding: '16px', borderTop: '3px solid #94a3b8' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-subtle, #6b7280)' }}>
                        Proveedores Nacionales
                    </div>
                    <div style={{ fontSize: '26px', fontWeight: 800, color: 'var(--text-primary, #f3f4f6)', marginTop: '4px' }}>
                        {counts.nacional}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted, #9ca3af)', marginTop: '2px' }}>
                        Valor por defecto del sistema
                    </div>
                </Card>

                <Card style={{ padding: '16px', borderTop: '3px solid #6366f1' }}>
                    <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-subtle, #6b7280)' }}>
                        Total Proveedores Activos
                    </div>
                    <div style={{ fontSize: '26px', fontWeight: 800, color: '#a5b4fc', marginTop: '4px' }}>
                        {counts.total}
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted, #9ca3af)', marginTop: '2px' }}>
                        Incluye proveedores y socios ambos
                    </div>
                </Card>
            </div>

            {/* Filtros */}
            <Card style={{ padding: '14px 16px', marginBottom: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        {(
                            [
                                { key: 'TODOS', label: `Todos (${counts.total})`, accent: '#6366f1' },
                                { key: 'TEMPORAL', label: `Temporales (${counts.temporal})`, accent: '#38bdf8' },
                                { key: 'NACIONAL', label: `Nacionales (${counts.nacional})`, accent: '#94a3b8' },
                            ] as { key: OrigenFilter; label: string; accent: string }[]
                        ).map((tab) => {
                            const active = origenFilter === tab.key;
                            return (
                                <button
                                    key={tab.key}
                                    type="button"
                                    onClick={() => setOrigenFilter(tab.key)}
                                    style={{
                                        padding: '7px 13px',
                                        borderRadius: '8px',
                                        border: active ? `1px solid ${tab.accent}` : '1px solid var(--border-color, #2a2d3e)',
                                        background: active ? `${tab.accent}20` : 'transparent',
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

                    <SearchBar value={q} onChange={setQ} />
                </div>
            </Card>

            {/* Tabla */}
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
                                {['Proveedor', 'CUIT / CUIL', 'Remitos Entrada', 'Origen / Régimen', 'Acción'].map((h, i) => (
                                    <th
                                        key={i}
                                        style={{
                                            padding: '12px 14px',
                                            fontSize: '11px',
                                            fontWeight: 700,
                                            textTransform: 'uppercase',
                                            letterSpacing: '0.5px',
                                            color: 'var(--text-subtle, #6b7280)',
                                            textAlign: i === 2 ? 'center' : i === 4 ? 'right' : 'left',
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
                                    <td colSpan={5} style={{ padding: '36px', textAlign: 'center', color: 'var(--text-muted, #9ca3af)' }}>
                                        Cargando proveedores...
                                    </td>
                                </tr>
                            ) : filtered.length === 0 ? (
                                <tr>
                                    <td colSpan={5} style={{ padding: '36px', textAlign: 'center', color: 'var(--text-muted, #9ca3af)' }}>
                                        No se encontraron proveedores.
                                    </td>
                                </tr>
                            ) : (
                                filtered.map((p) => {
                                    const isTemporal = p.origen === 'TEMPORAL';
                                    const isBusy = busyId === p.id;
                                    return (
                                        <tr key={p.id} style={{ borderBottom: '1px solid var(--border-color, #2a2d3e)' }}>
                                            <td style={{ padding: '12px 14px', fontWeight: 700, color: 'var(--text-primary, #f3f4f6)' }}>
                                                {p.name}
                                            </td>
                                            <td style={{ padding: '12px 14px', color: 'var(--text-muted, #9ca3af)' }}>
                                                {p.taxId || '—'}
                                            </td>
                                            <td style={{ padding: '12px 14px', textAlign: 'center', fontWeight: 700, color: 'var(--text-secondary, #d1d5db)' }}>
                                                {p.remitosCount}
                                            </td>
                                            <td style={{ padding: '12px 14px' }}>
                                                <Badge color={isTemporal ? '#38bdf8' : '#94a3b8'}>
                                                    {isTemporal ? '🌐 Importación Temporal' : '🇦🇷 Nacional'}
                                                </Badge>
                                            </td>
                                            <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                                                <Btn
                                                    small
                                                    variant={isTemporal ? 'secondary' : 'primary'}
                                                    disabled={isBusy}
                                                    onClick={() => handleToggleOrigen(p.id, p.origen)}
                                                >
                                                    {isTemporal ? (
                                                        <>
                                                            <SwapHorizOutlined sx={{ fontSize: 15 }} />
                                                            {isBusy ? 'Guardando...' : 'Pasar a Nacional'}
                                                        </>
                                                    ) : (
                                                        <>
                                                            <PublicOutlined sx={{ fontSize: 15 }} />
                                                            {isBusy ? 'Guardando...' : 'Marcar como Temporal'}
                                                        </>
                                                    )}
                                                </Btn>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </Card>
        </div>
    );
}
