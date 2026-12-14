import { useState, useEffect, useMemo, useRef } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useGetDepotsQuery } from '../../features/warehouse/deposito/api/deposito.api';
import { useGetStockQuery, useBulkMoveStockMutation } from '../../features/warehouse/stock/api/stock.api';
import { selectCurrentUser, selectAllowedDepots } from '../../entities/auth/model/authSlice';
import { Card, Select, SearchSelect, Input, Btn, Badge, useIsMobile, Spinner } from '../../shared/ui';
import { matchesSearch } from '../../shared/utils/search';

interface QueuedMovement {
    uid: string;
    stockKey: string; // `${posicionIdOrigen}::${itemId}::${lotId}`
    depositoIdOrigen: string;
    depositoNombreOrigen: string;
    posicionIdOrigen: string;
    posicionCodigoOrigen: string;
    depositoIdDestino: string;
    posicionIdDestino: string;
    itemId: string;
    lotId: string;
    codigoInterno: string;
    descripcion: string;
    categoria: string | null;
    proveedor: string | null;
    lotNumber: string;
    unidadPrincipal: string;
    unidadSecundaria: string | null;
    kilosPorCaja: number | null;
    maxPrincipal: number;
    maxSecundaria: number;
    qtyPrincipal: string;
    qtySecundaria: string;
}

interface RowDraft {
    qtySec: string;
    qtyPrin: string;
    destDepotId?: string;
    destPosId?: string;
}

interface PalletDestDraft {
    destDepotId?: string;
    destPosId?: string;
}

interface PositionGroup {
    posicionId: string;
    posicionCodigo: string;
    depositoId: string;
    depositoNombre: string;
    entries: any[];
    totalRemP: number;
    totalRemS: number;
    activeCount: number;
}

const makeStockKey = (posicionId: string, itemId: string, lotId: string) =>
    `${posicionId}::${itemId}::${lotId}`;

const parseNum = (val: string): number => {
    const n = parseFloat(String(val || '').replace(',', '.'));
    return isNaN(n) ? 0 : n;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

const getSupplierName = (entry: any): string | null =>
    entry?.batch?.supplier?.name || entry?.batch?.item?.supplier?.name || null;

const getCategoryName = (entry: any): string | null =>
    entry?.batch?.item?.category?.nombre || entry?.batch?.item?.categoria || null;

export default function MovimientosMultiplesV2Page() {
    const isMobile = useIsMobile();
    const navigate = useNavigate();
    const user = useSelector(selectCurrentUser);
    const allowedDepots = useSelector(selectAllowedDepots);
    const isAdmin = user?.role?.toUpperCase() === 'ADMIN';

    const { data: rawDepots = [] } = useGetDepotsQuery();
    const availableDepots = useMemo(() => {
        const active = rawDepots.filter((d: any) => d.activo !== false);
        if (isAdmin) return active;
        return active.filter((d: any) => allowedDepots.includes(d.id));
    }, [rawDepots, allowedDepots, isAdmin]);

    // Filtros de origen
    const [originDepotId, setOriginDepotId] = useState<string>('');
    const [originPosId, setOriginPosId] = useState<string>('');
    const [searchText, setSearchText] = useState<string>('');
    const [debouncedSearch, setDebouncedSearch] = useState<string>('');
    const [hideExhausted, setHideExhausted] = useState<boolean>(false);

    // Destino rápido (fijar destino común para bajar cajas o armar un pallet)
    const [defaultDestDepotId, setDefaultDestDepotId] = useState<string>('');
    const [defaultDestPosId, setDefaultDestPosId] = useState<string>('');

    // Borradores inline por partida y por posición (pallet entero)
    const [rowDrafts, setRowDrafts] = useState<Record<string, RowDraft>>({});
    const [palletDests, setPalletDests] = useState<Record<string, PalletDestDraft>>({});
    const [collapsedPositions, setCollapsedPositions] = useState<Record<string, boolean>>({});

    // Metadatos del lote
    const [fecha, setFecha] = useState<string>(() => new Date().toISOString().split('T')[0]);
    const [observaciones, setObservaciones] = useState<string>('');

    // Cola de movimientos
    const [queue, setQueue] = useState<QueuedMovement[]>([]);
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
    const [confirmModalOpen, setConfirmModalOpen] = useState<boolean>(false);

    // Split vertical en escritorio (>= 1200px)
    const [isWide, setIsWide] = useState<boolean>(() =>
        typeof window !== 'undefined' ? window.innerWidth >= 1200 : true
    );
    useEffect(() => {
        const onResize = () => setIsWide(window.innerWidth >= 1200);
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);

    // Refs para navegación 100% teclado
    const searchInputRef = useRef<HTMLInputElement | null>(null);
    const rowQtySecRefs = useRef<Record<string, HTMLInputElement | null>>({});
    const rowQtyPrinRefs = useRef<Record<string, HTMLInputElement | null>>({});
    const rowDestRefs = useRef<Record<string, HTMLInputElement | null>>({});
    const rowAddBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
    const palletAddBtnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
    const confirmModalBtnRef = useRef<HTMLButtonElement | null>(null);

    const [bulkMoveStock, { isLoading: isSubmitting }] = useBulkMoveStockMutation();

    // Debounce del texto de búsqueda para enviar `q` al backend
    useEffect(() => {
        const t = setTimeout(() => setDebouncedSearch(searchText.trim()), 280);
        return () => clearTimeout(t);
    }, [searchText]);

    // Auto-seleccionar depósito inicial
    useEffect(() => {
        if (availableDepots.length === 1) {
            if (!originDepotId) setOriginDepotId(availableDepots[0].id);
            if (!defaultDestDepotId) setDefaultDestDepotId(availableDepots[0].id);
        } else if (availableDepots.length > 1 && !originDepotId) {
            const saved = sessionStorage.getItem('selectedDepotId');
            if (saved && availableDepots.some((d: any) => d.id === saved)) {
                setOriginDepotId(saved);
                if (!defaultDestDepotId) setDefaultDestDepotId(saved);
            }
        }
    }, [availableDepots, originDepotId, defaultDestDepotId]);

    // Consultar stock: sin limit cuando hay depósito o posición para no cortar pallets por la mitad
    const shouldSkipStock = !originDepotId && !originPosId && debouncedSearch.length < 2;
    const {
        data: stockList = [],
        isFetching: fetchingStock,
        refetch: refetchStock,
    } = useGetStockQuery(
        {
            depotId: originDepotId || undefined,
            positionId: originPosId || undefined,
            q: debouncedSearch || undefined,
            limit: originDepotId || originPosId ? undefined : 300,
        },
        { skip: shouldSkipStock }
    );

    // Opciones de depósitos y posiciones
    const depotOptions = useMemo(
        () => [
            { value: '', label: 'Seleccionar depósito' },
            ...availableDepots.map((d: any) => ({ value: d.id, label: d.nombre })),
        ],
        [availableDepots]
    );

    const getPosOptionsForDepot = (depotId: string) => {
        const depot = availableDepots.find((d: any) => d.id === depotId);
        return (depot?.positions || [])
            .filter((p: any) => p.activo !== false)
            .map((p: any) => ({ value: p.id, label: p.codigo }));
    };

    const originPosOptions = useMemo(
        () => getPosOptionsForDepot(originDepotId),
        [availableDepots, originDepotId]
    );

    const defaultDestPosOptions = useMemo(
        () => getPosOptionsForDepot(defaultDestDepotId),
        [availableDepots, defaultDestDepotId]
    );

    const defaultDestPosCode = useMemo(() => {
        if (!defaultDestDepotId || !defaultDestPosId) return '';
        return defaultDestPosOptions.find((p: { value: string; label: string }) => p.value === defaultDestPosId)?.label || '';
    }, [defaultDestDepotId, defaultDestPosId, defaultDestPosOptions]);

    // Consumo ya reservado en cola por cada (posicionId, itemId, lotId)
    const queuedUsageByKey = useMemo(() => {
        const map = new Map<string, { qtyP: number; qtyS: number; count: number }>();
        for (const q of queue) {
            const cur = map.get(q.stockKey) || { qtyP: 0, qtyS: 0, count: 0 };
            cur.qtyP = round2(cur.qtyP + parseNum(q.qtyPrincipal));
            cur.qtyS = round2(cur.qtyS + parseNum(q.qtySecundaria));
            cur.count += 1;
            map.set(q.stockKey, cur);
        }
        return map;
    }, [queue]);

    // Filtrado instantáneo en cliente (multipalabra, sin tildes, en todos los campos clave)
    const filteredStock = useMemo(() => {
        if (!searchText.trim()) return stockList;
        return stockList.filter((entry: any) =>
            matchesSearch(
                searchText,
                entry.batch?.item?.descripcion,
                entry.batch?.item?.codigoInterno,
                getCategoryName(entry),
                entry.batch?.lotNumber,
                entry.batch?.supplier?.name,
                entry.batch?.item?.supplier?.name,
                entry.posicion?.codigo,
                entry.posicion?.depot?.nombre,
                entry.containerNumber
            )
        );
    }, [stockList, searchText]);

    // Agrupar stock filtrado por Posición
    const positionGroups = useMemo<PositionGroup[]>(() => {
        const map = new Map<string, PositionGroup>();

        for (const entry of filteredStock) {
            const posId = entry.posicionId || entry.posicion?.id;
            const itemId = entry.batch?.item?.id;
            const lotId = entry.batch?.id;
            if (!posId || !itemId || !lotId) continue;

            const key = makeStockKey(posId, itemId, lotId);
            const maxP = Number(entry.qtyPrincipal || 0);
            const maxS = Number(entry.qtySecundaria || 0);
            const used = queuedUsageByKey.get(key);
            const remP = round2(Math.max(0, maxP - (used?.qtyP || 0)));
            const remS = round2(Math.max(0, maxS - (used?.qtyS || 0)));
            const exhausted = remP <= 0.0001;

            if (hideExhausted && exhausted) continue;

            let group = map.get(posId);
            if (!group) {
                const depId = entry.depositoId || entry.posicion?.depot?.id || originDepotId;
                const depName =
                    entry.posicion?.depot?.nombre ||
                    availableDepots.find((d: any) => d.id === depId)?.nombre ||
                    'Depósito';
                group = {
                    posicionId: posId,
                    posicionCodigo: entry.posicion?.codigo || 'S/P',
                    depositoId: depId,
                    depositoNombre: depName,
                    entries: [],
                    totalRemP: 0,
                    totalRemS: 0,
                    activeCount: 0,
                };
                map.set(posId, group);
            }

            group.entries.push(entry);
            if (!exhausted) {
                group.totalRemP = round2(group.totalRemP + remP);
                group.totalRemS = round2(group.totalRemS + remS);
                group.activeCount += 1;
            }
        }

        return Array.from(map.values()).sort((a, b) =>
            a.posicionCodigo.localeCompare(b.posicionCodigo, undefined, { numeric: true, sensitivity: 'base' })
        );
    }, [filteredStock, queuedUsageByKey, hideExhausted, originDepotId, availableDepots]);

    const allCollapsed =
        positionGroups.length > 0 &&
        positionGroups.every(g => collapsedPositions[g.posicionId]);

    const toggleAllPositions = () => {
        if (allCollapsed) {
            setCollapsedPositions({});
        } else {
            const next: Record<string, boolean> = {};
            for (const g of positionGroups) next[g.posicionId] = true;
            setCollapsedPositions(next);
        }
    };

    // Helpers de cálculo de ratio cajas -> kilos
    const computePrincipalFromSec = (entry: any, cajasStr: string, remP: number, remS: number): string => {
        const cajas = parseNum(cajasStr);
        if (cajasStr.trim() === '' || cajas <= 0) return '';

        // Si las cajas coinciden con el saldo restante de cajas, cerramos exacto al saldo restante de kg
        if (remS > 0 && Math.abs(cajas - remS) < 0.001) {
            return String(remP);
        }

        const kpc = entry.batch?.item?.kilosPorCaja != null ? Number(entry.batch.item.kilosPorCaja) : null;
        const maxP = Number(entry.qtyPrincipal || 0);
        const maxS = Number(entry.qtySecundaria || 0);

        let ratio: number | null = null;
        if (kpc != null && kpc > 0) ratio = kpc;
        else if (maxS > 0 && maxP > 0) ratio = maxP / maxS;

        if (ratio == null) return '';
        const calc = round2(cajas * ratio);
        return String(Math.min(calc, remP));
    };

    const updateRowDraft = (key: string, patch: Partial<RowDraft>) => {
        setRowDrafts(prev => ({
            ...prev,
            [key]: {
                qtySec: prev[key]?.qtySec ?? '',
                qtyPrin: prev[key]?.qtyPrin ?? '',
                destDepotId: prev[key]?.destDepotId,
                destPosId: prev[key]?.destPosId,
                ...patch,
            },
        }));
    };

    const resolveRowDest = (entry: any, draft?: RowDraft) => {
        const posId = entry.posicionId || entry.posicion?.id;
        const depId = entry.depositoId || entry.posicion?.depot?.id || originDepotId;
        const destDepotId = draft?.destDepotId || defaultDestDepotId || depId;
        let destPosId = draft?.destPosId ?? '';
        if (!destPosId && defaultDestPosId && destDepotId === defaultDestDepotId && defaultDestPosId !== posId) {
            destPosId = defaultDestPosId;
        }
        return { destDepotId, destPosId };
    };

    // Agregar 1 movimiento parcial o total desde una fila inline
    const handleAddSingleRow = (entry: any) => {
        setFeedback(null);
        const posId = entry.posicionId || entry.posicion?.id;
        const depId = entry.depositoId || entry.posicion?.depot?.id || originDepotId;
        const depName =
            entry.posicion?.depot?.nombre ||
            availableDepots.find((d: any) => d.id === depId)?.nombre ||
            'Depósito';
        const posCode = entry.posicion?.codigo || 'S/P';
        const item = entry.batch?.item;
        const batch = entry.batch;
        if (!posId || !item?.id || !batch?.id) return;

        const key = makeStockKey(posId, item.id, batch.id);
        const maxP = Number(entry.qtyPrincipal || 0);
        const maxS = Number(entry.qtySecundaria || 0);
        const used = queuedUsageByKey.get(key) || { qtyP: 0, qtyS: 0, count: 0 };
        const remP = round2(Math.max(0, maxP - used.qtyP));
        const remS = round2(Math.max(0, maxS - used.qtyS));
        if (remP <= 0.0001) return;

        const draft = rowDrafts[key];
        const { destDepotId, destPosId } = resolveRowDest(entry, draft);

        // Si el usuario no escribió nada, tomamos el saldo restante completo
        let qtyP = draft?.qtyPrin?.trim() ? parseNum(draft.qtyPrin) : 0;
        let qtyS = draft?.qtySec?.trim() ? parseNum(draft.qtySec) : 0;

        if (qtyP <= 0 && qtyS <= 0) {
            qtyP = remP;
            qtyS = maxS > 0 ? remS : 0;
        } else if (qtyP <= 0 && qtyS > 0) {
            const calc = parseNum(computePrincipalFromSec(entry, String(qtyS), remP, remS));
            qtyP = calc > 0 ? calc : remP;
        }

        if (qtyP <= 0) {
            setFeedback({ type: 'error', message: 'Ingresá una cantidad válida mayor a 0.' });
            return;
        }
        if (qtyP > remP + 0.001) {
            setFeedback({
                type: 'error',
                message: `La cantidad (${qtyP.toFixed(2)}) excede el disponible restante (${remP.toFixed(2)} ${item.unidadPrincipal || 'kg'}).`,
            });
            return;
        }
        if (maxS > 0 && qtyS > remS + 0.001) {
            setFeedback({
                type: 'error',
                message: `Las unidades (${qtyS}) exceden el disponible restante (${remS} ${item.unidadSecundaria || ''}).`,
            });
            return;
        }
        if (!destDepotId || !destPosId) {
            setFeedback({
                type: 'error',
                message: `Elegí una posición destino para ${item.descripcion} (o fijá un Destino rápido arriba).`,
            });
            return;
        }
        if (destPosId === posId) {
            setFeedback({
                type: 'error',
                message: `La posición destino no puede ser igual al origen (${posCode}).`,
            });
            return;
        }

        const newItem: QueuedMovement = {
            uid: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            stockKey: key,
            depositoIdOrigen: depId,
            depositoNombreOrigen: depName,
            posicionIdOrigen: posId,
            posicionCodigoOrigen: posCode,
            depositoIdDestino: destDepotId,
            posicionIdDestino: destPosId,
            itemId: item.id,
            lotId: batch.id,
            codigoInterno: item.codigoInterno || '',
            descripcion: item.descripcion || 'Material',
            categoria: getCategoryName(entry),
            proveedor: getSupplierName(entry),
            lotNumber: batch.lotNumber || '—',
            unidadPrincipal: item.unidadPrincipal || 'kg',
            unidadSecundaria: item.unidadSecundaria || null,
            kilosPorCaja: item.kilosPorCaja != null ? Number(item.kilosPorCaja) : null,
            maxPrincipal: maxP,
            maxSecundaria: maxS,
            qtyPrincipal: String(round2(qtyP)),
            qtySecundaria: qtyS > 0 ? String(round2(qtyS)) : '',
        };

        setQueue(prev => [...prev, newItem]);
        // Limpiar cantidades del borrador para poder repartir el resto a otro destino de inmediato
        setRowDrafts(prev => ({
            ...prev,
            [key]: {
                qtySec: '',
                qtyPrin: '',
                destDepotId: prev[key]?.destDepotId,
                destPosId: '',
            },
        }));

        // Foco automático: si quedó saldo en esta fila vuelve a sus unidades; si no, pasa a la siguiente fila activa o al buscador
        const stillHasRemaining = remP - qtyP > 0.001;
        setTimeout(() => {
            if (stillHasRemaining && rowQtySecRefs.current[key]) {
                rowQtySecRefs.current[key]?.focus();
                rowQtySecRefs.current[key]?.select();
                return;
            }
            const group = positionGroups.find(g => g.posicionId === posId);
            if (group) {
                const idx = group.entries.findIndex((e: any) => {
                    const eKey = makeStockKey(
                        e.posicionId || e.posicion?.id,
                        e.batch?.item?.id,
                        e.batch?.id
                    );
                    return eKey === key;
                });
                for (let i = idx + 1; i < group.entries.length; i++) {
                    const nextEntry = group.entries[i];
                    const nextKey = makeStockKey(
                        nextEntry.posicionId || nextEntry.posicion?.id,
                        nextEntry.batch?.item?.id,
                        nextEntry.batch?.id
                    );
                    const nextInput = rowQtySecRefs.current[nextKey];
                    if (nextInput) {
                        nextInput.focus();
                        nextInput.select();
                        return;
                    }
                }
            }
            searchInputRef.current?.focus();
            searchInputRef.current?.select();
        }, 40);
    };

    // Mover posición / pallet entero (todas sus partidas con saldo restante)
    const handleMoveWholePosition = (group: PositionGroup, overrideDestDepotId?: string, overrideDestPosId?: string) => {
        setFeedback(null);
        const draft = palletDests[group.posicionId];
        const destDepotId = overrideDestDepotId || draft?.destDepotId || defaultDestDepotId || group.depositoId;
        const destPosId =
            overrideDestPosId ||
            draft?.destPosId ||
            (defaultDestPosId && destDepotId === defaultDestDepotId && defaultDestPosId !== group.posicionId
                ? defaultDestPosId
                : '');

        if (!destDepotId || !destPosId) {
            setFeedback({
                type: 'error',
                message: `Elegí una posición destino para el pallet ${group.posicionCodigo}.`,
            });
            return;
        }
        if (destPosId === group.posicionId) {
            setFeedback({
                type: 'error',
                message: `El destino del pallet ${group.posicionCodigo} no puede ser la misma posición.`,
            });
            return;
        }

        const additions: QueuedMovement[] = [];
        for (const entry of group.entries) {
            const posId = entry.posicionId || entry.posicion?.id;
            const item = entry.batch?.item;
            const batch = entry.batch;
            if (!posId || !item?.id || !batch?.id) continue;

            const key = makeStockKey(posId, item.id, batch.id);
            const maxP = Number(entry.qtyPrincipal || 0);
            const maxS = Number(entry.qtySecundaria || 0);
            const used = queuedUsageByKey.get(key) || { qtyP: 0, qtyS: 0, count: 0 };
            const remP = round2(Math.max(0, maxP - used.qtyP));
            const remS = round2(Math.max(0, maxS - used.qtyS));
            if (remP <= 0.0001) continue;

            additions.push({
                uid: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                stockKey: key,
                depositoIdOrigen: group.depositoId,
                depositoNombreOrigen: group.depositoNombre,
                posicionIdOrigen: posId,
                posicionCodigoOrigen: group.posicionCodigo,
                depositoIdDestino: destDepotId,
                posicionIdDestino: destPosId,
                itemId: item.id,
                lotId: batch.id,
                codigoInterno: item.codigoInterno || '',
                descripcion: item.descripcion || 'Material',
                categoria: getCategoryName(entry),
                proveedor: getSupplierName(entry),
                lotNumber: batch.lotNumber || '—',
                unidadPrincipal: item.unidadPrincipal || 'kg',
                unidadSecundaria: item.unidadSecundaria || null,
                kilosPorCaja: item.kilosPorCaja != null ? Number(item.kilosPorCaja) : null,
                maxPrincipal: maxP,
                maxSecundaria: maxS,
                qtyPrincipal: String(remP),
                qtySecundaria: maxS > 0 && remS > 0 ? String(remS) : '',
            });
        }

        if (additions.length === 0) {
            setFeedback({
                type: 'error',
                message: `La posición ${group.posicionCodigo} ya no tiene saldo pendiente para mover.`,
            });
            return;
        }

        setQueue(prev => [...prev, ...additions]);
        setPalletDests(prev => {
            const copy = { ...prev };
            delete copy[group.posicionId];
            return copy;
        });
        setTimeout(() => {
            searchInputRef.current?.focus();
            searchInputRef.current?.select();
        }, 40);
    };

    // Edición en cola
    const updateQueueRow = (uid: string, patch: Partial<QueuedMovement>) => {
        setQueue(prev => prev.map(row => (row.uid === uid ? { ...row, ...patch } : row)));
    };

    const handleQueueSecChange = (row: QueuedMovement, valStr: string) => {
        const cajas = parseNum(valStr);
        let nextQtyP = row.qtyPrincipal;

        if (valStr.trim() !== '' && cajas > 0) {
            let ratio: number | null = null;
            if (row.kilosPorCaja != null && row.kilosPorCaja > 0) {
                ratio = row.kilosPorCaja;
            } else if (row.maxSecundaria > 0 && row.maxPrincipal > 0) {
                ratio = row.maxPrincipal / row.maxSecundaria;
            }
            if (ratio != null) {
                if (row.maxSecundaria > 0 && Math.abs(cajas - row.maxSecundaria) < 0.001) {
                    nextQtyP = String(row.maxPrincipal);
                } else {
                    nextQtyP = String(round2(cajas * ratio));
                }
            }
        }

        updateQueueRow(row.uid, { qtySecundaria: valStr, qtyPrincipal: nextQtyP });
    };

    const removeQueueRow = (uid: string) => {
        setQueue(prev => prev.filter(r => r.uid !== uid));
    };

    // Validación por fila en cola
    const rowErrors = useMemo(() => {
        const errors = new Map<string, string[]>();
        for (const row of queue) {
            const errs: string[] = [];
            const qp = parseNum(row.qtyPrincipal);
            const qs = row.qtySecundaria.trim() !== '' ? parseNum(row.qtySecundaria) : null;

            if (!row.depositoIdDestino) errs.push('Falta depósito destino');
            if (!row.posicionIdDestino) errs.push('Falta posición destino');
            if (row.posicionIdDestino && row.posicionIdDestino === row.posicionIdOrigen) {
                errs.push('Origen y destino son iguales');
            }
            if (qp <= 0) errs.push('Cantidad debe ser mayor a 0');

            const totalUsed = queuedUsageByKey.get(row.stockKey);
            if (totalUsed && totalUsed.qtyP > row.maxPrincipal + 0.001) {
                errs.push(`Excede stock (${totalUsed.qtyP.toFixed(2)} / ${row.maxPrincipal.toFixed(2)} ${row.unidadPrincipal})`);
            }
            if (qs !== null && qs < 0) {
                errs.push('Cantidad secundaria inválida');
            }
            if (qs !== null && totalUsed && row.maxSecundaria > 0 && totalUsed.qtyS > row.maxSecundaria + 0.001) {
                errs.push(`Excede unidades (${totalUsed.qtyS} / ${row.maxSecundaria})`);
            }

            if (errs.length > 0) errors.set(row.uid, errs);
        }
        return errors;
    }, [queue, queuedUsageByKey]);

    const totalPrincipal = useMemo(
        () => round2(queue.reduce((acc, r) => acc + parseNum(r.qtyPrincipal), 0)),
        [queue]
    );
    const totalSecundaria = useMemo(
        () => round2(queue.reduce((acc, r) => acc + parseNum(r.qtySecundaria), 0)),
        [queue]
    );

    const hasErrors = rowErrors.size > 0;
    const canSubmit = queue.length > 0 && !hasErrors && !isSubmitting;

    const handleConfirmAll = async () => {
        if (!canSubmit) return;
        setFeedback(null);

        const items = queue.map(row => {
            const qp = parseNum(row.qtyPrincipal);
            const qs = row.qtySecundaria.trim() !== '' ? parseNum(row.qtySecundaria) : null;
            return {
                depositoId: row.depositoIdDestino,
                posicionIdOrigen: row.posicionIdOrigen,
                posicionIdDestino: row.posicionIdDestino,
                itemId: row.itemId,
                lotId: row.lotId,
                qtyPrincipal: qp,
                qtySecundaria: qs && qs > 0 ? qs : null,
            };
        });

        try {
            const fechaIso = fecha
                ? new Date(`${fecha}T12:00:00`).toISOString()
                : new Date().toISOString();

            await bulkMoveStock({
                items,
                fecha: fechaIso,
                observaciones:
                    observaciones.trim() ||
                    `Movimientos múltiples V2 (${items.length} ${items.length === 1 ? 'traslado' : 'traslados'})`,
            }).unwrap();

            const count = items.length;
            setConfirmModalOpen(false);
            setQueue([]);
            setRowDrafts({});
            setPalletDests({});
            setObservaciones('');
            setFeedback({
                type: 'success',
                message: `Se ejecutaron ${count} ${count === 1 ? 'movimiento' : 'movimientos'} correctamente en una única operación.`,
            });
            if (!shouldSkipStock) {
                refetchStock();
            }
            setTimeout(() => {
                searchInputRef.current?.focus();
            }, 60);
        } catch (e: any) {
            setConfirmModalOpen(false);
            setFeedback({
                type: 'error',
                message: e?.data?.message || e?.message || 'Error al confirmar los movimientos múltiples.',
            });
        }
    };

    // Atajos globales de teclado: F2/Alt+B -> buscador, Ctrl+Enter -> modal confirmar, Esc -> cerrar modal
    useEffect(() => {
        const onGlobalKeyDown = (e: globalThis.KeyboardEvent) => {
            if (confirmModalOpen) {
                if (e.key === 'Escape') {
                    e.preventDefault();
                    if (!isSubmitting) setConfirmModalOpen(false);
                }
                return;
            }
            if (e.key === 'F2' || (e.altKey && e.key.toLowerCase() === 'b')) {
                e.preventDefault();
                searchInputRef.current?.focus();
                searchInputRef.current?.select();
                return;
            }
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                if (canSubmit) {
                    e.preventDefault();
                    setConfirmModalOpen(true);
                }
            }
        };
        window.addEventListener('keydown', onGlobalKeyDown);
        return () => window.removeEventListener('keydown', onGlobalKeyDown);
    }, [confirmModalOpen, canSubmit, isSubmitting]);

    // Auto-foco en el botón de confirmar al abrir el modal
    useEffect(() => {
        if (confirmModalOpen) {
            setTimeout(() => confirmModalBtnRef.current?.focus(), 40);
        }
    }, [confirmModalOpen]);

    const getPosCodeById = (depotId: string, posId: string): string => {
        const depot = availableDepots.find((d: any) => d.id === depotId);
        const pos = depot?.positions?.find((p: any) => p.id === posId);
        return pos?.codigo || '—';
    };

    const handleQtySecKeyDown = (e: KeyboardEvent<HTMLInputElement>, key: string) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            const prinInput = rowQtyPrinRefs.current[key];
            if (prinInput) {
                prinInput.focus();
                prinInput.select();
            }
        }
    };

    const handleQtyPrinKeyDown = (e: KeyboardEvent<HTMLInputElement>, key: string, hasDest: boolean) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            if (hasDest) {
                rowAddBtnRefs.current[key]?.focus();
            } else {
                rowDestRefs.current[key]?.focus();
            }
        }
    };

    const compactInputStyle: CSSProperties = {
        padding: '5px 7px',
        fontSize: '12px',
    };

    return (
        <div
            style={{
                padding: isMobile ? '10px' : '10px 16px',
                maxWidth: '100%',
                margin: '0 auto',
                boxSizing: 'border-box',
                width: '100%',
                ...(isWide
                    ? {
                          height: 'calc(100vh - 68px)',
                          display: 'flex',
                          flexDirection: 'column',
                          overflow: 'hidden',
                      }
                    : {}),
            }}
        >
            {/* Cabecera compacta + guía de atajos de teclado */}
            <div
                style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '8px',
                    marginBottom: '8px',
                    flexShrink: 0,
                }}
            >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <h2 style={{ margin: 0, fontSize: isMobile ? '17px' : '19px', fontWeight: 800, color: 'var(--text-primary, #f3f4f6)' }}>
                        Movimientos Múltiples V2
                    </h2>
                    {!isMobile && (
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: 'var(--text-muted, #9ca3af)' }}>
                            <span style={kbdStyle}>F2</span> Buscar
                            <span style={{ opacity: 0.4 }}>·</span>
                            <span style={kbdStyle}>Enter → Enter</span> Encolar destino
                            <span style={{ opacity: 0.4 }}>·</span>
                            <span style={kbdStyle}>Ctrl+Enter</span> Confirmar lote
                        </div>
                    )}
                </div>
                <Btn variant="secondary" small tabIndex={-1} onClick={() => navigate('/movimientos-multiples')}>
                    Ver V1
                </Btn>
            </div>

            {feedback && (
                <div
                    style={{
                        marginBottom: '8px',
                        padding: '8px 12px',
                        borderRadius: '8px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '10px',
                        flexShrink: 0,
                        background:
                            feedback.type === 'success'
                                ? 'rgba(16, 185, 129, 0.12)'
                                : 'rgba(239, 68, 68, 0.12)',
                        border:
                            feedback.type === 'success'
                                ? '1px solid rgba(16, 185, 129, 0.35)'
                                : '1px solid rgba(239, 68, 68, 0.35)',
                        color: feedback.type === 'success' ? '#34d399' : '#f87171',
                        fontSize: '12px',
                        fontWeight: 600,
                    }}
                >
                    <span>
                        {feedback.type === 'success' ? '✅ ' : '⚠️ '}
                        {feedback.message}
                    </span>
                    <button
                        type="button"
                        tabIndex={-1}
                        onClick={() => setFeedback(null)}
                        style={{
                            background: 'none',
                            border: 'none',
                            color: 'inherit',
                            cursor: 'pointer',
                            fontSize: '15px',
                        }}
                    >
                        ✕
                    </button>
                </div>
            )}

            {/* CONTENEDOR PRINCIPAL: 2 COLUMNAS EN DESKTOP (>=1200px), APILADO EN PANTALLAS CHICAS */}
            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: isWide ? 'minmax(0, 1.75fr) minmax(370px, 1fr)' : '1fr',
                    gap: '12px',
                    flex: isWide ? 1 : undefined,
                    minHeight: isWide ? 0 : undefined,
                    alignItems: isWide ? 'stretch' : 'start',
                }}
            >
            {/* BLOQUE 1 (IZQUIERDA): FILTROS + STOCK AGRUPADO POR POSICIÓN */}
            <Card
                style={{
                    background: 'rgba(255, 255, 255, 0.03)',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    borderTop: '2px solid #f59e0b',
                    display: 'flex',
                    flexDirection: 'column',
                    minHeight: 0,
                    height: isWide ? '100%' : undefined,
                }}
            >
                <div
                    style={{
                        padding: '7px 12px',
                        borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
                        background: 'rgba(245, 158, 11, 0.08)',
                        display: 'flex',
                        flexWrap: 'wrap',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px',
                        flexShrink: 0,
                    }}
                >
                    <div
                        style={{
                            fontSize: '11px',
                            fontWeight: 800,
                            textTransform: 'uppercase',
                            letterSpacing: '0.07em',
                            color: '#f59e0b',
                            display: 'flex',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: '6px',
                        }}
                    >
                        <span>1.</span> Stock por posición
                        {!shouldSkipStock && (
                            <>
                                <Badge color="#f59e0b">{positionGroups.length} pos.</Badge>
                                <Badge color="#38bdf8">{filteredStock.length} part.</Badge>
                            </>
                        )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                        <label
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                fontSize: '11px',
                                color: 'var(--text-muted, #9ca3af)',
                                cursor: 'pointer',
                                userSelect: 'none',
                            }}
                        >
                            <input
                                type="checkbox"
                                tabIndex={-1}
                                checked={hideExhausted}
                                onChange={e => setHideExhausted(e.target.checked)}
                            />
                            Ocultar ubicados
                        </label>

                        {positionGroups.length > 1 && (
                            <Btn small variant="secondary" tabIndex={-1} onClick={toggleAllPositions}>
                                {allCollapsed ? 'Expandir' : 'Solo cabeceras'}
                            </Btn>
                        )}
                    </div>
                </div>

                {/* Filtros + Destino rápido en 1 sola fila compacta */}
                <div
                    style={{
                        padding: '8px 12px',
                        borderBottom: '1px solid var(--border-subtle, #1e2133)',
                        display: 'grid',
                        gridTemplateColumns: isMobile
                            ? '1fr'
                            : '0.9fr 0.9fr 1.6fr 1px 0.85fr 0.95fr',
                        gap: '8px',
                        alignItems: 'end',
                        background: 'rgba(0, 0, 0, 0.08)',
                        flexShrink: 0,
                    }}
                >
                    <Select
                        label="Depósito origen"
                        value={originDepotId}
                        onChange={val => {
                            setOriginDepotId(val);
                            setOriginPosId('');
                        }}
                        options={depotOptions}
                    />
                    <SearchSelect
                        compact
                        label="Posición origen"
                        value={originPosId}
                        onChange={setOriginPosId}
                        options={[{ value: '', label: 'Todas' }, ...originPosOptions]}
                        placeholder="Todas..."
                        disabled={!originDepotId}
                    />
                    <Input
                        label="Buscar (F2)"
                        value={searchText}
                        onChange={setSearchText}
                        inputRef={searchInputRef}
                        inputProps={{ style: compactInputStyle }}
                        placeholder="Material, partida, proveedor o posición..."
                    />

                    {!isMobile && (
                        <div
                            style={{
                                height: '30px',
                                background: 'var(--border-color, #2a2d3e)',
                            }}
                        />
                    )}

                    <Select
                        label="Dest. rápido: Dep."
                        value={defaultDestDepotId}
                        onChange={val => {
                            setDefaultDestDepotId(val);
                            setDefaultDestPosId('');
                        }}
                        options={depotOptions}
                    />
                    <SearchSelect
                        compact
                        label="Dest. rápido: Pos."
                        value={defaultDestPosId}
                        onChange={setDefaultDestPosId}
                        options={[{ value: '', label: 'Sin fijar' }, ...defaultDestPosOptions]}
                        placeholder="Fijar destino..."
                        disabled={!defaultDestDepotId}
                    />
                </div>

                {/* Lista agrupada por posición (scroll interno independiente) */}
                <div style={{ flex: isWide ? 1 : undefined, maxHeight: isWide ? undefined : '460px', overflowY: 'auto', minHeight: 0 }}>
                    {shouldSkipStock ? (
                        <div
                            style={{
                                padding: '36px 16px',
                                textAlign: 'center',
                                color: 'var(--text-subtle, #6b7280)',
                                fontSize: '13px',
                            }}
                        >
                            Elegí un depósito de origen o escribí al menos 2 letras para buscar stock.
                        </div>
                    ) : fetchingStock && stockList.length === 0 ? (
                        <Spinner padding="36px" />
                    ) : positionGroups.length === 0 ? (
                        <div
                            style={{
                                padding: '36px 16px',
                                textAlign: 'center',
                                color: 'var(--text-subtle, #6b7280)',
                                fontSize: '13px',
                            }}
                        >
                            No se encontró stock con los filtros seleccionados.
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                            {positionGroups.map(group => {
                                const isCollapsed = !!collapsedPositions[group.posicionId];
                                const palletDraft = palletDests[group.posicionId] || {};
                                const palletDestDepotId =
                                    palletDraft.destDepotId || defaultDestDepotId || group.depositoId;
                                const palletDestPosOptions = getPosOptionsForDepot(palletDestDepotId).filter(
                                    (p: { value: string }) => p.value !== group.posicionId
                                );
                                const palletDestPosId = palletDraft.destPosId || '';
                                const canUseQuickDestForPallet =
                                    !!defaultDestDepotId &&
                                    !!defaultDestPosId &&
                                    defaultDestPosId !== group.posicionId;

                                return (
                                    <div
                                        key={group.posicionId}
                                        style={{
                                            borderBottom: '1px solid var(--border-color, #2a2d3e)',
                                        }}
                                    >
                                        {/* CABECERA DE POSICIÓN (PALLET ENTERO) */}
                                        <div
                                            style={{
                                                padding: '5px 10px',
                                                background: 'rgba(255, 255, 255, 0.03)',
                                                borderBottom: '1px solid rgba(255, 255, 255, 0.06)',
                                                display: 'flex',
                                                flexWrap: 'wrap',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                gap: '8px',
                                            }}
                                        >
                                            <div
                                                onClick={() =>
                                                    setCollapsedPositions(prev => ({
                                                        ...prev,
                                                        [group.posicionId]: !prev[group.posicionId],
                                                    }))
                                                }
                                                style={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    flexWrap: 'wrap',
                                                    gap: '6px',
                                                    cursor: 'pointer',
                                                    userSelect: 'none',
                                                }}
                                            >
                                                <span style={{ fontSize: '11px', color: '#9ca3af', width: '12px' }}>
                                                    {isCollapsed ? '▸' : '▾'}
                                                </span>
                                                <Badge color="#38bdf8">{group.posicionCodigo}</Badge>
                                                {!originDepotId && (
                                                    <span style={{ fontSize: '11px', color: '#9ca3af' }}>
                                                        {group.depositoNombre}
                                                    </span>
                                                )}
                                                <span style={{ fontSize: '11px', color: '#d1d5db', fontWeight: 600 }}>
                                                    {group.entries.length}p
                                                </span>
                                                <span style={{ fontSize: '11px', color: '#9ca3af' }}>
                                                    · <strong style={{ color: '#f3f4f6' }}>{group.totalRemP.toFixed(1)} kg</strong>
                                                    {group.totalRemS > 0 && (
                                                        <> / <strong style={{ color: '#38bdf8' }}>{group.totalRemS}u</strong></>
                                                    )}
                                                </span>
                                            </div>

                                            {/* Controles para mover el pallet entero (doble Enter) */}
                                            {group.activeCount > 0 ? (
                                                <div
                                                    style={{
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        flexWrap: 'wrap',
                                                        gap: '5px',
                                                    }}
                                                >
                                                    {canUseQuickDestForPallet && !palletDestPosId && (
                                                        <Btn
                                                            small
                                                            variant="secondary"
                                                            tabIndex={-1}
                                                            onClick={() =>
                                                                handleMoveWholePosition(
                                                                    group,
                                                                    defaultDestDepotId,
                                                                    defaultDestPosId
                                                                )
                                                            }
                                                            title={`Mover todas las partidas de ${group.posicionCodigo} a ${defaultDestPosCode}`}
                                                        >
                                                            Pallet → {defaultDestPosCode}
                                                        </Btn>
                                                    )}
                                                    <div style={{ width: '132px' }}>
                                                        <SearchSelect
                                                            compact
                                                            value={palletDestPosId}
                                                            onChange={val =>
                                                                setPalletDests(prev => ({
                                                                    ...prev,
                                                                    [group.posicionId]: {
                                                                        destDepotId: palletDestDepotId,
                                                                        destPosId: val,
                                                                    },
                                                                }))
                                                            }
                                                            onSelectNext={() => palletAddBtnRefs.current[group.posicionId]?.focus()}
                                                            options={palletDestPosOptions}
                                                            placeholder="Dest. pallet..."
                                                        />
                                                    </div>
                                                    <Btn
                                                        small
                                                        buttonRef={el => {
                                                            palletAddBtnRefs.current[group.posicionId] = el;
                                                        }}
                                                        onClick={() => handleMoveWholePosition(group)}
                                                        disabled={!palletDestPosId && !canUseQuickDestForPallet}
                                                        style={{
                                                            padding: '4px 8px',
                                                            background: 'rgba(56, 189, 248, 0.16)',
                                                            border: '1px solid rgba(56, 189, 248, 0.38)',
                                                            color: '#38bdf8',
                                                        }}
                                                    >
                                                        + Pallet
                                                    </Btn>
                                                </div>
                                            ) : (
                                                <Badge color="#10b981">En cola ✓</Badge>
                                            )}
                                        </div>

                                        {/* PARTIDAS DENTRO DE LA POSICIÓN: 1 SOLA LÍNEA COMPACTA POR FILA */}
                                        {!isCollapsed && (
                                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                                                {group.entries.map((entry: any) => {
                                                    const posId = group.posicionId;
                                                    const item = entry.batch?.item;
                                                    const batch = entry.batch;
                                                    const key = makeStockKey(posId, item.id, batch.id);
                                                    const maxP = Number(entry.qtyPrincipal || 0);
                                                    const maxS = Number(entry.qtySecundaria || 0);
                                                    const used = queuedUsageByKey.get(key);
                                                    const remP = round2(Math.max(0, maxP - (used?.qtyP || 0)));
                                                    const remS = round2(Math.max(0, maxS - (used?.qtyS || 0)));
                                                    const exhausted = remP <= 0.0001;

                                                    const draft = rowDrafts[key] || { qtySec: '', qtyPrin: '' };
                                                    const { destDepotId, destPosId } = resolveRowDest(entry, draft);
                                                    const rowDestPosOptions = getPosOptionsForDepot(destDepotId).filter(
                                                        (p: { value: string }) => p.value !== posId
                                                    );
                                                    const catName = getCategoryName(entry);
                                                    const supName = getSupplierName(entry);
                                                    const fullTooltip = [
                                                        item.descripcion,
                                                        item.codigoInterno,
                                                        catName,
                                                        supName,
                                                        `Partida: ${batch.lotNumber || '—'}`,
                                                    ]
                                                        .filter(Boolean)
                                                        .join(' · ');

                                                    return (
                                                        <div
                                                            key={key}
                                                            style={{
                                                                display: 'grid',
                                                                gridTemplateColumns: isMobile
                                                                    ? '1fr'
                                                                    : 'minmax(0, 1fr) 108px 58px 68px 132px 62px',
                                                                alignItems: 'center',
                                                                gap: '6px',
                                                                padding: '4px 10px',
                                                                borderBottom: '1px solid var(--border-subtle, #1e2133)',
                                                                opacity: exhausted ? 0.42 : 1,
                                                                fontSize: '12px',
                                                            }}
                                                        >
                                                            {/* Material · Proveedor · Partida en 1 línea */}
                                                            <div
                                                                title={fullTooltip}
                                                                style={{
                                                                    minWidth: 0,
                                                                    display: 'flex',
                                                                    alignItems: 'center',
                                                                    gap: '6px',
                                                                    overflow: 'hidden',
                                                                    whiteSpace: 'nowrap',
                                                                }}
                                                            >
                                                                <span
                                                                    style={{
                                                                        fontWeight: 600,
                                                                        color: 'var(--text-primary, #f3f4f6)',
                                                                        overflow: 'hidden',
                                                                        textOverflow: 'ellipsis',
                                                                    }}
                                                                >
                                                                    {item.descripcion}
                                                                </span>
                                                                <span
                                                                    style={{
                                                                        color: '#f59e0b',
                                                                        fontWeight: 700,
                                                                        fontSize: '11px',
                                                                        flexShrink: 0,
                                                                    }}
                                                                >
                                                                    #{batch.lotNumber || '—'}
                                                                </span>
                                                                {supName && (
                                                                    <span
                                                                        style={{
                                                                            color: '#9ca3af',
                                                                            fontSize: '11px',
                                                                            fontWeight: 600,
                                                                            flexShrink: 0,
                                                                            maxWidth: '90px',
                                                                            overflow: 'hidden',
                                                                            textOverflow: 'ellipsis',
                                                                        }}
                                                                    >
                                                                        {supName}
                                                                    </span>
                                                                )}
                                                            </div>

                                                            {/* Disponible compacto en 1 línea */}
                                                            <div
                                                                title={used && used.qtyP > 0 ? `${used.qtyP.toFixed(2)} en cola` : undefined}
                                                                style={{
                                                                    textAlign: isMobile ? 'left' : 'right',
                                                                    whiteSpace: 'nowrap',
                                                                    fontSize: '11px',
                                                                }}
                                                            >
                                                                <strong style={{ color: used && used.qtyP > 0 ? '#f59e0b' : '#f3f4f6' }}>
                                                                    {remP.toFixed(1)}
                                                                </strong>
                                                                <span style={{ opacity: 0.6 }}> {item.unidadPrincipal || 'kg'}</span>
                                                                {maxS > 0 && (
                                                                    <span style={{ color: '#38bdf8', fontWeight: 600 }}> · {remS}u</span>
                                                                )}
                                                            </div>

                                                            {/* Unidades */}
                                                            <div>
                                                                {!exhausted ? (
                                                                    <Input
                                                                        type="text"
                                                                        value={draft.qtySec}
                                                                        inputRef={el => {
                                                                            rowQtySecRefs.current[key] = el;
                                                                        }}
                                                                        inputProps={{ style: compactInputStyle }}
                                                                        onChange={val => {
                                                                            const autoP = computePrincipalFromSec(entry, val, remP, remS);
                                                                            updateRowDraft(key, {
                                                                                qtySec: val,
                                                                                qtyPrin: autoP || draft.qtyPrin,
                                                                            });
                                                                        }}
                                                                        onKeyDown={e => handleQtySecKeyDown(e, key)}
                                                                        placeholder={item.unidadSecundaria || 'Un.'}
                                                                    />
                                                                ) : (
                                                                    <span style={{ opacity: 0.35 }}>—</span>
                                                                )}
                                                            </div>

                                                            {/* Kilos */}
                                                            <div>
                                                                {!exhausted ? (
                                                                    <Input
                                                                        type="number"
                                                                        value={draft.qtyPrin}
                                                                        inputRef={el => {
                                                                            rowQtyPrinRefs.current[key] = el;
                                                                        }}
                                                                        inputProps={{ style: compactInputStyle }}
                                                                        onChange={val => updateRowDraft(key, { qtyPrin: val })}
                                                                        onKeyDown={e => handleQtyPrinKeyDown(e, key, Boolean(destPosId))}
                                                                        placeholder={String(remP)}
                                                                    />
                                                                ) : (
                                                                    <span style={{ opacity: 0.35 }}>—</span>
                                                                )}
                                                            </div>

                                                            {/* Destino (1er Enter selecciona y enfoca botón +) */}
                                                            <div>
                                                                {!exhausted ? (
                                                                    <SearchSelect
                                                                        compact
                                                                        value={destPosId}
                                                                        inputRef={el => {
                                                                            rowDestRefs.current[key] = el;
                                                                        }}
                                                                        onChange={val =>
                                                                            updateRowDraft(key, {
                                                                                destDepotId,
                                                                                destPosId: val,
                                                                            })
                                                                        }
                                                                        onSelectNext={() => rowAddBtnRefs.current[key]?.focus()}
                                                                        options={rowDestPosOptions}
                                                                        placeholder="Destino..."
                                                                    />
                                                                ) : (
                                                                    <span style={{ opacity: 0.35 }}>—</span>
                                                                )}
                                                            </div>

                                                            {/* Acciones: Todo (sin Tab) + botón + (2do Enter encola) */}
                                                            <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                                {exhausted ? (
                                                                    <Badge color="#10b981">✓</Badge>
                                                                ) : (
                                                                    <div style={{ display: 'inline-flex', gap: '4px', alignItems: 'center' }}>
                                                                        <button
                                                                            type="button"
                                                                            tabIndex={-1}
                                                                            onClick={() =>
                                                                                updateRowDraft(key, {
                                                                                    qtySec: maxS > 0 ? String(remS) : '',
                                                                                    qtyPrin: String(remP),
                                                                                })
                                                                            }
                                                                            title="Completar todo el saldo restante"
                                                                            style={{
                                                                                background: 'rgba(148, 163, 184, 0.14)',
                                                                                border: '1px solid rgba(148, 163, 184, 0.28)',
                                                                                color: '#cbd5e1',
                                                                                borderRadius: '6px',
                                                                                padding: '4px 5px',
                                                                                fontSize: '10px',
                                                                                fontWeight: 700,
                                                                                cursor: 'pointer',
                                                                            }}
                                                                        >
                                                                            All
                                                                        </button>
                                                                        <Btn
                                                                            small
                                                                            buttonRef={el => {
                                                                                rowAddBtnRefs.current[key] = el;
                                                                            }}
                                                                            onClick={() => handleAddSingleRow(entry)}
                                                                            style={{
                                                                                padding: '4px 9px',
                                                                                background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                                                                                color: '#000000',
                                                                                fontWeight: 800,
                                                                            }}
                                                                            title="Agregar a la cola (Enter)"
                                                                        >
                                                                            +
                                                                        </Btn>
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </Card>

            {/* BLOQUE 2 (DERECHA): COLA DE MOVIMIENTOS A CONFIRMAR */}
            <Card
                style={{
                    background: 'rgba(255, 255, 255, 0.03)',
                    border: '1px solid rgba(255, 255, 255, 0.08)',
                    borderTop: '2px solid #10b981',
                    display: 'flex',
                    flexDirection: 'column',
                    minHeight: 0,
                    height: isWide ? '100%' : undefined,
                }}
            >
                <div
                    style={{
                        padding: '7px 12px',
                        borderBottom: '1px solid var(--border-color, #2a2d3e)',
                        background: 'rgba(52, 211, 153, 0.06)',
                        display: 'flex',
                        flexWrap: 'wrap',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '8px',
                        flexShrink: 0,
                    }}
                >
                    <div
                        style={{
                            fontSize: '11px',
                            fontWeight: 800,
                            textTransform: 'uppercase',
                            letterSpacing: '0.07em',
                            color: '#34d399',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                        }}
                    >
                        <span>2.</span> Cola a confirmar
                        <Badge color="#10b981">{queue.length}</Badge>
                        {hasErrors && <Badge color="#ef4444">{rowErrors.size} err</Badge>}
                    </div>

                    {queue.length > 0 && (
                        <Btn
                            small
                            variant="danger"
                            tabIndex={-1}
                            onClick={() => {
                                if (window.confirm('¿Vaciar toda la cola de movimientos?')) {
                                    setQueue([]);
                                }
                            }}
                        >
                            Vaciar
                        </Btn>
                    )}
                </div>

                {/* Metadatos del lote (compactos en 1 fila) */}
                <div
                    style={{
                        padding: '8px 10px',
                        borderBottom: '1px solid var(--border-subtle, #1e2133)',
                        display: 'grid',
                        gridTemplateColumns: '126px minmax(0, 1fr)',
                        gap: '8px',
                        background: 'rgba(0, 0, 0, 0.06)',
                        flexShrink: 0,
                    }}
                >
                    <Input
                        label="Fecha"
                        type="date"
                        value={fecha}
                        onChange={setFecha}
                        inputProps={{ style: compactInputStyle }}
                    />
                    <Input
                        label="Observaciones (opcional)"
                        value={observaciones}
                        onChange={setObservaciones}
                        inputProps={{ style: compactInputStyle }}
                        placeholder="Ej: Reacomodo, bajada..."
                    />
                </div>

                {/* Lista de cola con scroll propio y filas compactas (sin scroll horizontal) */}
                <div style={{ flex: isWide ? 1 : undefined, maxHeight: isWide ? undefined : '360px', overflowY: 'auto', minHeight: 0 }}>
                    {queue.length === 0 ? (
                        <div
                            style={{
                                padding: '28px 14px',
                                textAlign: 'center',
                                color: 'var(--text-subtle, #6b7280)',
                                fontSize: '12px',
                                lineHeight: 1.5,
                            }}
                        >
                            Cola vacía. Elegí destino a la izquierda y apretá{' '}
                            <strong style={{ color: 'var(--text-primary, #f3f4f6)' }}>Enter → Enter</strong>{' '}
                            para ir sumando movimientos.
                        </div>
                    ) : (
                        <div style={{ display: 'flex', flexDirection: 'column' }}>
                            {queue.map((row, idx) => {
                                const errs = rowErrors.get(row.uid) || [];
                                const destPosOptions = getPosOptionsForDepot(row.depositoIdDestino);
                                const rowTitle = [row.descripcion, `#${row.lotNumber}`, row.proveedor, row.categoria]
                                    .filter(Boolean)
                                    .join(' · ');

                                return (
                                    <div
                                        key={row.uid}
                                        style={{
                                            padding: '6px 10px',
                                            borderBottom: '1px solid var(--border-subtle, #1e2133)',
                                            background: errs.length > 0 ? 'rgba(239, 68, 68, 0.06)' : 'transparent',
                                            display: 'flex',
                                            flexDirection: 'column',
                                            gap: '4px',
                                        }}
                                    >
                                        {/* Línea 1: # · Origen → Destino · Unid · Kg · ✕ */}
                                        <div
                                            style={{
                                                display: 'grid',
                                                gridTemplateColumns: '20px auto 12px minmax(92px, 1fr) 52px 64px 24px',
                                                alignItems: 'center',
                                                gap: '5px',
                                            }}
                                        >
                                            <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-subtle, #6b7280)', textAlign: 'center' }}>
                                                {idx + 1}
                                            </span>
                                            <Badge color="#38bdf8">{row.posicionCodigoOrigen}</Badge>
                                            <span style={{ fontSize: '11px', color: '#6b7280', textAlign: 'center' }}>→</span>
                                            <SearchSelect
                                                compact
                                                value={row.posicionIdDestino}
                                                onChange={val => updateQueueRow(row.uid, { posicionIdDestino: val })}
                                                options={destPosOptions}
                                                placeholder="Destino..."
                                                disabled={!row.depositoIdDestino}
                                            />
                                            <Input
                                                type="text"
                                                value={row.qtySecundaria}
                                                inputProps={{ style: compactInputStyle }}
                                                onChange={val => handleQueueSecChange(row, val)}
                                                placeholder="Un."
                                            />
                                            <Input
                                                type="number"
                                                value={row.qtyPrincipal}
                                                inputProps={{ style: compactInputStyle }}
                                                onChange={val => updateQueueRow(row.uid, { qtyPrincipal: val })}
                                                placeholder={row.unidadPrincipal}
                                            />
                                            <button
                                                type="button"
                                                tabIndex={-1}
                                                onClick={() => removeQueueRow(row.uid)}
                                                title="Quitar de la cola"
                                                style={{
                                                    background: 'rgba(239, 68, 68, 0.12)',
                                                    border: '1px solid rgba(239, 68, 68, 0.25)',
                                                    color: '#f87171',
                                                    borderRadius: '6px',
                                                    width: '24px',
                                                    height: '24px',
                                                    display: 'inline-flex',
                                                    alignItems: 'center',
                                                    justifyContent: 'center',
                                                    cursor: 'pointer',
                                                    fontSize: '11px',
                                                    padding: 0,
                                                }}
                                            >
                                                ✕
                                            </button>
                                        </div>

                                        {/* Línea 2: Material · Partida · Proveedor (1 línea compacta) */}
                                        <div
                                            title={rowTitle}
                                            style={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                gap: '6px',
                                                paddingLeft: '24px',
                                                fontSize: '11px',
                                                color: 'var(--text-muted, #9ca3af)',
                                            }}
                                        >
                                            <div style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                                <span style={{ color: 'var(--text-primary, #e5e7eb)', fontWeight: 600 }}>
                                                    {row.descripcion}
                                                </span>{' '}
                                                <span style={{ color: '#f59e0b', fontWeight: 700 }}>#{row.lotNumber}</span>
                                                {row.proveedor && (
                                                    <span style={{ color: '#9ca3af' }}> · {row.proveedor}</span>
                                                )}
                                            </div>
                                            {availableDepots.length > 1 && (
                                                <select
                                                    tabIndex={-1}
                                                    value={row.depositoIdDestino}
                                                    onChange={e =>
                                                        updateQueueRow(row.uid, {
                                                            depositoIdDestino: e.target.value,
                                                            posicionIdDestino: '',
                                                        })
                                                    }
                                                    style={{
                                                        background: 'var(--bg-primary, #0f1117)',
                                                        border: '1px solid var(--border-strong, #374151)',
                                                        borderRadius: '5px',
                                                        color: 'var(--text-muted, #9ca3af)',
                                                        fontSize: '10px',
                                                        padding: '2px 4px',
                                                        maxWidth: '95px',
                                                        flexShrink: 0,
                                                    }}
                                                >
                                                    {depotOptions.map(o => (
                                                        <option key={o.value} value={o.value}>{o.label}</option>
                                                    ))}
                                                </select>
                                            )}
                                        </div>

                                        {errs.length > 0 && (
                                            <div style={{ fontSize: '11px', color: '#f87171', paddingLeft: '24px', fontWeight: 600 }}>
                                                ⚠ {errs.join(' · ')}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Pie de confirmación siempre visible */}
                <div
                    style={{
                        padding: '10px 12px',
                        borderTop: '1px solid var(--border-color, #2a2d3e)',
                        background: 'rgba(0, 0, 0, 0.16)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px',
                        flexShrink: 0,
                    }}
                >
                    <div style={{ fontSize: '12px', color: 'var(--text-muted, #9ca3af)', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px' }}>
                        {queue.length > 0 ? (
                            <>
                                <span>
                                    <strong style={{ color: 'var(--text-primary, #f3f4f6)' }}>{queue.length}</strong> mov.
                                </span>
                                <span>
                                    Total: <strong style={{ color: '#10b981' }}>{totalPrincipal.toFixed(2)} kg</strong>
                                    {totalSecundaria > 0 && (
                                        <> · <strong style={{ color: '#38bdf8' }}>{totalSecundaria} u</strong></>
                                    )}
                                </span>
                            </>
                        ) : (
                            <span>Agregá al menos un movimiento para confirmar</span>
                        )}
                    </div>

                    <Btn
                        onClick={() => canSubmit && setConfirmModalOpen(true)}
                        disabled={!canSubmit}
                        style={{
                            width: '100%',
                            background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                            color: '#000000',
                            fontWeight: 800,
                        }}
                    >
                        {isSubmitting
                            ? 'Confirmando movimientos...'
                            : `Confirmar ${queue.length} ${queue.length === 1 ? 'movimiento' : 'movimientos'} (Ctrl+Enter)`}
                    </Btn>
                </div>
            </Card>
            </div>

            {/* MODAL DE CONFIRMACIÓN CRÍTICA (resguardo ante Enter accidental) */}
            {confirmModalOpen && (
                <div
                    onClick={() => { if (!isSubmitting) setConfirmModalOpen(false); }}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        background: 'rgba(0, 0, 0, 0.72)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        zIndex: 10000,
                        padding: '16px',
                    }}
                >
                    <div
                        onClick={e => e.stopPropagation()}
                        style={{
                            width: '100%',
                            maxWidth: '580px',
                            maxHeight: '82vh',
                            display: 'flex',
                            flexDirection: 'column',
                            background: 'var(--bg-primary, #0f1117)',
                            border: '1px solid rgba(255, 255, 255, 0.14)',
                            borderTop: '2px solid #f59e0b',
                            borderRadius: '14px',
                            boxShadow: '0 24px 56px rgba(0, 0, 0, 0.8)',
                            overflow: 'hidden',
                        }}
                    >
                        <div
                            style={{
                                padding: '14px 18px',
                                borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
                                background: 'rgba(245, 158, 11, 0.08)',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                            }}
                        >
                            <div>
                                <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary, #f3f4f6)' }}>
                                    Confirmar lote de movimientos
                                </div>
                                <div style={{ fontSize: '12px', color: 'var(--text-muted, #9ca3af)', marginTop: '2px' }}>
                                    Fecha: <strong>{fecha}</strong> · {queue.length} {queue.length === 1 ? 'movimiento' : 'movimientos'} ·{' '}
                                    <strong style={{ color: '#10b981' }}>{totalPrincipal.toFixed(2)} kg</strong>
                                    {totalSecundaria > 0 && (
                                        <> · <strong style={{ color: '#38bdf8' }}>{totalSecundaria} u</strong></>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div style={{ overflowY: 'auto', padding: '10px 16px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            {queue.map((row, idx) => (
                                <div
                                    key={row.uid}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'space-between',
                                        gap: '8px',
                                        padding: '6px 10px',
                                        borderRadius: '8px',
                                        background: 'rgba(255, 255, 255, 0.03)',
                                        border: '1px solid rgba(255, 255, 255, 0.06)',
                                        fontSize: '12px',
                                    }}
                                >
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, overflow: 'hidden' }}>
                                        <span style={{ color: '#6b7280', fontWeight: 700 }}>{idx + 1}.</span>
                                        <Badge color="#38bdf8">{row.posicionCodigoOrigen}</Badge>
                                        <span style={{ color: '#9ca3af' }}>→</span>
                                        <Badge color="#10b981">{getPosCodeById(row.depositoIdDestino, row.posicionIdDestino)}</Badge>
                                        <span style={{ color: '#f3f4f6', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                            {row.descripcion}
                                        </span>
                                        <span style={{ color: '#f59e0b', fontWeight: 700, flexShrink: 0 }}>#{row.lotNumber}</span>
                                    </div>
                                    <div style={{ whiteSpace: 'nowrap', fontWeight: 700, color: '#10b981', flexShrink: 0 }}>
                                        {parseNum(row.qtyPrincipal).toFixed(2)} {row.unidadPrincipal}
                                        {row.qtySecundaria.trim() !== '' && (
                                            <span style={{ color: '#38bdf8', fontWeight: 600 }}> ({row.qtySecundaria}u)</span>
                                        )}
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div
                            style={{
                                padding: '12px 18px',
                                borderTop: '1px solid rgba(255, 255, 255, 0.08)',
                                display: 'flex',
                                justifyContent: 'flex-end',
                                gap: '10px',
                                background: 'rgba(0, 0, 0, 0.2)',
                            }}
                        >
                            <Btn
                                variant="secondary"
                                disabled={isSubmitting}
                                onClick={() => setConfirmModalOpen(false)}
                            >
                                Cancelar (Esc)
                            </Btn>
                            <Btn
                                buttonRef={confirmModalBtnRef}
                                disabled={isSubmitting}
                                onClick={handleConfirmAll}
                                style={{
                                    background: 'linear-gradient(135deg, #f59e0b, #d97706)',
                                    color: '#000000',
                                    fontWeight: 800,
                                }}
                            >
                                {isSubmitting ? 'Ejecutando...' : 'Confirmar y mover stock (Enter)'}
                            </Btn>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

const kbdStyle: CSSProperties = {
    display: 'inline-block',
    padding: '1px 5px',
    fontSize: '10px',
    fontWeight: 700,
    borderRadius: '4px',
    background: 'rgba(245, 158, 11, 0.12)',
    border: '1px solid rgba(245, 158, 11, 0.3)',
    color: '#f59e0b',
};
