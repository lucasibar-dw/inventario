import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import { useGetDepotsQuery } from '../../features/warehouse/deposito/api/deposito.api';
import { useGetItemCategoriesQuery } from '../../features/warehouse/materiales/api/items.api';
import { useGetStockQuery } from '../../features/warehouse/stock/api/stock.api';
import {
    useCreateInventoryCheckMutation,
    useGetInventoryCheckQuery,
    useUpdateCheckItemMutation,
    useCompleteCheckMutation,
    useApplyCheckChangesMutation,
    useGetCheckReportQuery,
    useGetInventoryChecksQuery,
    type InventoryCheckDiscrepancy,
    type ApplyCheckActionPayload,
} from '../../features/warehouse/inventoryCheck/api/inventory-check.api';
import { PageHeader, Card, Btn, Spinner, useIsMobile } from '../../shared/ui';
import { matchesSearch } from '../../shared/utils/search';

/* ────────────────── Types ────────────────── */
type Phase = 'select' | 'check' | 'report';
type Tag =
    | 'PENDIENTE'
    | 'CORRECTO'
    | 'SOBRA'
    | 'FALTA'
    | 'MOVIDO'
    | 'POSICION_INCORRECTA'
    | 'A_CHEQUEAR'
    | 'CANTIDAD_INCORRECTA';

const TAG_CONFIG: Record<Tag, { label: string; icon: string; color: string; bg: string; border: string }> = {
    PENDIENTE: { label: 'Pendiente', icon: '⏳', color: 'var(--text-muted, #9ca3af)', bg: 'rgba(156,163,175,0.1)', border: 'rgba(156,163,175,0.25)' },
    CORRECTO: { label: 'Correcto', icon: '✅', color: '#34d399', bg: 'rgba(52,211,153,0.12)', border: 'rgba(52,211,153,0.35)' },
    SOBRA: { label: 'Sobran cajas', icon: '📈', color: '#60a5fa', bg: 'rgba(96,165,250,0.12)', border: 'rgba(96,165,250,0.35)' },
    FALTA: { label: 'Faltan cajas', icon: '📉', color: '#f59e0b', bg: 'rgba(245,158,11,0.12)', border: 'rgba(245,158,11,0.35)' },
    MOVIDO: { label: 'Se movió', icon: '🔄', color: '#a78bfa', bg: 'rgba(167,139,250,0.12)', border: 'rgba(167,139,250,0.35)' },
    POSICION_INCORRECTA: { label: 'Vacía / No está', icon: '📭', color: '#f87171', bg: 'rgba(248,113,113,0.12)', border: 'rgba(248,113,113,0.35)' },
    A_CHEQUEAR: { label: 'A Chequear', icon: '⚠️', color: '#fbbf24', bg: 'rgba(251,191,36,0.12)', border: 'rgba(251,191,36,0.35)' },
    CANTIDAD_INCORRECTA: { label: 'Cant. Incorrecta', icon: '⚠️', color: '#f97316', bg: 'rgba(249,115,22,0.12)', border: 'rgba(249,115,22,0.35)' },
};

const OBSERVACIONES_VACIA = [
    'Posición físicamente vacía',
    'Posible consumo no registrado',
    'Posiblemente movido a otro sector sin registrar',
];

const OBSERVACIONES_CHEQUEAR = [
    'Lote físico no coincide con sistema',
    'Etiqueta ilegible / sin identificación',
    'Embalaje roto / material dañado',
    'Hay mercadería que no figura en sistema',
];

/* ────────── Natural sort for position codes ────────── */
function naturalSort(a: string, b: string): number {
    const pa = a.split('-');
    const pb = b.split('-');
    const len = Math.max(pa.length, pb.length);
    for (let i = 0; i < len; i++) {
        const sa = pa[i] || '';
        const sb = pb[i] || '';
        const na = Number(sa);
        const nb = Number(sb);
        if (!isNaN(na) && !isNaN(nb)) {
            if (na !== nb) return na - nb;
        } else {
            const cmp = sa.localeCompare(sb, undefined, { numeric: true, sensitivity: 'base' });
            if (cmp !== 0) return cmp;
        }
    }
    return 0;
}

function fmtNum(n: number | null | undefined): string {
    if (n == null || isNaN(Number(n))) return '0';
    return Number(n).toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

function round2(n: number): number {
    return Math.round(n * 100) / 100;
}

function getScopeBadges(check: any): string[] {
    const badges: string[] = [];
    if (check?.category?.nombre) badges.push(`Categoría: ${check.category.nombre}`);
    if (check?.supplier?.name) badges.push(`Proveedor: ${check.supplier.name}`);
    if (check?.item?.descripcion || check?.item?.codigoInterno) {
        badges.push(`Material: ${check.item.descripcion || check.item.codigoInterno}`);
    }
    return badges;
}

/* ────────────────── Main Component ────────────────── */
export default function ChequeoInventarioPage() {
    const isMobile = useIsMobile();
    const [phase, setPhase] = useState<Phase>('select');
    const [depotId, setDepotId] = useState('');
    const [categoryId, setCategoryId] = useState('');
    const [supplierId, setSupplierId] = useState('');
    const [itemId, setItemId] = useState('');
    const [activeCheckId, setActiveCheckId] = useState<string | null>(null);
    const [currentIdx, setCurrentIdx] = useState(0);
    const [confirmComplete, setConfirmComplete] = useState(false);
    const [completeError, setCompleteError] = useState<string | null>(null);

    // Queries
    const { data: depots = [] } = useGetDepotsQuery();
    const { data: categories = [] } = useGetItemCategoriesQuery(depotId || undefined, { skip: !depotId });
    const { data: stockItems = [], isFetching: loadingStock } = useGetStockQuery(
        { depotId: depotId || undefined },
        { skip: !depotId || phase !== 'select' }
    );
    const { data: existingChecks = [], refetch: refetchExistingChecks } = useGetInventoryChecksQuery(
        depotId ? { depositoId: depotId, status: 'EN_PROGRESO' } : { status: 'EN_PROGRESO' },
        { skip: phase !== 'select' }
    );
    const { data: checkData, refetch: refetchCheck } = useGetInventoryCheckQuery(activeCheckId!, { skip: !activeCheckId });
    const { data: reportData, refetch: refetchReport } = useGetCheckReportQuery(activeCheckId!, {
        skip: !activeCheckId || phase !== 'report',
    });

    // Mutations
    const [createCheck, { isLoading: creating }] = useCreateInventoryCheckMutation();
    const [updateItem] = useUpdateCheckItemMutation();
    const [completeCheck, { isLoading: completing }] = useCompleteCheckMutation();
    const [applyCheckChanges, { isLoading: applyingChanges }] = useApplyCheckChangesMutation();

    // Active depots & positions of selected/active depot
    const activeDepots = useMemo(
        () => depots.filter((d: any) => d.activo !== false).map((d: any) => ({ value: d.id, label: d.nombre })),
        [depots]
    );

    useEffect(() => {
        if (activeDepots.length === 1 && !depotId) {
            setDepotId(activeDepots[0].value);
        }
    }, [activeDepots, depotId]);

    const currentDepotObj = useMemo(() => {
        const targetId = checkData?.depositoId || depotId;
        return depots.find((d: any) => d.id === targetId);
    }, [depots, checkData?.depositoId, depotId]);

    const depotPositions = useMemo(() => {
        const list = (currentDepotObj?.positions || []).filter((p: any) => p.activo !== false);
        return [...list].sort((a: any, b: any) => naturalSort(a.codigo || '', b.codigo || ''));
    }, [currentDepotObj]);

    const handleDepotChange = useCallback((newDepotId: string) => {
        setDepotId(newDepotId);
        setCategoryId('');
        setSupplierId('');
        setItemId('');
    }, []);

    const handleCategoryChange = useCallback((newCatId: string) => {
        setCategoryId(newCatId);
        setSupplierId('');
        setItemId('');
    }, []);

    const handleSupplierChange = useCallback((newSupId: string) => {
        setSupplierId(newSupId);
        setItemId('');
    }, []);

    // Sorted items of active check
    const sortedItems = useMemo(() => {
        if (!checkData?.items) return [];
        return [...checkData.items].sort((a: any, b: any) => naturalSort(a.posicionCodigo, b.posicionCodigo));
    }, [checkData]);

    const currentItem = sortedItems[currentIdx];
    const progress = sortedItems.length > 0
        ? sortedItems.filter((i: any) => i.tag !== 'PENDIENTE').length
        : 0;

    // Matching existing check for exact selected scope
    const matchingExistingCheck = useMemo(() => {
        if (!depotId) return null;
        return existingChecks.find((c: any) =>
            c.depositoId === depotId &&
            (c.categoryId || '') === (categoryId || '') &&
            (c.supplierId || '') === (supplierId || '') &&
            (c.itemId || '') === (itemId || '')
        ) || null;
    }, [existingChecks, depotId, categoryId, supplierId, itemId]);

    /* ────────── Handlers ────────── */
    const handleStartCheck = useCallback(async () => {
        if (!depotId) return;
        let forceClosePrevious = false;
        if (matchingExistingCheck) {
            const ok = window.confirm(
                'Ya existe un chequeo en progreso con estos mismos filtros. ¿Querés cerrarlo e iniciar uno nuevo? (Si elegís Cancelar podés retomarlo abajo sin perder el avance)'
            );
            if (!ok) return;
            forceClosePrevious = true;
        }
        try {
            const result = await createCheck({
                depositoId: depotId,
                categoryId: categoryId || undefined,
                supplierId: supplierId || undefined,
                itemId: itemId || undefined,
                forceClosePrevious,
            }).unwrap();
            setActiveCheckId(result.id);
            setCurrentIdx(0);
            setPhase('check');
        } catch (e: any) {
            console.error('Error creating check:', e);
            alert(e?.data?.message || 'No se pudo iniciar el chequeo de inventario.');
        }
    }, [depotId, categoryId, supplierId, itemId, matchingExistingCheck, createCheck]);

    const handleResumeCheck = useCallback((checkId: string) => {
        setActiveCheckId(checkId);
        setCurrentIdx(0);
        setPhase('check');
    }, []);

    const handleTagItem = useCallback(async (payload: {
        tag: Tag;
        observacion?: string | null;
        notaLibre?: string | null;
        realQtyPrincipal?: number | null;
        realQtySecundaria?: number | null;
        discrepancyData?: InventoryCheckDiscrepancy | null;
    }) => {
        if (!activeCheckId || !currentItem) return;
        try {
            await updateItem({
                checkId: activeCheckId,
                itemId: currentItem.id,
                tag: payload.tag,
                observacion: payload.observacion ?? null,
                notaLibre: payload.notaLibre ?? null,
                realQtyPrincipal: payload.realQtyPrincipal ?? null,
                realQtySecundaria: payload.realQtySecundaria ?? null,
                discrepancyData: payload.discrepancyData ?? null,
            }).unwrap();
            refetchCheck();
        } catch (e: any) {
            console.error('Error updating item:', e);
            alert(e?.data?.message || 'No se pudo guardar el chequeo de esta posición.');
        }
    }, [activeCheckId, currentItem, updateItem, refetchCheck]);

    const handleComplete = useCallback(async () => {
        if (!activeCheckId) return;
        setCompleteError(null);
        try {
            await completeCheck(activeCheckId).unwrap();
            setPhase('report');
            setConfirmComplete(false);
        } catch (e: any) {
            console.error('Error completing check:', e);
            setCompleteError(e?.data?.message || 'Error al finalizar chequeo.');
            setTimeout(() => {
                setPhase('report');
                setConfirmComplete(false);
                setCompleteError(null);
            }, 900);
        }
    }, [activeCheckId, completeCheck]);

    const handleApplyChanges = useCallback(async (actions: ApplyCheckActionPayload[]) => {
        if (!activeCheckId || actions.length === 0) return null;
        const result = await applyCheckChanges({ checkId: activeCheckId, actions }).unwrap();
        refetchReport();
        refetchCheck();
        return result;
    }, [activeCheckId, applyCheckChanges, refetchReport, refetchCheck]);

    const handleBackToSelect = useCallback(() => {
        setPhase('select');
        setActiveCheckId(null);
        setCurrentIdx(0);
        setConfirmComplete(false);
        refetchExistingChecks();
    }, [refetchExistingChecks]);

    /* ────────── Render ────────── */
    return (
        <div style={{ padding: isMobile ? '12px' : '24px', maxWidth: '960px', margin: '0 auto' }}>
            {phase === 'select' && (
                <SelectPhase
                    isMobile={isMobile}
                    depots={activeDepots}
                    depotPositionsCount={depotPositions.length}
                    depotId={depotId}
                    categoryId={categoryId}
                    supplierId={supplierId}
                    itemId={itemId}
                    categories={categories}
                    stockItems={stockItems}
                    loadingStock={loadingStock}
                    onDepotChange={handleDepotChange}
                    onCategoryChange={handleCategoryChange}
                    onSupplierChange={handleSupplierChange}
                    onItemChange={setItemId}
                    onClearFilters={() => { setCategoryId(''); setSupplierId(''); setItemId(''); }}
                    onStart={handleStartCheck}
                    onResume={handleResumeCheck}
                    existingChecks={existingChecks.filter((c: any) => !depotId || c.depositoId === depotId)}
                    matchingExistingCheck={matchingExistingCheck}
                    creating={creating}
                />
            )}

            {phase === 'check' && checkData && (
                <CheckPhase
                    isMobile={isMobile}
                    items={sortedItems}
                    currentIdx={currentIdx}
                    onIdxChange={setCurrentIdx}
                    onTag={handleTagItem}
                    progress={progress}
                    total={sortedItems.length}
                    depotName={checkData.deposito?.nombre || ''}
                    scopeBadges={getScopeBadges(checkData)}
                    depotPositions={depotPositions}
                    onComplete={() => setConfirmComplete(true)}
                    onViewReport={() => setPhase('report')}
                    onBack={handleBackToSelect}
                />
            )}

            {phase === 'check' && !checkData && (
                <div style={{ display: 'flex', justifyContent: 'center', padding: '60px' }}>
                    <Spinner />
                </div>
            )}

            {phase === 'report' && (
                <ReportPhase
                    isMobile={isMobile}
                    report={reportData}
                    depotPositions={depotPositions}
                    applyingChanges={applyingChanges}
                    onApplyChanges={handleApplyChanges}
                    onReturnToCheck={() => setPhase('check')}
                    onNewCheck={handleBackToSelect}
                />
            )}

            {/* Confirm Complete Modal */}
            {confirmComplete && (
                <div style={{
                    position: 'fixed', inset: 0, background: 'var(--bg-overlay-heavy, rgba(0, 0, 0, 0.7))', zIndex: 1000,
                    display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px',
                }}>
                    <Card style={{ padding: '24px', maxWidth: '420px', width: '100%' }}>
                        <h3 style={{ color: 'var(--text-primary, #f3f4f6)', margin: '0 0 8px', fontSize: '18px' }}>
                            📋 Finalizar Chequeo y ver Reporte
                        </h3>
                        <p style={{ color: 'var(--text-muted, #9ca3af)', fontSize: '14px', margin: '0 0 8px' }}>
                            Se revisaron <strong style={{ color: 'var(--text-primary, #f3f4f6)' }}>{progress}</strong> de{' '}
                            <strong style={{ color: 'var(--text-primary, #f3f4f6)' }}>{sortedItems.length}</strong> posiciones.
                        </p>
                        {progress < sortedItems.length && (
                            <p style={{
                                color: '#fbbf24', fontSize: '13px', margin: '0 0 12px',
                                background: 'rgba(251,191,36,0.1)', padding: '8px 12px', borderRadius: '8px',
                                border: '1px solid rgba(251,191,36,0.2)',
                            }}>
                                ⚠️ Hay {sortedItems.length - progress} posiciones sin revisar. Quedarán como "Pendiente".
                            </p>
                        )}
                        <p style={{ color: 'var(--text-subtle, #9ca3af)', fontSize: '12px', margin: '0 0 16px' }}>
                            En la siguiente pantalla podrás revisar cada diferencia y tildar una por una cuáles aplicar al stock real.
                        </p>
                        {completeError && (
                            <p style={{
                                color: '#f87171', fontSize: '13px', margin: '0 0 16px',
                                background: 'rgba(248,113,113,0.1)', padding: '8px 12px', borderRadius: '8px',
                                border: '1px solid rgba(248,113,113,0.2)',
                            }}>
                                ⚠️ {completeError}
                            </p>
                        )}
                        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                            <Btn variant="secondary" onClick={() => setConfirmComplete(false)}>Cancelar</Btn>
                            <Btn onClick={handleComplete} disabled={completing}>
                                {completing ? 'Finalizando...' : 'Confirmar y ver reporte'}
                            </Btn>
                        </div>
                    </Card>
                </div>
            )}
        </div>
    );
}

/* ═══════════════════════════════════════════════════════
   PHASE 1: SELECT DEPOT + OPTIONAL FILTERS
   ═══════════════════════════════════════════════════════ */
function SelectPhase({
    isMobile,
    depots,
    depotPositionsCount,
    depotId,
    categoryId,
    supplierId,
    itemId,
    categories,
    stockItems,
    loadingStock,
    onDepotChange,
    onCategoryChange,
    onSupplierChange,
    onItemChange,
    onClearFilters,
    onStart,
    onResume,
    existingChecks,
    matchingExistingCheck,
    creating,
}: {
    isMobile: boolean;
    depots: { value: string; label: string }[];
    depotPositionsCount: number;
    depotId: string;
    categoryId: string;
    supplierId: string;
    itemId: string;
    categories: any[];
    stockItems: any[];
    loadingStock: boolean;
    onDepotChange: (id: string) => void;
    onCategoryChange: (id: string) => void;
    onSupplierChange: (id: string) => void;
    onItemChange: (id: string) => void;
    onClearFilters: () => void;
    onStart: () => void;
    onResume: (checkId: string) => void;
    existingChecks: any[];
    matchingExistingCheck: any;
    creating: boolean;
}) {
    const hasFilters = Boolean(categoryId || supplierId || itemId);

    // Stock filtered step by step for cascade dropdowns
    const stockByCategory = useMemo(() => {
        if (!categoryId) return stockItems;
        return stockItems.filter((s: any) => (s.batch?.item?.categoryId || s.batch?.item?.category?.id) === categoryId);
    }, [stockItems, categoryId]);

    const stockBySupplier = useMemo(() => {
        if (!supplierId) return stockByCategory;
        return stockByCategory.filter((s: any) => (s.batch?.supplierId || s.supplierId || s.batch?.supplier?.id) === supplierId);
    }, [stockByCategory, supplierId]);

    const matchingStock = useMemo(() => {
        if (!itemId) return stockBySupplier;
        return stockBySupplier.filter((s: any) => (s.itemId || s.batch?.item?.id) === itemId);
    }, [stockBySupplier, itemId]);

    // Build category options with position count
    const categoryOptions = useMemo(() => {
        const posByCat = new Map<string, Set<string>>();
        const nameByCat = new Map<string, string>();
        categories.forEach((c: any) => nameByCat.set(c.id, c.nombre));

        stockItems.forEach((s: any) => {
            const cId = s.batch?.item?.categoryId || s.batch?.item?.category?.id;
            if (!cId) return;
            if (!nameByCat.has(cId)) nameByCat.set(cId, s.batch?.item?.category?.nombre || 'Categoría');
            if (!posByCat.has(cId)) posByCat.set(cId, new Set());
            if (s.posicionId) posByCat.get(cId)!.add(s.posicionId);
        });

        return Array.from(posByCat.entries())
            .map(([id, posSet]) => ({ id, name: nameByCat.get(id) || 'Categoría', positions: posSet.size }))
            .sort((a, b) => a.name.localeCompare(b.name, 'es'));
    }, [categories, stockItems]);

    // Build supplier options from stockByCategory
    const supplierOptions = useMemo(() => {
        const posBySup = new Map<string, Set<string>>();
        const nameBySup = new Map<string, string>();
        stockByCategory.forEach((s: any) => {
            const supId = s.batch?.supplierId || s.supplierId || s.batch?.supplier?.id;
            const supName = s.batch?.supplier?.name;
            if (!supId || !supName) return;
            nameBySup.set(supId, supName);
            if (!posBySup.has(supId)) posBySup.set(supId, new Set());
            if (s.posicionId) posBySup.get(supId)!.add(s.posicionId);
        });
        return Array.from(posBySup.entries())
            .map(([id, posSet]) => ({ id, name: nameBySup.get(id) || 'Proveedor', positions: posSet.size }))
            .sort((a, b) => a.name.localeCompare(b.name, 'es'));
    }, [stockByCategory]);

    // Build item options from stockBySupplier
    const itemOptions = useMemo(() => {
        const posByItem = new Map<string, Set<string>>();
        const labelByItem = new Map<string, string>();
        stockBySupplier.forEach((s: any) => {
            const itId = s.itemId || s.batch?.item?.id;
            const desc = s.batch?.item?.descripcion || s.batch?.item?.codigoInterno;
            if (!itId || !desc) return;
            const code = s.batch?.item?.codigoInterno;
            labelByItem.set(itId, code && code !== desc ? `${desc} (${code})` : desc);
            if (!posByItem.has(itId)) posByItem.set(itId, new Set());
            if (s.posicionId) posByItem.get(itId)!.add(s.posicionId);
        });
        return Array.from(posByItem.entries())
            .map(([id, posSet]) => ({ id, name: labelByItem.get(id) || 'Material', positions: posSet.size }))
            .sort((a, b) => a.name.localeCompare(b.name, 'es'));
    }, [stockBySupplier]);

    // Preview stats
    const previewPositionsCount = useMemo(() => {
        if (!hasFilters) return depotPositionsCount;
        const posSet = new Set<string>();
        matchingStock.forEach((s: any) => { if (s.posicionId) posSet.add(s.posicionId); });
        return posSet.size;
    }, [hasFilters, depotPositionsCount, matchingStock]);

    const previewTotalKg = useMemo(
        () => matchingStock.reduce((acc: number, s: any) => acc + Number(s.qtyPrincipal || 0), 0),
        [matchingStock]
    );

    const previewTotalCajas = useMemo(
        () => matchingStock.reduce((acc: number, s: any) => acc + Number(s.qtySecundaria || 0), 0),
        [matchingStock]
    );

    const selectStyle: React.CSSProperties = {
        width: '100%',
        background: 'var(--bg-primary, #0f1117)',
        border: '1px solid var(--border-strong, #374151)',
        borderRadius: '10px',
        padding: '12px',
        color: 'var(--text-primary, #f3f4f6)',
        fontSize: '14px',
        outline: 'none',
        boxSizing: 'border-box',
        colorScheme: 'dark',
    };

    return (
        <>
            <Card style={{ padding: isMobile ? '18px' : '28px', marginBottom: '16px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', marginBottom: '18px' }}>
                    <div>
                        <h2 style={{ color: 'var(--text-primary, #f3f4f6)', fontSize: '20px', fontWeight: 800, margin: '0 0 4px' }}>
                            🔍 Chequeo de Inventario
                        </h2>
                        <p style={{ color: 'var(--text-subtle, #9ca3af)', fontSize: '13px', margin: 0 }}>
                            Chequeá todo el depósito o filtrá por categoría, proveedor y material para revisar solo esas posiciones.
                        </p>
                    </div>
                    {hasFilters && (
                        <button
                            onClick={onClearFilters}
                            style={{
                                background: 'rgba(248,113,113,0.1)',
                                border: '1px solid rgba(248,113,113,0.3)',
                                color: '#f87171',
                                borderRadius: '8px',
                                padding: '6px 10px',
                                fontSize: '12px',
                                fontWeight: 600,
                                cursor: 'pointer',
                                whiteSpace: 'nowrap',
                            }}
                        >
                            ✕ Limpiar filtros
                        </button>
                    )}
                </div>

                {/* Depot Selector */}
                <div style={{ marginBottom: '16px' }}>
                    <label style={{ display: 'block', color: 'var(--text-muted, #9ca3af)', fontSize: '12px', fontWeight: 600, marginBottom: '6px' }}>
                        Depósito *
                    </label>
                    <select value={depotId} onChange={e => onDepotChange(e.target.value)} style={selectStyle}>
                        <option value="">— Elegir depósito —</option>
                        {depots.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
                    </select>
                </div>

                {/* Optional Filters */}
                {depotId && (
                    <div style={{
                        background: 'rgba(255,255,255,0.02)',
                        border: '1px solid var(--border-color, #2a2d3e)',
                        borderRadius: '12px',
                        padding: '14px',
                        marginBottom: '18px',
                    }}>
                        <div style={{ fontSize: '12px', fontWeight: 700, color: '#a5b4fc', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                            🎯 Filtros opcionales (dejá vacío para chequear todo el depósito)
                        </div>
                        <div style={{
                            display: 'grid',
                            gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr 1fr',
                            gap: '12px',
                        }}>
                            <div>
                                <label style={{ display: 'block', color: 'var(--text-muted, #9ca3af)', fontSize: '12px', marginBottom: '5px' }}>
                                    Categoría
                                </label>
                                <select value={categoryId} onChange={e => onCategoryChange(e.target.value)} style={selectStyle}>
                                    <option value="">Todas las categorías</option>
                                    {categoryOptions.map(c => (
                                        <option key={c.id} value={c.id}>
                                            {c.name} ({c.positions} pos.)
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label style={{ display: 'block', color: 'var(--text-muted, #9ca3af)', fontSize: '12px', marginBottom: '5px' }}>
                                    Proveedor
                                </label>
                                <select value={supplierId} onChange={e => onSupplierChange(e.target.value)} style={selectStyle}>
                                    <option value="">Todos los proveedores</option>
                                    {supplierOptions.map(s => (
                                        <option key={s.id} value={s.id}>
                                            {s.name} ({s.positions} pos.)
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div>
                                <label style={{ display: 'block', color: 'var(--text-muted, #9ca3af)', fontSize: '12px', marginBottom: '5px' }}>
                                    Material puntual
                                </label>
                                <select value={itemId} onChange={e => onItemChange(e.target.value)} style={selectStyle}>
                                    <option value="">Todos los materiales</option>
                                    {itemOptions.map(it => (
                                        <option key={it.id} value={it.id}>
                                            {it.name} ({it.positions} pos.)
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    </div>
                )}

                {/* Scope Preview */}
                {depotId && (
                    <div style={{
                        background: hasFilters ? 'rgba(99,102,241,0.08)' : 'rgba(52,211,153,0.06)',
                        border: `1px solid ${hasFilters ? 'rgba(99,102,241,0.3)' : 'rgba(52,211,153,0.25)'}`,
                        borderRadius: '10px',
                        padding: '14px 16px',
                        marginBottom: '18px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '10px',
                    }}>
                        <div>
                            <div style={{ color: hasFilters ? '#a5b4fc' : '#6ee7b7', fontSize: '13px', fontWeight: 700 }}>
                                {hasFilters ? '🎯 Chequeo filtrado por material' : '🏢 Chequeo completo del depósito'}
                            </div>
                            <div style={{ color: 'var(--text-muted, #9ca3af)', fontSize: '12px', marginTop: '2px' }}>
                                {loadingStock ? 'Calculando posiciones...' : (
                                    hasFilters
                                        ? `Solo se incluirán las posiciones que tienen stock coincidente (${fmtNum(previewTotalCajas)} bultos / ${fmtNum(previewTotalKg)} kg).`
                                        : 'Se incluirán todas las posiciones activas del depósito (ocupadas y vacías).'
                                )}
                            </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: '24px', fontWeight: 900, color: 'var(--text-primary, #f3f4f6)', lineHeight: 1 }}>
                                {previewPositionsCount}
                            </div>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted, #9ca3af)', textTransform: 'uppercase', fontWeight: 700 }}>
                                posiciones
                            </div>
                        </div>
                    </div>
                )}

                <Btn
                    onClick={onStart}
                    disabled={!depotId || creating || (hasFilters && previewPositionsCount === 0)}
                    style={{
                        width: '100%', padding: '14px', fontSize: '15px', fontWeight: 700,
                        background: (!depotId || (hasFilters && previewPositionsCount === 0))
                            ? 'var(--border-strong, #374151)'
                            : 'linear-gradient(135deg, #6366f1, #8b5cf6)',
                    }}
                >
                    {creating
                        ? 'Creando chequeo...'
                        : matchingExistingCheck
                            ? '🔄 Iniciar nuevo chequeo (cierra el anterior con estos filtros)'
                            : hasFilters
                                ? `🚀 Iniciar chequeo filtrado (${previewPositionsCount} posiciones)`
                                : `🚀 Iniciar chequeo completo (${previewPositionsCount} posiciones)`}
                </Btn>
            </Card>

            {/* In-progress checks for this depot */}
            {existingChecks.length > 0 && (
                <Card style={{ padding: isMobile ? '16px' : '20px' }}>
                    <h3 style={{ color: 'var(--text-primary, #f3f4f6)', fontSize: '15px', fontWeight: 700, margin: '0 0 12px' }}>
                        📋 Chequeos en progreso ({existingChecks.length})
                    </h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {existingChecks.map((chk: any) => {
                            const badges = getScopeBadges(chk);
                            return (
                                <div
                                    key={chk.id}
                                    style={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        flexWrap: 'wrap',
                                        gap: '10px',
                                        background: 'var(--bg-primary, #0f1117)',
                                        border: '1px solid var(--border-color, #2a2d3e)',
                                        borderRadius: '10px',
                                        padding: '12px 14px',
                                    }}
                                >
                                    <div>
                                        <div style={{ color: 'var(--text-primary, #f3f4f6)', fontWeight: 700, fontSize: '14px' }}>
                                            🏭 {chk.depot?.nombre || 'Depósito'}
                                            <span style={{ color: 'var(--text-subtle, #6b7280)', fontWeight: 400, fontSize: '12px', marginLeft: '8px' }}>
                                                {new Date(chk.startedAt).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                                            </span>
                                        </div>
                                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
                                            {badges.length > 0 ? badges.map((b, i) => (
                                                <span key={i} style={{
                                                    fontSize: '11px', padding: '2px 8px', borderRadius: '6px',
                                                    background: 'rgba(99,102,241,0.15)', color: '#a5b4fc', fontWeight: 600,
                                                }}>
                                                    {b}
                                                </span>
                                            )) : (
                                                <span style={{
                                                    fontSize: '11px', padding: '2px 8px', borderRadius: '6px',
                                                    background: 'rgba(52,211,153,0.12)', color: '#34d399', fontWeight: 600,
                                                }}>
                                                    Depósito completo
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    <Btn small onClick={() => onResume(chk.id)}>
                                        ▶ Continuar
                                    </Btn>
                                </div>
                            );
                        })}
                    </div>
                </Card>
            )}
        </>
    );
}

/* ═══════════════════════════════════════════════════════
   PHASE 2: CHECK POSITIONS
   ═══════════════════════════════════════════════════════ */
function CheckPhase({
    isMobile,
    items,
    currentIdx,
    onIdxChange,
    onTag,
    progress,
    total,
    depotName,
    scopeBadges,
    depotPositions,
    onComplete,
    onViewReport,
    onBack,
}: {
    isMobile: boolean;
    items: any[];
    currentIdx: number;
    onIdxChange: (idx: number) => void;
    onTag: (payload: {
        tag: Tag;
        observacion?: string | null;
        notaLibre?: string | null;
        realQtyPrincipal?: number | null;
        realQtySecundaria?: number | null;
        discrepancyData?: InventoryCheckDiscrepancy | null;
    }) => void;
    progress: number;
    total: number;
    depotName: string;
    scopeBadges: string[];
    depotPositions: any[];
    onComplete: () => void;
    onViewReport: () => void;
    onBack: () => void;
}) {
    const [showList, setShowList] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const pct = total > 0 ? Math.round((progress / total) * 100) : 0;

    const filteredItemsWithOriginalIdx = useMemo(() => {
        return items
            .map((item, originalIdx) => ({ item, originalIdx }))
            .filter(({ item }) => {
                if (!searchQuery.trim()) return true;
                const snapshotFields = Array.isArray(item.stockSnapshot)
                    ? item.stockSnapshot.flatMap((s: any) => [
                        s.itemCodigo, s.itemName, s.lotNumber, s.supplierName, s.categoryName,
                    ])
                    : [];
                return matchesSearch(searchQuery, item.posicionCodigo, ...snapshotFields);
            });
    }, [items, searchQuery]);

    return (
        <>
            {/* Header */}
            <div style={{ marginBottom: '14px', background: 'var(--bg-secondary, #1a1d2e)', border: '1px solid var(--border-color, #2a2d3e)', borderRadius: '12px', padding: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <button
                            onClick={onBack}
                            style={{ background: 'var(--bg-action-btn, rgba(255,255,255,0.05))', border: '1px solid var(--border-strong, #374151)', borderRadius: '6px', color: 'var(--text-muted, #9ca3af)', cursor: 'pointer', fontSize: '13px', padding: '6px 10px' }}
                        >
                            ← Filtros
                        </button>
                        <span style={{ color: 'var(--text-primary, #f3f4f6)', fontSize: '16px', fontWeight: 800 }}>
                            🏭 {depotName}
                        </span>
                    </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                        <Btn small variant="secondary" onClick={onViewReport}>
                            👁️ Ver Reporte
                        </Btn>
                        <Btn small onClick={onComplete}>
                            📋 Finalizar
                        </Btn>
                    </div>
                </div>

                {scopeBadges.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '10px' }}>
                        {scopeBadges.map((b, i) => (
                            <span key={i} style={{
                                fontSize: '11px', padding: '3px 9px', borderRadius: '6px',
                                background: 'rgba(99,102,241,0.16)', color: '#a5b4fc', fontWeight: 600,
                                border: '1px solid rgba(99,102,241,0.3)',
                            }}>
                                🎯 {b}
                            </span>
                        ))}
                    </div>
                )}

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                    <span style={{ color: 'var(--text-muted, #9ca3af)', fontSize: '12px' }}>Progreso del chequeo</span>
                    <span style={{
                        background: 'rgba(99,102,241,0.15)', color: '#a5b4fc', fontSize: '12px',
                        padding: '2px 8px', borderRadius: '6px', fontWeight: 700,
                    }}>
                        {progress} de {total} ({pct}%)
                    </span>
                </div>
                <div style={{ width: '100%', height: '6px', background: 'var(--bg-primary, #0f1117)', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{
                        width: `${pct}%`, height: '100%', borderRadius: '3px',
                        background: pct === 100 ? 'linear-gradient(90deg, #34d399, #10b981)' : 'linear-gradient(90deg, #6366f1, #8b5cf6)',
                        transition: 'width 0.3s ease',
                    }} />
                </div>
            </div>

            {/* Toggle position list */}
            <div style={{ marginBottom: '12px' }}>
                <button
                    onClick={() => setShowList(!showList)}
                    style={{
                        width: '100%',
                        background: showList ? 'rgba(99,102,241,0.2)' : 'var(--bg-secondary, #1a1d2e)',
                        border: '1px solid ' + (showList ? 'rgba(99,102,241,0.4)' : 'var(--border-color, #2a2d3e)'),
                        borderRadius: '8px', color: 'var(--text-primary, #f3f4f6)', padding: '10px 14px',
                        fontSize: '13px', fontWeight: 600, cursor: 'pointer',
                        display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px',
                    }}
                >
                    🔍 {showList ? 'Ocultar lista de posiciones' : `Buscar posición / Ver todas (${items.length})`}
                </button>
            </div>

            {/* Position list */}
            {showList && (
                <Card style={{ marginBottom: '12px', padding: '12px' }}>
                    <input
                        type="text"
                        placeholder="🔍 Buscar por posición, material, lote o proveedor..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        style={{
                            width: '100%', background: 'var(--bg-primary, #0f1117)',
                            border: '1px solid var(--border-strong, #374151)', borderRadius: '8px',
                            padding: '10px 12px', color: 'var(--text-primary, #f3f4f6)', fontSize: '14px',
                            outline: 'none', boxSizing: 'border-box', marginBottom: '10px',
                        }}
                    />
                    <div style={{ maxHeight: '45vh', overflowY: 'auto' }}>
                        {filteredItemsWithOriginalIdx.length > 0 ? (
                            filteredItemsWithOriginalIdx.map(({ item, originalIdx }) => {
                                const cfg = TAG_CONFIG[item.tag as Tag] || TAG_CONFIG.PENDIENTE;
                                return (
                                    <button
                                        key={item.id}
                                        onClick={() => { onIdxChange(originalIdx); setShowList(false); }}
                                        style={{
                                            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                            width: '100%', padding: '10px 12px',
                                            background: originalIdx === currentIdx ? 'rgba(99,102,241,0.15)' : 'transparent',
                                            border: 'none', borderBottom: '1px solid #1f2233', cursor: 'pointer',
                                            color: 'var(--text-primary, #f3f4f6)', fontSize: '14px', textAlign: 'left',
                                            borderRadius: '6px',
                                        }}
                                    >
                                        <div>
                                            <span style={{ fontFamily: 'monospace', fontWeight: 700 }}>{item.posicionCodigo}</span>
                                            {item.stockSnapshot?.[0]?.itemName && (
                                                <span style={{ color: 'var(--text-muted, #9ca3af)', fontSize: '12px', marginLeft: '8px' }}>
                                                    {item.stockSnapshot[0].itemName}
                                                    {item.stockSnapshot.length > 1 ? ` (+${item.stockSnapshot.length - 1})` : ''}
                                                </span>
                                            )}
                                        </div>
                                        <span style={{
                                            fontSize: '11px', padding: '3px 8px', borderRadius: '6px',
                                            background: cfg.bg, color: cfg.color, border: '1px solid ' + cfg.border,
                                            whiteSpace: 'nowrap',
                                        }}>
                                            {cfg.icon} {cfg.label}
                                        </span>
                                    </button>
                                );
                            })
                        ) : (
                            <div style={{ padding: '16px', textAlign: 'center', color: 'var(--text-subtle, #6b7280)', fontSize: '13px' }}>
                                No se encontraron posiciones con "{searchQuery}"
                            </div>
                        )}
                    </div>
                </Card>
            )}

            {/* Current position card */}
            {!showList && items.length > 0 && (
                <PositionCard
                    item={items[currentIdx]}
                    isMobile={isMobile}
                    depotPositions={depotPositions}
                    onTag={onTag}
                    onPrev={() => onIdxChange(Math.max(0, currentIdx - 1))}
                    onNext={() => onIdxChange(Math.min(items.length - 1, currentIdx + 1))}
                    hasPrev={currentIdx > 0}
                    hasNext={currentIdx < items.length - 1}
                    posIndex={currentIdx + 1}
                    posTotal={items.length}
                />
            )}
        </>
    );
}

/* ────────── Individual Position Card ────────── */
function PositionCard({
    item,
    isMobile,
    depotPositions,
    onTag,
    onPrev,
    onNext,
    hasPrev,
    hasNext,
    posIndex,
    posTotal,
}: {
    item: any;
    isMobile: boolean;
    depotPositions: any[];
    onTag: (payload: {
        tag: Tag;
        observacion?: string | null;
        notaLibre?: string | null;
        realQtyPrincipal?: number | null;
        realQtySecundaria?: number | null;
        discrepancyData?: InventoryCheckDiscrepancy | null;
    }) => void;
    onPrev: () => void;
    onNext: () => void;
    hasPrev: boolean;
    hasNext: boolean;
    posIndex: number;
    posTotal: number;
}) {
    const stock: any[] = item?.stockSnapshot || [];
    const currentTag: Tag = (item?.tag as Tag) || 'PENDIENTE';
    const currentCfg = TAG_CONFIG[currentTag] || TAG_CONFIG.PENDIENTE;

    const [selectedStockIdx, setSelectedStockIdx] = useState(0);
    const [expanded, setExpanded] = useState<Tag | null>(null);
    const [deltaCajas, setDeltaCajas] = useState('');
    const [deltaKg, setDeltaKg] = useState('');
    const [moveAll, setMoveAll] = useState(true);
    const [targetPosId, setTargetPosId] = useState('');
    const [posSearch, setPosSearch] = useState('');
    const [selectedObs, setSelectedObs] = useState<string | null>(null);
    const [notaLibre, setNotaLibre] = useState('');
    const touchStartX = useRef<number | null>(null);

    useEffect(() => {
        setSelectedStockIdx(item?.discrepancyData?.stockIndex ?? 0);
        setExpanded(null);
        setDeltaCajas('');
        setDeltaKg('');
        setMoveAll(true);
        setTargetPosId(item?.discrepancyData?.targetPositionId || '');
        setPosSearch('');
        setSelectedObs(item?.observacion || null);
        setNotaLibre(item?.notaLibre || '');
    }, [item?.id]);

    const activeStock = stock[selectedStockIdx] || stock[0] || null;
    const hasSecondary = Boolean(activeStock && (activeStock.unidadSecundaria || (activeStock.qtySecundaria != null && Number(activeStock.qtySecundaria) > 0)));
    const avgKgPerBox = useMemo(() => {
        if (!activeStock) return 0;
        const p = Number(activeStock.qtyPrincipal || 0);
        const s = Number(activeStock.qtySecundaria || 0);
        return p > 0 && s > 0 ? p / s : 0;
    }, [activeStock]);

    const availableTargetPositions = useMemo(() => {
        return depotPositions
            .filter((p: any) => p.id !== item?.posicionId)
            .filter((p: any) => !posSearch.trim() || matchesSearch(posSearch, p.codigo));
    }, [depotPositions, item?.posicionId, posSearch]);

    const handleDeltaCajasChange = (val: string) => {
        setDeltaCajas(val);
        const num = Number(val);
        if (val !== '' && !isNaN(num) && num >= 0 && avgKgPerBox > 0) {
            setDeltaKg(String(round2(num * avgKgPerBox)));
        } else if (val === '') {
            setDeltaKg('');
        }
    };

    const handleQuickTag = (tag: Tag) => {
        if (tag === 'CORRECTO') {
            onTag({ tag: 'CORRECTO', observacion: null, notaLibre: null, discrepancyData: null });
            if (hasNext) setTimeout(onNext, 200);
            return;
        }
        setExpanded(tag);
        setDeltaCajas('');
        setDeltaKg('');
        setMoveAll(true);
        setTargetPosId('');
        setPosSearch('');
        setSelectedObs(null);
        setNotaLibre('');
    };

    const handleConfirm = () => {
        if (!expanded) return;

        if (expanded === 'SOBRA' || expanded === 'FALTA') {
            const dCajas = hasSecondary && deltaCajas !== '' ? Math.abs(Number(deltaCajas)) : null;
            const dKg = deltaKg !== '' ? Math.abs(Number(deltaKg)) : 0;
            if ((dCajas == null || dCajas <= 0) && dKg <= 0) {
                alert('Ingresá una cantidad mayor a cero.');
                return;
            }
            const sysP = Number(activeStock?.qtyPrincipal || 0);
            const sysS = activeStock?.qtySecundaria != null ? Number(activeStock.qtySecundaria) : null;
            if (expanded === 'FALTA') {
                if (dKg > sysP + 0.01) {
                    alert(`La diferencia en kg (${dKg}) supera el stock registrado (${sysP}). Si no queda nada, usá "Vacía / No está".`);
                    return;
                }
                if (dCajas != null && sysS != null && dCajas > sysS) {
                    alert(`La diferencia en cajas (${dCajas}) supera las cajas registradas (${sysS}).`);
                    return;
                }
            }

            const sign = expanded === 'SOBRA' ? 1 : -1;
            const realP = round2(Math.max(0, sysP + sign * dKg));
            const realS = dCajas != null && sysS != null ? round2(Math.max(0, sysS + sign * dCajas)) : sysS;
            const unitSec = activeStock?.unidadSecundaria || 'cajas';
            const unitPri = activeStock?.unidadPrincipal || 'kg';
            const obsText = expanded === 'SOBRA'
                ? `Sobran ${dCajas != null ? `${dCajas} ${unitSec} / ` : ''}${dKg} ${unitPri}`
                : `Faltan ${dCajas != null ? `${dCajas} ${unitSec} / ` : ''}${dKg} ${unitPri}`;

            onTag({
                tag: expanded,
                observacion: obsText,
                notaLibre: notaLibre || null,
                realQtyPrincipal: realP,
                realQtySecundaria: realS,
                discrepancyData: activeStock ? {
                    actionType: expanded,
                    stockIndex: selectedStockIdx,
                    itemId: activeStock.itemId,
                    itemName: activeStock.itemName,
                    itemCodigo: activeStock.itemCodigo,
                    lotId: activeStock.lotId,
                    lotNumber: activeStock.lotNumber,
                    supplierId: activeStock.supplierId,
                    supplierName: activeStock.supplierName,
                    systemQtyPrincipal: sysP,
                    systemQtySecundaria: sysS,
                    unidadPrincipal: unitPri,
                    unidadSecundaria: activeStock.unidadSecundaria || null,
                    deltaPrincipal: dKg,
                    deltaSecundaria: dCajas,
                    applied: false,
                } : null,
            });
            setExpanded(null);
            if (hasNext) setTimeout(onNext, 200);
            return;
        }

        if (expanded === 'MOVIDO') {
            if (!targetPosId) {
                alert('Seleccioná la posición a donde se movió el material.');
                return;
            }
            const targetPos = depotPositions.find((p: any) => p.id === targetPosId);
            const sysP = Number(activeStock?.qtyPrincipal || 0);
            const sysS = activeStock?.qtySecundaria != null ? Number(activeStock.qtySecundaria) : null;
            const moveP = moveAll ? sysP : Math.abs(Number(deltaKg || 0));
            const moveS = moveAll ? sysS : (hasSecondary && deltaCajas !== '' ? Math.abs(Number(deltaCajas)) : null);

            if (moveP <= 0 && (moveS == null || moveS <= 0)) {
                alert('Ingresá una cantidad válida a trasladar.');
                return;
            }

            const obsText = `Se movió a posición ${targetPos?.codigo || ''}${moveAll ? ' (todo el lote)' : ` (${moveS != null ? `${moveS} ${activeStock?.unidadSecundaria || 'cajas'} / ` : ''}${moveP} ${activeStock?.unidadPrincipal || 'kg'})`}`;

            onTag({
                tag: 'MOVIDO',
                observacion: obsText,
                notaLibre: notaLibre || null,
                discrepancyData: activeStock ? {
                    actionType: 'MOVIDO',
                    stockIndex: selectedStockIdx,
                    itemId: activeStock.itemId,
                    itemName: activeStock.itemName,
                    itemCodigo: activeStock.itemCodigo,
                    lotId: activeStock.lotId,
                    lotNumber: activeStock.lotNumber,
                    supplierId: activeStock.supplierId,
                    supplierName: activeStock.supplierName,
                    systemQtyPrincipal: sysP,
                    systemQtySecundaria: sysS,
                    unidadPrincipal: activeStock.unidadPrincipal || 'kg',
                    unidadSecundaria: activeStock.unidadSecundaria || null,
                    deltaPrincipal: moveP,
                    deltaSecundaria: moveS,
                    targetPositionId: targetPosId,
                    targetPositionCodigo: targetPos?.codigo || null,
                    applied: false,
                } : null,
            });
            setExpanded(null);
            if (hasNext) setTimeout(onNext, 200);
            return;
        }

        if (expanded === 'POSICION_INCORRECTA') {
            const sysP = Number(activeStock?.qtyPrincipal || 0);
            const sysS = activeStock?.qtySecundaria != null ? Number(activeStock.qtySecundaria) : null;
            onTag({
                tag: 'POSICION_INCORRECTA',
                observacion: selectedObs || 'Posición físicamente vacía',
                notaLibre: notaLibre || null,
                realQtyPrincipal: 0,
                realQtySecundaria: sysS != null ? 0 : null,
                discrepancyData: activeStock ? {
                    actionType: 'VACIA',
                    stockIndex: selectedStockIdx,
                    itemId: activeStock.itemId,
                    itemName: activeStock.itemName,
                    itemCodigo: activeStock.itemCodigo,
                    lotId: activeStock.lotId,
                    lotNumber: activeStock.lotNumber,
                    supplierId: activeStock.supplierId,
                    supplierName: activeStock.supplierName,
                    systemQtyPrincipal: sysP,
                    systemQtySecundaria: sysS,
                    unidadPrincipal: activeStock.unidadPrincipal || 'kg',
                    unidadSecundaria: activeStock.unidadSecundaria || null,
                    deltaPrincipal: sysP,
                    deltaSecundaria: sysS,
                    applied: false,
                } : null,
            });
            setExpanded(null);
            if (hasNext) setTimeout(onNext, 200);
            return;
        }

        // A_CHEQUEAR
        onTag({
            tag: 'A_CHEQUEAR',
            observacion: selectedObs || 'A chequear',
            notaLibre: notaLibre || null,
            discrepancyData: activeStock ? {
                actionType: 'A_CHEQUEAR',
                stockIndex: selectedStockIdx,
                itemId: activeStock.itemId,
                itemName: activeStock.itemName,
                lotId: activeStock.lotId,
                lotNumber: activeStock.lotNumber,
                applied: false,
            } : null,
        });
        setExpanded(null);
        if (hasNext) setTimeout(onNext, 200);
    };

    const handleSwipeStart = (e: React.TouchEvent) => { touchStartX.current = e.touches[0].clientX; };
    const handleSwipeEnd = (e: React.TouchEvent) => {
        if (touchStartX.current === null) return;
        const diff = touchStartX.current - e.changedTouches[0].clientX;
        if (diff > 70 && hasNext) onNext();
        else if (diff < -70 && hasPrev) onPrev();
        touchStartX.current = null;
    };

    const actionButtons: { tag: Tag; disabled?: boolean }[] = [
        { tag: 'CORRECTO' },
        { tag: 'SOBRA', disabled: stock.length === 0 },
        { tag: 'FALTA', disabled: stock.length === 0 },
        { tag: 'MOVIDO', disabled: stock.length === 0 },
        { tag: 'POSICION_INCORRECTA', disabled: stock.length === 0 },
        { tag: 'A_CHEQUEAR' },
    ];

    return (
        <Card style={{ padding: '0', overflow: 'hidden' }}>
            <div onTouchStart={handleSwipeStart} onTouchEnd={handleSwipeEnd}>
                {/* Position Header */}
                <div style={{
                    padding: isMobile ? '16px' : '20px',
                    borderBottom: '1px solid var(--border-color, #2a2d3e)',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                }}>
                    <div>
                        <div style={{ fontSize: '11px', color: 'var(--text-subtle, #6b7280)', marginBottom: '4px' }}>
                            Posición {posIndex} de {posTotal}
                        </div>
                        <h2 style={{
                            color: 'var(--text-primary, #f3f4f6)', fontSize: isMobile ? '22px' : '26px',
                            fontWeight: 800, margin: 0, fontFamily: 'monospace', letterSpacing: '1px',
                        }}>
                            {item.posicionCodigo}
                        </h2>
                    </div>
                    <div style={{
                        padding: '6px 12px', borderRadius: '8px',
                        background: currentCfg.bg, border: '1px solid ' + currentCfg.border,
                        color: currentCfg.color, fontSize: '12px', fontWeight: 700,
                    }}>
                        {currentCfg.icon} {currentCfg.label}
                    </div>
                </div>

                {/* Stock info */}
                <div style={{ padding: isMobile ? '16px' : '20px' }}>
                    <div style={{
                        fontSize: '12px', color: 'var(--text-muted, #9ca3af)', marginBottom: '10px',
                        fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.7px',
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    }}>
                        <span>
                            📦 Stock en sistema {stock.length === 0 && <span style={{ color: '#ef4444', textTransform: 'none' }}>— Posición vacía</span>}
                        </span>
                        {stock.length > 1 && (
                            <span style={{ fontSize: '11px', color: '#a5b4fc', textTransform: 'none', fontWeight: 500 }}>
                                Tocá un material para reportar diferencia
                            </span>
                        )}
                    </div>

                    {stock.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                            {stock.map((s: any, i: number) => {
                                const isSel = i === selectedStockIdx;
                                return (
                                    <div
                                        key={i}
                                        onClick={() => setSelectedStockIdx(i)}
                                        style={{
                                            background: '#0d0f17',
                                            borderRadius: '12px',
                                            padding: '14px 16px',
                                            border: `2px solid ${isSel && stock.length > 1 ? '#6366f1' : 'var(--border-strong, #374151)'}`,
                                            cursor: stock.length > 1 ? 'pointer' : 'default',
                                        }}
                                    >
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
                                            <div style={{ flex: 1, minWidth: 0 }}>
                                                <div style={{
                                                    color: 'var(--text-white-dynamic, #ffffff)', fontSize: isMobile ? '15px' : '17px',
                                                    fontWeight: 800, marginBottom: '4px',
                                                }}>
                                                    {s.itemName || 'Material sin nombre'}
                                                </div>
                                                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px', fontSize: '12px' }}>
                                                    {s.categoryName && (
                                                        <span style={{ color: '#c4b5fd', fontWeight: 600 }}>{s.categoryName}</span>
                                                    )}
                                                    {s.lotNumber && (
                                                        <span style={{ color: '#a5b4fc', fontWeight: 600 }}>
                                                            Lote: <strong style={{ color: '#e5e7eb' }}>{s.lotNumber}</strong>
                                                        </span>
                                                    )}
                                                    {s.supplierName && (
                                                        <span style={{ color: '#6ee7b7', fontWeight: 600 }}>
                                                            Prov: <strong style={{ color: '#e5e7eb' }}>{s.supplierName}</strong>
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            <div style={{ textAlign: 'right', minWidth: '110px' }}>
                                                {s.qtySecundaria != null && Number(s.qtySecundaria) > 0 ? (
                                                    <>
                                                        <div style={{ fontSize: isMobile ? '20px' : '24px', fontWeight: 900, lineHeight: 1 }}>
                                                            <span style={{ color: '#fbbf24' }}>{fmtNum(s.qtySecundaria)}</span>
                                                            <span style={{ color: '#4b5563', margin: '0 4px' }}>/</span>
                                                            <span style={{ color: '#60a5fa' }}>{fmtNum(s.qtyPrincipal)}</span>
                                                        </div>
                                                        <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', marginTop: '3px' }}>
                                                            <span style={{ color: '#fbbf24' }}>{s.unidadSecundaria || 'cajas'}</span>
                                                            <span style={{ color: '#4b5563', margin: '0 4px' }}>/</span>
                                                            <span style={{ color: '#60a5fa' }}>{s.unidadPrincipal || 'kg'}</span>
                                                        </div>
                                                    </>
                                                ) : (
                                                    <>
                                                        <div style={{ color: '#60a5fa', fontSize: isMobile ? '20px' : '24px', fontWeight: 900, lineHeight: 1 }}>
                                                            {fmtNum(s.qtyPrincipal)}
                                                        </div>
                                                        <div style={{ color: '#60a5fa', fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', marginTop: '3px' }}>
                                                            {s.unidadPrincipal || 'kg'}
                                                        </div>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <div style={{
                            background: '#0d0f17', borderRadius: '12px', padding: '20px',
                            border: '1px solid var(--border-strong, #374151)', textAlign: 'center',
                        }}>
                            <span style={{ fontSize: '28px' }}>📭</span>
                            <p style={{ color: 'var(--text-muted, #9ca3af)', fontSize: '14px', fontWeight: 600, margin: '6px 0 0' }}>
                                Posición sin stock registrado en sistema
                            </p>
                        </div>
                    )}

                    {/* Already saved observation banner */}
                    {item.observacion && !expanded && (
                        <div style={{
                            marginTop: '12px', padding: '10px 12px', borderRadius: '8px',
                            background: currentCfg.bg, border: '1px solid ' + currentCfg.border,
                            color: currentCfg.color, fontSize: '13px', fontWeight: 600,
                        }}>
                            📌 Registrado: {item.observacion}
                            {item.notaLibre && <div style={{ color: '#d1d5db', fontSize: '12px', fontWeight: 400, marginTop: '2px' }}>💬 {item.notaLibre}</div>}
                        </div>
                    )}
                </div>

                {/* Action buttons */}
                <div style={{ padding: isMobile ? '12px 16px 16px' : '14px 20px 20px', borderTop: '1px solid #1f2233' }}>
                    <div style={{ fontSize: '12px', color: 'var(--text-subtle, #6b7280)', marginBottom: '10px', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        Resultado del chequeo
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px' }}>
                        {actionButtons.map(({ tag, disabled }) => {
                            const cfg = TAG_CONFIG[tag];
                            const isActive = currentTag === tag;
                            const isExp = expanded === tag;
                            return (
                                <button
                                    key={tag}
                                    disabled={disabled}
                                    onClick={() => handleQuickTag(tag)}
                                    style={{
                                        background: isActive ? cfg.bg : 'var(--bg-primary, #0f1117)',
                                        border: `2px solid ${isActive || isExp ? cfg.color : 'var(--border-color, #2a2d3e)'}`,
                                        borderRadius: '10px',
                                        padding: isMobile ? '12px 6px' : '12px 10px',
                                        cursor: disabled ? 'not-allowed' : 'pointer',
                                        opacity: disabled ? 0.35 : 1,
                                        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px',
                                        transition: 'all 0.15s ease',
                                    }}
                                >
                                    <span style={{ fontSize: isMobile ? '20px' : '18px' }}>{cfg.icon}</span>
                                    <span style={{
                                        color: isActive || isExp ? cfg.color : 'var(--text-muted, #9ca3af)',
                                        fontSize: isMobile ? '11px' : '12px', fontWeight: 700, textAlign: 'center', lineHeight: 1.2,
                                    }}>
                                        {cfg.label}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    {/* Expanded Detail Panel */}
                    {expanded && (
                        <div style={{
                            marginTop: '14px', padding: '16px', borderRadius: '10px',
                            background: 'var(--bg-primary, #0f1117)', border: '1px solid ' + TAG_CONFIG[expanded].border,
                        }}>
                            <div style={{ fontSize: '14px', color: TAG_CONFIG[expanded].color, fontWeight: 700, marginBottom: '12px' }}>
                                {TAG_CONFIG[expanded].icon} {TAG_CONFIG[expanded].label}
                                {activeStock && (
                                    <span style={{ color: 'var(--text-muted, #9ca3af)', fontWeight: 400, fontSize: '12px', marginLeft: '8px' }}>
                                        ({activeStock.itemName}{activeStock.lotNumber ? ` • Lote ${activeStock.lotNumber}` : ''})
                                    </span>
                                )}
                            </div>

                            {/* SOBRA / FALTA inputs */}
                            {(expanded === 'SOBRA' || expanded === 'FALTA') && activeStock && (
                                <>
                                    <div style={{ display: 'grid', gridTemplateColumns: hasSecondary ? '1fr 1fr' : '1fr', gap: '10px', marginBottom: '10px' }}>
                                        {hasSecondary && (
                                            <div>
                                                <label style={{ display: 'block', color: '#fbbf24', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                                                    ¿Cuántas {activeStock.unidadSecundaria || 'cajas'} {expanded === 'SOBRA' ? 'de MÁS' : 'de MENOS'}?
                                                </label>
                                                <input
                                                    type="number"
                                                    min="0"
                                                    step="any"
                                                    placeholder="Ej: 2"
                                                    value={deltaCajas}
                                                    onChange={e => handleDeltaCajasChange(e.target.value)}
                                                    style={{
                                                        width: '100%', background: 'var(--bg-secondary, #1a1d2e)',
                                                        border: '1px solid var(--border-strong, #374151)', borderRadius: '8px',
                                                        padding: '10px 12px', color: '#fff', fontSize: '15px', fontWeight: 700, boxSizing: 'border-box',
                                                    }}
                                                />
                                            </div>
                                        )}
                                        <div>
                                            <label style={{ display: 'block', color: '#60a5fa', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                                                {hasSecondary
                                                    ? `${activeStock.unidadPrincipal || 'kg'} estimados (editable)`
                                                    : `¿Cuántos ${activeStock.unidadPrincipal || 'kg'} ${expanded === 'SOBRA' ? 'de MÁS' : 'de MENOS'}?`}
                                            </label>
                                            <input
                                                type="number"
                                                min="0"
                                                step="any"
                                                placeholder="Ej: 50"
                                                value={deltaKg}
                                                onChange={e => setDeltaKg(e.target.value)}
                                                style={{
                                                    width: '100%', background: 'var(--bg-secondary, #1a1d2e)',
                                                    border: '1px solid var(--border-strong, #374151)', borderRadius: '8px',
                                                    padding: '10px 12px', color: '#fff', fontSize: '15px', fontWeight: 700, boxSizing: 'border-box',
                                                }}
                                            />
                                        </div>
                                    </div>
                                    {hasSecondary && avgKgPerBox > 0 && (
                                        <div style={{ fontSize: '11px', color: 'var(--text-subtle, #9ca3af)', marginBottom: '10px' }}>
                                            Promedio del lote: ~{fmtNum(round2(avgKgPerBox))} {activeStock.unidadPrincipal || 'kg'} por {activeStock.unidadSecundaria || 'caja'}.
                                            {deltaKg && (
                                                <strong style={{ color: '#e5e7eb', marginLeft: '6px' }}>
                                                    Quedaría en: {deltaCajas ? `${fmtNum(Math.max(0, Number(activeStock.qtySecundaria || 0) + (expanded === 'SOBRA' ? 1 : -1) * Number(deltaCajas)))} ${activeStock.unidadSecundaria || 'cajas'} / ` : ''}
                                                    {fmtNum(Math.max(0, Number(activeStock.qtyPrincipal || 0) + (expanded === 'SOBRA' ? 1 : -1) * Number(deltaKg)))} {activeStock.unidadPrincipal || 'kg'}
                                                </strong>
                                            )}
                                        </div>
                                    )}
                                </>
                            )}

                            {/* MOVIDO inputs */}
                            {expanded === 'MOVIDO' && activeStock && (
                                <div style={{ marginBottom: '12px' }}>
                                    <label style={{ display: 'block', color: '#c4b5fd', fontSize: '12px', fontWeight: 600, marginBottom: '4px' }}>
                                        ¿A qué posición se movió?
                                    </label>
                                    <input
                                        type="text"
                                        placeholder="🔍 Filtrar posición destino..."
                                        value={posSearch}
                                        onChange={e => setPosSearch(e.target.value)}
                                        style={{
                                            width: '100%', background: 'var(--bg-secondary, #1a1d2e)',
                                            border: '1px solid var(--border-strong, #374151)', borderRadius: '8px',
                                            padding: '8px 10px', color: '#fff', fontSize: '13px', marginBottom: '6px', boxSizing: 'border-box',
                                        }}
                                    />
                                    <select
                                        value={targetPosId}
                                        onChange={e => setTargetPosId(e.target.value)}
                                        style={{
                                            width: '100%', background: 'var(--bg-secondary, #1a1d2e)',
                                            border: '1px solid var(--border-strong, #374151)', borderRadius: '8px',
                                            padding: '10px 12px', color: '#fff', fontSize: '14px', marginBottom: '10px',
                                            boxSizing: 'border-box', colorScheme: 'dark',
                                        }}
                                    >
                                        <option value="">— Seleccionar posición destino —</option>
                                        {availableTargetPositions.map((p: any) => (
                                            <option key={p.id} value={p.id}>{p.codigo}</option>
                                        ))}
                                    </select>

                                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#e5e7eb', cursor: 'pointer', marginBottom: '8px' }}>
                                        <input type="checkbox" checked={moveAll} onChange={e => setMoveAll(e.target.checked)} />
                                        Se movió todo el lote ({hasSecondary ? `${fmtNum(activeStock.qtySecundaria)} ${activeStock.unidadSecundaria || 'cajas'} / ` : ''}{fmtNum(activeStock.qtyPrincipal)} {activeStock.unidadPrincipal || 'kg'})
                                    </label>

                                    {!moveAll && (
                                        <div style={{ display: 'grid', gridTemplateColumns: hasSecondary ? '1fr 1fr' : '1fr', gap: '10px' }}>
                                            {hasSecondary && (
                                                <div>
                                                    <label style={{ display: 'block', color: '#fbbf24', fontSize: '12px', marginBottom: '4px' }}>
                                                        {activeStock.unidadSecundaria || 'Cajas'} movidas
                                                    </label>
                                                    <input
                                                        type="number" min="0" step="any" value={deltaCajas}
                                                        onChange={e => handleDeltaCajasChange(e.target.value)}
                                                        style={{
                                                            width: '100%', background: 'var(--bg-secondary, #1a1d2e)',
                                                            border: '1px solid var(--border-strong, #374151)', borderRadius: '8px',
                                                            padding: '8px 10px', color: '#fff', fontSize: '14px', boxSizing: 'border-box',
                                                        }}
                                                    />
                                                </div>
                                            )}
                                            <div>
                                                <label style={{ display: 'block', color: '#60a5fa', fontSize: '12px', marginBottom: '4px' }}>
                                                    {activeStock.unidadPrincipal || 'kg'} movidos
                                                </label>
                                                <input
                                                    type="number" min="0" step="any" value={deltaKg}
                                                    onChange={e => setDeltaKg(e.target.value)}
                                                    style={{
                                                        width: '100%', background: 'var(--bg-secondary, #1a1d2e)',
                                                        border: '1px solid var(--border-strong, #374151)', borderRadius: '8px',
                                                        padding: '8px 10px', color: '#fff', fontSize: '14px', boxSizing: 'border-box',
                                                    }}
                                                />
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* VACIA / A_CHEQUEAR presets */}
                            {(expanded === 'POSICION_INCORRECTA' || expanded === 'A_CHEQUEAR') && (
                                <div style={{ marginBottom: '10px' }}>
                                    {expanded === 'POSICION_INCORRECTA' && (
                                        <div style={{
                                            fontSize: '12px', color: '#fca5a5', background: 'rgba(248,113,113,0.08)',
                                            border: '1px solid rgba(248,113,113,0.25)', borderRadius: '8px', padding: '8px 10px', marginBottom: '10px',
                                        }}>
                                            💡 No se borrará stock ahora. En el reporte final vas a poder elegir si darlo de baja (consumo) o trasladarlo a otra posición.
                                        </div>
                                    )}
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                        {(expanded === 'POSICION_INCORRECTA' ? OBSERVACIONES_VACIA : OBSERVACIONES_CHEQUEAR).map(obs => (
                                            <button
                                                key={obs}
                                                onClick={() => setSelectedObs(selectedObs === obs ? null : obs)}
                                                style={{
                                                    background: selectedObs === obs ? TAG_CONFIG[expanded].bg : 'var(--bg-secondary, #1a1d2e)',
                                                    border: `1px solid ${selectedObs === obs ? TAG_CONFIG[expanded].border : 'var(--border-color, #2a2d3e)'}`,
                                                    borderRadius: '8px', padding: '9px 12px',
                                                    color: selectedObs === obs ? TAG_CONFIG[expanded].color : 'var(--text-secondary, #d1d5db)',
                                                    fontSize: '13px', cursor: 'pointer', textAlign: 'left',
                                                }}
                                            >
                                                {selectedObs === obs ? '● ' : '○ '}{obs}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* Optional note */}
                            <div style={{ marginBottom: '12px' }}>
                                <label style={{ display: 'block', color: 'var(--text-subtle, #9ca3af)', fontSize: '11px', marginBottom: '4px' }}>
                                    Nota adicional (opcional)
                                </label>
                                <textarea
                                    value={notaLibre}
                                    onChange={e => setNotaLibre(e.target.value)}
                                    placeholder="Detalle adicional..."
                                    rows={2}
                                    style={{
                                        width: '100%', background: 'var(--bg-secondary, #1a1d2e)',
                                        border: '1px solid var(--border-color, #2a2d3e)', borderRadius: '8px',
                                        padding: '8px 10px', color: '#f3f4f6', fontSize: '13px',
                                        outline: 'none', resize: 'vertical', boxSizing: 'border-box', fontFamily: 'inherit',
                                    }}
                                />
                            </div>

                            <div style={{ display: 'flex', gap: '8px' }}>
                                <Btn variant="secondary" small onClick={() => setExpanded(null)} style={{ flex: 1 }}>
                                    Cancelar
                                </Btn>
                                <Btn small onClick={handleConfirm} style={{ flex: 1 }}>
                                    Guardar y seguir
                                </Btn>
                            </div>
                        </div>
                    )}
                </div>

                {/* Navigation */}
                <div style={{
                    padding: '12px 16px', borderTop: '1px solid #1f2233',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                }}>
                    <button
                        onClick={onPrev} disabled={!hasPrev}
                        style={{
                            background: hasPrev ? 'var(--bg-secondary, #1a1d2e)' : 'transparent',
                            border: '1px solid ' + (hasPrev ? 'var(--border-color, #2a2d3e)' : 'transparent'),
                            borderRadius: '8px', padding: '10px 18px',
                            color: hasPrev ? 'var(--text-primary, #f3f4f6)' : 'var(--border-strong, #374151)',
                            fontSize: '14px', cursor: hasPrev ? 'pointer' : 'default', fontWeight: 600,
                        }}
                    >
                        ← Anterior
                    </button>
                    <span style={{ color: 'var(--text-dimmed, #4b5563)', fontSize: '12px' }}>
                        {posIndex} / {posTotal}
                    </span>
                    <button
                        onClick={onNext} disabled={!hasNext}
                        style={{
                            background: hasNext ? 'linear-gradient(135deg, #6366f1, #8b5cf6)' : 'transparent',
                            border: 'none', borderRadius: '8px', padding: '10px 18px',
                            color: hasNext ? '#fff' : 'var(--border-strong, #374151)',
                            fontSize: '14px', cursor: hasNext ? 'pointer' : 'default', fontWeight: 600,
                        }}
                    >
                        Siguiente →
                    </button>
                </div>
            </div>
        </Card>
    );
}

/* ═══════════════════════════════════════════════════════
   PHASE 3: REPORT & RECONCILIATION (CHECK EACH ITEM)
   ═══════════════════════════════════════════════════════ */
interface EmptyResolutionChoice {
    mode: '' | 'BAJA_TOTAL' | 'TRASLADO';
    targetPositionId: string;
}

function ReportPhase({
    isMobile,
    report,
    depotPositions,
    applyingChanges,
    onApplyChanges,
    onReturnToCheck,
    onNewCheck,
}: {
    isMobile: boolean;
    report: any;
    depotPositions: any[];
    applyingChanges: boolean;
    onApplyChanges: (actions: ApplyCheckActionPayload[]) => Promise<any>;
    onReturnToCheck: () => void;
    onNewCheck: () => void;
}) {
    const [selectedTagFilter, setSelectedTagFilter] = useState<'ALL' | Tag>('ALL');
    // Explicitly checked item IDs (starts empty so nothing is applied accidentally)
    const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
    // Resolution choices for VACIA / POSICION_INCORRECTA rows
    const [emptyChoices, setEmptyChoices] = useState<Record<string, EmptyResolutionChoice>>({});
    const [confirmApplyModal, setConfirmApplyModal] = useState(false);
    const [applyResult, setApplyResult] = useState<any | null>(null);

    const allItems: any[] = report?.items || [];

    // Actionable discrepancy items
    const actionableItems = useMemo(() => {
        return allItems.filter((item: any) => {
            const d: InventoryCheckDiscrepancy | null = item.discrepancyData;
            if (!d || !d.itemId || !d.lotId) return false;
            return ['SOBRA', 'FALTA', 'MOVIDO', 'VACIA'].includes(d.actionType);
        });
    }, [allItems]);

    // Map of SOBRA items by `${itemId}:${lotId}` for smart cross-match hints on VACIA items
    const sobraByLot = useMemo(() => {
        const map = new Map<string, { posicionId: string; posicionCodigo: string; deltaPrincipal?: number | null; deltaSecundaria?: number | null }>();
        actionableItems.forEach((item: any) => {
            const d: InventoryCheckDiscrepancy = item.discrepancyData;
            if (d?.actionType === 'SOBRA' && d.itemId && d.lotId) {
                map.set(`${d.itemId}:${d.lotId}`, {
                    posicionId: item.posicionId,
                    posicionCodigo: item.posicionCodigo,
                    deltaPrincipal: d.deltaPrincipal,
                    deltaSecundaria: d.deltaSecundaria,
                });
            }
        });
        return map;
    }, [actionableItems]);

    const filteredReportItems = useMemo(() => {
        if (selectedTagFilter === 'ALL') return allItems;
        return allItems.filter((i: any) => i.tag === selectedTagFilter);
    }, [allItems, selectedTagFilter]);

    // Build payload for currently checked items
    const selectedActions = useMemo(() => {
        const list: { item: any; payload: ApplyCheckActionPayload; summaryText: string }[] = [];
        for (const item of actionableItems) {
            const d: InventoryCheckDiscrepancy = item.discrepancyData;
            if (d.applied || !checkedIds[item.id]) continue;

            if (d.actionType === 'SOBRA') {
                list.push({
                    item,
                    payload: {
                        itemId: item.id,
                        resolution: 'AJUSTE_SUMA',
                        stockItemId: d.itemId!,
                        lotId: d.lotId!,
                        qtyPrincipal: Number(d.deltaPrincipal || 0),
                        qtySecundaria: d.deltaSecundaria ?? null,
                        nota: item.notaLibre || item.observacion || null,
                    },
                    summaryText: `${item.posicionCodigo}: +${d.deltaSecundaria != null ? `${fmtNum(d.deltaSecundaria)} ${d.unidadSecundaria || 'cajas'} / ` : ''}${fmtNum(d.deltaPrincipal)} ${d.unidadPrincipal || 'kg'} (${d.itemName})`,
                });
            } else if (d.actionType === 'FALTA') {
                list.push({
                    item,
                    payload: {
                        itemId: item.id,
                        resolution: 'AJUSTE_RESTA',
                        stockItemId: d.itemId!,
                        lotId: d.lotId!,
                        qtyPrincipal: Number(d.deltaPrincipal || 0),
                        qtySecundaria: d.deltaSecundaria ?? null,
                        nota: item.notaLibre || item.observacion || null,
                    },
                    summaryText: `${item.posicionCodigo}: -${d.deltaSecundaria != null ? `${fmtNum(d.deltaSecundaria)} ${d.unidadSecundaria || 'cajas'} / ` : ''}${fmtNum(d.deltaPrincipal)} ${d.unidadPrincipal || 'kg'} (${d.itemName})`,
                });
            } else if (d.actionType === 'MOVIDO' && d.targetPositionId) {
                list.push({
                    item,
                    payload: {
                        itemId: item.id,
                        resolution: 'TRASLADO',
                        stockItemId: d.itemId!,
                        lotId: d.lotId!,
                        qtyPrincipal: Number(d.deltaPrincipal || d.systemQtyPrincipal || 0),
                        qtySecundaria: d.deltaSecundaria ?? d.systemQtySecundaria ?? null,
                        targetPositionId: d.targetPositionId,
                        nota: item.notaLibre || item.observacion || null,
                    },
                    summaryText: `Traslado ${item.posicionCodigo} → ${d.targetPositionCodigo || 'Destino'}: ${d.deltaSecundaria != null ? `${fmtNum(d.deltaSecundaria)} ${d.unidadSecundaria || 'cajas'} / ` : ''}${fmtNum(d.deltaPrincipal)} ${d.unidadPrincipal || 'kg'} (${d.itemName})`,
                });
            } else if (d.actionType === 'VACIA') {
                const choice = emptyChoices[item.id];
                if (choice?.mode === 'BAJA_TOTAL') {
                    list.push({
                        item,
                        payload: {
                            itemId: item.id,
                            resolution: 'BAJA_TOTAL',
                            stockItemId: d.itemId!,
                            lotId: d.lotId!,
                            qtyPrincipal: Number(d.systemQtyPrincipal || 0),
                            qtySecundaria: d.systemQtySecundaria ?? null,
                            nota: item.notaLibre || item.observacion || 'Posición vacía — baja por ajuste',
                        },
                        summaryText: `${item.posicionCodigo}: Baja total a 0 (-${d.systemQtySecundaria != null ? `${fmtNum(d.systemQtySecundaria)} ${d.unidadSecundaria || 'cajas'} / ` : ''}${fmtNum(d.systemQtyPrincipal)} ${d.unidadPrincipal || 'kg'}) (${d.itemName})`,
                    });
                } else if (choice?.mode === 'TRASLADO' && choice.targetPositionId) {
                    const targetPos = depotPositions.find((p: any) => p.id === choice.targetPositionId);
                    list.push({
                        item,
                        payload: {
                            itemId: item.id,
                            resolution: 'TRASLADO',
                            stockItemId: d.itemId!,
                            lotId: d.lotId!,
                            qtyPrincipal: Number(d.systemQtyPrincipal || 0),
                            qtySecundaria: d.systemQtySecundaria ?? null,
                            targetPositionId: choice.targetPositionId,
                            nota: item.notaLibre || item.observacion || 'Reubicado desde reporte de inventario',
                        },
                        summaryText: `Traslado ${item.posicionCodigo} → ${targetPos?.codigo || 'Destino'}: ${d.systemQtySecundaria != null ? `${fmtNum(d.systemQtySecundaria)} ${d.unidadSecundaria || 'cajas'} / ` : ''}${fmtNum(d.systemQtyPrincipal)} ${d.unidadPrincipal || 'kg'} (${d.itemName})`,
                    });
                }
            }
        }
        return list;
    }, [actionableItems, checkedIds, emptyChoices, depotPositions]);

    const handleConfirmApply = async () => {
        if (selectedActions.length === 0) return;
        try {
            const res = await onApplyChanges(selectedActions.map(a => a.payload));
            setApplyResult(res);
            setCheckedIds({});
            setConfirmApplyModal(false);
        } catch (e: any) {
            alert(e?.data?.message || 'Error al aplicar los cambios seleccionados.');
        }
    };

    if (!report) {
        return (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '60px' }}>
                <Spinner />
            </div>
        );
    }

    const stats = report.summary || {};
    const scopeBadges = getScopeBadges(report);
    const pendingToApplyCount = actionableItems.filter((i: any) => !i.discrepancyData?.applied).length;

    const statCards: { label: string; tagKey: 'ALL' | Tag; value: number; color: string; icon: string }[] = [
        { label: 'Todas', tagKey: 'ALL', value: stats.total || 0, color: '#a5b4fc', icon: '📊' },
        { label: 'Correctas', tagKey: 'CORRECTO', value: stats.correcto || 0, color: '#34d399', icon: '✅' },
        { label: 'Sobran', tagKey: 'SOBRA', value: stats.sobra || 0, color: '#60a5fa', icon: '📈' },
        { label: 'Faltan', tagKey: 'FALTA', value: stats.falta || 0, color: '#f59e0b', icon: '📉' },
        { label: 'Movidas', tagKey: 'MOVIDO', value: stats.movido || 0, color: '#a78bfa', icon: '🔄' },
        { label: 'Vacías', tagKey: 'POSICION_INCORRECTA', value: stats.incorrecta || 0, color: '#f87171', icon: '📭' },
        { label: 'A Chequear', tagKey: 'A_CHEQUEAR', value: stats.aChequear || 0, color: '#fbbf24', icon: '⚠️' },
        { label: 'Pendientes', tagKey: 'PENDIENTE', value: stats.pendiente || 0, color: 'var(--text-subtle, #6b7280)', icon: '⏳' },
    ];

    const handleDownloadCSV = () => {
        const dateStr = new Date(report.completedAt || report.startedAt).toLocaleDateString('es-AR').replace(/\//g, '-');
        const filename = `chequeo_inventario_${report.deposito?.nombre || 'deposito'}_${dateStr}.csv`;
        const headers = ['Posicion', 'Estado', 'Observacion', 'Nota', 'Stock Registrado', 'Aplicado'];
        const rows = (report.items || []).map((item: any) => {
            const tagLabel = TAG_CONFIG[item.tag as Tag]?.label || item.tag;
            const obs = item.observacion || '';
            const nota = item.notaLibre || '';
            const stockStr = (item.stockSnapshot || []).map((s: any) =>
                `${s.itemName || s.itemCodigo || 'Material'}${s.lotNumber ? ` (Lote: ${s.lotNumber})` : ''} - ${Number(s.qtyPrincipal)} ${s.unidadPrincipal || 'kg'}`
            ).join(' | ');
            const appliedStr = item.discrepancyData?.applied ? (item.discrepancyData.appliedSummary || 'Si') : 'No';

            return [
                `"${item.posicionCodigo}"`,
                `"${tagLabel}"`,
                `"${obs.replace(/"/g, '""')}"`,
                `"${nota.replace(/"/g, '""')}"`,
                `"${stockStr.replace(/"/g, '""')}"`,
                `"${appliedStr.replace(/"/g, '""')}"`,
            ].join(';');
        });

        const csvContent = '\uFEFF' + [headers.join(';'), ...rows].join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', filename);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    return (
        <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '14px' }}>
                <div style={{ display: 'flex', gap: '8px' }}>
                    {report.status === 'EN_PROGRESO' && (
                        <Btn small variant="secondary" onClick={onReturnToCheck}>
                            ← Seguir chequeando
                        </Btn>
                    )}
                    <Btn small variant="secondary" onClick={onNewCheck}>
                        🔄 Nuevo chequeo
                    </Btn>
                </div>
                <Btn small onClick={handleDownloadCSV} style={{ background: 'linear-gradient(135deg, #10b981, #059669)', color: '#fff' }}>
                    📥 Descargar CSV
                </Btn>
            </div>

            <PageHeader
                title="📋 Reporte de Inventario"
                subtitle={`${report.deposito?.nombre || 'Depósito'} — ${new Date(report.completedAt || report.startedAt).toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`}
            />

            {scopeBadges.length > 0 && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: '16px' }}>
                    {scopeBadges.map((b, i) => (
                        <span key={i} style={{
                            fontSize: '12px', padding: '4px 10px', borderRadius: '6px',
                            background: 'rgba(99,102,241,0.15)', color: '#a5b4fc', fontWeight: 600,
                        }}>
                            🎯 {b}
                        </span>
                    ))}
                </div>
            )}

            {/* Apply result feedback banner */}
            {applyResult && (
                <Card style={{
                    padding: '14px 16px', marginBottom: '16px',
                    border: `1px solid ${applyResult.errorCount > 0 ? 'rgba(245,158,11,0.4)' : 'rgba(52,211,153,0.4)'}`,
                    background: applyResult.errorCount > 0 ? 'rgba(245,158,11,0.08)' : 'rgba(52,211,153,0.08)',
                }}>
                    <div style={{ fontWeight: 700, fontSize: '14px', color: applyResult.errorCount > 0 ? '#fbbf24' : '#34d399', marginBottom: '6px' }}>
                        ✅ Se aplicaron {applyResult.appliedCount} movimiento(s) en el stock
                        {applyResult.errorCount > 0 ? ` (${applyResult.errorCount} con error)` : ''}.
                    </div>
                    {applyResult.results?.filter((r: any) => r.status === 'ERROR').map((r: any, idx: number) => (
                        <div key={idx} style={{ fontSize: '12px', color: '#f87171', marginTop: '4px' }}>
                            ❌ {r.posicionCodigo || r.itemId}: {r.message}
                        </div>
                    ))}
                </Card>
            )}

            {/* ── RECONCILIATION PANEL (APPLY CHANGES) ── */}
            {actionableItems.length > 0 && (
                <Card style={{ padding: '0', overflow: 'hidden', marginBottom: '20px', border: '1px solid rgba(99,102,241,0.35)' }}>
                    <div style={{
                        padding: '16px 18px',
                        background: 'rgba(99,102,241,0.08)',
                        borderBottom: '1px solid var(--border-color, #2a2d3e)',
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px',
                    }}>
                        <div>
                            <h3 style={{ color: 'var(--text-primary, #f3f4f6)', fontSize: '16px', fontWeight: 800, margin: '0 0 3px' }}>
                                ⚙️ Aplicar cambios al stock ({pendingToApplyCount} pendiente{pendingToApplyCount === 1 ? '' : 's'})
                            </h3>
                            <p style={{ color: 'var(--text-muted, #9ca3af)', fontSize: '12px', margin: 0 }}>
                                Revisá cada diferencia y tildá el check de cada cambio que quieras impactar en el stock real.
                            </p>
                        </div>
                        <Btn
                            disabled={selectedActions.length === 0 || applyingChanges}
                            onClick={() => setConfirmApplyModal(true)}
                            style={{
                                background: selectedActions.length === 0
                                    ? 'var(--border-strong, #374151)'
                                    : 'linear-gradient(135deg, #10b981, #059669)',
                                color: '#fff',
                                fontWeight: 700,
                            }}
                        >
                            {applyingChanges
                                ? 'Aplicando...'
                                : `✅ Aplicar cambios seleccionados (${selectedActions.length})`}
                        </Btn>
                    </div>

                    <div>
                        {actionableItems.map((item: any, idx: number) => {
                            const d: InventoryCheckDiscrepancy = item.discrepancyData;
                            const isApplied = Boolean(d.applied);
                            const isVacia = d.actionType === 'VACIA';
                            const choice = emptyChoices[item.id] || { mode: '', targetPositionId: '' };
                            const canCheck = !isApplied && (
                                !isVacia ||
                                choice.mode === 'BAJA_TOTAL' ||
                                (choice.mode === 'TRASLADO' && Boolean(choice.targetPositionId))
                            );
                            const isChecked = Boolean(checkedIds[item.id]) && canCheck;
                            const sobraHint = isVacia && d.itemId && d.lotId ? sobraByLot.get(`${d.itemId}:${d.lotId}`) : null;
                            const cfg = TAG_CONFIG[item.tag as Tag] || TAG_CONFIG.A_CHEQUEAR;

                            return (
                                <div
                                    key={item.id}
                                    style={{
                                        padding: '14px 18px',
                                        borderBottom: idx < actionableItems.length - 1 ? '1px solid #1f2233' : 'none',
                                        background: isChecked ? 'rgba(16,185,129,0.06)' : 'transparent',
                                        display: 'flex',
                                        gap: '12px',
                                        alignItems: 'flex-start',
                                    }}
                                >
                                    {/* Checkbox */}
                                    <div style={{ paddingTop: '2px' }}>
                                        <input
                                            type="checkbox"
                                            checked={isChecked}
                                            disabled={!canCheck}
                                            onChange={e => setCheckedIds(prev => ({ ...prev, [item.id]: e.target.checked }))}
                                            style={{ width: '18px', height: '18px', cursor: canCheck ? 'pointer' : 'not-allowed', accentColor: '#10b981' }}
                                            title={canCheck ? 'Confirmar este cambio' : (isApplied ? 'Ya aplicado' : 'Elegí primero la acción para esta posición vacía')}
                                        />
                                    </div>

                                    {/* Content */}
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '4px' }}>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                                <span style={{ fontFamily: 'monospace', fontWeight: 800, fontSize: '15px', color: '#f3f4f6' }}>
                                                    {item.posicionCodigo}
                                                </span>
                                                <span style={{
                                                    fontSize: '11px', padding: '2px 8px', borderRadius: '6px',
                                                    background: cfg.bg, color: cfg.color, border: '1px solid ' + cfg.border, fontWeight: 700,
                                                }}>
                                                    {cfg.icon} {cfg.label}
                                                </span>
                                                {isApplied && (
                                                    <span style={{
                                                        fontSize: '11px', padding: '2px 8px', borderRadius: '6px',
                                                        background: 'rgba(52,211,153,0.15)', color: '#34d399', border: '1px solid rgba(52,211,153,0.35)', fontWeight: 700,
                                                    }}>
                                                        ✅ Aplicado
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div style={{ color: '#e5e7eb', fontSize: '13px', fontWeight: 600, marginBottom: '4px' }}>
                                            {d.itemName || 'Material'}
                                            {d.lotNumber && <span style={{ color: '#a5b4fc', marginLeft: '6px' }}>• Lote {d.lotNumber}</span>}
                                            {d.supplierName && <span style={{ color: '#6ee7b7', marginLeft: '6px' }}>• {d.supplierName}</span>}
                                        </div>

                                        {/* Proposed action */}
                                        {isApplied ? (
                                            <div style={{ fontSize: '12px', color: '#34d399' }}>
                                                {d.appliedSummary || 'Movimiento aplicado'}
                                            </div>
                                        ) : (
                                            <>
                                                {d.actionType === 'SOBRA' && (
                                                    <div style={{ fontSize: '12px', color: '#60a5fa', fontWeight: 600 }}>
                                                        → Ajuste suma: +{d.deltaSecundaria != null ? `${fmtNum(d.deltaSecundaria)} ${d.unidadSecundaria || 'cajas'} / ` : ''}{fmtNum(d.deltaPrincipal)} {d.unidadPrincipal || 'kg'}
                                                    </div>
                                                )}
                                                {d.actionType === 'FALTA' && (
                                                    <div style={{ fontSize: '12px', color: '#f59e0b', fontWeight: 600 }}>
                                                        → Ajuste resta: -{d.deltaSecundaria != null ? `${fmtNum(d.deltaSecundaria)} ${d.unidadSecundaria || 'cajas'} / ` : ''}{fmtNum(d.deltaPrincipal)} {d.unidadPrincipal || 'kg'}
                                                    </div>
                                                )}
                                                {d.actionType === 'MOVIDO' && (
                                                    <div style={{ fontSize: '12px', color: '#a78bfa', fontWeight: 600 }}>
                                                        → Traslado interno: {item.posicionCodigo} → {d.targetPositionCodigo} ({d.deltaSecundaria != null ? `${fmtNum(d.deltaSecundaria)} ${d.unidadSecundaria || 'cajas'} / ` : ''}{fmtNum(d.deltaPrincipal)} {d.unidadPrincipal || 'kg'})
                                                    </div>
                                                )}
                                                {isVacia && (
                                                    <div style={{ marginTop: '8px' }}>
                                                        {sobraHint && (
                                                            <div style={{
                                                                fontSize: '12px', color: '#fbbf24', background: 'rgba(251,191,36,0.1)',
                                                                border: '1px solid rgba(251,191,36,0.25)', borderRadius: '6px',
                                                                padding: '6px 10px', marginBottom: '8px',
                                                                display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px',
                                                            }}>
                                                                <span>💡 Este mismo lote tuvo sobrante en <strong>{sobraHint.posicionCodigo}</strong>. ¿Se movió allí?</span>
                                                                <button
                                                                    onClick={() => setEmptyChoices(prev => ({
                                                                        ...prev,
                                                                        [item.id]: { mode: 'TRASLADO', targetPositionId: sobraHint.posicionId },
                                                                    }))}
                                                                    style={{
                                                                        background: 'rgba(251,191,36,0.2)', border: '1px solid rgba(251,191,36,0.4)',
                                                                        color: '#fde68a', borderRadius: '6px', padding: '3px 8px', fontSize: '11px', fontWeight: 700, cursor: 'pointer',
                                                                    }}
                                                                >
                                                                    Usar pos. {sobraHint.posicionCodigo}
                                                                </button>
                                                            </div>
                                                        )}

                                                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                                                            <select
                                                                value={choice.mode}
                                                                onChange={e => {
                                                                    const mode = e.target.value as EmptyResolutionChoice['mode'];
                                                                    setEmptyChoices(prev => ({
                                                                        ...prev,
                                                                        [item.id]: { mode, targetPositionId: mode === 'TRASLADO' ? (prev[item.id]?.targetPositionId || '') : '' },
                                                                    }));
                                                                    if (!mode) {
                                                                        setCheckedIds(prev => ({ ...prev, [item.id]: false }));
                                                                    }
                                                                }}
                                                                style={{
                                                                    background: 'var(--bg-primary, #0f1117)', border: '1px solid var(--border-strong, #374151)',
                                                                    borderRadius: '8px', padding: '7px 10px', color: '#f3f4f6', fontSize: '12px', colorScheme: 'dark',
                                                                }}
                                                            >
                                                                <option value="">— Elegir qué hacer con este faltante —</option>
                                                                <option value="BAJA_TOTAL">🗑️ Dar de baja a 0 (Consumo / Faltante real)</option>
                                                                <option value="TRASLADO">🔄 Trasladar a otra posición</option>
                                                            </select>

                                                            {choice.mode === 'TRASLADO' && (
                                                                <select
                                                                    value={choice.targetPositionId}
                                                                    onChange={e => setEmptyChoices(prev => ({
                                                                        ...prev,
                                                                        [item.id]: { mode: 'TRASLADO', targetPositionId: e.target.value },
                                                                    }))}
                                                                    style={{
                                                                        background: 'var(--bg-primary, #0f1117)', border: '1px solid #a78bfa',
                                                                        borderRadius: '8px', padding: '7px 10px', color: '#f3f4f6', fontSize: '12px', colorScheme: 'dark',
                                                                    }}
                                                                >
                                                                    <option value="">— Elegir posición destino —</option>
                                                                    {depotPositions
                                                                        .filter((p: any) => p.id !== item.posicionId)
                                                                        .map((p: any) => (
                                                                            <option key={p.id} value={p.id}>{p.codigo}</option>
                                                                        ))}
                                                                </select>
                                                            )}
                                                        </div>
                                                    </div>
                                                )}
                                            </>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </Card>
            )}

            {/* Stats Filter Grid */}
            <div style={{
                display: 'grid',
                gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)',
                gap: '10px', marginBottom: '20px',
            }}>
                {statCards.map((s) => {
                    const isSelected = selectedTagFilter === s.tagKey;
                    return (
                        <Card
                            key={s.label}
                            onClick={() => setSelectedTagFilter(s.tagKey)}
                            style={{
                                padding: '12px', textAlign: 'center', cursor: 'pointer',
                                border: `2px solid ${isSelected ? s.color : 'var(--border-color, #2a2d3e)'}`,
                                background: isSelected ? 'var(--bg-hover-row, rgba(255,255,255,0.03))' : 'var(--bg-secondary, #1a1d2e)',
                            }}
                        >
                            <div style={{ fontSize: '18px', marginBottom: '2px' }}>{s.icon}</div>
                            <div style={{ color: s.color, fontSize: '22px', fontWeight: 800 }}>{s.value}</div>
                            <div style={{ color: isSelected ? '#f3f4f6' : 'var(--text-subtle, #6b7280)', fontSize: '11px', fontWeight: 600 }}>
                                {s.label}
                            </div>
                        </Card>
                    );
                })}
            </div>

            {/* Position details list */}
            {filteredReportItems.length > 0 ? (
                <Card style={{ padding: '0', overflow: 'hidden' }}>
                    <div style={{
                        padding: '14px 16px', borderBottom: '1px solid var(--border-color, #2a2d3e)',
                        background: 'var(--bg-alt-row, rgba(255,255,255,0.02))',
                        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                    }}>
                        <h3 style={{ color: 'var(--text-primary, #f3f4f6)', fontSize: '15px', fontWeight: 700, margin: 0 }}>
                            📌 Detalle de Posiciones ({filteredReportItems.length})
                        </h3>
                        <span style={{ fontSize: '12px', color: 'var(--text-muted, #9ca3af)' }}>
                            Filtro: <strong>{statCards.find(s => s.tagKey === selectedTagFilter)?.label}</strong>
                        </span>
                    </div>
                    {filteredReportItems.map((item: any, i: number) => {
                        const cfg = TAG_CONFIG[item.tag as Tag] || TAG_CONFIG.PENDIENTE;
                        return (
                            <div key={item.id || i} style={{
                                padding: '14px 16px', borderBottom: i < filteredReportItems.length - 1 ? '1px solid #1f2233' : 'none',
                            }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                                    <span style={{ color: '#f3f4f6', fontFamily: 'monospace', fontWeight: 700, fontSize: '15px' }}>
                                        {item.posicionCodigo}
                                    </span>
                                    <span style={{
                                        fontSize: '11px', padding: '3px 8px', borderRadius: '6px',
                                        background: cfg.bg, color: cfg.color, border: '1px solid ' + cfg.border, fontWeight: 600,
                                    }}>
                                        {cfg.icon} {cfg.label}
                                    </span>
                                </div>
                                {item.observacion && (
                                    <div style={{ color: '#fbbf24', fontSize: '13px', fontWeight: 600, marginBottom: '2px' }}>
                                        📌 {item.observacion}
                                    </div>
                                )}
                                {item.notaLibre && (
                                    <div style={{ color: '#d1d5db', fontSize: '12px', fontStyle: 'italic', marginBottom: '4px' }}>
                                        💬 {item.notaLibre}
                                    </div>
                                )}
                                {item.stockSnapshot && item.stockSnapshot.length > 0 ? (
                                    <div style={{ marginTop: '6px', fontSize: '12px', color: 'var(--text-muted, #9ca3af)', background: 'var(--bg-primary, #0f1117)', padding: '6px 10px', borderRadius: '6px' }}>
                                        <strong>Stock en sistema:</strong> {item.stockSnapshot.map((s: any) =>
                                            `${s.itemName || s.itemCodigo || 'Material'}${s.lotNumber ? ` (Lote: ${s.lotNumber})` : ''}${s.supplierName ? ` [${s.supplierName}]` : ''} — ${s.qtySecundaria != null && Number(s.qtySecundaria) > 0 ? `${fmtNum(s.qtySecundaria)} ${s.unidadSecundaria || 'cajas'} / ` : ''}${fmtNum(s.qtyPrincipal)} ${s.unidadPrincipal || 'kg'}`
                                        ).join(' | ')}
                                    </div>
                                ) : (
                                    <div style={{ marginTop: '4px', fontSize: '11px', color: 'var(--text-subtle, #6b7280)' }}>
                                        <em>Sin stock registrado en sistema</em>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </Card>
            ) : (
                <Card style={{ padding: '40px', textAlign: 'center' }}>
                    <div style={{ fontSize: '32px', marginBottom: '8px' }}>🔍</div>
                    <p style={{ color: 'var(--text-muted, #9ca3af)', margin: 0 }}>
                        No hay posiciones con estado "{statCards.find(s => s.tagKey === selectedTagFilter)?.label}"
                    </p>
                </Card>
            )}

            {/* Final Confirmation Modal before Applying Changes */}
            {confirmApplyModal && (
                <div style={{
                    position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.75)', zIndex: 1000,
                    display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px',
                }}>
                    <Card style={{ padding: '24px', maxWidth: '520px', width: '100%', maxHeight: '85vh', overflowY: 'auto' }}>
                        <h3 style={{ color: '#f3f4f6', margin: '0 0 8px', fontSize: '18px' }}>
                            ⚠️ Confirmar movimientos en stock real
                        </h3>
                        <p style={{ color: '#9ca3af', fontSize: '13px', margin: '0 0 14px' }}>
                            Se ejecutarán los siguientes <strong>{selectedActions.length}</strong> movimiento(s) auditados:
                        </p>
                        <div style={{
                            display: 'flex', flexDirection: 'column', gap: '8px',
                            background: 'var(--bg-primary, #0f1117)', border: '1px solid var(--border-color, #2a2d3e)',
                            borderRadius: '10px', padding: '12px', marginBottom: '18px', maxHeight: '40vh', overflowY: 'auto',
                        }}>
                            {selectedActions.map((a, idx) => (
                                <div key={idx} style={{ fontSize: '13px', color: '#e5e7eb', borderBottom: idx < selectedActions.length - 1 ? '1px solid #1f2233' : 'none', paddingBottom: '6px' }}>
                                    • {a.summaryText}
                                </div>
                            ))}
                        </div>
                        <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                            <Btn variant="secondary" onClick={() => setConfirmApplyModal(false)} disabled={applyingChanges}>
                                Cancelar
                            </Btn>
                            <Btn
                                onClick={handleConfirmApply}
                                disabled={applyingChanges}
                                style={{ background: 'linear-gradient(135deg, #10b981, #059669)', color: '#fff' }}
                            >
                                {applyingChanges ? 'Aplicando...' : 'Sí, aplicar movimientos'}
                            </Btn>
                        </div>
                    </Card>
                </div>
            )}
        </>
    );
}
