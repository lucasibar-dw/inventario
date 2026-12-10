import { useState, useEffect, useMemo } from 'react';
import type { CSSProperties } from 'react';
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
    lotNumber: string;
    remitoNumero: string | null;
    unidadPrincipal: string;
    unidadSecundaria: string | null;
    kilosPorCaja: number | null;
    maxPrincipal: number;
    maxSecundaria: number;
    qtyPrincipal: string;
    qtySecundaria: string;
}

const makeStockKey = (posicionId: string, itemId: string, lotId: string) =>
    `${posicionId}::${itemId}::${lotId}`;

const parseNum = (val: string): number => {
    const n = parseFloat(String(val || '').replace(',', '.'));
    return isNaN(n) ? 0 : n;
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export default function MovimientosMultiplesPage() {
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

    // Filtros del buscador de origen
    const [originDepotId, setOriginDepotId] = useState<string>('');
    const [originPosId, setOriginPosId] = useState<string>('');
    const [searchText, setSearchText] = useState<string>('');

    // Destino rápido (opcional) para pre-completar al agregar a la cola o aplicar masivamente
    const [defaultDestDepotId, setDefaultDestDepotId] = useState<string>('');
    const [defaultDestPosId, setDefaultDestPosId] = useState<string>('');

    // Metadatos del lote de movimientos
    const [fecha, setFecha] = useState<string>(() => new Date().toISOString().split('T')[0]);
    const [observaciones, setObservaciones] = useState<string>('');

    // Selección múltiple en el catálogo de stock disponible
    const [selectedKeys, setSelectedKeys] = useState<string[]>([]);

    // Cola de movimientos a confirmar
    const [queue, setQueue] = useState<QueuedMovement[]>([]);

    // Feedback de ejecución
    const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

    const [bulkMoveStock, { isLoading: isSubmitting }] = useBulkMoveStockMutation();

    // Auto-seleccionar depósito si el usuario tiene solo 1 disponible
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

    // Traer stock del depósito/posición de origen
    const shouldSkipStock = !originDepotId && !originPosId && searchText.trim().length < 2;
    const {
        data: stockList = [],
        isFetching: fetchingStock,
        refetch: refetchStock,
    } = useGetStockQuery(
        {
            depotId: originDepotId || undefined,
            positionId: originPosId || undefined,
            limit: originPosId ? undefined : 300,
            includeRemitoInfo: true,
        },
        { skip: shouldSkipStock }
    );

    // Opciones de posiciones por depósito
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

    // Calcular cuánto ya está reservado en la cola por cada (posicionId, itemId, lotId)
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

    // Filtrar stock en cliente con matchesSearch
    const filteredStock = useMemo(() => {
        if (!searchText.trim()) return stockList;
        return stockList.filter((entry: any) =>
            matchesSearch(
                searchText,
                entry.batch?.item?.descripcion,
                entry.batch?.item?.codigoInterno,
                entry.batch?.item?.category?.nombre || entry.batch?.item?.categoria,
                entry.batch?.lotNumber,
                entry.remitoNumero,
                entry.containerNumber,
                entry.batch?.supplier?.name,
                entry.posicion?.codigo,
                entry.posicion?.depot?.nombre
            )
        );
    }, [stockList, searchText]);

    // Agregar una entrada de stock a la cola (con el saldo restante disponible)
    const addEntriesToQueue = (entries: any[]) => {
        if (!entries.length) return;
        setFeedback(null);

        const nextAdditions: QueuedMovement[] = [];
        const tempUsage = new Map<string, { qtyP: number; qtyS: number }>();

        for (const [k, v] of queuedUsageByKey.entries()) {
            tempUsage.set(k, { qtyP: v.qtyP, qtyS: v.qtyS });
        }

        for (const entry of entries) {
            const posId = entry.posicionId || entry.posicion?.id;
            const depId = entry.depositoId || entry.posicion?.depot?.id || originDepotId;
            const depName =
                entry.posicion?.depot?.nombre ||
                availableDepots.find((d: any) => d.id === depId)?.nombre ||
                'Depósito';
            const posCode = entry.posicion?.codigo || 'S/P';
            const item = entry.batch?.item;
            const batch = entry.batch;
            if (!posId || !item?.id || !batch?.id) continue;

            const stockKey = makeStockKey(posId, item.id, batch.id);
            const maxP = Number(entry.qtyPrincipal || 0);
            const maxS = Number(entry.qtySecundaria || 0);
            const used = tempUsage.get(stockKey) || { qtyP: 0, qtyS: 0 };

            const remP = round2(maxP - used.qtyP);
            const remS = round2(Math.max(0, maxS - used.qtyS));
            if (remP <= 0.0001) continue;

            const destDepot = defaultDestDepotId || depId;
            const destPos =
                defaultDestPosId && destDepot === defaultDestDepotId && defaultDestPosId !== posId
                    ? defaultDestPosId
                    : '';

            nextAdditions.push({
                uid: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
                stockKey,
                depositoIdOrigen: depId,
                depositoNombreOrigen: depName,
                posicionIdOrigen: posId,
                posicionCodigoOrigen: posCode,
                depositoIdDestino: destDepot,
                posicionIdDestino: destPos,
                itemId: item.id,
                lotId: batch.id,
                codigoInterno: item.codigoInterno || '',
                descripcion: item.descripcion || 'Material',
                categoria: item.category?.nombre || item.categoria || null,
                lotNumber: batch.lotNumber || '—',
                remitoNumero: entry.remitoNumero || null,
                unidadPrincipal: item.unidadPrincipal || 'kg',
                unidadSecundaria: item.unidadSecundaria || null,
                kilosPorCaja: item.kilosPorCaja != null ? Number(item.kilosPorCaja) : null,
                maxPrincipal: maxP,
                maxSecundaria: maxS,
                qtyPrincipal: String(remP),
                qtySecundaria: maxS > 0 ? String(remS) : '',
            });

            tempUsage.set(stockKey, {
                qtyP: round2(used.qtyP + remP),
                qtyS: round2(used.qtyS + remS),
            });
        }

        if (nextAdditions.length > 0) {
            setQueue(prev => [...prev, ...nextAdditions]);
        }
    };

    const handleAddSelected = () => {
        const toAdd = filteredStock.filter((entry: any) => {
            const key = makeStockKey(
                entry.posicionId || entry.posicion?.id,
                entry.batch?.item?.id,
                entry.batch?.id
            );
            return selectedKeys.includes(key);
        });
        addEntriesToQueue(toAdd);
        setSelectedKeys([]);
    };

    const toggleSelectStock = (key: string) => {
        setSelectedKeys(prev =>
            prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
        );
    };

    const selectableFilteredKeys = useMemo(() => {
        return filteredStock
            .filter((entry: any) => {
                const key = makeStockKey(
                    entry.posicionId || entry.posicion?.id,
                    entry.batch?.item?.id,
                    entry.batch?.id
                );
                const used = queuedUsageByKey.get(key)?.qtyP || 0;
                return Number(entry.qtyPrincipal || 0) - used > 0.0001;
            })
            .map((entry: any) =>
                makeStockKey(
                    entry.posicionId || entry.posicion?.id,
                    entry.batch?.item?.id,
                    entry.batch?.id
                )
            );
    }, [filteredStock, queuedUsageByKey]);

    const allFilteredSelected =
        selectableFilteredKeys.length > 0 &&
        selectableFilteredKeys.every(k => selectedKeys.includes(k));

    // Editar fila de la cola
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

    // Dividir / duplicar una fila con el saldo restante (para mandar parte a una pos y parte a otra)
    const splitQueueRow = (row: QueuedMovement) => {
        const used = queuedUsageByKey.get(row.stockKey) || { qtyP: 0, qtyS: 0, count: 0 };
        const remP = round2(row.maxPrincipal - used.qtyP);
        const remS = round2(Math.max(0, row.maxSecundaria - used.qtyS));
        if (remP <= 0.0001) return;

        const newRow: QueuedMovement = {
            ...row,
            uid: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            posicionIdDestino: '',
            qtyPrincipal: String(remP),
            qtySecundaria: row.maxSecundaria > 0 ? String(remS) : '',
        };

        setQueue(prev => {
            const idx = prev.findIndex(r => r.uid === row.uid);
            if (idx === -1) return [...prev, newRow];
            const copy = [...prev];
            copy.splice(idx + 1, 0, newRow);
            return copy;
        });
    };

    // Aplicar destino rápido a todas las filas (o solo a las vacías)
    const applyDefaultDestToQueue = (onlyEmpty: boolean) => {
        if (!defaultDestDepotId || !defaultDestPosId) {
            alert('Seleccioná primero un depósito y posición en "Destino rápido".');
            return;
        }
        setQueue(prev =>
            prev.map(row => {
                if (onlyEmpty && row.posicionIdDestino) return row;
                if (row.posicionIdOrigen === defaultDestPosId) return row;
                return {
                    ...row,
                    depositoIdDestino: defaultDestDepotId,
                    posicionIdDestino: defaultDestPosId,
                };
            })
        );
    };

    // Validación por fila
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
                    `Movimientos múltiples (${items.length} ${items.length === 1 ? 'traslado' : 'traslados'})`,
            }).unwrap();

            const count = items.length;
            setQueue([]);
            setSelectedKeys([]);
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

    const depotOptions = useMemo(
        () => [
            { value: '', label: 'Seleccionar depósito' },
            ...availableDepots.map((d: any) => ({ value: d.id, label: d.nombre })),
        ],
        [availableDepots]
    );

    return (
        <div
            style={{
                padding: isMobile ? '12px' : '24px',
                maxWidth: '100%',
                margin: '0 auto',
                boxSizing: 'border-box',
                width: '100%',
            }}
        >
            <PageHeader
                title="Movimientos Múltiples"
                subtitle="Armá una lista de traslados entre distintas posiciones y confirmalos todos juntos"
            >
                <Btn variant="secondary" small={isMobile} onClick={() => navigate('/movimientos')}>
                    ⇄ Vista 2 paneles
                </Btn>
            </PageHeader>

            {feedback && (
                <div
                    style={{
                        marginBottom: '16px',
                        padding: '12px 16px',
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

            {/* BLOQUE 1: BUSCADOR DE STOCK DISPONIBLE + DESTINO RÁPIDO */}
            <Card style={{ marginBottom: '20px', border: '1px solid rgba(99, 102, 241, 0.25)' }}>
                <div
                    style={{
                        padding: '12px 16px',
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
                            gap: '8px',
                        }}
                    >
                        <span>1.</span> Seleccionar stock a mover
                        {!shouldSkipStock && (
                            <Badge color="#6366f1">{filteredStock.length} disponibles</Badge>
                        )}
                    </div>

                    {selectedKeys.length > 0 && (
                        <Btn small onClick={handleAddSelected}>
                            + Agregar seleccionados ({selectedKeys.length})
                        </Btn>
                    )}
                </div>

                {/* Filtros */}
                <div
                    style={{
                        padding: '14px 16px',
                        borderBottom: '1px solid var(--border-subtle, #1e2133)',
                        display: 'grid',
                        gridTemplateColumns: isMobile
                            ? '1fr'
                            : '1.1fr 1fr 1.6fr 1px 1.1fr 1fr',
                        gap: '12px',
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
                            setSelectedKeys([]);
                        }}
                        options={depotOptions}
                    />
                    <SearchSelect
                        label="Posición origen (opcional)"
                        value={originPosId}
                        onChange={val => {
                            setOriginPosId(val);
                            setSelectedKeys([]);
                        }}
                        options={[{ value: '', label: 'Todas las posiciones' }, ...originPosOptions]}
                        placeholder="Todas..."
                        disabled={!originDepotId}
                    />
                    <Input
                        label="Buscar material, código, partida, remito o posición"
                        value={searchText}
                        onChange={setSearchText}
                        placeholder="Ej: 40/1 negro, Partida 123, Remito 0001-..., A-01..."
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
                        options={defaultDestPosOptions}
                        placeholder="Pre-asignar destino..."
                        disabled={!defaultDestDepotId}
                    />
                </div>

                {/* Tabla de stock disponible */}
                <div style={{ maxHeight: '320px', overflowY: 'auto' }}>
                    {shouldSkipStock ? (
                        <div
                            style={{
                                padding: '32px 16px',
                                textAlign: 'center',
                                color: 'var(--text-subtle, #6b7280)',
                                fontSize: '13px',
                            }}
                        >
                            Elegí un depósito de origen o escribí al menos 2 letras para buscar mercadería disponible.
                        </div>
                    ) : fetchingStock ? (
                        <Spinner padding="32px" />
                    ) : filteredStock.length === 0 ? (
                        <div
                            style={{
                                padding: '32px 16px',
                                textAlign: 'center',
                                color: 'var(--text-subtle, #6b7280)',
                                fontSize: '13px',
                            }}
                        >
                            No se encontró stock con los filtros seleccionados.
                        </div>
                    ) : (
                        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                            <thead>
                                <tr
                                    style={{
                                        borderBottom: '1px solid var(--border-color, #2a2d3e)',
                                        position: 'sticky',
                                        top: 0,
                                        background: 'var(--bg-secondary, #1a1d2e)',
                                        zIndex: 2,
                                    }}
                                >
                                    <th style={{ padding: '10px 12px', width: '36px', textAlign: 'center' }}>
                                        <input
                                            type="checkbox"
                                            checked={allFilteredSelected}
                                            onChange={e => {
                                                if (e.target.checked) setSelectedKeys(selectableFilteredKeys);
                                                else setSelectedKeys([]);
                                            }}
                                        />
                                    </th>
                                    <th style={thStyle}>Posición</th>
                                    <th style={thStyle}>Material</th>
                                    <th style={thStyle}>Partida</th>
                                    <th style={thStyle}>Remito</th>
                                    <th style={{ ...thStyle, textAlign: 'right' }}>Disponible</th>
                                    <th style={{ ...thStyle, textAlign: 'right' }}>Unidades</th>
                                    <th style={{ ...thStyle, textAlign: 'right', width: '110px' }}>Acción</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredStock.map((entry: any) => {
                                    const posId = entry.posicionId || entry.posicion?.id;
                                    const itemId = entry.batch?.item?.id;
                                    const lotId = entry.batch?.id;
                                    const key = makeStockKey(posId, itemId, lotId);
                                    const maxP = Number(entry.qtyPrincipal || 0);
                                    const maxS = Number(entry.qtySecundaria || 0);
                                    const used = queuedUsageByKey.get(key);
                                    const remP = round2(maxP - (used?.qtyP || 0));
                                    const remS = round2(Math.max(0, maxS - (used?.qtyS || 0)));
                                    const exhausted = remP <= 0.0001;
                                    const isSelected = selectedKeys.includes(key);

                                    return (
                                        <tr
                                            key={key}
                                            style={{
                                                borderBottom: '1px solid var(--border-subtle, #1e2133)',
                                                opacity: exhausted ? 0.45 : 1,
                                                background: isSelected
                                                    ? 'rgba(99, 102, 241, 0.08)'
                                                    : 'transparent',
                                            }}
                                        >
                                            <td style={{ padding: '8px 12px', textAlign: 'center' }}>
                                                <input
                                                    type="checkbox"
                                                    disabled={exhausted}
                                                    checked={isSelected}
                                                    onChange={() => toggleSelectStock(key)}
                                                />
                                            </td>
                                            <td style={tdStyle}>
                                                <Badge color="#6366f1">
                                                    {entry.posicion?.codigo || 'S/P'}
                                                </Badge>
                                                {!originDepotId && entry.posicion?.depot?.nombre && (
                                                    <div style={{ fontSize: '10px', color: 'var(--text-subtle, #6b7280)', marginTop: '2px' }}>
                                                        {entry.posicion.depot.nombre}
                                                    </div>
                                                )}
                                            </td>
                                            <td style={tdStyle}>
                                                <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-primary, #f3f4f6)' }}>
                                                    {entry.batch?.item?.descripcion}
                                                </div>
                                                <div style={{ fontSize: '11px', color: 'var(--text-subtle, #6b7280)' }}>
                                                    {entry.batch?.item?.codigoInterno}
                                                    {entry.batch?.supplier?.name ? ` · ${entry.batch.supplier.name}` : ''}
                                                </div>
                                            </td>
                                            <td style={tdStyle}>
                                                <span style={{ fontSize: '12px', fontWeight: 600 }}>
                                                    {entry.batch?.lotNumber || '—'}
                                                </span>
                                            </td>
                                            <td style={tdStyle}>
                                                {entry.remitoNumero ? (
                                                    <span
                                                        style={{
                                                            fontSize: '12px',
                                                            color: '#38bdf8',
                                                            fontWeight: 600,
                                                            whiteSpace: 'nowrap',
                                                        }}
                                                    >
                                                        {entry.remitoNumero}
                                                    </span>
                                                ) : (
                                                    <span style={{ opacity: 0.4 }}>—</span>
                                                )}
                                            </td>
                                            <td style={{ ...tdStyle, textAlign: 'right' }}>
                                                <div style={{ fontWeight: 700, fontSize: '13px' }}>
                                                    {remP.toFixed(2)}{' '}
                                                    <span style={{ fontSize: '10px', opacity: 0.65 }}>
                                                        {entry.batch?.item?.unidadPrincipal || 'kg'}
                                                    </span>
                                                </div>
                                                {used && used.qtyP > 0 && (
                                                    <div style={{ fontSize: '10px', color: '#f59e0b' }}>
                                                        {used.qtyP.toFixed(2)} en cola
                                                    </div>
                                                )}
                                            </td>
                                            <td style={{ ...tdStyle, textAlign: 'right' }}>
                                                {maxS > 0 ? (
                                                    <span style={{ fontWeight: 600, fontSize: '12px' }}>
                                                        {remS}{' '}
                                                        <span style={{ fontSize: '10px', opacity: 0.65 }}>
                                                            {entry.batch?.item?.unidadSecundaria || ''}
                                                        </span>
                                                    </span>
                                                ) : (
                                                    <span style={{ opacity: 0.4 }}>—</span>
                                                )}
                                            </td>
                                            <td style={{ ...tdStyle, textAlign: 'right' }}>
                                                {exhausted ? (
                                                    <Badge color="#10b981">En cola</Badge>
                                                ) : (
                                                    <Btn
                                                        small
                                                        variant="secondary"
                                                        onClick={() => addEntriesToQueue([entry])}
                                                    >
                                                        + Agregar
                                                    </Btn>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>
            </Card>

            {/* BLOQUE 2: COLA DE MOVIMIENTOS A EJECUTAR */}
            <Card style={{ border: '1px solid rgba(52, 211, 153, 0.25)' }}>
                <div
                    style={{
                        padding: '12px 16px',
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
                        <span>2.</span> Cola de movimientos a ejecutar
                        <Badge color="#10b981">{queue.length}</Badge>
                        {hasErrors && (
                            <Badge color="#ef4444">{rowErrors.size} con error</Badge>
                        )}
                    </div>

                    {queue.length > 0 && (
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                            {defaultDestDepotId && defaultDestPosId && (
                                <>
                                    <Btn
                                        small
                                        variant="secondary"
                                        onClick={() => applyDefaultDestToQueue(true)}
                                        title="Completa solo las filas que aún no tienen posición destino"
                                    >
                                        Completar destinos vacíos
                                    </Btn>
                                    <Btn
                                        small
                                        variant="secondary"
                                        onClick={() => applyDefaultDestToQueue(false)}
                                        title="Aplica el destino rápido a todas las filas de la cola"
                                    >
                                        Aplicar destino a todos
                                    </Btn>
                                </>
                            )}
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
                        </div>
                    )}
                </div>

                {/* Datos generales del lote */}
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
                        placeholder="Ej: Reacomodo de pasillo, bajada de recepción, consolidación de pallets..."
                    />
                </div>

                {/* Listado de movimientos en cola */}
                {queue.length === 0 ? (
                    <div
                        style={{
                            padding: '44px 16px',
                            textAlign: 'center',
                            color: 'var(--text-subtle, #6b7280)',
                            fontSize: '13px',
                        }}
                    >
                        Todavía no agregaste movimientos. Buscá arriba los materiales y hacé clic en{' '}
                        <strong style={{ color: 'var(--text-primary, #f3f4f6)' }}>+ Agregar</strong>{' '}
                        para armar la cola.
                    </div>
                ) : (
                    <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '880px' }}>
                            <thead>
                                <tr style={{ borderBottom: '1px solid var(--border-color, #2a2d3e)' }}>
                                    <th style={{ ...thStyle, width: '36px', textAlign: 'center' }}>#</th>
                                    <th style={thStyle}>Material / Partida / Remito</th>
                                    <th style={thStyle}>Origen</th>
                                    <th style={{ ...thStyle, minWidth: '250px' }}>Destino</th>
                                    <th style={{ ...thStyle, width: '115px' }}>Unidades</th>
                                    <th style={{ ...thStyle, width: '140px' }}>Cantidad</th>
                                    <th style={{ ...thStyle, width: '96px', textAlign: 'right' }}>Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                {queue.map((row, idx) => {
                                    const errs = rowErrors.get(row.uid) || [];
                                    const destPosOptions = getPosOptionsForDepot(row.depositoIdDestino);
                                    const used = queuedUsageByKey.get(row.stockKey);
                                    const remainingForSplit = round2(
                                        row.maxPrincipal - (used?.qtyP || 0)
                                    );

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
                                                    {row.remitoNumero && (
                                                        <span style={{ color: '#38bdf8', fontWeight: 600 }}>
                                                            {' '}· Remito: {row.remitoNumero}
                                                        </span>
                                                    )}
                                                    {row.codigoInterno ? ` · ${row.codigoInterno}` : ''}
                                                </div>
                                                {errs.length > 0 && (
                                                    <div style={{ fontSize: '11px', color: '#f87171', marginTop: '4px', fontWeight: 600 }}>
                                                        ⚠ {errs.join(' · ')}
                                                    </div>
                                                )}
                                            </td>

                                            <td style={tdStyle}>
                                                <Badge color="#6366f1">{row.posicionCodigoOrigen}</Badge>
                                                <div style={{ fontSize: '11px', color: 'var(--text-subtle, #6b7280)', marginTop: '3px' }}>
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
                                                            style={{ flex: 1, minWidth: '110px' }}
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
                                                        style={{ flex: 1, minWidth: '130px' }}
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
                                                {row.maxSecundaria > 0 && (
                                                    <div style={{ fontSize: '10px', color: 'var(--text-subtle, #6b7280)', marginTop: '3px' }}>
                                                        Máx: {row.maxSecundaria} {row.unidadSecundaria || ''}
                                                    </div>
                                                )}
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
                                                <div style={{ fontSize: '10px', color: 'var(--text-subtle, #6b7280)', marginTop: '3px', display: 'flex', justifyContent: 'space-between' }}>
                                                    <span>
                                                        Máx: {row.maxPrincipal.toFixed(2)} {row.unidadPrincipal}
                                                    </span>
                                                </div>
                                            </td>

                                            <td style={{ ...tdStyle, textAlign: 'right', whiteSpace: 'nowrap' }}>
                                                <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                                                    {remainingForSplit > 0.001 && (
                                                        <button
                                                            onClick={() => splitQueueRow(row)}
                                                            title={`Dividir saldo restante (${remainingForSplit.toFixed(2)} ${row.unidadPrincipal}) a otra posición`}
                                                            style={{
                                                                background: 'rgba(99, 102, 241, 0.14)',
                                                                border: '1px solid rgba(99, 102, 241, 0.3)',
                                                                color: '#a5b4fc',
                                                                borderRadius: '6px',
                                                                padding: '6px 8px',
                                                                fontSize: '11px',
                                                                fontWeight: 700,
                                                                cursor: 'pointer',
                                                            }}
                                                        >
                                                            + Dividir
                                                        </button>
                                                    )}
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
                                                </div>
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
    padding: '10px 12px',
    textAlign: 'left',
    fontSize: '11px',
    fontWeight: 700,
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    color: 'var(--text-subtle, #6b7280)',
};

const tdStyle: CSSProperties = {
    padding: '10px 12px',
    fontSize: '13px',
    color: 'var(--text-primary, #f3f4f6)',
};
