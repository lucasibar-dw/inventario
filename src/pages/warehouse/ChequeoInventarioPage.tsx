import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
    Alert,
    Box,
    Button,
    Chip,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    LinearProgress,
    MenuItem,
    Paper,
    TextField,
    Typography,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined';
import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import FilterAltOffOutlinedIcon from '@mui/icons-material/FilterAltOffOutlined';
import ListAltOutlinedIcon from '@mui/icons-material/ListAltOutlined';
import PlaylistAddCheckIcon from '@mui/icons-material/PlaylistAddCheck';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import CloudOffOutlinedIcon from '@mui/icons-material/CloudOffOutlined';
import RefreshIcon from '@mui/icons-material/Refresh';
import { useGetDepotsQuery } from '../../features/warehouse/deposito/api/deposito.api';
import { useGetItemCategoriesQuery } from '../../features/warehouse/materiales/api/items.api';
import { useGetStockQuery } from '../../features/warehouse/stock/api/stock.api';
import {
    useCompleteCheckMutation,
    useGetInventoryCheckQuery,
    useGetInventoryChecksQuery,
    useSubmitBulkInventoryCheckMutation,
    useUpdateCheckItemMutation,
} from '../../features/warehouse/inventoryCheck/api/inventory-check.api';
import {
    type LocalCheckDraft,
    type LocalDraftItem,
    clearLocalCheckDraft,
    loadLocalCheckDraft,
    saveLocalCheckDraft,
} from '../../features/warehouse/inventoryCheck/ui/inventoryCheckDraft';
import {
    type CheckTag,
    TAG_META,
    fmtNum,
    getScopeBadges,
    invFieldSx,
    invTokens,
    isProblemTag,
    naturalSort,
} from '../../features/warehouse/inventoryCheck/ui/inventoryCheckTheme';
import {
    PositionCheckCard,
    type TagSubmitPayload,
} from '../../features/warehouse/inventoryCheck/ui/PositionCheckCard';
import { useIsMobile } from '../../shared/ui';
import { matchesSearch } from '../../shared/utils/search';

type Phase = 'select' | 'check';
type ListFilter = 'ALL' | 'PENDING' | 'PROBLEMS';

export default function ChequeoInventarioPage() {
    const isMobile = useIsMobile();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const resumeIdParam = searchParams.get('resume');

    // Borrador local persistido en localStorage (0 pegadas al servidor durante el chequeo)
    const [localDraft, setLocalDraft] = useState<LocalCheckDraft | null>(() => loadLocalCheckDraft());
    // Compatibilidad con chequeos viejos EN_PROGRESO en servidor si entran por ?resume=<id>
    const [serverCheckId, setServerCheckId] = useState<string | null>(resumeIdParam);

    const [phase, setPhase] = useState<Phase>(resumeIdParam ? 'check' : 'select');
    const [depotId, setDepotId] = useState('');
    const [categoryId, setCategoryId] = useState('');
    const [supplierId, setSupplierId] = useState('');
    const [itemId, setItemId] = useState('');
    const [titulo, setTitulo] = useState('');
    const [currentIdx, setCurrentIdx] = useState(0);
    const [showList, setShowList] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [listFilter, setListFilter] = useState<ListFilter>('ALL');

    const [actionError, setActionError] = useState<string | null>(null);
    const [confirmComplete, setConfirmComplete] = useState(false);
    const [finalTitulo, setFinalTitulo] = useState('');
    const [finalObs, setFinalObs] = useState('');

    const isLocalMode = !serverCheckId && Boolean(localDraft);

    // Queries
    const {
        data: depots = [],
        isFetching: loadingDepots,
        isError: depotsError,
        refetch: refetchDepots,
    } = useGetDepotsQuery();
    const { data: categories = [] } = useGetItemCategoriesQuery(depotId || undefined, { skip: !depotId });
    const {
        data: stockItems = [],
        isFetching: loadingStock,
        isError: stockError,
        refetch: refetchStock,
    } = useGetStockQuery(
        { depotId: depotId || undefined },
        { skip: !depotId || phase !== 'select', refetchOnMountOrArgChange: true },
    );
    const { data: existingServerChecks = [], refetch: refetchExistingChecks } = useGetInventoryChecksQuery(
        depotId ? { depositoId: depotId, status: 'EN_PROGRESO' } : { status: 'EN_PROGRESO' },
        { skip: phase !== 'select' },
    );
    const { data: serverCheckData, isFetching: loadingServerCheck } = useGetInventoryCheckQuery(serverCheckId!, {
        skip: !serverCheckId || phase !== 'check',
    });

    // Mutations
    const [submitBulk, { isLoading: submittingBulk }] = useSubmitBulkInventoryCheckMutation();
    const [updateServerItem, { isLoading: savingServerItem }] = useUpdateCheckItemMutation();
    const [completeServerCheck, { isLoading: completingServer }] = useCompleteCheckMutation();

    // Sync ?resume=<id> para chequeos legacy en servidor
    useEffect(() => {
        if (resumeIdParam && resumeIdParam !== serverCheckId) {
            setServerCheckId(resumeIdParam);
            setPhase('check');
            setCurrentIdx(0);
        }
    }, [resumeIdParam, serverCheckId]);

    // Persistir posición actual en el borrador local
    useEffect(() => {
        if (phase === 'check' && isLocalMode && localDraft && localDraft.currentIdx !== currentIdx) {
            const updated = { ...localDraft, currentIdx };
            setLocalDraft(updated);
            saveLocalCheckDraft(updated);
        }
    }, [phase, isLocalMode, localDraft, currentIdx]);

    const activeDepots = useMemo(
        () => depots.filter((d: any) => d.activo !== false).map((d: any) => ({ value: d.id, label: d.nombre })),
        [depots],
    );

    useEffect(() => {
        if (activeDepots.length === 1 && !depotId) {
            setDepotId(activeDepots[0].value);
        }
    }, [activeDepots, depotId]);

    const currentDepotObj = useMemo(() => {
        const targetId = (phase === 'check' ? (isLocalMode ? localDraft?.depositoId : serverCheckData?.depositoId) : depotId) || depotId;
        return depots.find((d: any) => d.id === targetId);
    }, [depots, phase, isLocalMode, localDraft?.depositoId, serverCheckData?.depositoId, depotId]);

    const depotPositions = useMemo(() => {
        const list = (currentDepotObj?.positions || []).filter((p: any) => p.activo !== false);
        return [...list].sort((a: any, b: any) => naturalSort(a.codigo || '', b.codigo || ''));
    }, [currentDepotObj]);

    // Cascade filter options in Select phase
    const hasFilters = Boolean(categoryId || supplierId || itemId);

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

    const previewPositionsCount = useMemo(() => {
        if (!hasFilters) return depotPositions.length;
        const posSet = new Set<string>();
        matchingStock.forEach((s: any) => {
            if (s.posicionId) posSet.add(s.posicionId);
        });
        return posSet.size;
    }, [hasFilters, depotPositions.length, matchingStock]);

    const previewTotalKg = useMemo(
        () => matchingStock.reduce((acc: number, s: any) => acc + Number(s.qtyPrincipal || 0), 0),
        [matchingStock],
    );
    const previewTotalCajas = useMemo(
        () => matchingStock.reduce((acc: number, s: any) => acc + Number(s.qtySecundaria || 0), 0),
        [matchingStock],
    );

    const suggestedTitle = useMemo(() => {
        const depotName = activeDepots.find((d) => d.value === depotId)?.label || 'Depósito';
        const parts: string[] = [];
        if (categoryId) {
            const c = categoryOptions.find((x) => x.id === categoryId);
            if (c) parts.push(c.name);
        }
        if (supplierId) {
            const s = supplierOptions.find((x) => x.id === supplierId);
            if (s) parts.push(s.name);
        }
        if (itemId) {
            const it = itemOptions.find((x) => x.id === itemId);
            if (it) parts.push(it.name);
        }
        const dateStr = new Date().toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' });
        return parts.length > 0
            ? `${parts.join(' · ')} (${dateStr})`
            : `Chequeo completo ${depotName} (${dateStr})`;
    }, [activeDepots, depotId, categoryId, supplierId, itemId, categoryOptions, supplierOptions, itemOptions]);

    // Active check items & metadata (unificado para modo local o modo servidor legacy)
    const activeItems: any[] = useMemo(() => {
        if (isLocalMode && localDraft) {
            return localDraft.items;
        }
        if (serverCheckData?.items) {
            return [...serverCheckData.items].sort((a: any, b: any) => naturalSort(a.posicionCodigo, b.posicionCodigo));
        }
        return [];
    }, [isLocalMode, localDraft, serverCheckData]);

    const activeTitle = isLocalMode
        ? localDraft?.titulo || localDraft?.depositoNombre || 'Chequeo en curso'
        : serverCheckData?.titulo || serverCheckData?.deposito?.nombre || 'Chequeo en progreso';

    const activeDepotName = isLocalMode
        ? localDraft?.depositoNombre || 'Depósito'
        : serverCheckData?.deposito?.nombre || 'Depósito';

    const activeScopeBadges = useMemo(() => {
        if (isLocalMode) return localDraft?.scopeBadges || [];
        return getScopeBadges(serverCheckData);
    }, [isLocalMode, localDraft?.scopeBadges, serverCheckData]);

    const checkStats = useMemo(() => {
        const total = activeItems.length;
        let correcto = 0;
        let aChequear = 0;
        let incorrectas = 0;
        let pendientes = 0;
        for (const it of activeItems) {
            if (it.tag === 'CORRECTO') correcto++;
            else if (it.tag === 'A_CHEQUEAR') aChequear++;
            else if (it.tag === 'PENDIENTE') pendientes++;
            else incorrectas++;
        }
        const reviewed = total - pendientes;
        const pct = total > 0 ? Math.round((reviewed / total) * 100) : 0;
        return { total, reviewed, correcto, aChequear, incorrectas, pendientes, pct };
    }, [activeItems]);

    const filteredListItems = useMemo(() => {
        return activeItems
            .map((item, originalIdx) => ({ item, originalIdx }))
            .filter(({ item }) => {
                if (listFilter === 'PENDING' && item.tag !== 'PENDIENTE') return false;
                if (listFilter === 'PROBLEMS' && !isProblemTag(item.tag)) return false;
                if (!searchQuery.trim()) return true;
                const snapshotFields = Array.isArray(item.stockSnapshot)
                    ? item.stockSnapshot.flatMap((s: any) => [
                          s.itemCodigo,
                          s.itemName,
                          s.lotNumber,
                          s.supplierName,
                          s.categoryName,
                      ])
                    : [];
                return matchesSearch(searchQuery, item.posicionCodigo, item.observacion, item.notaLibre, ...snapshotFields);
            });
    }, [activeItems, listFilter, searchQuery]);

    const currentItem = activeItems[currentIdx];

    /* ────────── Handlers ────────── */
    const handleStartLocalCheck = useCallback(() => {
        if (!depotId || loadingStock || stockError) return;
        setActionError(null);

        if (localDraft) {
            const ok = window.confirm(
                `Tenés un chequeo sin finalizar guardado en este dispositivo ("${localDraft.titulo}"). ¿Querés descartarlo e iniciar uno nuevo?`,
            );
            if (!ok) return;
        }

        // Agrupar stock coincidente por posición (solo qtyPrincipal > 0)
        const stockByPos = new Map<string, { codigo: string; stocks: any[] }>();
        for (const s of matchingStock) {
            if (!s.posicionId || Number(s.qtyPrincipal || 0) <= 0) continue;
            const posCode = s.posicion?.codigo || depotPositions.find((p: any) => p.id === s.posicionId)?.codigo;
            if (!posCode) continue;
            if (!stockByPos.has(s.posicionId)) {
                stockByPos.set(s.posicionId, { codigo: posCode, stocks: [] });
            }
            stockByPos.get(s.posicionId)!.stocks.push({
                itemId: s.itemId || s.batch?.item?.id || null,
                lotId: s.lotId || s.batch?.id || null,
                supplierId: s.batch?.supplierId || s.supplierId || s.batch?.supplier?.id || null,
                itemName: s.batch?.item?.descripcion || null,
                itemCodigo: s.batch?.item?.codigoInterno || null,
                categoryId: s.batch?.item?.categoryId || s.batch?.item?.category?.id || null,
                categoryName: s.batch?.item?.category?.nombre || null,
                lotNumber: s.batch?.lotNumber || null,
                supplierName: s.batch?.supplier?.name || null,
                unidadPrincipal: s.batch?.item?.unidadPrincipal || 'kg',
                unidadSecundaria: s.batch?.item?.unidadSecundaria || null,
                qtyPrincipal: Number(s.qtyPrincipal || 0),
                qtySecundaria: s.qtySecundaria != null ? Number(s.qtySecundaria) : null,
            });
        }

        let builtItems: LocalDraftItem[] = [];
        if (hasFilters) {
            builtItems = Array.from(stockByPos.entries()).map(([posId, data]) => ({
                id: posId,
                posicionId: posId,
                posicionCodigo: data.codigo,
                tag: 'PENDIENTE',
                observacion: null,
                notaLibre: null,
                realQtyPrincipal: null,
                realQtySecundaria: null,
                stockSnapshot: data.stocks,
                discrepancyData: null,
                checkedAt: null,
            }));
        } else {
            builtItems = depotPositions.map((pos: any) => ({
                id: pos.id,
                posicionId: pos.id,
                posicionCodigo: pos.codigo,
                tag: 'PENDIENTE',
                observacion: null,
                notaLibre: null,
                realQtyPrincipal: null,
                realQtySecundaria: null,
                stockSnapshot: stockByPos.get(pos.id)?.stocks || [],
                discrepancyData: null,
                checkedAt: null,
            }));
        }

        builtItems.sort((a, b) => naturalSort(a.posicionCodigo, b.posicionCodigo));

        if (builtItems.length === 0) {
            setActionError('No se encontraron posiciones para chequear con el alcance elegido.');
            return;
        }

        const scopeBadges: string[] = [];
        if (categoryId) {
            const c = categoryOptions.find((x) => x.id === categoryId);
            if (c) scopeBadges.push(`Categoría: ${c.name}`);
        }
        if (supplierId) {
            const s = supplierOptions.find((x) => x.id === supplierId);
            if (s) scopeBadges.push(`Proveedor: ${s.name}`);
        }
        if (itemId) {
            const it = itemOptions.find((x) => x.id === itemId);
            if (it) scopeBadges.push(`Material: ${it.name}`);
        }

        const depotName = activeDepots.find((d) => d.value === depotId)?.label || 'Depósito';
        const newDraft: LocalCheckDraft = {
            version: 1,
            depositoId: depotId,
            depositoNombre: depotName,
            categoryId: categoryId || null,
            supplierId: supplierId || null,
            itemId: itemId || null,
            scopeBadges,
            titulo: titulo.trim() || suggestedTitle,
            observaciones: null,
            startedAt: new Date().toISOString(),
            currentIdx: 0,
            items: builtItems,
        };

        setServerCheckId(null);
        setLocalDraft(newDraft);
        saveLocalCheckDraft(newDraft);
        setCurrentIdx(0);
        setPhase('check');
        setSearchParams({}, { replace: true });
    }, [
        depotId,
        loadingStock,
        stockError,
        localDraft,
        matchingStock,
        depotPositions,
        hasFilters,
        categoryId,
        supplierId,
        itemId,
        categoryOptions,
        supplierOptions,
        itemOptions,
        activeDepots,
        titulo,
        suggestedTitle,
        setSearchParams,
    ]);

    const handleResumeLocalDraft = useCallback(() => {
        if (!localDraft) return;
        setActionError(null);
        setServerCheckId(null);
        setCurrentIdx(Math.min(localDraft.currentIdx || 0, Math.max(0, localDraft.items.length - 1)));
        setPhase('check');
        setSearchParams({}, { replace: true });
    }, [localDraft, setSearchParams]);

    const handleDiscardLocalDraft = useCallback(() => {
        if (!localDraft) return;
        const ok = window.confirm('¿Descartar el borrador guardado en este dispositivo? Se perderá el avance no enviado.');
        if (!ok) return;
        clearLocalCheckDraft();
        setLocalDraft(null);
    }, [localDraft]);

    const handleResumeServerCheck = useCallback(
        (checkId: string) => {
            setActionError(null);
            setServerCheckId(checkId);
            setCurrentIdx(0);
            setPhase('check');
            setSearchParams({ resume: checkId }, { replace: true });
        },
        [setSearchParams],
    );

    const handleTagItem = useCallback(
        async (payload: TagSubmitPayload): Promise<boolean> => {
            if (!currentItem) return false;
            setActionError(null);

            // MODO LOCAL: 0 pegadas al servidor, guarda en estado + localStorage en <2ms
            if (isLocalMode && localDraft) {
                const nowIso = new Date().toISOString();
                const updatedItems = localDraft.items.map((it) => {
                    if (it.id !== currentItem.id) return it;
                    return {
                        ...it,
                        tag: payload.tag,
                        observacion: payload.observacion ?? null,
                        notaLibre: payload.notaLibre ?? null,
                        realQtyPrincipal: payload.realQtyPrincipal ?? null,
                        realQtySecundaria: payload.realQtySecundaria ?? null,
                        discrepancyData:
                            payload.tag === 'CORRECTO' || payload.tag === 'PENDIENTE'
                                ? null
                                : payload.discrepancyData ?? null,
                        checkedAt: payload.tag === 'PENDIENTE' ? null : nowIso,
                    };
                });
                const updatedDraft: LocalCheckDraft = {
                    ...localDraft,
                    items: updatedItems,
                };
                setLocalDraft(updatedDraft);
                saveLocalCheckDraft(updatedDraft);
                return true;
            }

            // MODO LEGACY SERVIDOR (?resume=<id>)
            if (serverCheckId) {
                try {
                    await updateServerItem({
                        checkId: serverCheckId,
                        itemId: currentItem.id,
                        tag: payload.tag,
                        observacion: payload.observacion ?? null,
                        notaLibre: payload.notaLibre ?? null,
                        realQtyPrincipal: payload.realQtyPrincipal ?? null,
                        realQtySecundaria: payload.realQtySecundaria ?? null,
                        discrepancyData: payload.discrepancyData ?? null,
                    }).unwrap();
                    return true;
                } catch (e: any) {
                    setActionError(e?.data?.message || 'No se pudo guardar el resultado de esta posición.');
                    return false;
                }
            }

            return false;
        },
        [currentItem, isLocalMode, localDraft, serverCheckId, updateServerItem],
    );

    const openFinishDialog = () => {
        setFinalTitulo(activeTitle);
        setFinalObs((isLocalMode ? localDraft?.observaciones : serverCheckData?.observaciones) || '');
        setActionError(null);
        setConfirmComplete(true);
    };

    const handleComplete = useCallback(async () => {
        setActionError(null);

        // MODO LOCAL: envía TODO en 1 solo POST bulk (solo ítems con novedades u observaciones)
        if (isLocalMode && localDraft) {
            const itemsToSend = localDraft.items
                .filter((it) => {
                    const hasObs = Boolean(it.observacion && it.observacion.trim().length > 0);
                    const hasNote = Boolean(it.notaLibre && it.notaLibre.trim().length > 0);
                    return (it.tag !== 'CORRECTO' && it.tag !== 'PENDIENTE') || hasObs || hasNote;
                })
                .map((it) => ({
                    posicionId: it.posicionId,
                    posicionCodigo: it.posicionCodigo,
                    tag: it.tag,
                    observacion: it.observacion,
                    notaLibre: it.notaLibre,
                    realQtyPrincipal: it.realQtyPrincipal,
                    realQtySecundaria: it.realQtySecundaria,
                    stockSnapshot: it.stockSnapshot,
                    discrepancyData: it.discrepancyData,
                    checkedAt: it.checkedAt,
                }));

            try {
                const created = await submitBulk({
                    depositoId: localDraft.depositoId,
                    categoryId: localDraft.categoryId,
                    supplierId: localDraft.supplierId,
                    itemId: localDraft.itemId,
                    titulo: finalTitulo.trim() || localDraft.titulo,
                    observaciones: finalObs.trim() || null,
                    startedAt: localDraft.startedAt,
                    totalPositions: checkStats.total,
                    checkedPositions: checkStats.reviewed,
                    correctCount: checkStats.correcto,
                    toCheckCount: checkStats.aChequear,
                    incorrectCount: checkStats.incorrectas,
                    pendingCount: checkStats.pendientes,
                    items: itemsToSend,
                }).unwrap();

                clearLocalCheckDraft();
                setLocalDraft(null);
                setConfirmComplete(false);
                navigate(`/reporte-chequeo?id=${created.id}`);
            } catch (e: any) {
                setActionError(
                    e?.data?.message ||
                        'No se pudo enviar el reporte al servidor (verificá la conexión). Tu borrador sigue guardado en este dispositivo para que reintentes.',
                );
            }
            return;
        }

        // MODO LEGACY SERVIDOR
        if (serverCheckId) {
            try {
                await completeServerCheck({
                    id: serverCheckId,
                    titulo: finalTitulo.trim() || serverCheckData?.titulo || null,
                    observaciones: finalObs.trim() || null,
                }).unwrap();
                setConfirmComplete(false);
                navigate(`/reporte-chequeo?id=${serverCheckId}`);
            } catch (e: any) {
                setActionError(e?.data?.message || 'Error al finalizar el chequeo.');
            }
        }
    }, [
        isLocalMode,
        localDraft,
        submitBulk,
        finalTitulo,
        finalObs,
        checkStats,
        navigate,
        serverCheckId,
        completeServerCheck,
        serverCheckData?.titulo,
    ]);

    const handleBackToSelect = useCallback(() => {
        setPhase('select');
        setServerCheckId(null);
        setShowList(false);
        setActionError(null);
        setSearchParams({}, { replace: true });
        refetchExistingChecks();
    }, [refetchExistingChecks, setSearchParams]);

    const localDraftProgress = useMemo(() => {
        if (!localDraft) return null;
        const total = localDraft.items.length;
        const reviewed = localDraft.items.filter((i) => i.tag !== 'PENDIENTE').length;
        const problems = localDraft.items.filter((i) => isProblemTag(i.tag)).length;
        const pct = total > 0 ? Math.round((reviewed / total) * 100) : 0;
        return { total, reviewed, problems, pct };
    }, [localDraft]);

    const isFinishing = submittingBulk || completingServer;

    return (
        <Box
            sx={{
                p: isMobile ? 1.5 : 3,
                maxWidth: '1040px',
                margin: '0 auto',
                color: invTokens.text,
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
            }}
        >
            {actionError && (
                <Alert severity="error" onClose={() => setActionError(null)} sx={{ borderRadius: 2 }}>
                    {actionError}
                </Alert>
            )}

            {/* ═══════════════ PHASE 1: CONFIGURAR ALCANCE ═══════════════ */}
            {phase === 'select' && (
                <>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1.5 }}>
                        <Box>
                            <Typography variant="h5" sx={{ fontWeight: 800, color: invTokens.text, letterSpacing: '-0.4px' }}>
                                Chequeo de Inventario
                            </Typography>
                            <Typography variant="caption" sx={{ color: invTokens.textMuted }}>
                                El avance se guarda localmente en tu dispositivo (instantáneo, sin pegadas por posición) y se envía todo junto al finalizar.
                            </Typography>
                        </Box>
                        <Button
                            variant="outlined"
                            size="small"
                            startIcon={<AssessmentOutlinedIcon />}
                            onClick={() => navigate('/reporte-chequeo')}
                            sx={{
                                borderColor: invTokens.borderStrong,
                                color: invTokens.text,
                                fontWeight: 700,
                                borderRadius: 2,
                                textTransform: 'none',
                                bgcolor: invTokens.bgSurface,
                                '&:hover': { borderColor: invTokens.accent, bgcolor: invTokens.accentSoft },
                            }}
                        >
                            Ver reportes guardados
                        </Button>
                    </Box>

                    {/* Borrador local guardado en este dispositivo */}
                    {localDraft && localDraftProgress && (
                        <Paper
                            sx={{
                                p: isMobile ? 2 : 2.25,
                                bgcolor: invTokens.accentSoft,
                                border: `1.5px solid ${invTokens.accentBorder}`,
                                borderRadius: 2.5,
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                gap: 1.5,
                            }}
                        >
                            <Box sx={{ flex: '1 1 260px', minWidth: 0 }}>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.4, flexWrap: 'wrap' }}>
                                    <Chip
                                        size="small"
                                        icon={<CloudOffOutlinedIcon sx={{ fontSize: 14, color: `${invTokens.accent} !important` }} />}
                                        label="Borrador en este dispositivo"
                                        sx={{
                                            height: 22,
                                            fontSize: '0.7rem',
                                            fontWeight: 800,
                                            bgcolor: invTokens.bgDarkInset,
                                            color: invTokens.accent,
                                            border: `1px solid ${invTokens.accentBorder}`,
                                        }}
                                    />
                                    <Typography variant="caption" sx={{ color: invTokens.textSecondary, fontWeight: 700 }}>
                                        {localDraftProgress.reviewed}/{localDraftProgress.total} ({localDraftProgress.pct}%)
                                        {localDraftProgress.problems > 0 ? ` · ${localDraftProgress.problems} novedades` : ''}
                                    </Typography>
                                </Box>
                                <Typography variant="subtitle1" sx={{ fontWeight: 800, color: invTokens.text }}>
                                    {localDraft.titulo}
                                </Typography>
                                <Typography variant="caption" sx={{ color: invTokens.textSecondary }}>
                                    {localDraft.depositoNombre} · Iniciado{' '}
                                    {new Date(localDraft.startedAt).toLocaleString('es-AR', {
                                        day: '2-digit',
                                        month: '2-digit',
                                        hour: '2-digit',
                                        minute: '2-digit',
                                    })}
                                </Typography>
                            </Box>

                            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                <Button
                                    size="small"
                                    variant="outlined"
                                    startIcon={<DeleteOutlineIcon />}
                                    onClick={handleDiscardLocalDraft}
                                    sx={{
                                        borderColor: invTokens.dangerBorder,
                                        color: invTokens.danger,
                                        fontWeight: 700,
                                        borderRadius: 2,
                                        textTransform: 'none',
                                    }}
                                >
                                    Descartar
                                </Button>
                                <Button
                                    size="small"
                                    variant="contained"
                                    disableElevation
                                    startIcon={<PlayArrowIcon />}
                                    onClick={handleResumeLocalDraft}
                                    sx={{
                                        bgcolor: invTokens.accent,
                                        color: invTokens.accentTextOnFill,
                                        fontWeight: 800,
                                        borderRadius: 2,
                                        textTransform: 'none',
                                        '&:hover': { bgcolor: invTokens.accentHover },
                                    }}
                                >
                                    Retomar chequeo
                                </Button>
                            </Box>
                        </Paper>
                    )}

                    {/* Error de red al cargar depósitos o stock */}
                    {(depotsError || stockError) && (
                        <Alert
                            severity="error"
                            sx={{ borderRadius: 2 }}
                            action={
                                <Button
                                    color="inherit"
                                    size="small"
                                    startIcon={<RefreshIcon />}
                                    onClick={() => {
                                        if (depotsError) refetchDepots();
                                        if (stockError) refetchStock();
                                    }}
                                >
                                    Reintentar
                                </Button>
                            }
                        >
                            Sin respuesta del servidor al cargar el stock del depósito. Verificá tu conexión y reintentá.
                        </Alert>
                    )}

                    <Paper
                        sx={{
                            p: isMobile ? 2 : 3,
                            bgcolor: invTokens.bgSurface,
                            border: `1px solid ${invTokens.border}`,
                            borderRadius: 2.5,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 2,
                        }}
                    >
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                            <Typography variant="subtitle1" sx={{ fontWeight: 800, color: invTokens.text }}>
                                Nuevo chequeo
                            </Typography>
                            {hasFilters && (
                                <Button
                                    size="small"
                                    variant="outlined"
                                    startIcon={<FilterAltOffOutlinedIcon />}
                                    onClick={() => {
                                        setCategoryId('');
                                        setSupplierId('');
                                        setItemId('');
                                    }}
                                    sx={{
                                        borderColor: invTokens.dangerBorder,
                                        color: invTokens.danger,
                                        fontWeight: 700,
                                        fontSize: '0.75rem',
                                        borderRadius: 2,
                                        textTransform: 'none',
                                    }}
                                >
                                    Limpiar filtros
                                </Button>
                            )}
                        </Box>

                        <Box sx={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1.4fr', gap: 1.5 }}>
                            <TextField
                                select
                                size="small"
                                label="Depósito *"
                                value={depotId}
                                disabled={loadingDepots}
                                onChange={(e) => {
                                    setDepotId(e.target.value);
                                    setCategoryId('');
                                    setSupplierId('');
                                    setItemId('');
                                }}
                                sx={invFieldSx}
                            >
                                <MenuItem value="">
                                    <em>{loadingDepots ? 'Cargando depósitos...' : 'Seleccionar depósito...'}</em>
                                </MenuItem>
                                {activeDepots.map((d) => (
                                    <MenuItem key={d.value} value={d.value}>
                                        {d.label}
                                    </MenuItem>
                                ))}
                            </TextField>

                            <TextField
                                size="small"
                                label="Título del reporte (opcional)"
                                placeholder={depotId ? suggestedTitle : 'Ej: Control Algodón Peinado — Diciembre'}
                                value={titulo}
                                onChange={(e) => setTitulo(e.target.value)}
                                sx={invFieldSx}
                            />
                        </Box>

                        {depotId && (
                            <Box
                                sx={{
                                    p: 2,
                                    borderRadius: 2,
                                    bgcolor: invTokens.bgDarkInset,
                                    border: `1px solid ${invTokens.border}`,
                                }}
                            >
                                <Typography
                                    variant="caption"
                                    sx={{ color: invTokens.accent, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', display: 'block', mb: 1.5 }}
                                >
                                    Alcance opcional (dejá vacío para auditar todo el depósito)
                                </Typography>

                                {loadingStock ? (
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, py: 1.5 }}>
                                        <CircularProgress size={18} sx={{ color: invTokens.accent }} />
                                        <Typography variant="body2" sx={{ color: invTokens.textMuted }}>
                                            Consultando stock actualizado del servidor...
                                        </Typography>
                                    </Box>
                                ) : (
                                    <Box sx={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)', gap: 1.5 }}>
                                        <TextField
                                            select
                                            size="small"
                                            label="Categoría de material"
                                            value={categoryId}
                                            onChange={(e) => {
                                                setCategoryId(e.target.value);
                                                setSupplierId('');
                                                setItemId('');
                                            }}
                                            sx={invFieldSx}
                                        >
                                            <MenuItem value="">Todas las categorías</MenuItem>
                                            {categoryOptions.map((c) => (
                                                <MenuItem key={c.id} value={c.id}>
                                                    {c.name} ({c.positions} pos.)
                                                </MenuItem>
                                            ))}
                                        </TextField>

                                        <TextField
                                            select
                                            size="small"
                                            label="Proveedor"
                                            value={supplierId}
                                            onChange={(e) => {
                                                setSupplierId(e.target.value);
                                                setItemId('');
                                            }}
                                            sx={invFieldSx}
                                        >
                                            <MenuItem value="">Todos los proveedores</MenuItem>
                                            {supplierOptions.map((s) => (
                                                <MenuItem key={s.id} value={s.id}>
                                                    {s.name} ({s.positions} pos.)
                                                </MenuItem>
                                            ))}
                                        </TextField>

                                        <TextField
                                            select
                                            size="small"
                                            label="Material puntual"
                                            value={itemId}
                                            onChange={(e) => setItemId(e.target.value)}
                                            sx={invFieldSx}
                                        >
                                            <MenuItem value="">Todos los materiales</MenuItem>
                                            {itemOptions.map((it) => (
                                                <MenuItem key={it.id} value={it.id}>
                                                    {it.name} ({it.positions} pos.)
                                                </MenuItem>
                                            ))}
                                        </TextField>
                                    </Box>
                                )}
                            </Box>
                        )}

                        {depotId && !stockError && (
                            <Box
                                sx={{
                                    p: 2,
                                    borderRadius: 2,
                                    bgcolor: hasFilters ? invTokens.accentSoft : invTokens.successSoft,
                                    border: `1px solid ${hasFilters ? invTokens.accentBorder : invTokens.successBorder}`,
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    flexWrap: 'wrap',
                                    gap: 1.5,
                                }}
                            >
                                <Box>
                                    <Typography variant="subtitle2" sx={{ fontWeight: 800, color: hasFilters ? invTokens.accent : invTokens.success }}>
                                        {loadingStock
                                            ? 'Cargando posiciones del servidor...'
                                            : hasFilters
                                              ? 'Chequeo por alcance filtrado'
                                              : 'Chequeo completo del depósito'}
                                    </Typography>
                                    <Typography variant="caption" sx={{ color: invTokens.textSecondary }}>
                                        {loadingStock
                                            ? 'Esperá un segundo para asegurar datos actualizados antes de empezar.'
                                            : hasFilters
                                              ? `Incluye solo posiciones con stock coincidente (${fmtNum(previewTotalCajas)} bultos · ${fmtNum(previewTotalKg)} kg).`
                                              : 'Incluye todas las posiciones activas del depósito. Se envía en un solo paquete al finalizar.'}
                                    </Typography>
                                </Box>
                                <Box sx={{ textAlign: 'right' }}>
                                    {loadingStock ? (
                                        <CircularProgress size={24} sx={{ color: invTokens.accent }} />
                                    ) : (
                                        <>
                                            <Typography variant="h4" sx={{ fontWeight: 900, color: invTokens.text, lineHeight: 1 }}>
                                                {previewPositionsCount}
                                            </Typography>
                                            <Typography variant="caption" sx={{ color: invTokens.textMuted, fontWeight: 700, textTransform: 'uppercase' }}>
                                                posiciones
                                            </Typography>
                                        </>
                                    )}
                                </Box>
                            </Box>
                        )}

                        <Button
                            variant="contained"
                            size="large"
                            disableElevation
                            disabled={!depotId || loadingStock || stockError || previewPositionsCount === 0}
                            startIcon={loadingStock ? <CircularProgress size={18} color="inherit" /> : <PlaylistAddCheckIcon />}
                            onClick={handleStartLocalCheck}
                            sx={{
                                bgcolor: invTokens.accent,
                                color: invTokens.accentTextOnFill,
                                fontWeight: 800,
                                borderRadius: 2,
                                py: 1.3,
                                textTransform: 'none',
                                fontSize: '0.95rem',
                                '&:hover': { bgcolor: invTokens.accentHover },
                                '&.Mui-disabled': { bgcolor: 'rgba(255,255,255,0.08)', color: invTokens.textMuted },
                            }}
                        >
                            {loadingStock
                                ? 'Consultando stock...'
                                : `Iniciar chequeo (${previewPositionsCount} posiciones)`}
                        </Button>
                    </Paper>

                    {/* Chequeos legacy en progreso en el servidor (si quedaron de antes) */}
                    {existingServerChecks.length > 0 && (
                        <Paper
                            sx={{
                                p: isMobile ? 2 : 2.5,
                                bgcolor: invTokens.bgSurface,
                                border: `1px solid ${invTokens.border}`,
                                borderRadius: 2.5,
                            }}
                        >
                            <Typography variant="subtitle1" sx={{ fontWeight: 800, color: invTokens.text, mb: 1.5 }}>
                                Chequeos en progreso en servidor ({existingServerChecks.length})
                            </Typography>
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                                {existingServerChecks.map((chk: any) => {
                                    const badges = getScopeBadges(chk);
                                    const pct = Number(chk.completionPct || 0);
                                    return (
                                        <Box
                                            key={chk.id}
                                            sx={{
                                                p: 1.75,
                                                borderRadius: 2,
                                                bgcolor: invTokens.bgDarkInset,
                                                border: `1px solid ${invTokens.border}`,
                                                display: 'flex',
                                                justifyContent: 'space-between',
                                                alignItems: 'center',
                                                flexWrap: 'wrap',
                                                gap: 1.5,
                                            }}
                                        >
                                            <Box sx={{ flex: '1 1 240px', minWidth: 0 }}>
                                                <Typography variant="subtitle2" sx={{ fontWeight: 800, color: invTokens.text }}>
                                                    {chk.titulo || chk.depot?.nombre || 'Chequeo en curso'}
                                                </Typography>
                                                <Typography variant="caption" sx={{ color: invTokens.textMuted, display: 'block' }}>
                                                    {chk.depot?.nombre || 'Depósito'} · Iniciado{' '}
                                                    {new Date(chk.startedAt).toLocaleString('es-AR', {
                                                        day: '2-digit',
                                                        month: '2-digit',
                                                        hour: '2-digit',
                                                        minute: '2-digit',
                                                    })}
                                                    {chk.totalPositions > 0 && ` · ${chk.checkedPositions}/${chk.totalPositions} (${pct}%)`}
                                                </Typography>
                                                {badges.length > 0 && (
                                                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.6, mt: 0.75 }}>
                                                        {badges.map((b, i) => (
                                                            <Chip
                                                                key={i}
                                                                size="small"
                                                                label={b}
                                                                sx={{
                                                                    height: 22,
                                                                    fontSize: '0.7rem',
                                                                    bgcolor: invTokens.infoSoft,
                                                                    color: invTokens.info,
                                                                    fontWeight: 600,
                                                                }}
                                                            />
                                                        ))}
                                                    </Box>
                                                )}
                                            </Box>

                                            <Button
                                                variant="outlined"
                                                size="small"
                                                startIcon={<PlayArrowIcon />}
                                                onClick={() => handleResumeServerCheck(chk.id)}
                                                sx={{
                                                    borderColor: invTokens.accentBorder,
                                                    color: invTokens.accent,
                                                    fontWeight: 800,
                                                    borderRadius: 2,
                                                    textTransform: 'none',
                                                }}
                                            >
                                                Continuar
                                            </Button>
                                        </Box>
                                    );
                                })}
                            </Box>
                        </Paper>
                    )}
                </>
            )}

            {/* ═══════════════ PHASE 2: EJECUTAR CHEQUEO ═══════════════ */}
            {phase === 'check' && (
                <>
                    {!isLocalMode && !serverCheckData && loadingServerCheck ? (
                        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
                            <CircularProgress sx={{ color: invTokens.accent }} />
                        </Box>
                    ) : activeItems.length > 0 ? (
                        <>
                            {/* Cabecera de sesión activa */}
                            <Paper
                                sx={{
                                    p: isMobile ? 1.75 : 2.25,
                                    bgcolor: invTokens.bgSurface,
                                    border: `1px solid ${invTokens.border}`,
                                    borderRadius: 2.5,
                                }}
                            >
                                <Box
                                    sx={{
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        flexWrap: 'wrap',
                                        gap: 1.25,
                                        mb: 1.5,
                                    }}
                                >
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                                        <Button
                                            size="small"
                                            variant="outlined"
                                            startIcon={<ArrowBackIcon />}
                                            onClick={handleBackToSelect}
                                            sx={{
                                                borderColor: invTokens.borderStrong,
                                                color: invTokens.textMuted,
                                                borderRadius: 2,
                                                textTransform: 'none',
                                                fontWeight: 700,
                                            }}
                                        >
                                            Volver
                                        </Button>
                                        <Box>
                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                                                <Typography variant="subtitle1" sx={{ fontWeight: 800, color: invTokens.text, lineHeight: 1.2 }}>
                                                    {activeTitle}
                                                </Typography>
                                                {isLocalMode && (
                                                    <Chip
                                                        size="small"
                                                        label="Guardado local"
                                                        sx={{
                                                            height: 20,
                                                            fontSize: '0.67rem',
                                                            fontWeight: 700,
                                                            bgcolor: invTokens.successSoft,
                                                            color: invTokens.success,
                                                            border: `1px solid ${invTokens.successBorder}`,
                                                        }}
                                                    />
                                                )}
                                            </Box>
                                            <Typography variant="caption" sx={{ color: invTokens.textMuted }}>
                                                {activeDepotName}
                                            </Typography>
                                        </Box>
                                    </Box>

                                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                        {!isLocalMode && serverCheckId && (
                                            <Button
                                                size="small"
                                                variant="outlined"
                                                startIcon={<AssessmentOutlinedIcon />}
                                                onClick={() => navigate(`/reporte-chequeo?id=${serverCheckId}`)}
                                                sx={{
                                                    borderColor: invTokens.borderStrong,
                                                    color: invTokens.text,
                                                    borderRadius: 2,
                                                    textTransform: 'none',
                                                    fontWeight: 700,
                                                }}
                                            >
                                                Vista previa
                                            </Button>
                                        )}
                                        <Button
                                            size="small"
                                            variant="contained"
                                            disableElevation
                                            startIcon={<FlagOutlinedIcon />}
                                            onClick={openFinishDialog}
                                            sx={{
                                                bgcolor: invTokens.success,
                                                color: '#000',
                                                fontWeight: 800,
                                                borderRadius: 2,
                                                textTransform: 'none',
                                                '&:hover': { bgcolor: '#059669' },
                                            }}
                                        >
                                            Finalizar y enviar
                                        </Button>
                                    </Box>
                                </Box>

                                {activeScopeBadges.length > 0 && (
                                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: 1.5 }}>
                                        {activeScopeBadges.map((b, i) => (
                                            <Chip
                                                key={i}
                                                size="small"
                                                label={b}
                                                sx={{
                                                    height: 22,
                                                    fontSize: '0.72rem',
                                                    bgcolor: invTokens.infoSoft,
                                                    color: invTokens.info,
                                                    fontWeight: 600,
                                                }}
                                            />
                                        ))}
                                    </Box>
                                )}

                                {/* Barra de progreso + mini contadores */}
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1, mb: 0.75 }}>
                                    <Typography variant="caption" sx={{ color: invTokens.textMuted, fontWeight: 700 }}>
                                        Progreso: <strong style={{ color: invTokens.accent }}>{checkStats.pct}%</strong> ({checkStats.reviewed} de {checkStats.total})
                                    </Typography>
                                    <Box sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap' }}>
                                        <Typography variant="caption" sx={{ color: invTokens.success, fontWeight: 700 }}>
                                            OK: {checkStats.correcto}
                                        </Typography>
                                        <Typography variant="caption" sx={{ color: invTokens.warning, fontWeight: 700 }}>
                                            A chequear: {checkStats.aChequear}
                                        </Typography>
                                        <Typography variant="caption" sx={{ color: invTokens.danger, fontWeight: 700 }}>
                                            Incorrectas: {checkStats.incorrectas}
                                        </Typography>
                                    </Box>
                                </Box>

                                <LinearProgress
                                    variant="determinate"
                                    value={checkStats.pct}
                                    sx={{
                                        height: 7,
                                        borderRadius: 4,
                                        bgcolor: 'rgba(255,255,255,0.08)',
                                        '& .MuiLinearProgress-bar': {
                                            borderRadius: 4,
                                            bgcolor: checkStats.pct === 100 ? invTokens.success : invTokens.accent,
                                        },
                                    }}
                                />
                            </Paper>

                            {/* Toggle lista de posiciones */}
                            <Button
                                fullWidth
                                variant="outlined"
                                startIcon={<ListAltOutlinedIcon />}
                                onClick={() => setShowList(!showList)}
                                sx={{
                                    borderColor: showList ? invTokens.accent : invTokens.border,
                                    bgcolor: showList ? invTokens.accentSoft : invTokens.bgSurface,
                                    color: showList ? invTokens.accent : invTokens.text,
                                    fontWeight: 700,
                                    borderRadius: 2,
                                    py: 1,
                                    textTransform: 'none',
                                }}
                            >
                                {showList
                                    ? 'Ocultar lista de posiciones'
                                    : `Buscar posición / Ver lista completa (${activeItems.length})`}
                            </Button>

                            {/* Lista buscable de posiciones */}
                            {showList && (
                                <Paper
                                    sx={{
                                        p: 2,
                                        bgcolor: invTokens.bgSurface,
                                        border: `1px solid ${invTokens.border}`,
                                        borderRadius: 2.5,
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: 1.25,
                                    }}
                                >
                                    <TextField
                                        size="small"
                                        placeholder="Buscar por posición, material, lote, proveedor u observación..."
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        InputProps={{
                                            startAdornment: <SearchIcon sx={{ color: invTokens.textMuted, mr: 1, fontSize: 19 }} />,
                                        }}
                                        sx={invFieldSx}
                                    />

                                    <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                                        {(
                                            [
                                                { id: 'ALL', label: `Todas (${activeItems.length})` },
                                                { id: 'PENDING', label: `Pendientes (${checkStats.pendientes})` },
                                                { id: 'PROBLEMS', label: `Con novedad (${checkStats.incorrectas + checkStats.aChequear})` },
                                            ] as { id: ListFilter; label: string }[]
                                        ).map((f) => (
                                            <Chip
                                                key={f.id}
                                                size="small"
                                                label={f.label}
                                                onClick={() => setListFilter(f.id)}
                                                sx={{
                                                    cursor: 'pointer',
                                                    fontWeight: 700,
                                                    fontSize: '0.73rem',
                                                    bgcolor: listFilter === f.id ? invTokens.accentSoft : 'rgba(255,255,255,0.04)',
                                                    color: listFilter === f.id ? invTokens.accent : invTokens.textMuted,
                                                    border: `1px solid ${listFilter === f.id ? invTokens.accentBorder : invTokens.border}`,
                                                }}
                                            />
                                        ))}
                                    </Box>

                                    <Box sx={{ maxHeight: '46vh', overflowY: 'auto' }}>
                                        {filteredListItems.length === 0 ? (
                                            <Typography variant="body2" sx={{ color: invTokens.textMuted, textAlign: 'center', py: 3 }}>
                                                No se encontraron posiciones con este filtro.
                                            </Typography>
                                        ) : (
                                            filteredListItems.map(({ item, originalIdx }) => {
                                                const meta = TAG_META[item.tag as CheckTag] || TAG_META.PENDIENTE;
                                                return (
                                                    <Box
                                                        key={item.id}
                                                        onClick={() => {
                                                            setCurrentIdx(originalIdx);
                                                            setShowList(false);
                                                        }}
                                                        sx={{
                                                            p: 1.25,
                                                            borderRadius: 1.5,
                                                            borderBottom: `1px solid ${invTokens.border}`,
                                                            bgcolor: originalIdx === currentIdx ? invTokens.accentSoft : 'transparent',
                                                            cursor: 'pointer',
                                                            display: 'flex',
                                                            justifyContent: 'space-between',
                                                            alignItems: 'center',
                                                            gap: 1,
                                                            '&:hover': { bgcolor: 'rgba(255,255,255,0.04)' },
                                                        }}
                                                    >
                                                        <Box sx={{ minWidth: 0 }}>
                                                            <Typography
                                                                component="span"
                                                                sx={{ fontFamily: 'monospace', fontWeight: 800, color: invTokens.text, mr: 1.25 }}
                                                            >
                                                                {item.posicionCodigo}
                                                            </Typography>
                                                            {item.stockSnapshot?.[0]?.itemName && (
                                                                <Typography component="span" variant="caption" sx={{ color: invTokens.textMuted }}>
                                                                    {item.stockSnapshot[0].itemName}
                                                                    {item.stockSnapshot.length > 1 ? ` (+${item.stockSnapshot.length - 1})` : ''}
                                                                </Typography>
                                                            )}
                                                        </Box>
                                                        <Chip
                                                            size="small"
                                                            label={meta.shortLabel}
                                                            sx={{
                                                                height: 22,
                                                                fontSize: '0.7rem',
                                                                fontWeight: 700,
                                                                bgcolor: meta.bg,
                                                                color: meta.color,
                                                                border: `1px solid ${meta.border}`,
                                                            }}
                                                        />
                                                    </Box>
                                                );
                                            })
                                        )}
                                    </Box>
                                </Paper>
                            )}

                            {/* Tarjeta de posición actual */}
                            {!showList && currentItem && (
                                <PositionCheckCard
                                    item={currentItem}
                                    isMobile={isMobile}
                                    depotPositions={depotPositions}
                                    saving={savingServerItem}
                                    onTag={handleTagItem}
                                    onPrev={() => setCurrentIdx((idx) => Math.max(0, idx - 1))}
                                    onNext={() => setCurrentIdx((idx) => Math.min(activeItems.length - 1, idx + 1))}
                                    onFinishLast={openFinishDialog}
                                    hasPrev={currentIdx > 0}
                                    hasNext={currentIdx < activeItems.length - 1}
                                    posIndex={currentIdx + 1}
                                    posTotal={activeItems.length}
                                />
                            )}
                        </>
                    ) : null}
                </>
            )}

            {/* Modal Finalizar Chequeo */}
            <Dialog
                open={confirmComplete}
                onClose={() => !isFinishing && setConfirmComplete(false)}
                maxWidth="sm"
                fullWidth
                PaperProps={{
                    sx: {
                        bgcolor: invTokens.bgPrimary,
                        color: invTokens.text,
                        border: `1px solid ${invTokens.borderStrong}`,
                        borderRadius: 3,
                    },
                }}
            >
                <DialogTitle sx={{ fontWeight: 800 }}>Finalizar chequeo y enviar reporte</DialogTitle>
                <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
                    <Typography variant="body2" sx={{ color: invTokens.textSecondary }}>
                        Se revisaron <strong>{checkStats.reviewed}</strong> de <strong>{checkStats.total}</strong> posiciones ({checkStats.pct}% del alcance).
                        {' '}OK: <strong style={{ color: invTokens.success }}>{checkStats.correcto}</strong> · A chequear:{' '}
                        <strong style={{ color: invTokens.warning }}>{checkStats.aChequear}</strong> · Incorrectas:{' '}
                        <strong style={{ color: invTokens.danger }}>{checkStats.incorrectas}</strong>.
                    </Typography>

                    {checkStats.pendientes > 0 && (
                        <Alert severity="warning" sx={{ borderRadius: 2 }}>
                            Quedan {checkStats.pendientes} posiciones sin revisar (quedarán contabilizadas como pendientes en el resumen).
                        </Alert>
                    )}

                    <TextField
                        size="small"
                        label="Título del reporte"
                        value={finalTitulo}
                        onChange={(e) => setFinalTitulo(e.target.value)}
                        placeholder="Ej: Control Depósito Central — 17/12"
                        fullWidth
                        sx={invFieldSx}
                    />

                    <TextField
                        size="small"
                        multiline
                        minRows={2}
                        label="Observación general del chequeo (opcional)"
                        value={finalObs}
                        onChange={(e) => setFinalObs(e.target.value)}
                        placeholder="Comentarios generales para el reporte..."
                        fullWidth
                        sx={invFieldSx}
                    />

                    <Typography variant="caption" sx={{ color: invTokens.textMuted }}>
                        Se enviará en un único paquete al servidor guardando los totales y únicamente las posiciones con novedades u observaciones.
                    </Typography>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button
                        variant="outlined"
                        disabled={isFinishing}
                        onClick={() => setConfirmComplete(false)}
                        sx={{ borderColor: invTokens.borderStrong, color: invTokens.textMuted, textTransform: 'none' }}
                    >
                        Cancelar
                    </Button>
                    <Button
                        variant="contained"
                        disableElevation
                        disabled={isFinishing}
                        onClick={handleComplete}
                        sx={{
                            bgcolor: invTokens.success,
                            color: '#000',
                            fontWeight: 800,
                            textTransform: 'none',
                            '&:hover': { bgcolor: '#059669' },
                        }}
                    >
                        {isFinishing ? 'Enviando reporte...' : 'Confirmar y enviar reporte'}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}
