import { useState, useMemo, useEffect } from 'react';
import { 
    useGetStockQuery, 
    useQuickAddStockMutation, 
    useDeleteStockMutation,
    useAdjustStockMutation,
    useReassignBatchMutation,
    useLazyCheckBatchQuery,
    useUpdateBatchObservationsMutation,
} from '../../features/warehouse/stock/api/stock.api';
import { useDespachoDirectoMutation } from '../../features/warehouse/remitosSalida/api/remitos-salida.api';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useGetDepotsQuery } from '../../features/warehouse/deposito/api/deposito.api';
import { useGetItemsQuery, useGetItemCategoriesQuery } from '../../features/warehouse/materiales/api/items.api';
import { useGetPartnersQuery } from '../../features/config/partners/api/partners.api';
import { PageHeader, Select, SearchSelect, Spinner, Btn, Modal, Input, EditableCell, useIsMobile, HelpTooltip, Card, Table } from '../../shared/ui';
import { CreateItemDialog } from '../../features/warehouse/materiales/components/CreateItemDialog';
import { CreatePartnerDialog } from '../../features/config/CreatePartnerDialog';
import { useSelector } from 'react-redux';
import { selectCurrentUser, selectAllowedDepots, selectUserSector } from '../../entities/auth/model/authSlice';
import { matchesSearch } from '../../shared/utils/search';

interface DebouncedSearchInputProps {
    value: string;
    onChange: (val: string) => void;
    delay?: number;
    label?: string;
    placeholder?: string;
}

function DebouncedSearchInput({ value, onChange, delay = 300, ...props }: DebouncedSearchInputProps) {
    const [localValue, setLocalValue] = useState(value);

    useEffect(() => {
        setLocalValue(value);
    }, [value]);

    useEffect(() => {
        const handler = setTimeout(() => {
            onChange(localValue);
        }, delay);
        return () => clearTimeout(handler);
    }, [localValue, onChange, delay]);

    return (
        <Input
            {...props}
            value={localValue}
            onChange={setLocalValue}
        />
    );
}

const EMPTY_STOCK: any[] = [];

export default function StockPage() {
    const user = useSelector(selectCurrentUser);
    const sector = useSelector(selectUserSector);
    const allowedDepots = useSelector(selectAllowedDepots);
    const roleStr = user?.role?.toUpperCase() || '';
    const sectorStr = sector?.toUpperCase() || '';
    const isAdmin = roleStr === 'ADMIN';
    const isSupervisor = roleStr === 'SUPERVISOR';
    const canAdjust = isAdmin || (isSupervisor && sectorStr === 'DEPOSITO');
    const isMobile = useIsMobile();
    const navigate = useNavigate();

    const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
        return (sessionStorage.getItem('stockViewMode') as 'grid' | 'list') || (isMobile ? 'list' : 'grid');
    });
    const [detailGroupId, setDetailGroupId] = useState<string | null>(null);

    useEffect(() => {
        sessionStorage.setItem('stockViewMode', viewMode);
    }, [viewMode]);

    const [depotId, setDepotId] = useState<string>(() => sessionStorage.getItem('selectedDepotId') || '');
    const [positionId, setPositionId] = useState<string>('');
    const [searchTerm, setSearchTerm] = useState<string>('');
    const [expandedMaterials, setExpandedMaterials] = useState<string[]>([]);
    const [deletingKeys, setDeletingKeys] = useState<string[]>([]);

    const [searchParams, setSearchParams] = useSearchParams();
    
    useEffect(() => {
        if (depotId) sessionStorage.setItem('selectedDepotId', depotId);
    }, [depotId]);

    // Clear position when depot changes
    useEffect(() => {
        setPositionId('');
    }, [depotId]);

    // Handle search parameter from URL
    useEffect(() => {
        const q = searchParams.get('q');
        if (q) setSearchTerm(q);
    }, [searchParams]);

    // Handle Quick Add trigger from global Header
    useEffect(() => {
        if (searchParams.get('qa') === '1') {
            setQuickAddModal(true);
            const newParams = new URLSearchParams(searchParams);
            newParams.delete('qa');
            setSearchParams(newParams, { replace: true });
        }
    }, [searchParams]);

    const toggleMaterial = (id: string, e?: React.MouseEvent) => {
        if(e) e.stopPropagation();
        setExpandedMaterials(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
    };

    const { data: rawDepots = [] } = useGetDepotsQuery();
    const depots = useMemo(() => {
        // If allowedDepots is null, it's an admin (see all active)
        // If it's an array, filter by it
        const active = rawDepots.filter((d: any) => d.activo !== false);
        if (!allowedDepots) return active;
        return active.filter((d: any) => allowedDepots.includes(d.id));
    }, [rawDepots, allowedDepots]);

    useEffect(() => {
        // Only auto-select if no manual selection exists in session OR if stored selection is no longer available
        if (!depotId && depots.length === 1) {
            setDepotId(depots[0].id);
        }
    }, [depots, depotId]);

    const { data: rawItems = [] } = useGetItemsQuery({});
    const items = useMemo(() => rawItems.filter((it: any) => it.activo !== false), [rawItems]);
    const { data: rawPartners = [] } = useGetPartnersQuery({});
    const partners = useMemo(() => rawPartners.filter((p: any) => p.activo !== false), [rawPartners]);
    useGetItemCategoriesQuery(depotId || '', { skip: !depotId });
    const [quickAddStock, { isLoading: isQuickAdding }] = useQuickAddStockMutation();
    const [deleteStock] = useDeleteStockMutation();

    const [quickAddModal, setQuickAddModal] = useState(false);
    const [qaDepot, setQaDepot] = useState('');
    const [qaPosition, setQaPosition] = useState('');
    const [qaItem, setQaItem] = useState('');
    const [qaSupplier, setQaSupplier] = useState('');
    const [qaLot, setQaLot] = useState('');
    const [qaPrincipal, setQaPrincipal] = useState('');
    const [qaSecundaria, setQaSecundaria] = useState('');

    useEffect(() => {
        if (quickAddModal && !qaDepot) {
            if (depotId) setQaDepot(depotId);
            else if (depots.length === 1) setQaDepot(depots[0].id);
        }
    }, [quickAddModal, qaDepot, depotId, depots]);

    const [createItemModal, setCreateItemModal] = useState(false);
    const [editItemTarget, setEditItemTarget] = useState<any>(null);
    const [createPartnerModal, setCreatePartnerModal] = useState(false);

    const [adjustStock] = useAdjustStockMutation();
    const [reassignBatch] = useReassignBatchMutation();
    const [checkBatch] = useLazyCheckBatchQuery();
    const [updateBatchObservations] = useUpdateBatchObservationsMutation();
    const [despachoDirecto] = useDespachoDirectoMutation();

    const [obsModal, setObsModal] = useState({ open: false, batchId: '', text: '' });
    const [obsSaving, setObsSaving] = useState(false);

    // Despacho Directo state
    const [despachoModal, setDespachoModal] = useState(false);
    const [despachoEntry, setDespachoEntry] = useState<any>(null);
    const [despachoQty, setDespachoQty] = useState('');
    const [despachoQtySec, setDespachoQtySec] = useState('');
    const [despachoClient, setDespachoClient] = useState('');
    const [despachoClientName, setDespachoClientName] = useState('');
    const [despachoNewClient, setDespachoNewClient] = useState(false);
    const [despachoFecha, setDespachoFecha] = useState(new Date().toISOString().split('T')[0]);
    const [despachoSaving, setDespachoSaving] = useState(false);

    const clientOptions = useMemo(() => [
        ...(isAdmin ? [{ value: '__new__', label: '+ Nuevo cliente' }] : []),
        ...partners.filter((p: any) => p.type === 'CLIENT' || p.type === 'BOTH').map((p: any) => ({ value: p.id, label: p.name }))
    ], [partners, isAdmin]);

    const openDespacho = (entry: any) => {
        setDespachoEntry(entry);
        setDespachoQty('');
        setDespachoQtySec('');
        setDespachoClient('');
        setDespachoClientName('');
        setDespachoNewClient(false);
        setDespachoFecha(new Date().toISOString().split('T')[0]);
        setDespachoModal(true);
    };

    const handleDespachoQtySecChange = (valStr: string) => {
        setDespachoQtySec(valStr);
        if (!despachoEntry) return;

        const secNum = parseFloat(valStr.replace(',', '.'));
        const maxSec = Number(despachoEntry.qtySecundaria || 0);
        const maxPrinc = Number(despachoEntry.qtyPrincipal || 0);
        let ratio: number | null = null;
        const kpc = despachoEntry.batch?.item?.kilosPorCaja;
        if (kpc != null && Number(kpc) > 0) {
            ratio = Number(kpc);
        } else if (maxSec > 0 && maxPrinc > 0) {
            ratio = maxPrinc / maxSec;
        }

        if (!isNaN(secNum) && secNum > 0) {
            if (maxSec > 0 && Math.abs(secNum - maxSec) < 0.001 && maxPrinc > 0) {
                setDespachoQty(String(maxPrinc));
            } else if (ratio != null) {
                const calculated = Math.round(secNum * ratio * 100) / 100;
                setDespachoQty(String(calculated));
            }
        } else if (!valStr.trim()) {
            setDespachoQty('');
        }
    };

    const handleDespachoSubmit = async () => {
        if (!despachoEntry || !despachoQty) return;
        if (!despachoClient && !despachoClientName) { alert('Seleccioná un cliente'); return; }
        setDespachoSaving(true);
        try {
            const result = await despachoDirecto({
                fecha: despachoFecha,
                clientId: despachoNewClient ? undefined : despachoClient,
                clientName: despachoNewClient ? despachoClientName : undefined,
                depositoId: despachoEntry.depositoId || depotId,
                posicionId: despachoEntry.posicionId,
                itemId: despachoEntry.batch.item.id,
                lotId: despachoEntry.lotId,
                qtyPrincipal: Number(despachoQty),
                qtySecundaria: despachoQtySec ? Number(despachoQtySec) : undefined,
            }).unwrap();
            alert(`✅ Despachado. Remito: ${result.numero}`);
            setDespachoModal(false);
        } catch (e: any) {
            alert(e?.data?.message || 'Error al despachar');
        } finally {
            setDespachoSaving(false);
        }
    };

    const handleAdjustQty = async (entry: any, newValue: string, field: 'principal' | 'secundaria') => {
        const newQty = Number(newValue);
        if (isNaN(newQty) || newQty < 0) { alert('Valor inválido'); return; }
        const currentQty = field === 'principal' ? Number(entry.qtyPrincipal) : Number(entry.qtySecundaria || 0);
        const diff = Math.round((newQty - currentQty) * 1000) / 1000;
        if (diff === 0) return;
        try {
            await adjustStock({
                depositoId: entry.depositoId || depotId,
                posicionId: entry.posicionId,
                itemId: entry.batch?.item?.id || entry.itemId,
                lotId: entry.lotId || entry.batch?.id,
                qtyPrincipal: field === 'principal' ? diff : 0,
                qtySecundaria: field === 'secundaria' ? diff : null,
                fecha: new Date().toISOString(),
                observaciones: `Ajuste manual: ${currentQty} → ${newQty} (${field === 'principal' ? entry.batch?.item?.unidadPrincipal : entry.batch?.item?.unidadSecundaria})`,
            }).unwrap();
        } catch (e: any) { alert(e?.data?.message || 'Error al ajustar'); }
    };

    const handleReassignBatch = async (entry: any, newLotNumber: string) => {
        if (!newLotNumber.trim()) return;
        if (newLotNumber === entry.batch?.lotNumber) return;
        const entryDepotId = entry.depositoId || depotId;
        try {
            const result = await checkBatch({ itemId: entry.batch?.item?.id || entry.itemId, lotNumber: newLotNumber, supplierId: entry.batch?.supplier?.id }).unwrap();
            if (result.exists) {
                if (!window.confirm(`La partida "${newLotNumber}" ya existe. ¿Querés fusionar el stock con esa partida?`)) return;
            } else {
                if (!window.confirm(`La partida "${newLotNumber}" no existe. Se va a crear una nueva. ¿Continuar?`)) return;
            }
            await reassignBatch({
                depositoId: entryDepotId,
                posicionId: entry.posicionId,
                itemId: entry.batch?.item?.id || entry.itemId,
                currentLotId: entry.lotId || entry.batch?.id,
                newLotNumber: newLotNumber.trim(),
                fecha: new Date().toISOString(),
            }).unwrap();
        } catch (e: any) { alert(e?.data?.message || 'Error al reasignar partida'); }
    };

    const handleUpdateObs = async () => {
        setObsSaving(true);
        try {
            await updateBatchObservations({ id: obsModal.batchId, observaciones: obsModal.text }).unwrap();
            setObsModal({ open: false, batchId: '', text: '' });
        } catch (e: any) { alert(e?.data?.message || 'Error al guardar observación'); }
        setObsSaving(false);
    };

    const qaFilteredItems = useMemo(() => {
        if (!qaSupplier) return items;
        return items.filter((i: any) => i.supplierId === qaSupplier);
    }, [items, qaSupplier]);

    const supplierOptions = useMemo(() =>
        partners.filter((p: any) => p.type === 'SUPPLIER' || p.type === 'BOTH').map((p: any) => ({ value: p.id, label: p.name }))
    , [partners]);

    const qaSelectedItem = useMemo(() => items.find((i: any) => i.id === qaItem), [items, qaItem]);

    const handleQaSecundariaChange = (val: string) => {
        setQaSecundaria(val);
        const kpc = qaSelectedItem?.kilosPorCaja;
        if (kpc != null && Number(kpc) > 0) {
            const num = parseFloat(val.replace(',', '.'));
            if (!isNaN(num) && num > 0) {
                setQaPrincipal(String(Math.round(num * Number(kpc) * 100) / 100));
            }
        }
    };

    const handleQuickAddSubmit = async () => {
        if (isQuickAdding) return;
        const effectiveQaDepot = qaDepot || (depots.length === 1 ? depots[0].id : '');
        if (!effectiveQaDepot || !qaPosition || !qaItem || !qaSupplier || !qaLot || !qaPrincipal) {
            alert('Completá todos los campos obligatorios.');
            return;
        }
        try {
            await quickAddStock({
                depositoId: effectiveQaDepot, posicionId: qaPosition, itemId: qaItem, supplierId: qaSupplier,
                lotNumber: qaLot, qtyPrincipal: Number(qaPrincipal), qtySecundaria: qaSecundaria ? Number(qaSecundaria) : undefined,
                fecha: new Date().toISOString()
            }).unwrap();
            setQuickAddModal(false);
            setQaItem(''); setQaLot(''); setQaPrincipal(''); setQaSecundaria('');
        } catch (e: any) { alert(e?.data?.message || 'Error en adición rápida'); }
    };

    const getEntryKey = (entry: any) => `${entry.depositoId || depotId}-${entry.posicionId}-${entry.batch.item.id}-${entry.lotId}`;

    const handleDeleteLine = async (entry: any) => {
        if (!window.confirm(`¿Eliminar esta línea de stock (${entry.qtyPrincipal} ${entry.batch.item.unidadPrincipal})?`)) return;
        const key = getEntryKey(entry);
        setDeletingKeys(prev => [...prev, key]);
        try {
            await deleteStock({
                depositoId: entry.depositoId || depotId,
                posicionId: entry.posicionId,
                itemId: entry.batch.item.id,
                lotId: entry.lotId,
                fecha: new Date().toISOString()
            }).unwrap();
        } catch (e: any) { 
            alert(e?.data?.message || 'Error al eliminar línea de stock'); 
            setDeletingKeys(prev => prev.filter(k => k !== key));
        }
    };

    const { data: rawStock = EMPTY_STOCK, isFetching, isLoading } = useGetStockQuery({ 
        depotId: depotId || undefined,
        positionId: positionId || undefined
    }, { skip: !depotId });

    useEffect(() => {
        setDeletingKeys([]);
    }, [rawStock]);

    const { groupedData, generalMetrics } = useMemo(() => {
        const general = { kilos: 0, units: 0, positions: new Set<string>() };
        if (!rawStock.length) return { groupedData: [], generalMetrics: null };
        const groups: Record<string, any> = {};

        const filteredStock = rawStock.filter((entry: any) =>
            matchesSearch(
                searchTerm,
                entry.batch?.item?.descripcion,
                entry.batch?.item?.codigoInterno,
                entry.batch?.lotNumber,
                entry.containerNumber,
                entry.remitoNumero,
                entry.batch?.supplier?.name,
                entry.batch?.item?.supplier?.name,
                entry.posicion?.codigo,
                entry.batch?.item?.category?.nombre,
                entry.batch?.item?.categoria,
                entry.batch?.observaciones
            )
        );

        filteredStock.forEach((entry: any) => {
            const itemId = entry.batch?.item?.id;
            if (!itemId) return;
            general.kilos += Number(entry.qtyPrincipal || 0);
            if (entry.qtySecundaria) general.units += Number(entry.qtySecundaria);
            if (entry.posicionId) general.positions.add(entry.posicionId);

            if (!groups[itemId]) {
                groups[itemId] = {
                    item: entry.batch.item,
                    supplier: entry.batch.supplier,
                    entries: [],
                    minLotNumber: entry.batch.lotNumber,
                    metrics: { kilos: 0, units: 0 },
                    containersMap: new Map<string, string>(),
                };
            }
            groups[itemId].entries.push(entry);
            groups[itemId].metrics.kilos += Number(entry.qtyPrincipal || 0);
            if (entry.qtySecundaria) groups[itemId].metrics.units += Number(entry.qtySecundaria);
            if (entry.containerNumber) {
                const fechaKey = entry.remitoFecha || '9999-12-31';
                const prevFecha = groups[itemId].containersMap.get(entry.containerNumber);
                if (!prevFecha || fechaKey < prevFecha) {
                    groups[itemId].containersMap.set(entry.containerNumber, fechaKey);
                }
            }
            
            // FIFO Logic: smallest lot number is oldest
            if (entry.batch.lotNumber < groups[itemId].minLotNumber) {
                groups[itemId].minLotNumber = entry.batch.lotNumber;
            }
        });

        const sortedGroups = Object.values(groups).map((g: any) => {
            const containers = Array.from(g.containersMap.entries() as Iterable<[string, string]>)
                .sort((a, b) => (a[1] !== b[1] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])))
                .map(([code]) => code);

            g.entries.sort((a: any, b: any) => {
                const dateA = a.remitoFecha || '9999-12-31';
                const dateB = b.remitoFecha || '9999-12-31';
                if (dateA !== dateB) return dateA.localeCompare(dateB);
                const ordA = a.batch?.consumptionOrder ?? Number.MAX_SAFE_INTEGER;
                const ordB = b.batch?.consumptionOrder ?? Number.MAX_SAFE_INTEGER;
                if (ordA !== ordB) return ordA - ordB;
                return String(a.batch?.lotNumber || '').localeCompare(String(b.batch?.lotNumber || ''), undefined, { numeric: true });
            });

            return { ...g, containers };
        });

        return {
            groupedData: sortedGroups.sort((a: any, b: any) => a.item.descripcion.localeCompare(b.item.descripcion)),
            generalMetrics: { ...general, positionsCount: general.positions.size }
        };
    }, [rawStock, searchTerm]);

    const detailGroup = useMemo(() => groupedData.find((g: any) => g.item.id === detailGroupId), [groupedData, detailGroupId]);

    return (
        <div style={{ 
            padding: isMobile ? '12px' : '24px', 
            maxWidth: '1400px', 
            margin: '0 auto',
            boxSizing: 'border-box',
            width: '100%',
            overflowX: 'hidden'
        }}>
            <style>{`
                .stock-grid { 
                    column-width: ${isMobile ? '100%' : '360px'}; 
                    column-gap: 12px; 
                    margin-top: 12px; 
                }
                .material-card { 
                    background: var(--bg-secondary, #1a1d2e); 
                    border: 1px solid var(--border-color, #2a2d3e); 
                    border-radius: 12px; 
                    overflow: hidden; 
                    display: inline-block; 
                    width: 100%;
                    margin-bottom: 12px;
                    cursor: pointer;
                    transition: transform 0.15s, border-color 0.15s;
                    break-inside: avoid;
                }
                .material-card:hover { transform: translateY(-2px); border-color: #6366f1; }
                .material-header { padding: 14px 16px; background: var(--bg-alt-row, rgba(255,255,255,0.01)); }
                .material-title-line { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
                .positions-table { width: 100%; border-collapse: collapse; font-size: 13px; }
                .positions-table th { text-align: left; padding: 10px 8px; color: var(--text-muted, #9ca3af); font-weight: 700; border-bottom: 1px solid var(--border-color, #2a2d3e); background: var(--bg-alt-row, rgba(0,0,0,0.2)); text-transform: uppercase; font-size: 10px; letter-spacing: 0.05em; }
                .positions-table td { padding: 8px; border-bottom: 1px solid var(--border-color, #23263a); }
                .metrics-banner { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; padding: 12px; background: rgba(99, 102, 241, 0.05); border: 1px solid var(--border-color, #2a2d3e); border-radius: 12px; margin-bottom: 12px; }
                .custom-scrollbar::-webkit-scrollbar { width: 6px; }
                .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
                .custom-scrollbar::-webkit-scrollbar-thumb { background: var(--border-color, #2a2d3e); border-radius: 10px; }
                .hoverable-row:hover { background: rgba(99, 102, 241, 0.05); }
            `}</style>

            <PageHeader title="Gestión de Stock" subtitle="Inventario físico y posiciones" hideTitleOnMobile />

            <div style={{ display: 'flex', flexDirection: 'row', gap: '8px', marginBottom: '16px', alignItems: 'flex-end' }}>
                <Select
                    label="Depósito"
                    value={depotId}
                    onChange={setDepotId}
                    disabled={!isAdmin && depots.length === 1}
                    options={[{ value: '', label: 'Seleccionar depósito...' }, ...depots.map((d: any) => ({ value: d.id, label: d.nombre }))]}
                    style={{ flex: isMobile ? '1' : '0 0 200px' }}
                />
                <div style={{ flex: 2, display: 'flex', gap: '8px', alignItems: 'flex-end' }}>
                    <div style={{ flex: 1 }}>
                        <DebouncedSearchInput
                            label="Búsqueda Rápida"
                            placeholder="Buscar..."
                            value={searchTerm}
                            onChange={setSearchTerm}
                        />
                    </div>
                    <div style={{ flex: 1 }}>
                        <SearchSelect
                            label="Posición"
                            value={positionId}
                            onChange={setPositionId}
                            options={[{ value: '', label: 'Todas las posiciones' }, ...(depots.find((d: any) => d.id === depotId)?.positions || []).filter((p: any) => p.activo).map((p: any) => ({ value: p.id, label: p.codigo }))] }
                            placeholder="Buscar posición..."
                        />
                    </div>
                    {!isMobile && canAdjust && (
                        <Btn 
                            onClick={() => setQuickAddModal(true)} 
                            style={{ height: '38px', width: '38px', padding: 0, minWidth: '38px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}
                            title="Adición Rápida"
                        >+</Btn>
                    )}
                    <Btn 
                        onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
                        variant="secondary"
                        style={{ height: '38px', width: '38px', padding: 0, minWidth: '38px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}
                        title={viewMode === 'grid' ? 'Vista Lista' : 'Vista Cuadrícula'}
                    >
                        {viewMode === 'grid' ? '📋' : '🔲'}
                    </Btn>
                </div>
            </div>

            {!isFetching && generalMetrics && rawStock.length > 0 && (
                <div className="metrics-banner" style={{ gridTemplateColumns: '1fr 1fr' }}>
                    <div className="metric-item">
                        <div style={{ fontSize: '10px', color: 'var(--text-muted, #9ca3af)', textTransform: 'uppercase', fontWeight: 600 }}>Total Kilos</div>
                        <div style={{ fontSize: '18px', color: '#6366f1', fontWeight: 800 }}>{generalMetrics.kilos.toLocaleString('es-AR', { minimumFractionDigits: 1 })} <small style={{fontSize:'10px'}}>kg</small></div>
                    </div>
                    <div className="metric-item">
                        <div style={{ fontSize: '10px', color: 'var(--text-muted, #9ca3af)', textTransform: 'uppercase', fontWeight: 600 }}>Total Unidades</div>
                        <div style={{ fontSize: '18px', color: '#10b981', fontWeight: 800 }}>{generalMetrics.units.toLocaleString('es-AR')} <small style={{fontSize:'10px'}}>un</small></div>
                    </div>
                </div>
            )}

            {isLoading ? (
                <div style={{ textAlign: 'center', padding: '100px' }}><Spinner /></div>
            ) : (
                viewMode === 'grid' ? (
                    <div className="stock-grid">
                        {groupedData.map((group) => {
                            const isExpanded = expandedMaterials.includes(group.item.id);
                            const categoryName = group.item.category?.nombre || group.item.categoria || '';
                            const titleText = `${categoryName ? `${categoryName} - ` : ''}${group.item.descripcion}`.toLowerCase();
                            const subTitleText = (group.supplier?.name || 'Sin proveedor').toLowerCase();

                            return (
                                <div key={group.item.id} className="material-card" onClick={() => toggleMaterial(group.item.id)}>
                                    <div className="material-header">
                                        <div className="material-title-line">
                                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', flex: 1 }}>
                                                <span style={{ 
                                                    color: '#6366f1', fontSize: '18px', paddingTop: '2px',
                                                    transition: 'transform 0.2s', 
                                                    transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)' 
                                                }}>▸</span>
                                                <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                    <div 
                                                        style={{ fontWeight: 700, fontSize: '15px', color: 'var(--text-primary, #f3f4f6)', lineHeight: 1.2, cursor: 'pointer' }}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setEditItemTarget(group.item);
                                                            setCreateItemModal(true);
                                                        }}
                                                        title="Hacé clic para editar este material"
                                                        onMouseEnter={(e) => (e.currentTarget.style.color = '#818cf8')}
                                                        onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-primary, #f3f4f6)')}
                                                    >
                                                        {titleText.charAt(0).toUpperCase() + titleText.slice(1)}
                                                    </div>
                                                    <div style={{ fontSize: '12px', color: 'var(--text-muted, #9ca3af)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                                        <span>{subTitleText.charAt(0).toUpperCase() + subTitleText.slice(1)}</span>
                                                        {group.containers?.length > 0 && (
                                                            <span
                                                                style={{
                                                                    background: 'rgba(56, 189, 248, 0.14)',
                                                                    border: '1px solid rgba(56, 189, 248, 0.35)',
                                                                    color: '#38bdf8',
                                                                    borderRadius: '6px',
                                                                    padding: '1px 6px',
                                                                    fontSize: '10px',
                                                                    fontWeight: 700,
                                                                }}
                                                                title="Contenedor(es) en orden FIFO (últimos 5 caracteres del remito)"
                                                            >
                                                                Cont: {group.containers.join(', ')}
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                            
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', textAlign: 'right' }}>
                                                <div style={{ fontWeight: 800, color: '#6366f1', fontSize: '18px' }}>
                                                    {group.metrics.kilos.toLocaleString('es-AR', { minimumFractionDigits: 1 })}
                                                    <small style={{ fontSize: '10px', fontWeight: 400, marginLeft: '2px' }}>kg</small>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {isExpanded && (
                                        <div style={{ background: 'var(--bg-alt-row, rgba(255,255,255,0.02))', borderTop: '1px solid var(--border-color, #2a2d3e)' }}>
                                            <div className="custom-scrollbar">
                                                <table className="positions-table">
                                                    <thead>
                                                        <tr>
                                                            <th style={{ width: isMobile ? '60px' : '150px' }}>Ubic.</th>
                                                            <th>Lote <HelpTooltip title="Editar Lote" content="Hacé clic sobre el lote para renombrarlo o fusionarlo con otra partida." /></th>
                                                            <th style={{ textAlign: 'right', width: isMobile ? '70px' : '120px' }}>Kilos <HelpTooltip title="Ajuste de Stock" content="Hacé clic sobre los números de stock para editarlos y hacer un ajuste manual directo." /></th>
                                                            <th style={{ textAlign: 'right', width: isMobile ? '55px' : '120px' }}>Un.</th>
                                                            <th style={{ textAlign: 'center', width: '50px' }}></th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
                                                        {group.entries.map((entry: any) => {
                                                            const isOldest = entry.batch.lotNumber === group.minLotNumber;
                                                            const isDeleting = deletingKeys.includes(getEntryKey(entry));
                                                            return (
                                                                <tr 
                                                                    key={entry.id} 
                                                                    className="hoverable-row"
                                                                    style={{
                                                                        opacity: isDeleting ? 0.5 : 1,
                                                                        pointerEvents: isDeleting ? 'none' : 'auto'
                                                                    }}
                                                                >
                                                                    <td 
                                                                        style={{ color: '#6366f1', fontWeight: 700, textDecoration: 'underline', cursor: 'pointer' }}
                                                                        onClick={(e) => { 
                                                                            e.stopPropagation(); 
                                                                            navigate('/movimientos', { state: { depositoId: entry.depositoId || depotId, posicionId: entry.posicionId, itemId: entry.batch?.item?.id } });
                                                                        }}
                                                                    >
                                                                        {entry.posicion?.codigo || 'S/P'}
                                                                    </td>
                                                                    <td onClick={(e) => e.stopPropagation()}>
                                                                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                                                                            {entry.batch?.consumptionOrder != null && (
                                                                                <span
                                                                                    style={{
                                                                                        background: 'rgba(16, 185, 129, 0.16)',
                                                                                        border: '1px solid rgba(16, 185, 129, 0.4)',
                                                                                        color: '#34d399',
                                                                                        borderRadius: '4px',
                                                                                        padding: '0 4px',
                                                                                        fontSize: '10px',
                                                                                        fontWeight: 800,
                                                                                    }}
                                                                                    title={`Orden de consumo definido por Calidad: ${entry.batch.consumptionOrder}°`}
                                                                                >
                                                                                    #{entry.batch.consumptionOrder}
                                                                                </span>
                                                                            )}
                                                                            {canAdjust ? (
                                                                                <EditableCell value={entry.batch?.lotNumber || ''} onSave={(val: any) => handleReassignBatch(entry, val)} style={isOldest ? { color: '#fbbf24', fontWeight: 700 } : undefined} />
                                                                            ) : (
                                                                                <span style={isOldest ? { color: '#fbbf24', fontWeight: 700 } : undefined}>{entry.batch?.lotNumber || ''}</span>
                                                                            )}
                                                                            {entry.containerNumber && (
                                                                                <span
                                                                                    style={{
                                                                                        background: 'rgba(56, 189, 248, 0.14)',
                                                                                        border: '1px solid rgba(56, 189, 248, 0.35)',
                                                                                        color: '#38bdf8',
                                                                                        borderRadius: '4px',
                                                                                        padding: '1px 5px',
                                                                                        fontSize: '10px',
                                                                                        fontWeight: 700,
                                                                                    }}
                                                                                    title={`Contenedor ${entry.containerNumber}${entry.remitoFecha ? ` (${entry.remitoFecha})` : ''}`}
                                                                                >
                                                                                    {entry.containerNumber}
                                                                                </span>
                                                                            )}
                                                                            {entry.batch?.observaciones && (
                                                                                <span 
                                                                                    onClick={() => {
                                                                                        alert(`Observación: ${entry.batch.observaciones}`);
                                                                                    }}
                                                                                    style={{ color: '#ef4444', fontWeight: 'bold', cursor: 'pointer', fontSize: '14px' }}
                                                                                    title="Ver observación"
                                                                                >
                                                                                    ✔️
                                                                                </span>
                                                                            )}
                                                                            <button 
                                                                                onClick={() => setObsModal({ open: true, batchId: entry.batch?.id, text: entry.batch?.observaciones || '' })}
                                                                                style={{ background: 'none', border: 'none', color: 'var(--text-dimmed, #4b5563)', cursor: 'pointer', fontSize: '10px', padding: '2px' }}
                                                                                title="Editar observación"
                                                                            >
                                                                                📝
                                                                            </button>
                                                                        </div>
                                                                    </td>
                                                                    <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                                                                        {canAdjust ? (
                                                                            <EditableCell numeric value={Number(entry.qtyPrincipal).toFixed(1)} onSave={(val: any) => handleAdjustQty(entry, val, 'principal')} />
                                                                        ) : (
                                                                            <span>{Number(entry.qtyPrincipal).toFixed(1)}</span>
                                                                        )}
                                                                        {!isMobile && <small style={{opacity:0.6, marginLeft: '2px'}}>{group.item.unidadPrincipal}</small>}
                                                                    </td>
                                                                    <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                                                                        {canAdjust ? (
                                                                            <EditableCell numeric value={Number(entry.qtySecundaria || 0).toFixed(0)} onSave={(val: any) => handleAdjustQty(entry, val, 'secundaria')} />
                                                                        ) : (
                                                                            <span>{Number(entry.qtySecundaria || 0).toFixed(0)}</span>
                                                                        )}
                                                                        {!isMobile && <small style={{opacity:0.6, marginLeft: '2px'}}>{group.item.unidadSecundaria}</small>}
                                                                    </td>
                                                                    <td style={{ textAlign: 'center' }}>
                                                                        <div style={{ display: 'flex', gap: '2px', justifyContent: 'center' }}>
                                                                            <button 
                                                                                onClick={(e) => { e.stopPropagation(); openDespacho(entry); }} 
                                                                                style={{ background: 'none', border: 'none', color: '#3b82f6', cursor: 'pointer', fontSize: '14px', padding: '4px' }}
                                                                                title="Despachar (agregar a remito de salida)"
                                                                                disabled={isDeleting}
                                                                            >📦</button>
                                                                            {canAdjust && (
                                                                                isDeleting ? (
                                                                                    <span className="mini-spinner" style={{
                                                                                        width: '12px',
                                                                                        height: '12px',
                                                                                        border: '2px solid rgba(239, 68, 68, 0.1)',
                                                                                        borderTop: '2px solid #ef4444',
                                                                                        borderRadius: '50%',
                                                                                        display: 'inline-block',
                                                                                        animation: 'spin 0.8s linear infinite',
                                                                                        margin: '4px'
                                                                                    }}></span>
                                                                                ) : (
                                                                                    <button 
                                                                                        onClick={(e) => { 
                                                                                            e.stopPropagation(); 
                                                                                            setDeletingKeys(prev => [...prev, getEntryKey(entry)]);
                                                                                            handleDeleteLine(entry); 
                                                                                        }} 
                                                                                        style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '14px', padding: '4px' }}
                                                                                        title="Eliminar esta línea"
                                                                                    >🗑️</button>
                                                                                )
                                                                            )}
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
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <Card style={{ padding: '0', marginTop: '12px' }}>
                        <Table 
                            cols={['Material / Descripción', 'Proveedor', 'Stock Total', 'Unidades', 'Ubicaciones', 'Acciones']}
                            rows={groupedData.map((group) => {
                                const categoryName = group.item.category?.nombre || group.item.categoria || '';
                                const titleText = `${categoryName ? `${categoryName} - ` : ''}${group.item.descripcion}`;
                                const locationCodes = Array.from(new Set(group.entries.map((e: any) => e.posicion?.codigo || 'S/P'))).join(', ');
                                return [
                                    <strong 
                                        key="t" 
                                        onClick={() => {
                                            setEditItemTarget(group.item);
                                            setCreateItemModal(true);
                                        }} 
                                        style={{ cursor: 'pointer', color: '#6366f1' }}
                                        title="Hacé clic para editar este material"
                                    >
                                        {titleText.charAt(0).toUpperCase() + titleText.slice(1)}
                                    </strong>,
                                    group.supplier?.name || 'Sin proveedor',
                                    `${group.metrics.kilos.toLocaleString('es-AR', { minimumFractionDigits: 1 })} ${group.item.unidadPrincipal || 'kg'}`,
                                    group.metrics.units > 0 ? `${group.metrics.units.toLocaleString('es-AR')} ${group.item.unidadSecundaria || 'un'}` : '-',
                                    <span key="loc" style={{ color: 'var(--text-subtle, #94a3b8)', fontSize: '12px' }}>{locationCodes}</span>,
                                    <div key="b" style={{ display: 'flex', gap: '6px' }}>
                                        <Btn small variant="secondary" onClick={() => setDetailGroupId(group.item.id)}>
                                            🔍 Ver Lotes
                                        </Btn>
                                        <Btn small variant="secondary" onClick={() => navigate(`/admin/movements?itemId=${group.item.id}`)} title="Ver movimientos históricos (Kardex)">
                                            📜 Historial
                                        </Btn>
                                    </div>
                                ];
                            })}
                        />
                    </Card>
                )
            )}

            {quickAddModal && (
                <Modal title="Adición Rápida" onClose={() => setQuickAddModal(false)}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '16px' }}>
                        <div style={{ display: 'flex', gap: '8px' }}>
                            <Select label="Depósito" value={qaDepot || (depots.length === 1 ? depots[0].id : '')} onChange={(val: string) => { setQaDepot(val); setQaPosition(''); }} disabled={!isAdmin && depots.length === 1} options={[{ value: '', label: 'Seleccionar...' }, ...depots.map((d: any) => ({ value: d.id, label: d.nombre }))]} style={{ flex: 1 }} />
                            <SearchSelect 
                                label="Posición" 
                                value={qaPosition} 
                                onChange={(val: string) => setQaPosition(val)} 
                                options={(depots.find((d: any) => d.id === (qaDepot || (depots.length === 1 ? depots[0].id : '')))?.positions || []).filter((p: any) => p.activo !== false).map((p: any) => ({ value: p.id, label: p.codigo }))} 
                                placeholder="Buscar posición..."
                                style={{ flex: 1 }} 
                             />
                        </div>
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-end' }}>
                            <SearchSelect label="Proveedor" value={qaSupplier} onChange={(val: string) => { setQaSupplier(val); setQaItem(''); }} options={supplierOptions} placeholder="Buscar proveedor..." style={{ flex: 1 }} />
                            <Btn small variant="secondary" onClick={() => setCreatePartnerModal(true)}>+</Btn>
                        </div>
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-end' }}>
                            <SearchSelect label="Material" value={qaItem} onChange={setQaItem} options={qaFilteredItems.map((i: any) => ({ value: i.id, label: `${i.category?.nombre ? `${i.category.nombre} - ` : ''}${i.codigoInterno} - ${i.descripcion}` }))} placeholder="Buscar material..." style={{ flex: 1 }} />
                            <Btn small variant="secondary" onClick={() => setCreateItemModal(true)}>+</Btn>
                        </div>
                        <Input label="Lote" value={qaLot} onChange={setQaLot} />
                        <div style={{ display: 'flex', gap: '8px' }}>
                            <Input label={`Sec (${qaSelectedItem?.unidadSecundaria || 'Un'})`} type="number" value={qaSecundaria} onChange={handleQaSecundariaChange} style={{ flex: 1 }} />
                            <Input label={`Cant (${qaSelectedItem?.unidadPrincipal || 'Kg'})`} type="number" value={qaPrincipal} onChange={setQaPrincipal} style={{ flex: 1 }} />
                        </div>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
                        <Btn variant="secondary" onClick={() => setQuickAddModal(false)} disabled={isQuickAdding}>Cancelar</Btn>
                        <Btn onClick={handleQuickAddSubmit} disabled={isQuickAdding}>
                            {isQuickAdding ? 'Guardando...' : 'Confirmar'}
                        </Btn>
                    </div>
                </Modal>
            )}

            <CreateItemDialog 
                open={createItemModal} 
                onClose={() => { setCreateItemModal(false); setEditItemTarget(null); }} 
                depositoId={qaDepot}
                editTarget={editItemTarget}
                onSuccess={(newItem: any) => { setQaItem(newItem.id); setEditItemTarget(null); }} 
            />
            <CreatePartnerDialog open={createPartnerModal} onClose={() => setCreatePartnerModal(false)} onSuccess={(newPartner: any) => { setQaSupplier(newPartner.id); }} />

            {despachoModal && despachoEntry && (
                <Modal title="Despacho Directo" onClose={() => setDespachoModal(false)}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                        <div style={{ background: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.2)', borderRadius: '10px', padding: '12px' }}>
                            <div style={{ fontSize: '11px', color: 'var(--text-subtle, #6b7280)', textTransform: 'uppercase', marginBottom: '4px' }}>Material seleccionado</div>
                            <div style={{ color: 'var(--text-primary, #f3f4f6)', fontWeight: 700 }}>{despachoEntry.batch.item.descripcion}</div>
                            <div style={{ fontSize: '12px', color: '#a5b4fc', marginTop: '2px' }}>
                                📍 {despachoEntry.posicion?.codigo || 'S/P'} &middot; Lote: {despachoEntry.batch.lotNumber || '—'} &middot; Disp: {Number(despachoEntry.qtyPrincipal).toFixed(1)} {despachoEntry.batch.item.unidadPrincipal}
                            </div>
                        </div>

                        <SearchSelect
                            label="Cliente"
                            value={despachoNewClient ? '__new__' : despachoClient}
                            onChange={(v: string) => { 
                                if (v === '__new__') { 
                                    if (!isAdmin) { alert('Solo los administradores pueden crear clientes nuevos'); return; }
                                    setDespachoNewClient(true); 
                                    setDespachoClient(''); 
                                } else { 
                                    setDespachoNewClient(false); 
                                    setDespachoClient(v); 
                                }
                            }}
                            options={clientOptions}
                            placeholder="Buscar cliente..."
                        />
                        {despachoNewClient && isAdmin && <Input label="Nombre del nuevo cliente" value={despachoClientName} onChange={setDespachoClientName} />}

                        <Input label="Fecha" type="date" value={despachoFecha} onChange={setDespachoFecha} />

                        <div style={{ display: 'flex', gap: '8px' }}>
                            {despachoEntry.batch.item.unidadSecundaria && (
                                <div style={{ flex: 1 }}>
                                    <Input 
                                        label={(() => {
                                            const u = despachoEntry.batch.item.unidadSecundaria.trim();
                                            return u.charAt(0).toUpperCase() + u.slice(1);
                                        })()} 
                                        type="number" 
                                        value={despachoQtySec} 
                                        onChange={handleDespachoQtySecChange} 
                                        placeholder={despachoEntry.qtySecundaria != null ? `Disp: ${despachoEntry.qtySecundaria}` : undefined}
                                    />
                                </div>
                            )}
                            <div style={{ flex: 1 }}>
                                <Input 
                                    label={(() => {
                                        const u = (despachoEntry.batch?.item?.unidadPrincipal || 'kg').trim();
                                        if (u.toLowerCase() === 'kg') return 'Kilos (kg)';
                                        return u.charAt(0).toUpperCase() + u.slice(1);
                                    })()} 
                                    type="number" 
                                    value={despachoQty} 
                                    onChange={setDespachoQty} 
                                    placeholder={despachoEntry.qtyPrincipal != null ? `Disp: ${Number(despachoEntry.qtyPrincipal).toFixed(1)}` : undefined}
                                />
                                {(() => {
                                    const secNum = parseFloat(despachoQtySec);
                                    if (isNaN(secNum) || secNum <= 0) return null;
                                    let kilosEquiv: number | null = null;
                                    const kpc = despachoEntry.batch.item.kilosPorCaja;
                                    if (kpc != null && Number(kpc) > 0) {
                                        kilosEquiv = Number(kpc) * secNum;
                                    } else if (Number(despachoEntry.qtySecundaria) > 0) {
                                        kilosEquiv = (Number(despachoEntry.qtyPrincipal) / Number(despachoEntry.qtySecundaria)) * secNum;
                                    }
                                    if (kilosEquiv == null) return null;
                                    return (
                                        <div style={{ fontSize: '10px', color: '#6366f1', marginTop: '4px', textAlign: 'right' }}>
                                            ≈ {kilosEquiv.toFixed(2)} {despachoEntry.batch.item.unidadPrincipal} (editable)
                                        </div>
                                    );
                                })()}
                            </div>
                        </div>

                        <div style={{ fontSize: '11px', color: 'var(--text-subtle, #6b7280)', fontStyle: 'italic' }}>
                            💡 Si ya existe un remito de salida para esta fecha y cliente, se agregará automáticamente.
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid var(--border-color, #2a2d3e)', paddingTop: '12px' }}>
                            <Btn variant="secondary" onClick={() => setDespachoModal(false)}>Cancelar</Btn>
                            <Btn onClick={handleDespachoSubmit} disabled={despachoSaving || !despachoQty}>
                                {despachoSaving ? 'Despachando...' : '📦 Despachar'}
                            </Btn>
                        </div>
                    </div>
                </Modal>
            )}
            {obsModal.open && (
                <Modal title="Observación de Partida" onClose={() => setObsModal({ open: false, batchId: '', text: '' })}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                        <textarea 
                            value={obsModal.text} 
                            onChange={e => setObsModal(p => ({ ...p, text: e.target.value }))}
                            placeholder="Escribí aquí cualquier nota sobre esta partida..."
                            style={{ 
                                width: '100%', minHeight: '120px', background: 'var(--bg-primary, #0f1117)', border: '1px solid var(--border-color, #2a2d3e)', 
                                color: 'var(--text-primary, #f3f4f6)', borderRadius: '8px', padding: '12px', outline: 'none', fontFamily: 'inherit'
                            }}
                        />
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px' }}>
                            <Btn variant="secondary" onClick={() => setObsModal({ open: false, batchId: '', text: '' })}>Cancelar</Btn>
                            <Btn onClick={handleUpdateObs} disabled={obsSaving}>{obsSaving ? 'Guardando...' : 'Guardar Observación'}</Btn>
                        </div>
                    </div>
                </Modal>
            )}

            {detailGroup && (
                <Modal 
                    title={`Detalle de Stock: ${detailGroup.item.descripcion}`} 
                    onClose={() => setDetailGroupId(null)}
                >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid var(--border-color, #2a2d3e)', paddingBottom: '12px' }}>
                            <span style={{ fontSize: '13px', color: 'var(--text-muted, #9ca3af)' }}>
                                Proveedor: <strong style={{ color: 'var(--text-primary, #f3f4f6)' }}>{detailGroup.supplier?.name || 'Sin proveedor'}</strong>
                            </span>
                            <span style={{ fontSize: '13px', color: 'var(--text-muted, #9ca3af)' }}>
                                Categoria: <strong style={{ color: 'var(--text-primary, #f3f4f6)' }}>{detailGroup.item.category?.nombre || detailGroup.item.categoria || 'General'}</strong>
                            </span>
                        </div>
                        
                        <div className="custom-scrollbar" style={{ overflowX: 'auto', maxHeight: '400px' }}>
                            <table className="positions-table" style={{ width: '100%' }}>
                                <thead>
                                    <tr>
                                        <th style={{ width: isMobile ? '60px' : '150px' }}>Ubic.</th>
                                        <th>Lote <HelpTooltip title="Editar Lote" content="Hacé clic sobre el lote para renombrarlo o fusionarlo con otra partida." /></th>
                                        <th style={{ textAlign: 'right', width: isMobile ? '70px' : '120px' }}>Kilos <HelpTooltip title="Ajuste de Stock" content="Hacé clic sobre los números de stock para editarlos y hacer un ajuste manual directo." /></th>
                                        <th style={{ textAlign: 'right', width: isMobile ? '55px' : '120px' }}>Un.</th>
                                        <th style={{ textAlign: 'center', width: '50px' }}></th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {detailGroup.entries.map((entry: any) => {
                                        const isOldest = entry.batch.lotNumber === detailGroup.minLotNumber;
                                        const isDeleting = deletingKeys.includes(getEntryKey(entry));
                                        return (
                                            <tr 
                                                key={entry.id} 
                                                className="hoverable-row"
                                                style={{
                                                    opacity: isDeleting ? 0.5 : 1,
                                                    pointerEvents: isDeleting ? 'none' : 'auto'
                                                }}
                                            >
                                                <td 
                                                    style={{ color: '#6366f1', fontWeight: 700, textDecoration: 'underline', cursor: 'pointer' }}
                                                    onClick={(e) => { 
                                                        e.stopPropagation(); 
                                                        setDetailGroupId(null);
                                                        navigate('/movimientos', { state: { depositoId: entry.depositoId || depotId, posicionId: entry.posicionId, itemId: entry.batch?.item?.id } });
                                                    }}
                                                >
                                                    {entry.posicion?.codigo || 'S/P'}
                                                </td>
                                                <td onClick={(e) => e.stopPropagation()}>
                                                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                                                        {entry.batch?.consumptionOrder != null && (
                                                            <span
                                                                style={{
                                                                    background: 'rgba(16, 185, 129, 0.16)',
                                                                    border: '1px solid rgba(16, 185, 129, 0.4)',
                                                                    color: '#34d399',
                                                                    borderRadius: '4px',
                                                                    padding: '0 4px',
                                                                    fontSize: '10px',
                                                                    fontWeight: 800,
                                                                }}
                                                                title={`Orden de consumo definido por Calidad: ${entry.batch.consumptionOrder}°`}
                                                            >
                                                                #{entry.batch.consumptionOrder}
                                                            </span>
                                                        )}
                                                        <EditableCell value={entry.batch?.lotNumber || ''} onSave={(val: any) => handleReassignBatch(entry, val)} style={isOldest ? { color: '#fbbf24', fontWeight: 700 } : undefined} />
                                                        {entry.containerNumber && (
                                                            <span
                                                                style={{
                                                                    background: 'rgba(56, 189, 248, 0.14)',
                                                                    border: '1px solid rgba(56, 189, 248, 0.35)',
                                                                    color: '#38bdf8',
                                                                    borderRadius: '4px',
                                                                    padding: '1px 5px',
                                                                    fontSize: '10px',
                                                                    fontWeight: 700,
                                                                }}
                                                                title={`Contenedor ${entry.containerNumber}${entry.remitoFecha ? ` (${entry.remitoFecha})` : ''}`}
                                                            >
                                                                {entry.containerNumber}
                                                            </span>
                                                        )}
                                                        {entry.batch?.observaciones && (
                                                            <span 
                                                                onClick={() => {
                                                                    alert(`Observación: ${entry.batch.observaciones}`);
                                                                }}
                                                                style={{ color: '#ef4444', fontWeight: 'bold', cursor: 'pointer', fontSize: '14px' }}
                                                                title="Ver observación"
                                                            >
                                                                ✔️
                                                            </span>
                                                        )}
                                                        <button 
                                                            onClick={() => setObsModal({ open: true, batchId: entry.batch?.id, text: entry.batch?.observaciones || '' })}
                                                            style={{ background: 'none', border: 'none', color: 'var(--text-dimmed, #4b5563)', cursor: 'pointer', fontSize: '10px', padding: '2px' }}
                                                            title="Editar observación"
                                                        >
                                                            📝
                                                        </button>
                                                    </div>
                                                </td>
                                                <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                                                    <EditableCell numeric value={Number(entry.qtyPrincipal).toFixed(1)} onSave={(val: any) => handleAdjustQty(entry, val, 'principal')} />
                                                    {!isMobile && <small style={{opacity:0.6, marginLeft: '2px'}}>{detailGroup.item.unidadPrincipal}</small>}
                                                </td>
                                                <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                                                    <EditableCell numeric value={Number(entry.qtySecundaria || 0).toFixed(0)} onSave={(val: any) => handleAdjustQty(entry, val, 'secundaria')} />
                                                    {!isMobile && <small style={{opacity:0.6, marginLeft: '2px'}}>{detailGroup.item.unidadSecundaria}</small>}
                                                </td>
                                                <td style={{ textAlign: 'center' }}>
                                                    <div style={{ display: 'flex', gap: '2px', justifyContent: 'center' }}>
                                                        <button 
                                                            onClick={(e) => { e.stopPropagation(); openDespacho(entry); }} 
                                                            style={{ background: 'none', border: 'none', color: '#3b82f6', cursor: 'pointer', fontSize: '14px', padding: '4px' }}
                                                            title="Despachar (agregar a remito de salida)"
                                                            disabled={isDeleting}
                                                        >📦</button>
                                                        {isAdmin && (
                                                            isDeleting ? (
                                                                <span className="mini-spinner" style={{
                                                                    width: '12px',
                                                                    height: '12px',
                                                                    border: '2px solid rgba(239, 68, 68, 0.1)',
                                                                    borderTop: '2px solid #ef4444',
                                                                    borderRadius: '50%',
                                                                    display: 'inline-block',
                                                                    animation: 'spin 0.8s linear infinite',
                                                                    margin: '4px'
                                                                }}></span>
                                                            ) : (
                                                                <button 
                                                                    onClick={(e) => { 
                                                                        e.stopPropagation(); 
                                                                        setDeletingKeys(prev => [...prev, getEntryKey(entry)]);
                                                                        handleDeleteLine(entry); 
                                                                    }} 
                                                                    style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: '14px', padding: '4px' }}
                                                                    title="Eliminar esta línea"
                                                                >🗑️</button>
                                                            )
                                                        )}
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                        
                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', borderTop: '1px solid var(--border-color, #2a2d3e)', paddingTop: '12px' }}>
                            <Btn onClick={() => setDetailGroupId(null)}>Cerrar</Btn>
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
}
