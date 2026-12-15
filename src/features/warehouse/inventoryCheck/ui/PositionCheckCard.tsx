import { useEffect, useMemo, useRef, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Checkbox,
    Chip,
    CircularProgress,
    FormControlLabel,
    MenuItem,
    Paper,
    TextField,
    Typography,
} from '@mui/material';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import RemoveCircleOutlineIcon from '@mui/icons-material/RemoveCircleOutline';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import CommentOutlinedIcon from '@mui/icons-material/CommentOutlined';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import FlagOutlinedIcon from '@mui/icons-material/FlagOutlined';
import CloseIcon from '@mui/icons-material/Close';
import { matchesSearch } from '../../../../shared/utils/search';
import type { InventoryCheckDiscrepancy } from '../api/inventory-check.api';
import {
    type CheckTag,
    PRESET_OBSERVACIONES,
    TAG_META,
    fmtNum,
    invFieldSx,
    invTokens,
    parseDecimalInput,
    round2,
} from './inventoryCheckTheme';

export interface TagSubmitPayload {
    tag: CheckTag;
    observacion?: string | null;
    notaLibre?: string | null;
    realQtyPrincipal?: number | null;
    realQtySecundaria?: number | null;
    discrepancyData?: InventoryCheckDiscrepancy | null;
}

interface Props {
    item: any;
    isMobile: boolean;
    depotPositions: any[];
    saving: boolean;
    onTag: (payload: TagSubmitPayload) => Promise<boolean>;
    onPrev: () => void;
    onNext: () => void;
    onFinishLast: () => void;
    hasPrev: boolean;
    hasNext: boolean;
    posIndex: number;
    posTotal: number;
}

export function PositionCheckCard({
    item,
    isMobile,
    depotPositions,
    saving,
    onTag,
    onPrev,
    onNext,
    onFinishLast,
    hasPrev,
    hasNext,
    posIndex,
    posTotal,
}: Props) {
    const stock: any[] = Array.isArray(item?.stockSnapshot) ? item.stockSnapshot : [];
    const currentTag: CheckTag = (item?.tag as CheckTag) || 'PENDIENTE';
    const currentMeta = TAG_META[currentTag] || TAG_META.PENDIENTE;

    const [selectedStockIdx, setSelectedStockIdx] = useState(0);
    const [expanded, setExpanded] = useState<CheckTag | null>(null);
    const [deltaCajas, setDeltaCajas] = useState('');
    const [deltaKg, setDeltaKg] = useState('');
    const [moveAll, setMoveAll] = useState(true);
    const [targetPosId, setTargetPosId] = useState('');
    const [posSearch, setPosSearch] = useState('');
    const [selectedObs, setSelectedObs] = useState<string>('');
    const [notaLibre, setNotaLibre] = useState('');
    const [formError, setFormError] = useState<string | null>(null);
    const [pendingResetToOk, setPendingResetToOk] = useState(false);

    const touchStartX = useRef<number | null>(null);

    // Sync local state cleanly whenever we switch position
    useEffect(() => {
        const d: InventoryCheckDiscrepancy | null = item?.discrepancyData || null;
        setSelectedStockIdx(d?.stockIndex ?? 0);
        setExpanded(null);
        setPendingResetToOk(false);
        setDeltaCajas(d?.deltaSecundaria != null ? String(d.deltaSecundaria) : '');
        setDeltaKg(d?.deltaPrincipal != null ? String(d.deltaPrincipal) : '');
        setMoveAll(true);
        setTargetPosId(d?.targetPositionId || '');
        setPosSearch('');
        setSelectedObs(item?.observacion || '');
        setNotaLibre(item?.notaLibre || '');
        setFormError(null);
    }, [item?.id]);

    const activeStock = stock[selectedStockIdx] || stock[0] || null;
    // Solo habilitamos campo de cajas si el stock realmente tiene qtySecundaria > 0
    const hasSecondaryStock = Boolean(
        activeStock && activeStock.qtySecundaria != null && Number(activeStock.qtySecundaria) > 0,
    );

    const avgKgPerBox = useMemo(() => {
        if (!activeStock || !hasSecondaryStock) return 0;
        const p = Number(activeStock.qtyPrincipal || 0);
        const s = Number(activeStock.qtySecundaria || 0);
        return p > 0 && s > 0 ? p / s : 0;
    }, [activeStock, hasSecondaryStock]);

    const availableTargetPositions = useMemo(() => {
        return depotPositions
            .filter((p: any) => p.id !== item?.posicionId)
            .filter((p: any) => !posSearch.trim() || matchesSearch(posSearch, p.codigo));
    }, [depotPositions, item?.posicionId, posSearch]);

    const handleDeltaCajasChange = (val: string) => {
        setDeltaCajas(val);
        setFormError(null);
        const parsed = parseDecimalInput(val);
        if (parsed !== null && parsed >= 0 && avgKgPerBox > 0) {
            setDeltaKg(String(round2(parsed * avgKgPerBox)));
        } else if (!val.trim()) {
            setDeltaKg('');
        }
    };

    const advanceNow = () => {
        if (hasNext) onNext();
        else onFinishLast();
    };

    const handleSelectAction = (tag: CheckTag) => {
        setFormError(null);
        if (tag === 'CORRECTO') {
            setExpanded(null);
            setPendingResetToOk(true);
            return;
        }

        // Toggle off if clicking the already expanded tag
        if (expanded === tag) {
            setExpanded(null);
            return;
        }

        // Preserve existing values if re-opening the same tag, otherwise initialize cleanly
        setPendingResetToOk(false);
        const isSameTag = currentTag === tag;
        const d: InventoryCheckDiscrepancy | null = item?.discrepancyData || null;
        setExpanded(tag);
        if (isSameTag) {
            setSelectedObs(item?.observacion || '');
            setNotaLibre(item?.notaLibre || '');
            setDeltaCajas(d?.deltaSecundaria != null ? String(d.deltaSecundaria) : '');
            setDeltaKg(d?.deltaPrincipal != null ? String(d.deltaPrincipal) : '');
            setTargetPosId(d?.targetPositionId || '');
        } else {
            setSelectedObs('');
            setNotaLibre(item?.notaLibre || '');
            setDeltaCajas('');
            setDeltaKg('');
            setMoveAll(true);
            setTargetPosId('');
        }
        setPosSearch('');
    };

    const handlePrimaryNext = async () => {
        if (saving) return;
        setFormError(null);

        // Si no abrió ningún cambio:
        // - Si estaba PENDIENTE o eligió volver a CORRECTO -> guarda CORRECTO y avanza
        // - Si ya tenía un estado guardado y no lo tocó -> solo avanza sin pisarlo
        if (!expanded) {
            if (currentTag === 'PENDIENTE' || pendingResetToOk) {
                const ok = await onTag({
                    tag: 'CORRECTO',
                    observacion: null,
                    notaLibre: null,
                    discrepancyData: null,
                });
                if (ok) {
                    setPendingResetToOk(false);
                    advanceNow();
                }
                return;
            }
            advanceNow();
            return;
        }

        if (expanded === 'CORRECTO') {
            const ok = await onTag({
                tag: 'CORRECTO',
                observacion: selectedObs.trim() || null,
                notaLibre: notaLibre.trim() || null,
                discrepancyData: null,
            });
            if (ok) {
                setExpanded(null);
                advanceNow();
            }
            return;
        }

        if (expanded === 'SOBRA' || expanded === 'FALTA') {
            // Caso especial: SOBRA en posición que en sistema estaba vacía (sin stockSnapshot)
            if (expanded === 'SOBRA' && !activeStock) {
                const obsFinal = selectedObs.trim() || 'Mercadería encontrada en posición que figuraba vacía';
                const ok = await onTag({
                    tag: 'SOBRA',
                    observacion: obsFinal,
                    notaLibre: notaLibre.trim() || null,
                    discrepancyData: {
                        actionType: 'SOBRA',
                        applied: false,
                    },
                });
                if (ok) {
                    setExpanded(null);
                    advanceNow();
                }
                return;
            }

            const dCajas = hasSecondaryStock ? parseDecimalInput(deltaCajas) : null;
            const dKgParsed = parseDecimalInput(deltaKg);
            const dKg = dKgParsed !== null ? Math.abs(dKgParsed) : 0;
            const absCajas = dCajas !== null ? Math.abs(dCajas) : null;

            if ((absCajas === null || absCajas <= 0) && dKg <= 0) {
                setFormError('Ingresá una cantidad válida mayor a cero (cajas o kg).');
                return;
            }

            const sysP = Number(activeStock?.qtyPrincipal || 0);
            const sysS = hasSecondaryStock ? Number(activeStock.qtySecundaria) : null;

            if (expanded === 'FALTA') {
                // Tolerancia de 0.05 por redondeo de promedio kg/caja
                if (dKg > sysP + 0.05) {
                    setFormError(
                        `La diferencia en ${activeStock?.unidadPrincipal || 'kg'} (${fmtNum(dKg)}) supera el stock registrado (${fmtNum(sysP)}). Si no queda nada, usá "Vacía / No está".`,
                    );
                    return;
                }
                if (absCajas !== null && sysS !== null && absCajas > sysS + 0.001) {
                    setFormError(
                        `La diferencia en ${activeStock?.unidadSecundaria || 'cajas'} (${fmtNum(absCajas)}) supera lo registrado (${fmtNum(sysS)}).`,
                    );
                    return;
                }
            }

            const clampedKg = expanded === 'FALTA' ? Math.min(dKg, sysP) : dKg;
            const clampedCajas =
                expanded === 'FALTA' && absCajas !== null && sysS !== null ? Math.min(absCajas, sysS) : absCajas;

            const sign = expanded === 'SOBRA' ? 1 : -1;
            const realP = round2(Math.max(0, sysP + sign * clampedKg));
            const realS =
                clampedCajas !== null && sysS !== null ? round2(Math.max(0, sysS + sign * clampedCajas)) : sysS;

            const unitSec = activeStock?.unidadSecundaria || 'cajas';
            const unitPri = activeStock?.unidadPrincipal || 'kg';
            const autoDesc = `${expanded === 'SOBRA' ? 'Sobran' : 'Faltan'} ${
                clampedCajas !== null && clampedCajas > 0 ? `${fmtNum(clampedCajas)} ${unitSec} / ` : ''
            }${fmtNum(clampedKg)} ${unitPri}`;

            const obsFinal = selectedObs.trim() || autoDesc;

            const ok = await onTag({
                tag: expanded,
                observacion: obsFinal,
                notaLibre: notaLibre.trim() || null,
                realQtyPrincipal: realP,
                realQtySecundaria: realS,
                discrepancyData: activeStock
                    ? {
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
                          deltaPrincipal: clampedKg,
                          deltaSecundaria: clampedCajas,
                          applied: false,
                      }
                    : null,
            });
            if (ok) {
                setExpanded(null);
                advanceNow();
            }
            return;
        }

        if (expanded === 'MOVIDO') {
            if (!targetPosId) {
                setFormError('Seleccioná la posición destino a donde se movió el material.');
                return;
            }
            const targetPos = depotPositions.find((p: any) => p.id === targetPosId);
            const sysP = Number(activeStock?.qtyPrincipal || 0);
            const sysS = hasSecondaryStock ? Number(activeStock.qtySecundaria) : null;

            const moveP = moveAll ? sysP : Math.abs(parseDecimalInput(deltaKg) || 0);
            const moveS = moveAll
                ? sysS
                : hasSecondaryStock && deltaCajas.trim()
                  ? Math.abs(parseDecimalInput(deltaCajas) || 0)
                  : null;

            if (moveP <= 0 && (moveS === null || moveS <= 0)) {
                setFormError('Ingresá una cantidad válida mayor a cero para el traslado.');
                return;
            }
            if (!moveAll && moveP > sysP + 0.05) {
                setFormError(`La cantidad a trasladar (${fmtNum(moveP)}) supera el stock de la posición (${fmtNum(sysP)}).`);
                return;
            }

            const autoDesc = `Se movió a ${targetPos?.codigo || 'destino'}${
                moveAll
                    ? ' (todo el lote)'
                    : ` (${moveS != null ? `${fmtNum(moveS)} ${activeStock?.unidadSecundaria || 'cajas'} / ` : ''}${fmtNum(moveP)} ${activeStock?.unidadPrincipal || 'kg'})`
            }`;
            const obsFinal = selectedObs.trim() || autoDesc;

            const ok = await onTag({
                tag: 'MOVIDO',
                observacion: obsFinal,
                notaLibre: notaLibre.trim() || null,
                discrepancyData: activeStock
                    ? {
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
                          deltaPrincipal: Math.min(moveP, sysP),
                          deltaSecundaria: moveS !== null && sysS !== null ? Math.min(moveS, sysS) : moveS,
                          targetPositionId: targetPosId,
                          targetPositionCodigo: targetPos?.codigo || null,
                          applied: false,
                      }
                    : null,
            });
            if (ok) {
                setExpanded(null);
                advanceNow();
            }
            return;
        }

        if (expanded === 'POSICION_INCORRECTA') {
            const sysP = Number(activeStock?.qtyPrincipal || 0);
            const sysS = hasSecondaryStock ? Number(activeStock.qtySecundaria) : null;
            const ok = await onTag({
                tag: 'POSICION_INCORRECTA',
                observacion: selectedObs.trim() || 'Posición físicamente vacía',
                notaLibre: notaLibre.trim() || null,
                realQtyPrincipal: 0,
                realQtySecundaria: sysS !== null ? 0 : null,
                discrepancyData: activeStock
                    ? {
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
                      }
                    : null,
            });
            if (ok) {
                setExpanded(null);
                advanceNow();
            }
            return;
        }

        // A_CHEQUEAR
        const ok = await onTag({
            tag: 'A_CHEQUEAR',
            observacion: selectedObs.trim() || 'Requiere revisión física',
            notaLibre: notaLibre.trim() || null,
            discrepancyData: activeStock
                ? {
                      actionType: 'A_CHEQUEAR',
                      stockIndex: selectedStockIdx,
                      itemId: activeStock.itemId,
                      itemName: activeStock.itemName,
                      itemCodigo: activeStock.itemCodigo,
                      lotId: activeStock.lotId,
                      lotNumber: activeStock.lotNumber,
                      supplierId: activeStock.supplierId,
                      supplierName: activeStock.supplierName,
                      applied: false,
                  }
                : null,
        });
        if (ok) {
            setExpanded(null);
            advanceNow();
        }
    };

    const handleSwipeStart = (e: React.TouchEvent) => {
        touchStartX.current = e.touches[0].clientX;
    };
    const handleSwipeEnd = (e: React.TouchEvent) => {
        if (touchStartX.current === null) return;
        const diff = touchStartX.current - e.changedTouches[0].clientX;
        if (diff > 75 && hasNext) onNext();
        else if (diff < -75 && hasPrev) onPrev();
        touchStartX.current = null;
    };

    const actionButtons: { tag: CheckTag; label: string; icon: React.ReactNode; disabled?: boolean }[] = [
        { tag: 'CORRECTO', label: 'Correcto', icon: <CheckCircleOutlineIcon sx={{ fontSize: 20 }} /> },
        { tag: 'FALTA', label: 'Falta stock', icon: <RemoveCircleOutlineIcon sx={{ fontSize: 20 }} />, disabled: stock.length === 0 },
        { tag: 'SOBRA', label: 'Sobra stock', icon: <AddCircleOutlineIcon sx={{ fontSize: 20 }} /> },
        { tag: 'MOVIDO', label: 'Se movió', icon: <SwapHorizIcon sx={{ fontSize: 20 }} />, disabled: stock.length === 0 },
        { tag: 'POSICION_INCORRECTA', label: 'Vacía / No está', icon: <Inventory2OutlinedIcon sx={{ fontSize: 20 }} />, disabled: stock.length === 0 },
        { tag: 'A_CHEQUEAR', label: 'A chequear', icon: <WarningAmberIcon sx={{ fontSize: 20 }} /> },
    ];

    const presets = expanded ? PRESET_OBSERVACIONES[expanded] || [] : [];

    return (
        <Paper
            onTouchStart={handleSwipeStart}
            onTouchEnd={handleSwipeEnd}
            sx={{
                bgcolor: invTokens.bgSurface,
                border: `1px solid ${invTokens.border}`,
                borderRadius: 2.5,
                overflow: 'hidden',
            }}
        >
            {/* Header de posición */}
            <Box
                sx={{
                    p: isMobile ? 2 : 2.5,
                    borderBottom: `1px solid ${invTokens.border}`,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 1.5,
                    bgcolor: 'rgba(255,255,255,0.02)',
                }}
            >
                <Box>
                    <Typography variant="caption" sx={{ color: invTokens.textMuted, fontWeight: 600, display: 'block' }}>
                        POSICIÓN {posIndex} DE {posTotal}
                    </Typography>
                    <Typography
                        variant="h4"
                        sx={{
                            fontFamily: 'monospace',
                            fontWeight: 900,
                            color: invTokens.text,
                            letterSpacing: '0.8px',
                            lineHeight: 1.15,
                        }}
                    >
                        {item.posicionCodigo}
                    </Typography>
                </Box>

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Chip
                        label={currentMeta.label}
                        sx={{
                            bgcolor: currentMeta.bg,
                            color: currentMeta.color,
                            border: `1px solid ${currentMeta.border}`,
                            fontWeight: 800,
                            fontSize: '0.78rem',
                        }}
                    />
                </Box>
            </Box>

            {/* Stock registrado en sistema */}
            <Box sx={{ p: isMobile ? 2 : 2.5 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.25 }}>
                    <Typography
                        variant="caption"
                        sx={{ color: invTokens.textMuted, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px' }}
                    >
                        Stock registrado en sistema
                    </Typography>
                    {stock.length > 1 && (
                        <Typography variant="caption" sx={{ color: invTokens.accent, fontWeight: 600 }}>
                            Tocá un material para seleccionar el lote con diferencia
                        </Typography>
                    )}
                </Box>

                {stock.length > 0 ? (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                        {stock.map((s: any, idx: number) => {
                            const isSelected = idx === selectedStockIdx;
                            const hasSec = s.qtySecundaria != null && Number(s.qtySecundaria) > 0;
                            return (
                                <Box
                                    key={idx}
                                    onClick={() => setSelectedStockIdx(idx)}
                                    sx={{
                                        p: 1.75,
                                        borderRadius: 2,
                                        bgcolor: invTokens.bgDarkInset,
                                        border: `1.5px solid ${isSelected && stock.length > 1 ? invTokens.accent : invTokens.border}`,
                                        cursor: stock.length > 1 ? 'pointer' : 'default',
                                        transition: 'border-color 0.15s',
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        gap: 2,
                                        flexWrap: 'wrap',
                                    }}
                                >
                                    <Box sx={{ flex: '1 1 220px', minWidth: 0 }}>
                                        <Typography variant="subtitle1" sx={{ fontWeight: 800, color: invTokens.text, lineHeight: 1.25 }}>
                                            {s.itemName || s.itemCodigo || 'Material sin nombre'}
                                        </Typography>
                                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 0.75 }}>
                                            {s.categoryName && (
                                                <Chip
                                                    size="small"
                                                    label={s.categoryName}
                                                    sx={{
                                                        height: 22,
                                                        fontSize: '0.7rem',
                                                        fontWeight: 600,
                                                        bgcolor: 'rgba(255,255,255,0.06)',
                                                        color: invTokens.textSecondary,
                                                    }}
                                                />
                                            )}
                                            {s.lotNumber && (
                                                <Chip
                                                    size="small"
                                                    label={`Lote: ${s.lotNumber}`}
                                                    sx={{
                                                        height: 22,
                                                        fontSize: '0.7rem',
                                                        fontWeight: 700,
                                                        bgcolor: invTokens.infoSoft,
                                                        color: invTokens.info,
                                                    }}
                                                />
                                            )}
                                            {s.supplierName && (
                                                <Chip
                                                    size="small"
                                                    label={s.supplierName}
                                                    sx={{
                                                        height: 22,
                                                        fontSize: '0.7rem',
                                                        fontWeight: 600,
                                                        bgcolor: invTokens.successSoft,
                                                        color: invTokens.success,
                                                    }}
                                                />
                                            )}
                                        </Box>
                                    </Box>

                                    <Box sx={{ textAlign: 'right' }}>
                                        {hasSec ? (
                                            <>
                                                <Typography sx={{ fontSize: isMobile ? '1.25rem' : '1.45rem', fontWeight: 900, lineHeight: 1.1 }}>
                                                    <span style={{ color: invTokens.accent }}>{fmtNum(s.qtySecundaria)}</span>
                                                    <span style={{ color: invTokens.textMuted, margin: '0 6px', fontWeight: 400 }}>/</span>
                                                    <span style={{ color: invTokens.info }}>{fmtNum(s.qtyPrincipal)}</span>
                                                </Typography>
                                                <Typography variant="caption" sx={{ fontWeight: 700, textTransform: 'uppercase' }}>
                                                    <span style={{ color: invTokens.accent }}>{s.unidadSecundaria || 'cajas'}</span>
                                                    <span style={{ color: invTokens.textMuted, margin: '0 6px' }}>/</span>
                                                    <span style={{ color: invTokens.info }}>{s.unidadPrincipal || 'kg'}</span>
                                                </Typography>
                                            </>
                                        ) : (
                                            <>
                                                <Typography sx={{ fontSize: isMobile ? '1.25rem' : '1.45rem', fontWeight: 900, color: invTokens.info, lineHeight: 1.1 }}>
                                                    {fmtNum(s.qtyPrincipal)}
                                                </Typography>
                                                <Typography variant="caption" sx={{ fontWeight: 700, color: invTokens.info, textTransform: 'uppercase' }}>
                                                    {s.unidadPrincipal || 'kg'}
                                                </Typography>
                                            </>
                                        )}
                                    </Box>
                                </Box>
                            );
                        })}
                    </Box>
                ) : (
                    <Box
                        sx={{
                            p: 2.5,
                            borderRadius: 2,
                            bgcolor: invTokens.bgDarkInset,
                            border: `1px dashed ${invTokens.borderStrong}`,
                            textAlign: 'center',
                        }}
                    >
                        <Typography variant="body2" sx={{ color: invTokens.textMuted, fontWeight: 600 }}>
                            Posición sin stock registrado en sistema
                        </Typography>
                        <Typography variant="caption" sx={{ color: invTokens.textMuted }}>
                            Si físicamente hay mercadería acá, podés marcar &quot;Sobra stock&quot; o &quot;A chequear&quot; y dejar la observación.
                        </Typography>
                    </Box>
                )}

                {/* Banner con observación ya guardada */}
                {(item.observacion || item.notaLibre) && !expanded && (
                    <Box
                        sx={{
                            mt: 1.5,
                            p: 1.5,
                            borderRadius: 2,
                            bgcolor: currentMeta.bg,
                            border: `1px solid ${currentMeta.border}`,
                        }}
                    >
                        {item.observacion && (
                            <Typography variant="body2" sx={{ color: currentMeta.color, fontWeight: 700 }}>
                                Registrado: {item.observacion}
                            </Typography>
                        )}
                        {item.notaLibre && (
                            <Typography variant="caption" sx={{ color: invTokens.textSecondary, display: 'block', mt: 0.35 }}>
                                Nota: {item.notaLibre}
                            </Typography>
                        )}
                    </Box>
                )}
            </Box>

            {/* Botones de resultado */}
            <Box sx={{ px: isMobile ? 2 : 2.5, pb: 2.5, pt: 1.5, borderTop: `1px solid ${invTokens.border}` }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.25, flexWrap: 'wrap', gap: 1 }}>
                    <Typography
                        variant="caption"
                        sx={{ color: invTokens.textMuted, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px' }}
                    >
                        ¿Encontraste alguna diferencia? (Si está bien, tocá Siguiente)
                    </Typography>
                    <Button
                        size="small"
                        variant="text"
                        startIcon={<CommentOutlinedIcon sx={{ fontSize: 16 }} />}
                        onClick={() => {
                            setPendingResetToOk(false);
                            setExpanded(expanded === 'CORRECTO' ? null : 'CORRECTO');
                            setSelectedObs(item?.observacion || '');
                            setNotaLibre(item?.notaLibre || '');
                        }}
                        sx={{
                            color: invTokens.accent,
                            fontWeight: 700,
                            fontSize: '0.75rem',
                            textTransform: 'none',
                            py: 0.25,
                        }}
                    >
                        Agregar observación (OK)
                    </Button>
                </Box>

                <Box
                    sx={{
                        display: 'grid',
                        gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(3, 1fr)',
                        gap: 1,
                    }}
                >
                    {actionButtons.map(({ tag, label, icon, disabled }) => {
                        const meta = TAG_META[tag];
                        const isActive = pendingResetToOk ? tag === 'CORRECTO' : (!expanded && currentTag === tag);
                        const isExp = expanded === tag;
                        return (
                            <Button
                                key={tag}
                                disabled={disabled || saving}
                                onClick={() => handleSelectAction(tag)}
                                variant="outlined"
                                sx={{
                                    py: 1.35,
                                    px: 1,
                                    borderRadius: 2,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 0.5,
                                    textTransform: 'none',
                                    bgcolor: isActive || isExp ? meta.bg : invTokens.bgDarkInset,
                                    borderColor: isActive || isExp ? meta.color : invTokens.border,
                                    borderWidth: isActive || isExp ? '1.5px' : '1px',
                                    color: isActive || isExp ? meta.color : invTokens.textSecondary,
                                    fontWeight: 700,
                                    fontSize: '0.78rem',
                                    '&:hover': {
                                        bgcolor: meta.bg,
                                        borderColor: meta.color,
                                        color: meta.color,
                                    },
                                    '&.Mui-disabled': {
                                        opacity: 0.3,
                                        borderColor: invTokens.border,
                                        color: invTokens.textMuted,
                                    },
                                }}
                            >
                                {icon}
                                <span>{label}</span>
                            </Button>
                        );
                    })}
                </Box>

                {/* Panel expandido para registrar diferencia + observación */}
                {expanded && (
                    <Box
                        sx={{
                            mt: 2,
                            p: 2,
                            borderRadius: 2,
                            bgcolor: invTokens.bgDarkInset,
                            border: `1px solid ${TAG_META[expanded].border}`,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 1.5,
                        }}
                    >
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                            <Typography variant="subtitle2" sx={{ fontWeight: 800, color: TAG_META[expanded].color }}>
                                {TAG_META[expanded].label}
                                {activeStock && expanded !== 'CORRECTO' && (
                                    <span style={{ color: invTokens.textMuted, fontWeight: 500, marginLeft: 8 }}>
                                        ({activeStock.itemName}
                                        {activeStock.lotNumber ? ` · Lote ${activeStock.lotNumber}` : ''})
                                    </span>
                                )}
                            </Typography>
                            <Button
                                size="small"
                                variant="text"
                                startIcon={<CloseIcon sx={{ fontSize: 15 }} />}
                                disabled={saving}
                                onClick={() => {
                                    setExpanded(null);
                                    setFormError(null);
                                }}
                                sx={{ color: invTokens.textMuted, fontSize: '0.73rem', textTransform: 'none', py: 0.2 }}
                            >
                                Descartar
                            </Button>
                        </Box>

                        {formError && (
                            <Alert severity="warning" onClose={() => setFormError(null)} sx={{ borderRadius: 1.5, py: 0.25 }}>
                                {formError}
                            </Alert>
                        )}

                        {/* SOBRA / FALTA con stock registrado */}
                        {(expanded === 'SOBRA' || expanded === 'FALTA') && activeStock && (
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                                <Box
                                    sx={{
                                        display: 'grid',
                                        gridTemplateColumns: hasSecondaryStock ? '1fr 1fr' : '1fr',
                                        gap: 1.25,
                                    }}
                                >
                                    {hasSecondaryStock && (
                                        <TextField
                                            size="small"
                                            type="text"
                                            inputMode="decimal"
                                            label={`¿Cuántas ${activeStock.unidadSecundaria || 'cajas'} ${expanded === 'SOBRA' ? 'de más' : 'de menos'}?`}
                                            placeholder="Ej: 2"
                                            value={deltaCajas}
                                            onChange={(e) => handleDeltaCajasChange(e.target.value)}
                                            sx={invFieldSx}
                                        />
                                    )}
                                    <TextField
                                        size="small"
                                        type="text"
                                        inputMode="decimal"
                                        label={
                                            hasSecondaryStock
                                                ? `${activeStock.unidadPrincipal || 'kg'} estimados (editable)`
                                                : `¿Cuántos ${activeStock.unidadPrincipal || 'kg'} ${expanded === 'SOBRA' ? 'de más' : 'de menos'}?`
                                        }
                                        placeholder="Ej: 50"
                                        value={deltaKg}
                                        onChange={(e) => {
                                            setDeltaKg(e.target.value);
                                            setFormError(null);
                                        }}
                                        sx={invFieldSx}
                                    />
                                </Box>

                                {hasSecondaryStock && avgKgPerBox > 0 && (
                                    <Typography variant="caption" sx={{ color: invTokens.textMuted }}>
                                        Promedio del lote: ~{fmtNum(round2(avgKgPerBox))} {activeStock.unidadPrincipal || 'kg'} por{' '}
                                        {activeStock.unidadSecundaria || 'caja'}.
                                        {parseDecimalInput(deltaKg) !== null && (
                                            <strong style={{ color: invTokens.text, marginLeft: 6 }}>
                                                Quedaría en:{' '}
                                                {parseDecimalInput(deltaCajas) !== null
                                                    ? `${fmtNum(
                                                          Math.max(
                                                              0,
                                                              Number(activeStock.qtySecundaria || 0) +
                                                                  (expanded === 'SOBRA' ? 1 : -1) * Math.abs(parseDecimalInput(deltaCajas) || 0),
                                                          ),
                                                      )} ${activeStock.unidadSecundaria || 'cajas'} / `
                                                    : ''}
                                                {fmtNum(
                                                    Math.max(
                                                        0,
                                                        Number(activeStock.qtyPrincipal || 0) +
                                                            (expanded === 'SOBRA' ? 1 : -1) * Math.abs(parseDecimalInput(deltaKg) || 0),
                                                    ),
                                                )}{' '}
                                                {activeStock.unidadPrincipal || 'kg'}
                                            </strong>
                                        )}
                                    </Typography>
                                )}
                            </Box>
                        )}

                        {/* MOVIDO */}
                        {expanded === 'MOVIDO' && activeStock && (
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                                <TextField
                                    size="small"
                                    label="Filtrar posición destino"
                                    placeholder="Escribí código de posición..."
                                    value={posSearch}
                                    onChange={(e) => setPosSearch(e.target.value)}
                                    sx={invFieldSx}
                                />
                                <TextField
                                    select
                                    size="small"
                                    label="Posición destino *"
                                    value={targetPosId}
                                    onChange={(e) => {
                                        setTargetPosId(e.target.value);
                                        setFormError(null);
                                    }}
                                    sx={invFieldSx}
                                >
                                    <MenuItem value="">
                                        <em>Seleccionar posición destino...</em>
                                    </MenuItem>
                                    {availableTargetPositions.map((p: any) => (
                                        <MenuItem key={p.id} value={p.id}>
                                            {p.codigo}
                                        </MenuItem>
                                    ))}
                                </TextField>

                                <FormControlLabel
                                    control={
                                        <Checkbox
                                            size="small"
                                            checked={moveAll}
                                            onChange={(e) => setMoveAll(e.target.checked)}
                                            sx={{ color: invTokens.textMuted, '&.Mui-checked': { color: invTokens.accent } }}
                                        />
                                    }
                                    label={
                                        <Typography variant="body2" sx={{ color: invTokens.textSecondary, fontSize: '0.84rem' }}>
                                            Se movió todo el lote ({hasSecondaryStock ? `${fmtNum(activeStock.qtySecundaria)} ${activeStock.unidadSecundaria || 'cajas'} / ` : ''}
                                            {fmtNum(activeStock.qtyPrincipal)} {activeStock.unidadPrincipal || 'kg'})
                                        </Typography>
                                    }
                                />

                                {!moveAll && (
                                    <Box sx={{ display: 'grid', gridTemplateColumns: hasSecondaryStock ? '1fr 1fr' : '1fr', gap: 1.25 }}>
                                        {hasSecondaryStock && (
                                            <TextField
                                                size="small"
                                                type="text"
                                                inputMode="decimal"
                                                label={`${activeStock.unidadSecundaria || 'Cajas'} movidas`}
                                                value={deltaCajas}
                                                onChange={(e) => handleDeltaCajasChange(e.target.value)}
                                                sx={invFieldSx}
                                            />
                                        )}
                                        <TextField
                                            size="small"
                                            type="text"
                                            inputMode="decimal"
                                            label={`${activeStock.unidadPrincipal || 'kg'} movidos`}
                                            value={deltaKg}
                                            onChange={(e) => setDeltaKg(e.target.value)}
                                            sx={invFieldSx}
                                        />
                                    </Box>
                                )}
                            </Box>
                        )}

                        {/* Aviso VACÍA */}
                        {expanded === 'POSICION_INCORRECTA' && (
                            <Alert severity="info" sx={{ borderRadius: 1.5, py: 0.25, bgcolor: invTokens.infoSoft, color: invTokens.info }}>
                                No se descuenta stock ahora. Al finalizar, en el reporte vas a poder elegir si darlo de baja o trasladarlo.
                            </Alert>
                        )}

                        {/* Observaciones rápidas (chips clicables) */}
                        {presets.length > 0 && (
                            <Box>
                                <Typography variant="caption" sx={{ color: invTokens.textMuted, display: 'block', mb: 0.75, fontWeight: 600 }}>
                                    Motivos rápidos (opcional)
                                </Typography>
                                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75 }}>
                                    {presets.map((preset) => {
                                        const isSel = selectedObs === preset;
                                        return (
                                            <Chip
                                                key={preset}
                                                size="small"
                                                label={preset}
                                                onClick={() => setSelectedObs(isSel ? '' : preset)}
                                                sx={{
                                                    cursor: 'pointer',
                                                    fontSize: '0.75rem',
                                                    fontWeight: 600,
                                                    bgcolor: isSel ? TAG_META[expanded].bg : 'rgba(255,255,255,0.04)',
                                                    color: isSel ? TAG_META[expanded].color : invTokens.textSecondary,
                                                    border: `1px solid ${isSel ? TAG_META[expanded].color : invTokens.border}`,
                                                }}
                                            />
                                        );
                                    })}
                                </Box>
                            </Box>
                        )}

                        {/* Observación editable siempre disponible */}
                        <TextField
                            size="small"
                            label="Observación"
                            placeholder="Escribí qué encontraste o elegí un motivo rápido arriba..."
                            value={selectedObs}
                            onChange={(e) => setSelectedObs(e.target.value)}
                            fullWidth
                            sx={invFieldSx}
                        />

                        <TextField
                            size="small"
                            multiline
                            minRows={2}
                            label="Nota adicional / detalle del cambio (opcional)"
                            placeholder="Ej: 2 cajas con etiqueta borrada, hablar con turno noche..."
                            value={notaLibre}
                            onChange={(e) => setNotaLibre(e.target.value)}
                            fullWidth
                            sx={invFieldSx}
                        />

                        <Typography variant="caption" sx={{ color: invTokens.textMuted }}>
                            Al tocar <strong style={{ color: invTokens.accent }}>{hasNext ? 'Siguiente' : 'Finalizar'}</strong> abajo, este cambio se guarda automáticamente.
                        </Typography>
                    </Box>
                )}
            </Box>

            {/* Footer de navegación: un solo botón Siguiente que guarda si hay cambio o marca OK si estaba pendiente */}
            <Box
                sx={{
                    px: 2,
                    py: 1.5,
                    borderTop: `1px solid ${invTokens.border}`,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 1,
                    bgcolor: 'rgba(255,255,255,0.015)',
                }}
            >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                    <Button
                        size="small"
                        variant="outlined"
                        disabled={!hasPrev || saving}
                        startIcon={<ArrowBackIcon />}
                        onClick={onPrev}
                        sx={{
                            borderColor: invTokens.borderStrong,
                            color: invTokens.text,
                            fontWeight: 700,
                            textTransform: 'none',
                            borderRadius: 2,
                        }}
                    >
                        Anterior
                    </Button>
                    {hasNext && currentTag === 'PENDIENTE' && !expanded && (
                        <Button
                            size="small"
                            variant="text"
                            disabled={saving}
                            onClick={onNext}
                            sx={{
                                color: invTokens.textMuted,
                                fontSize: '0.73rem',
                                textTransform: 'none',
                                minWidth: 'auto',
                                px: 1,
                            }}
                        >
                            Omitir
                        </Button>
                    )}
                </Box>

                <Typography variant="caption" sx={{ color: invTokens.textMuted, fontWeight: 700 }}>
                    {posIndex} / {posTotal}
                </Typography>

                <Button
                    size="small"
                    variant="contained"
                    disableElevation
                    disabled={saving}
                    endIcon={
                        saving ? (
                            <CircularProgress size={14} color="inherit" />
                        ) : hasNext ? (
                            <ArrowForwardIcon />
                        ) : (
                            <FlagOutlinedIcon />
                        )
                    }
                    onClick={handlePrimaryNext}
                    sx={{
                        bgcolor: hasNext ? invTokens.accent : invTokens.success,
                        color: '#000',
                        fontWeight: 800,
                        textTransform: 'none',
                        borderRadius: 2,
                        px: 2.25,
                        '&:hover': { bgcolor: hasNext ? invTokens.accentHover : '#059669' },
                    }}
                >
                    {saving ? 'Guardando...' : hasNext ? 'Siguiente' : 'Finalizar'}
                </Button>
            </Box>
        </Paper>
    );
}
