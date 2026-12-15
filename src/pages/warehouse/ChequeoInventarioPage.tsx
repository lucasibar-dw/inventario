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
import { useGetDepotsQuery } from '../../features/warehouse/deposito/api/deposito.api';
import { useGetItemCategoriesQuery } from '../../features/warehouse/materiales/api/items.api';
import { useGetStockQuery } from '../../features/warehouse/stock/api/stock.api';
import {
    useCompleteCheckMutation,
    useCreateInventoryCheckMutation,
    useGetInventoryCheckQuery,
    useGetInventoryChecksQuery,
    useUpdateCheckItemMutation,
} from '../../features/warehouse/inventoryCheck/api/inventory-check.api';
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

    const [phase, setPhase] = useState<Phase>(resumeIdParam ? 'check' : 'select');
    const [depotId, setDepotId] = useState('');
    const [categoryId, setCategoryId] = useState('');
    const [supplierId, setSupplierId] = useState('');
    const [itemId, setItemId] = useState('');
    const [titulo, setTitulo] = useState('');
    const [activeCheckId, setActiveCheckId] = useState<string | null>(resumeIdParam);
    const [currentIdx, setCurrentIdx] = useState(0);
    const [showList, setShowList] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [listFilter, setListFilter] = useState<ListFilter>('ALL');

    const [actionError, setActionError] = useState<string | null>(null);
    const [confirmComplete, setConfirmComplete] = useState(false);
    const [finalTitulo, setFinalTitulo] = useState('');
    const [finalObs, setFinalObs] = useState('');

    // Queries
    const { data: depots = [] } = useGetDepotsQuery();
    const { data: categories = [] } = useGetItemCategoriesQuery(depotId || undefined, { skip: !depotId });
    const { data: stockItems = [], isFetching: loadingStock } = useGetStockQuery(
        { depotId: depotId || undefined },
        { skip: !depotId || phase !== 'select' },
    );
    const { data: existingChecks = [], refetch: refetchExistingChecks } = useGetInventoryChecksQuery(
        depotId ? { depositoId: depotId, status: 'EN_PROGRESO' } : { status: 'EN_PROGRESO' },
        { skip: phase !== 'select' },
    );
    const { data: checkData, isFetching: loadingCheck } = useGetInventoryCheckQuery(activeCheckId!, {
        skip: !activeCheckId || phase !== 'check',
    });

    // Mutations
    const [createCheck, { isLoading: creating }] = useCreateInventoryCheckMutation();
    const [updateItem, { isLoading: savingItem }] = useUpdateCheckItemMutation();
    const [completeCheck, { isLoading: completing }] = useCompleteCheckMutation();

    // Sync resume param
    useEffect(() => {
        if (resumeIdParam && resumeIdParam !== activeCheckId) {
            setActiveCheckId(resumeIdParam);
            setPhase('check');
            setCurrentIdx(0);
        }
    }, [resumeIdParam, activeCheckId]);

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
        const targetId = checkData?.depositoId || depotId;
        return depots.find((d: any) => d.id === targetId);
    }, [depots, checkData?.depositoId, depotId]);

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

    const matchingExistingCheck = useMemo(() => {
        if (!depotId) return null;
        return (
            existingChecks.find(
                (c: any) =>
                    c.depositoId === depotId &&
                    (c.categoryId || '') === (categoryId || '') &&
                    (c.supplierId || '') === (supplierId || '') &&
                    (c.itemId || '') === (itemId || ''),
            ) || null
        );
    }, [existingChecks, depotId, categoryId, supplierId, itemId]);

    // Active check items & stats
    const sortedItems = useMemo(() => {
        if (!checkData?.items) return [];
        return [...checkData.items].sort((a: any, b: any) => naturalSort(a.posicionCodigo, b.posicionCodigo));
    }, [checkData]);

    const checkStats = useMemo(() => {
        const total = sortedItems.length;
        let correcto = 0;
        let aChequear = 0;
        let incorrectas = 0;
        let pendientes = 0;
        for (const it of sortedItems) {
            if (it.tag === 'CORRECTO') correcto++;
            else if (it.tag === 'A_CHEQUEAR') aChequear++;
            else if (it.tag === 'PENDIENTE') pendientes++;
            else incorrectas++;
        }
        const reviewed = total - pendientes;
        const pct = total > 0 ? Math.round((reviewed / total) * 100) : 0;
        return { total, reviewed, correcto, aChequear, incorrectas, pendientes, pct };
    }, [sortedItems]);

    const filteredListItems = useMemo(() => {
        return sortedItems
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
    }, [sortedItems, listFilter, searchQuery]);

    const currentItem = sortedItems[currentIdx];

    /* ────────── Handlers ────────── */
    const handleStartCheck = useCallback(async () => {
        if (!depotId) return;
        setActionError(null);
        let forceClosePrevious = false;
        if (matchingExistingCheck) {
            const ok = window.confirm(
                'Ya existe un chequeo en progreso con estos mismos filtros. ¿Querés cerrarlo e iniciar uno nuevo? (Si elegís Cancelar podés retomarlo abajo sin perder el avance)',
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
                titulo: titulo.trim() || suggestedTitle,
                forceClosePrevious,
            }).unwrap();
            setActiveCheckId(result.id);
            setCurrentIdx(0);
            setPhase('check');
            setSearchParams({ resume: result.id }, { replace: true });
        } catch (e: any) {
            setActionError(e?.data?.message || 'No se pudo iniciar el chequeo de inventario.');
        }
    }, [depotId, categoryId, supplierId, itemId, titulo, suggestedTitle, matchingExistingCheck, createCheck, setSearchParams]);

    const handleResumeCheck = useCallback(
        (checkId: string) => {
            setActionError(null);
            setActiveCheckId(checkId);
            setCurrentIdx(0);
            setPhase('check');
            setSearchParams({ resume: checkId }, { replace: true });
        },
        [setSearchParams],
    );

    const handleTagItem = useCallback(
        async (payload: TagSubmitPayload): Promise<boolean> => {
            if (!activeCheckId || !currentItem) return false;
            setActionError(null);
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
                return true;
            } catch (e: any) {
                setActionError(e?.data?.message || 'No se pudo guardar el resultado de esta posición. Intentá nuevamente.');
                return false;
            }
        },
        [activeCheckId, currentItem, updateItem],
    );

    const openFinishDialog = () => {
        setFinalTitulo(checkData?.titulo || '');
        setFinalObs(checkData?.observaciones || '');
        setActionError(null);
        setConfirmComplete(true);
    };

    const handleComplete = useCallback(async () => {
        if (!activeCheckId) return;
        setActionError(null);
        try {
            await completeCheck({
                id: activeCheckId,
                titulo: finalTitulo.trim() || checkData?.titulo || null,
                observaciones: finalObs.trim() || null,
            }).unwrap();
            setConfirmComplete(false);
            navigate(`/reporte-chequeo?id=${activeCheckId}`);
        } catch (e: any) {
            setActionError(e?.data?.message || 'Error al finalizar el chequeo.');
        }
    }, [activeCheckId, completeCheck, finalTitulo, finalObs, checkData?.titulo, navigate]);

    const handleBackToSelect = useCallback(() => {
        setPhase('select');
        setActiveCheckId(null);
        setCurrentIdx(0);
        setShowList(false);
        setActionError(null);
        setSearchParams({}, { replace: true });
        refetchExistingChecks();
    }, [refetchExistingChecks, setSearchParams]);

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
                                Definí el alcance a auditar (todo el depósito, categoría, proveedor o material) y registrá diferencias u observaciones.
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
                                onChange={(e) => {
                                    setDepotId(e.target.value);
                                    setCategoryId('');
                                    setSupplierId('');
                                    setItemId('');
                                }}
                                sx={invFieldSx}
                            >
                                <MenuItem value="">
                                    <em>Seleccionar depósito...</em>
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
                            </Box>
                        )}

                        {depotId && (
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
                                        {hasFilters ? 'Chequeo por alcance filtrado' : 'Chequeo completo del depósito'}
                                    </Typography>
                                    <Typography variant="caption" sx={{ color: invTokens.textSecondary }}>
                                        {loadingStock
                                            ? 'Calculando posiciones...'
                                            : hasFilters
                                              ? `Incluye solo posiciones con stock coincidente (${fmtNum(previewTotalCajas)} bultos · ${fmtNum(previewTotalKg)} kg).`
                                              : 'Incluye todas las posiciones activas del depósito (ocupadas y vacías). Al finalizar solo se guardan las novedades.'}
                                    </Typography>
                                </Box>
                                <Box sx={{ textAlign: 'right' }}>
                                    <Typography variant="h4" sx={{ fontWeight: 900, color: invTokens.text, lineHeight: 1 }}>
                                        {previewPositionsCount}
                                    </Typography>
                                    <Typography variant="caption" sx={{ color: invTokens.textMuted, fontWeight: 700, textTransform: 'uppercase' }}>
                                        posiciones
                                    </Typography>
                                </Box>
                            </Box>
                        )}

                        <Button
                            variant="contained"
                            size="large"
                            disableElevation
                            disabled={!depotId || creating || (hasFilters && previewPositionsCount === 0)}
                            startIcon={creating ? <CircularProgress size={18} color="inherit" /> : <PlaylistAddCheckIcon />}
                            onClick={handleStartCheck}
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
                            {creating
                                ? 'Iniciando chequeo...'
                                : matchingExistingCheck
                                  ? 'Iniciar nuevo chequeo (cierra el anterior con este mismo alcance)'
                                  : `Iniciar chequeo (${previewPositionsCount} posiciones)`}
                        </Button>
                    </Paper>

                    {/* Chequeos en progreso */}
                    {existingChecks.length > 0 && (
                        <Paper
                            sx={{
                                p: isMobile ? 2 : 2.5,
                                bgcolor: invTokens.bgSurface,
                                border: `1px solid ${invTokens.border}`,
                                borderRadius: 2.5,
                            }}
                        >
                            <Typography variant="subtitle1" sx={{ fontWeight: 800, color: invTokens.text, mb: 1.5 }}>
                                Chequeos en progreso ({existingChecks.length})
                            </Typography>
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                                {existingChecks.map((chk: any) => {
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
                                                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.6, mt: 0.75 }}>
                                                    {badges.length > 0 ? (
                                                        badges.map((b, i) => (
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
                                                        ))
                                                    ) : (
                                                        <Chip
                                                            size="small"
                                                            label="Depósito completo"
                                                            sx={{
                                                                height: 22,
                                                                fontSize: '0.7rem',
                                                                bgcolor: invTokens.successSoft,
                                                                color: invTokens.success,
                                                                fontWeight: 600,
                                                            }}
                                                        />
                                                    )}
                                                </Box>
                                            </Box>

                                            <Button
                                                variant="contained"
                                                size="small"
                                                disableElevation
                                                startIcon={<PlayArrowIcon />}
                                                onClick={() => handleResumeCheck(chk.id)}
                                                sx={{
                                                    bgcolor: invTokens.accent,
                                                    color: invTokens.accentTextOnFill,
                                                    fontWeight: 800,
                                                    borderRadius: 2,
                                                    textTransform: 'none',
                                                    '&:hover': { bgcolor: invTokens.accentHover },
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
                    {!checkData && loadingCheck ? (
                        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
                            <CircularProgress sx={{ color: invTokens.accent }} />
                        </Box>
                    ) : checkData ? (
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
                                            <Typography variant="subtitle1" sx={{ fontWeight: 800, color: invTokens.text, lineHeight: 1.2 }}>
                                                {checkData.titulo || checkData.deposito?.nombre || 'Chequeo en progreso'}
                                            </Typography>
                                            <Typography variant="caption" sx={{ color: invTokens.textMuted }}>
                                                {checkData.deposito?.nombre || 'Depósito'}
                                            </Typography>
                                        </Box>
                                    </Box>

                                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                        <Button
                                            size="small"
                                            variant="outlined"
                                            startIcon={<AssessmentOutlinedIcon />}
                                            onClick={() => navigate(`/reporte-chequeo?id=${checkData.id}`)}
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
                                            Finalizar chequeo
                                        </Button>
                                    </Box>
                                </Box>

                                {getScopeBadges(checkData).length > 0 && (
                                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: 1.5 }}>
                                        {getScopeBadges(checkData).map((b, i) => (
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
                                    : `Buscar posición / Ver lista completa (${sortedItems.length})`}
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
                                                { id: 'ALL', label: `Todas (${sortedItems.length})` },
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
                                    saving={savingItem}
                                    onTag={handleTagItem}
                                    onPrev={() => setCurrentIdx((idx) => Math.max(0, idx - 1))}
                                    onNext={() => setCurrentIdx((idx) => Math.min(sortedItems.length - 1, idx + 1))}
                                    onFinishLast={openFinishDialog}
                                    hasPrev={currentIdx > 0}
                                    hasNext={currentIdx < sortedItems.length - 1}
                                    posIndex={currentIdx + 1}
                                    posTotal={sortedItems.length}
                                />
                            )}
                        </>
                    ) : null}
                </>
            )}

            {/* Modal Finalizar Chequeo */}
            <Dialog
                open={confirmComplete}
                onClose={() => !completing && setConfirmComplete(false)}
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
                <DialogTitle sx={{ fontWeight: 800 }}>Finalizar chequeo y generar reporte</DialogTitle>
                <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
                    <Typography variant="body2" sx={{ color: invTokens.textSecondary }}>
                        Se revisaron <strong>{checkStats.reviewed}</strong> de <strong>{checkStats.total}</strong> posiciones ({checkStats.pct}% del alcance).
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
                        placeholder="Ej: Control Depósito Central — 15/12"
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
                        Para mantener la base liviana, al finalizar se guardan los totales del reporte y únicamente las posiciones con problema u observación.
                    </Typography>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button
                        variant="outlined"
                        disabled={completing}
                        onClick={() => setConfirmComplete(false)}
                        sx={{ borderColor: invTokens.borderStrong, color: invTokens.textMuted, textTransform: 'none' }}
                    >
                        Cancelar
                    </Button>
                    <Button
                        variant="contained"
                        disableElevation
                        disabled={completing}
                        onClick={handleComplete}
                        sx={{
                            bgcolor: invTokens.success,
                            color: '#000',
                            fontWeight: 800,
                            textTransform: 'none',
                            '&:hover': { bgcolor: '#059669' },
                        }}
                    >
                        {completing ? 'Finalizando...' : 'Confirmar y ver reporte'}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}
