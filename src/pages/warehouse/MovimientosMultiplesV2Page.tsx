import { useState, useEffect, useMemo } from 'react';
import type { CSSProperties, KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useSelector } from 'react-redux';
import { useGetDepotsQuery } from '../../features/warehouse/deposito/api/deposito.api';
import { useGetStockQuery, useBulkMoveStockMutation } from '../../features/warehouse/stock/api/stock.api';
import { selectCurrentUser, selectAllowedDepots } from '../../entities/auth/model/authSlice';
import { PageHeader, Card, Select, SearchSelect, Input, Btn, Badge, useIsMobile, Spinner } from '../../shared/ui';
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
        } catch (e: any) {
            setFeedback({
                type: 'error',
                message: e?.data?.message || e?.message || 'Error al confirmar los movimientos múltiples.',
            });
        }
    };

    const handleInlineKeyDown = (e: KeyboardEvent<HTMLInputElement>, entry: any) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleAddSingleRow(entry);
        }
    };

    return (
        <div
            style={{
                padding: isMobile ? '12px' : '20px 24px',
                maxWidth: '100%',
                margin: '0 auto',
                boxSizing: 'border-box',
                width: '100%',
            }}
        >
            <PageHeader
                title="Movimientos Múltiples V2"
                subtitle="Repartí partidas de una entrada, mové pallets enteros por posición o bajá cajas sueltas en una sola pantalla"
            >
                <Btn variant="secondary" small={isMobile} onClick={() => navigate('/movimientos-multiples')}>
                    Ver V1
                </Btn>
            </PageHeader>

            {feedback && (
                <div
                    style={{
                        marginBottom: '14px',
                        padding: '11px 15px',
                        borderRadius: '10px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '12px',
                        background:
                            feedback.type === 'success'
                                ? 'rgba(16, 185, 129, 0.12)'
                                : 'rgba(239, 68, 68, 0.12)',
                        border:
                            feedback.type === 'success'
                                ? '1px solid rgba(16, 185, 129, 0.35)'
                                : '1px solid rgba(239, 68, 68, 0.35)',
                        color: feedback.type === 'success' ? '#34d399' : '#f87171',
                        fontSize: '13px',
                        fontWeight: 600,
                    }}
                >
                    <span>
                        {feedback.type === 'success' ? '✅ ' : '⚠️ '}
                        {feedback.message}
                    </span>
                    <button
                        onClick={() => setFeedback(null)}
                        style={{
                            background: 'none',
                            border: 'none',
                            color: 'inherit',
                            cursor: 'pointer',
                            fontSize: '16px',
                        }}
                    >
                        ✕
                    </button>
                </div>
            )}

            {/* BLOQUE 1: FILTROS + STOCK AGRUPADO POR POSICIÓN CON ASIGNACIÓN DIRECTA */}
            <Card style={{ marginBottom: '20px', border: '1px solid rgba(99, 102, 241, 0.25)' }}>
                <div
                    style={{
                        padding: '10px 16px',
                        borderBottom: '1px solid var(--border-color, #2a2d3e)',
                        background: 'rgba(99, 102, 241, 0.06)',
                        display: 'flex',
                        flexWrap: 'wrap',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '10px',
                    }}
                >
                    <div
                        style={{
                            fontSize: '12px',
                            fontWeight: 800,
                            textTransform: 'uppercase',
                            letterSpacing: '0.08em',
                            color: '#a5b4fc',
                            display: 'flex',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: '8px',
                        }}
                    >
                        <span>1.</span> Stock disponible por posición
                        {!shouldSkipStock && (
                            <>
                                <Badge color="#6366f1">{positionGroups.length} pos.</Badge>
                                <Badge color="#4f46e5">{filteredStock.length} partidas</Badge>
                            </>
                        )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                        <label
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                fontSize: '12px',
                                color: 'var(--text-muted, #9ca3af)',
                                cursor: 'pointer',
                                userSelect: 'none',
                            }}
                        >
                            <input
                                type="checkbox"
                                checked={hideExhausted}
                                onChange={e => setHideExhausted(e.target.checked)}
                            />
                            Ocultar ubicados
                        </label>

                        {positionGroups.length > 1 && (
                            <Btn small variant="secondary" onClick={toggleAllPositions}>
                                {allCollapsed ? 'Expandir posiciones' : 'Solo cabeceras (pallets)'}
                            </Btn>
                        )}
                    </div>
                </div>

                {/* Filtros + Destino rápido */}
                <div
                    style={{
                        padding: '12px 16px',
                        borderBottom: '1px solid var(--border-subtle, #1e2133)',
                        display: 'grid',
                        gridTemplateColumns: isMobile
                            ? '1fr'
                            : '1fr 0.9fr 1.8fr 1px 1fr 1fr',
                        gap: '10px',
                        alignItems: 'end',
                        background: 'rgba(0, 0, 0, 0.08)',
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
                        label="Posición origen (opcional)"
                        value={originPosId}
                        onChange={setOriginPosId}
                        options={[{ value: '', label: 'Todas las posiciones' }, ...originPosOptions]}
                        placeholder="Todas..."
                        disabled={!originDepotId}
                    />
                    <Input
                        label="Buscar (descripción, categoría, partida, proveedor o posición)"
                        value={searchText}
                        onChange={setSearchText}
                        placeholder="Ej: blanco rontaltex · 40/1 negro · P1- · partida 123..."
                    />

                    {!isMobile && (
                        <div
                            style={{
                                height: '38px',
                                background: 'var(--border-color, #2a2d3e)',
                            }}
                        />
                    )}

                    <Select
                        label="Destino rápido: Depósito"
                        value={defaultDestDepotId}
                        onChange={val => {
                            setDefaultDestDepotId(val);
                            setDefaultDestPosId('');
                        }}
                        options={depotOptions}
                    />
                    <SearchSelect
                        label="Destino rápido: Posición"
                        value={defaultDestPosId}
                        onChange={setDefaultDestPosId}
                        options={[{ value: '', label: 'Sin fijar' }, ...defaultDestPosOptions]}
                        placeholder="Fijar destino común..."
                        disabled={!defaultDestDepotId}
                    />
                </div>

                {/* Lista agrupada por posición */}
                <div style={{ maxHeight: '460px', overflowY: 'auto' }}>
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
                                                padding: '8px 14px',
                                                background: 'rgba(99, 102, 241, 0.07)',
                                                display: 'flex',
                                                flexWrap: 'wrap',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                gap: '10px',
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
                                                    gap: '8px',
                                                    cursor: 'pointer',
                                                    userSelect: 'none',
                                                }}
                                            >
                                                <span style={{ fontSize: '12px', color: '#9ca3af', width: '14px' }}>
                                                    {isCollapsed ? '▸' : '▾'}
                                                </span>
                                                <Badge color="#6366f1">{group.posicionCodigo}</Badge>
                                                {!originDepotId && (
                                                    <span style={{ fontSize: '11px', color: '#9ca3af' }}>
                                                        {group.depositoNombre}
                                                    </span>
                                                )}
                                                <span style={{ fontSize: '12px', color: '#d1d5db', fontWeight: 600 }}>
                                                    {group.entries.length}{' '}
                                                    {group.entries.length === 1 ? 'partida' : 'partidas'}
                                                </span>
                                                <span style={{ fontSize: '12px', color: '#9ca3af' }}>
                                                    · Disp:{' '}
                                                    <strong style={{ color: '#f3f4f6' }}>
                                                        {group.totalRemP.toFixed(2)} kg
                                                    </strong>
                                                    {group.totalRemS > 0 && (
                                                        <>
                                                            {' '}
                                                            / <strong style={{ color: '#a5b4fc' }}>{group.totalRemS} unid.</strong>
                                                        </>
                                                    )}
                                                </span>
                                            </div>

                                            {/* Controles para mover el pallet entero */}
                                            {group.activeCount > 0 ? (
                                                <div
                                                    style={{
                                                        display: 'flex',
                                                        alignItems: 'center',
                                                        flexWrap: 'wrap',
                                                        gap: '6px',
                                                    }}
                                                >
                                                    {canUseQuickDestForPallet && !palletDestPosId && (
                                                        <Btn
                                                            small
                                                            variant="secondary"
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
                                                    <div style={{ width: '150px' }}>
                                                        <SearchSelect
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
                                                            options={palletDestPosOptions}
                                                            placeholder="Destino pallet..."
                                                        />
                                                    </div>
                                                    <Btn
                                                        small
                                                        onClick={() => handleMoveWholePosition(group)}
                                                        disabled={!palletDestPosId && !canUseQuickDestForPallet}
                                                    >
                                                        + Mover pallet
                                                    </Btn>
                                                </div>
                                            ) : (
                                                <Badge color="#10b981">Posición completa en cola</Badge>
                                            )}
                                        </div>

                                        {/* PARTIDAS DENTRO DE LA POSICIÓN */}
                                        {!isCollapsed && (
                                            <div style={{ overflowX: 'auto' }}>
                                                <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '820px' }}>
                                                    <thead>
                                                        <tr
                                                            style={{
                                                                borderBottom: '1px solid var(--border-subtle, #1e2133)',
                                                                background: 'rgba(0, 0, 0, 0.14)',
                                                            }}
                                                        >
                                                            <th style={thStyle}>Material / Categoría / Proveedor</th>
                                                            <th style={{ ...thStyle, width: '130px' }}>Partida</th>
                                                            <th style={{ ...thStyle, width: '125px', textAlign: 'right' }}>Disponible</th>
                                                            <th style={{ ...thStyle, width: '95px' }}>Unidades</th>
                                                            <th style={{ ...thStyle, width: '105px' }}>Kilos / Cant.</th>
                                                            <th style={{ ...thStyle, width: '175px' }}>Destino</th>
                                                            <th style={{ ...thStyle, width: '110px', textAlign: 'right' }}>Acción</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody>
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

                                                            return (
                                                                <tr
                                                                    key={key}
                                                                    style={{
                                                                        borderBottom: '1px solid var(--border-subtle, #1e2133)',
                                                                        opacity: exhausted ? 0.45 : 1,
                                                                    }}
                                                                >
                                                                    <td style={tdStyle}>
                                                                        <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-primary, #f3f4f6)' }}>
                                                                            {item.descripcion}
                                                                        </div>
                                                                        <div style={{ fontSize: '11px', color: 'var(--text-subtle, #9ca3af)', marginTop: '2px', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                                                                            {catName && (
                                                                                <span
                                                                                    style={{
                                                                                        background: 'rgba(99, 102, 241, 0.14)',
                                                                                        color: '#a5b4fc',
                                                                                        padding: '1px 6px',
                                                                                        borderRadius: '4px',
                                                                                        fontWeight: 600,
                                                                                    }}
                                                                                >
                                                                                    {catName}
                                                                                </span>
                                                                            )}
                                                                            {supName && (
                                                                                <span style={{ color: '#fbbf24', fontWeight: 600 }}>
                                                                                    {supName}
                                                                                </span>
                                                                            )}
                                                                            {item.codigoInterno && (
                                                                                <span style={{ opacity: 0.7 }}>{item.codigoInterno}</span>
                                                                            )}
                                                                        </div>
                                                                    </td>

                                                                    <td style={tdStyle}>
                                                                        <span style={{ fontSize: '12px', fontWeight: 700, color: '#e5e7eb' }}>
                                                                            {batch.lotNumber || '—'}
                                                                        </span>
                                                                    </td>

                                                                    <td style={{ ...tdStyle, textAlign: 'right' }}>
                                                                        <div style={{ fontWeight: 700, fontSize: '13px' }}>
                                                                            {remP.toFixed(2)}{' '}
                                                                            <span style={{ fontSize: '10px', opacity: 0.65 }}>
                                                                                {item.unidadPrincipal || 'kg'}
                                                                            </span>
                                                                        </div>
                                                                        {maxS > 0 && (
                                                                            <div style={{ fontSize: '11px', color: '#a5b4fc', fontWeight: 600 }}>
                                                                                {remS} / {maxS} {item.unidadSecundaria || 'unid.'}
                                                                            </div>
                                                                        )}
                                                                        {used && used.qtyP > 0 && (
                                                                            <div style={{ fontSize: '10px', color: '#f59e0b' }}>
                                                                                {used.qtyP.toFixed(2)} en cola
                                                                            </div>
                                                                        )}
                                                                    </td>

                                                                    <td style={tdStyle}>
                                                                        {!exhausted ? (
                                                                            <Input
                                                                                type="text"
                                                                                value={draft.qtySec}
                                                                                onChange={val => {
                                                                                    const autoP = computePrincipalFromSec(entry, val, remP, remS);
                                                                                    updateRowDraft(key, {
                                                                                        qtySec: val,
                                                                                        qtyPrin: autoP || draft.qtyPrin,
                                                                                    });
                                                                                }}
                                                                                onKeyDown={e => handleInlineKeyDown(e, entry)}
                                                                                placeholder={item.unidadSecundaria || 'Cajas'}
                                                                            />
                                                                        ) : (
                                                                            <span style={{ opacity: 0.4 }}>—</span>
                                                                        )}
                                                                    </td>

                                                                    <td style={tdStyle}>
                                                                        {!exhausted ? (
                                                                            <Input
                                                                                type="number"
                                                                                value={draft.qtyPrin}
                                                                                onChange={val => updateRowDraft(key, { qtyPrin: val })}
                                                                                onKeyDown={e => handleInlineKeyDown(e, entry)}
                                                                                placeholder={String(remP)}
                                                                            />
                                                                        ) : (
                                                                            <span style={{ opacity: 0.4 }}>—</span>
                                                                        )}
                                                                    </td>

                                                                    <td style={tdStyle}>
                                                                        {!exhausted ? (
                                                                            <SearchSelect
                                                                                value={destPosId}
                                                                                onChange={val =>
                                                                                    updateRowDraft(key, {
                                                                                        destDepotId,
                                                                                        destPosId: val,
                                                                                    })
                                                                                }
                                                                                options={rowDestPosOptions}
                                                                                placeholder="Posición destino..."
                                                                            />
                                                                        ) : (
                                                                            <span style={{ opacity: 0.4 }}>—</span>
                                                                        )}
                                                                    </td>

                                                                    <td style={{ ...tdStyle, textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                                        {exhausted ? (
                                                                            <Badge color="#10b981">Ubicado ✓</Badge>
                                                                        ) : (
                                                                            <div style={{ display: 'inline-flex', gap: '5px', alignItems: 'center' }}>
                                                                                <button
                                                                                    type="button"
                                                                                    onClick={() =>
                                                                                        updateRowDraft(key, {
                                                                                            qtySec: maxS > 0 ? String(remS) : '',
                                                                                            qtyPrin: String(remP),
                                                                                        })
                                                                                    }
                                                                                    title="Completar todo el saldo restante"
                                                                                    style={{
                                                                                        background: 'rgba(148, 163, 184, 0.14)',
                                                                                        border: '1px solid rgba(148, 163, 184, 0.3)',
                                                                                        color: '#cbd5e1',
                                                                                        borderRadius: '6px',
                                                                                        padding: '6px 7px',
                                                                                        fontSize: '11px',
                                                                                        fontWeight: 700,
                                                                                        cursor: 'pointer',
                                                                                    }}
                                                                                >
                                                                                    Todo
                                                                                </button>
                                                                                <Btn
                                                                                    small
                                                                                    onClick={() => handleAddSingleRow(entry)}
                                                                                >
                                                                                    +
                                                                                </Btn>
                                                                            </div>
                                                                        )}
                                                                    </td>
                                                                </tr>
                                                            );
                                                        })}
                                                    </tbody>
                                                </table>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </Card>

            {/* BLOQUE 2: COLA DE MOVIMIENTOS A CONFIRMAR */}
            <Card style={{ border: '1px solid rgba(52, 211, 153, 0.25)' }}>
                <div
                    style={{
                        padding: '10px 16px',
                        borderBottom: '1px solid var(--border-color, #2a2d3e)',
                        background: 'rgba(52, 211, 153, 0.06)',
                        display: 'flex',
                        flexWrap: 'wrap',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '10px',
                    }}
                >
                    <div
                        style={{
                            fontSize: '12px',
                            fontWeight: 800,
                            textTransform: 'uppercase',
                            letterSpacing: '0.08em',
                            color: '#34d399',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                        }}
                    >
                        <span>2.</span> Cola de movimientos a confirmar
                        <Badge color="#10b981">{queue.length}</Badge>
                        {hasErrors && <Badge color="#ef4444">{rowErrors.size} con error</Badge>}
                    </div>

                    {queue.length > 0 && (
                        <Btn
                            small
                            variant="danger"
                            onClick={() => {
                                if (window.confirm('¿Vaciar toda la cola de movimientos?')) {
                                    setQueue([]);
                                }
                            }}
                        >
                            Vaciar cola
                        </Btn>
                    )}
                </div>

                {/* Metadatos del lote */}
                <div
                    style={{
                        padding: '12px 16px',
                        borderBottom: '1px solid var(--border-subtle, #1e2133)',
                        display: 'grid',
                        gridTemplateColumns: isMobile ? '1fr' : '180px 1fr',
                        gap: '12px',
                        background: 'rgba(0, 0, 0, 0.06)',
                    }}
                >
                    <Input label="Fecha" type="date" value={fecha} onChange={setFecha} />
                    <Input
                        label="Observaciones del lote (opcional)"
                        value={observaciones}
                        onChange={setObservaciones}
                        placeholder="Ej: Bajada contenedor, reacomodo pasillo blanco, bajada a pasillo principal..."
                    />
                </div>

                {queue.length === 0 ? (
                    <div
                        style={{
                            padding: '32px 16px',
                            textAlign: 'center',
                            color: 'var(--text-subtle, #6b7280)',
                            fontSize: '13px',
                        }}
                    >
                        Todavía no agregaste movimientos. Cargá cajas/destino arriba o usá{' '}
                        <strong style={{ color: 'var(--text-primary, #f3f4f6)' }}>+ Mover pallet</strong>{' '}
                        en la cabecera de una posición.
                    </div>
                ) : (
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '860px' }}>
                            <thead>
                                <tr style={{ borderBottom: '1px solid var(--border-color, #2a2d3e)' }}>
                                    <th style={{ ...thStyle, width: '34px', textAlign: 'center' }}>#</th>
                                    <th style={thStyle}>Material / Proveedor / Partida</th>
                                    <th style={{ ...thStyle, width: '115px' }}>Origen</th>
                                    <th style={{ ...thStyle, minWidth: '230px' }}>Destino</th>
                                    <th style={{ ...thStyle, width: '110px' }}>Unidades</th>
                                    <th style={{ ...thStyle, width: '130px' }}>Cantidad</th>
                                    <th style={{ ...thStyle, width: '56px', textAlign: 'right' }}></th>
                                </tr>
                            </thead>
                            <tbody>
                                {queue.map((row, idx) => {
                                    const errs = rowErrors.get(row.uid) || [];
                                    const destPosOptions = getPosOptionsForDepot(row.depositoIdDestino);

                                    return (
                                        <tr
                                            key={row.uid}
                                            style={{
                                                borderBottom: '1px solid var(--border-subtle, #1e2133)',
                                                background:
                                                    errs.length > 0
                                                        ? 'rgba(239, 68, 68, 0.05)'
                                                        : 'transparent',
                                                verticalAlign: 'top',
                                            }}
                                        >
                                            <td
                                                style={{
                                                    ...tdStyle,
                                                    textAlign: 'center',
                                                    color: 'var(--text-subtle, #6b7280)',
                                                    fontWeight: 700,
                                                    paddingTop: '14px',
                                                }}
                                            >
                                                {idx + 1}
                                            </td>

                                            <td style={tdStyle}>
                                                <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-primary, #f3f4f6)' }}>
                                                    {row.descripcion}
                                                </div>
                                                <div style={{ fontSize: '11px', color: '#818cf8', marginTop: '2px' }}>
                                                    Partida: {row.lotNumber}
                                                    {row.proveedor && (
                                                        <span style={{ color: '#fbbf24', fontWeight: 600 }}>
                                                            {' '}· {row.proveedor}
                                                        </span>
                                                    )}
                                                    {row.categoria ? ` · ${row.categoria}` : ''}
                                                </div>
                                                {errs.length > 0 && (
                                                    <div style={{ fontSize: '11px', color: '#f87171', marginTop: '4px', fontWeight: 600 }}>
                                                        ⚠ {errs.join(' · ')}
                                                    </div>
                                                )}
                                            </td>

                                            <td style={tdStyle}>
                                                <Badge color="#6366f1">{row.posicionCodigoOrigen}</Badge>
                                                <div style={{ fontSize: '10px', color: 'var(--text-subtle, #6b7280)', marginTop: '2px' }}>
                                                    {row.depositoNombreOrigen}
                                                </div>
                                            </td>

                                            <td style={tdStyle}>
                                                <div style={{ display: 'flex', gap: '6px' }}>
                                                    {availableDepots.length > 1 && (
                                                        <Select
                                                            value={row.depositoIdDestino}
                                                            onChange={val =>
                                                                updateQueueRow(row.uid, {
                                                                    depositoIdDestino: val,
                                                                    posicionIdDestino: '',
                                                                })
                                                            }
                                                            options={depotOptions}
                                                            style={{ flex: 1, minWidth: '105px' }}
                                                        />
                                                    )}
                                                    <SearchSelect
                                                        value={row.posicionIdDestino}
                                                        onChange={val =>
                                                            updateQueueRow(row.uid, { posicionIdDestino: val })
                                                        }
                                                        options={destPosOptions}
                                                        placeholder="Posición destino..."
                                                        disabled={!row.depositoIdDestino}
                                                        style={{ flex: 1, minWidth: '125px' }}
                                                    />
                                                </div>
                                            </td>

                                            <td style={tdStyle}>
                                                <Input
                                                    type="text"
                                                    value={row.qtySecundaria}
                                                    onChange={val => handleQueueSecChange(row, val)}
                                                    placeholder={row.unidadSecundaria || 'Unid.'}
                                                />
                                            </td>

                                            <td style={tdStyle}>
                                                <Input
                                                    type="number"
                                                    value={row.qtyPrincipal}
                                                    onChange={val =>
                                                        updateQueueRow(row.uid, { qtyPrincipal: val })
                                                    }
                                                    placeholder={row.unidadPrincipal}
                                                />
                                            </td>

                                            <td style={{ ...tdStyle, textAlign: 'right' }}>
                                                <button
                                                    onClick={() => removeQueueRow(row.uid)}
                                                    title="Quitar de la cola"
                                                    style={{
                                                        background: 'rgba(239, 68, 68, 0.12)',
                                                        border: '1px solid rgba(239, 68, 68, 0.25)',
                                                        color: '#f87171',
                                                        borderRadius: '6px',
                                                        width: '30px',
                                                        height: '30px',
                                                        display: 'inline-flex',
                                                        alignItems: 'center',
                                                        justifyContent: 'center',
                                                        cursor: 'pointer',
                                                        fontSize: '13px',
                                                    }}
                                                >
                                                    ✕
                                                </button>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}

                {/* Pie de confirmación */}
                <div
                    style={{
                        padding: '14px 16px',
                        borderTop: '1px solid var(--border-color, #2a2d3e)',
                        background: 'rgba(0, 0, 0, 0.12)',
                        display: 'flex',
                        flexWrap: 'wrap',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '12px',
                    }}
                >
                    <div style={{ fontSize: '13px', color: 'var(--text-muted, #9ca3af)' }}>
                        {queue.length > 0 ? (
                            <>
                                <strong style={{ color: 'var(--text-primary, #f3f4f6)' }}>
                                    {queue.length}
                                </strong>{' '}
                                {queue.length === 1 ? 'movimiento' : 'movimientos'} &middot; Total:{' '}
                                <strong style={{ color: '#34d399' }}>{totalPrincipal.toFixed(2)}</strong>
                                {totalSecundaria > 0 && (
                                    <>
                                        {' '}
                                        &middot; Unidades:{' '}
                                        <strong style={{ color: '#a5b4fc' }}>{totalSecundaria}</strong>
                                    </>
                                )}
                            </>
                        ) : (
                            'Agregá al menos un movimiento para confirmar'
                        )}
                    </div>

                    <Btn onClick={handleConfirmAll} disabled={!canSubmit}>
                        {isSubmitting
                            ? 'Confirmando movimientos...'
                            : `Confirmar ${queue.length} ${queue.length === 1 ? 'movimiento' : 'movimientos'}`}
                    </Btn>
                </div>
            </Card>
        </div>
    );
}

const thStyle: CSSProperties = {
    padding: '8px 10px',
    textAlign: 'left',
    fontSize: '11px',
    fontWeight: 700,
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    color: 'var(--text-subtle, #6b7280)',
};

const tdStyle: CSSProperties = {
    padding: '8px 10px',
    fontSize: '13px',
    color: 'var(--text-primary, #f3f4f6)',
};
