import { useMemo, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Checkbox,
    Chip,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Divider,
    LinearProgress,
    MenuItem,
    Paper,
    TextField,
    Typography,
} from '@mui/material';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import HourglassEmptyIcon from '@mui/icons-material/HourglassEmpty';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import BuildOutlinedIcon from '@mui/icons-material/BuildOutlined';
import CommentOutlinedIcon from '@mui/icons-material/CommentOutlined';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import AutoFixHighIcon from '@mui/icons-material/AutoFixHigh';
import type {
    ApplyCheckActionPayload,
    InventoryCheckDiscrepancy,
} from '../api/inventory-check.api';
import {
    type CheckTag,
    TAG_META,
    describeRequiredChange,
    downloadReportCsv,
    fmtNum,
    getScopeBadges,
    invFieldSx,
    invTokens,
    isProblemTag,
} from './inventoryCheckTheme';

interface EmptyResolutionChoice {
    mode: '' | 'BAJA_TOTAL' | 'TRASLADO';
    targetPositionId: string;
}

type FilterView = 'PROBLEMS' | 'INCORRECT' | 'A_CHEQUEAR' | 'OBSERVED' | 'ALL';

interface Props {
    report: any;
    depotPositions: any[];
    isMobile: boolean;
    applyingChanges?: boolean;
    onApplyChanges?: (actions: ApplyCheckActionPayload[]) => Promise<any>;
    onContinueCheck?: () => void;
}

export function CheckReportView({
    report,
    depotPositions,
    isMobile,
    applyingChanges = false,
    onApplyChanges,
    onContinueCheck,
}: Props) {
    const [filterView, setFilterView] = useState<FilterView>('PROBLEMS');
    const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});
    const [emptyChoices, setEmptyChoices] = useState<Record<string, EmptyResolutionChoice>>({});
    const [confirmModal, setConfirmModal] = useState(false);
    const [applyResult, setApplyResult] = useState<any | null>(null);
    const [applyError, setApplyError] = useState<string | null>(null);

    const allItems: any[] = report?.items || [];
    const summary = report?.summary || {};
    const scopeBadges = useMemo(() => getScopeBadges(report), [report]);

    const total = Number(summary.total || 0);
    const checked = Number(summary.checked ?? (total - Number(summary.pendiente || 0)));
    const correcto = Number(summary.correcto || 0);
    const aChequear = Number(summary.aChequear || 0);
    const incorrectoTotal = Number(
        summary.incorrectoTotal ??
            (Number(summary.falta || 0) +
                Number(summary.sobra || 0) +
                Number(summary.movido || 0) +
                Number(summary.cantidadIncorrecta || 0) +
                Number(summary.incorrecta || 0)),
    );
    const pendiente = Number(summary.pendiente || 0);
    const completionPct = Number(
        summary.completionPct ?? (total > 0 ? Math.round((checked / total) * 100) : 0),
    );
    const accuracyPct = Number(
        summary.accuracyPct ?? (checked > 0 ? Math.round((correcto / checked) * 100) : 0),
    );

    const problemItems = useMemo(
        () => allItems.filter((i: any) => isProblemTag(i.tag)),
        [allItems],
    );

    const actionableItems = useMemo(
        () =>
            allItems.filter((item: any) => {
                const d: InventoryCheckDiscrepancy | null = item.discrepancyData;
                if (!d || !d.itemId || !d.lotId) return false;
                return ['SOBRA', 'FALTA', 'MOVIDO', 'VACIA'].includes(d.actionType);
            }),
        [allItems],
    );

    const pendingActionableCount = useMemo(
        () => actionableItems.filter((i: any) => !i.discrepancyData?.applied).length,
        [actionableItems],
    );

    const sobraByLot = useMemo(() => {
        const map = new Map<string, { posicionId: string; posicionCodigo: string }>();
        actionableItems.forEach((item: any) => {
            const d: InventoryCheckDiscrepancy = item.discrepancyData;
            if (d?.actionType === 'SOBRA' && d.itemId && d.lotId) {
                map.set(`${d.itemId}:${d.lotId}`, {
                    posicionId: item.posicionId,
                    posicionCodigo: item.posicionCodigo,
                });
            }
        });
        return map;
    }, [actionableItems]);

    const filteredItems = useMemo(() => {
        switch (filterView) {
            case 'PROBLEMS':
                return problemItems;
            case 'INCORRECT':
                return allItems.filter((i: any) => isProblemTag(i.tag) && i.tag !== 'A_CHEQUEAR');
            case 'A_CHEQUEAR':
                return allItems.filter((i: any) => i.tag === 'A_CHEQUEAR');
            case 'OBSERVED':
                return allItems.filter((i: any) => Boolean(i.observacion || i.notaLibre));
            default:
                return allItems;
        }
    }, [allItems, problemItems, filterView]);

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
        if (!onApplyChanges || selectedActions.length === 0) return;
        setApplyError(null);
        try {
            const res = await onApplyChanges(selectedActions.map(a => a.payload));
            setApplyResult(res);
            setCheckedIds({});
            setConfirmModal(false);
        } catch (e: any) {
            setApplyError(e?.data?.message || e?.message || 'Error al aplicar los cambios seleccionados.');
            setConfirmModal(false);
        }
    };

    const durationLabel = useMemo(() => {
        if (!report?.startedAt || !report?.completedAt) return null;
        const diffMin = Math.max(
            1,
            Math.round((new Date(report.completedAt).getTime() - new Date(report.startedAt).getTime()) / 60000),
        );
        if (diffMin < 60) return `${diffMin} min`;
        return `${Math.floor(diffMin / 60)}h ${diffMin % 60}m`;
    }, [report?.startedAt, report?.completedAt]);

    const reportTitle =
        report?.titulo ||
        (scopeBadges.length > 0 ? scopeBadges.join(' · ') : `Chequeo ${report?.deposito?.nombre || 'Depósito'}`);

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {/* Cabecera del reporte */}
            <Paper
                sx={{
                    p: isMobile ? 2 : 2.5,
                    bgcolor: invTokens.bgSurface,
                    border: `1px solid ${invTokens.border}`,
                    borderRadius: 2.5,
                }}
            >
                <Box
                    sx={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'flex-start',
                        flexWrap: 'wrap',
                        gap: 1.5,
                        mb: 2,
                    }}
                >
                    <Box sx={{ minWidth: 0, flex: '1 1 280px' }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: 0.5 }}>
                            <Chip
                                size="small"
                                label={report.status === 'COMPLETADO' ? 'Completado' : 'En progreso'}
                                sx={{
                                    bgcolor: report.status === 'COMPLETADO' ? invTokens.successSoft : invTokens.warningSoft,
                                    color: report.status === 'COMPLETADO' ? invTokens.success : invTokens.warning,
                                    border: `1px solid ${report.status === 'COMPLETADO' ? invTokens.successBorder : invTokens.warningBorder}`,
                                    fontWeight: 700,
                                    fontSize: '0.72rem',
                                }}
                            />
                            <Chip
                                size="small"
                                icon={<PlaceOutlinedIcon sx={{ fontSize: 14, color: `${invTokens.accent} !important` }} />}
                                label={report.deposito?.nombre || report.depot?.nombre || 'Depósito'}
                                sx={{
                                    bgcolor: invTokens.accentSoft,
                                    color: invTokens.accent,
                                    border: `1px solid ${invTokens.accentBorder}`,
                                    fontWeight: 700,
                                    fontSize: '0.72rem',
                                }}
                            />
                            {durationLabel && (
                                <Typography variant="caption" sx={{ color: invTokens.textMuted }}>
                                    Duración: {durationLabel}
                                </Typography>
                            )}
                        </Box>

                        <Typography variant="h5" sx={{ fontWeight: 800, color: invTokens.text, letterSpacing: '-0.3px' }}>
                            {reportTitle}
                        </Typography>

                        <Typography variant="caption" sx={{ color: invTokens.textMuted, display: 'block', mt: 0.4 }}>
                            {report.completedAt
                                ? `Finalizado el ${new Date(report.completedAt).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`
                                : `Iniciado el ${new Date(report.startedAt).toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}`}
                        </Typography>

                        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mt: 1.25 }}>
                            {scopeBadges.length > 0 ? (
                                scopeBadges.map((b, idx) => (
                                    <Chip
                                        key={idx}
                                        size="small"
                                        label={b}
                                        sx={{
                                            bgcolor: invTokens.infoSoft,
                                            color: invTokens.info,
                                            border: `1px solid ${invTokens.infoBorder}`,
                                            fontWeight: 600,
                                            fontSize: '0.73rem',
                                        }}
                                    />
                                ))
                            ) : (
                                <Chip
                                    size="small"
                                    label="Alcance: Todo el depósito"
                                    sx={{
                                        bgcolor: 'rgba(255,255,255,0.06)',
                                        color: invTokens.textSecondary,
                                        border: `1px solid ${invTokens.border}`,
                                        fontWeight: 600,
                                        fontSize: '0.73rem',
                                    }}
                                />
                            )}
                        </Box>
                    </Box>

                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                        {report.status === 'EN_PROGRESO' && onContinueCheck && (
                            <Button
                                variant="contained"
                                size="small"
                                disableElevation
                                startIcon={<PlayArrowIcon />}
                                onClick={onContinueCheck}
                                sx={{
                                    bgcolor: invTokens.accent,
                                    color: invTokens.accentTextOnFill,
                                    fontWeight: 800,
                                    borderRadius: 2,
                                    textTransform: 'none',
                                    '&:hover': { bgcolor: invTokens.accentHover },
                                }}
                            >
                                Seguir chequeando
                            </Button>
                        )}
                        <Button
                            variant="outlined"
                            size="small"
                            startIcon={<FileDownloadOutlinedIcon />}
                            onClick={() => downloadReportCsv(report)}
                            sx={{
                                borderColor: invTokens.borderStrong,
                                color: invTokens.text,
                                fontWeight: 700,
                                borderRadius: 2,
                                textTransform: 'none',
                                bgcolor: invTokens.bgSurface,
                                '&:hover': { borderColor: invTokens.success, bgcolor: invTokens.successSoft },
                            }}
                        >
                            Exportar CSV
                        </Button>
                    </Box>
                </Box>

                {report.observaciones && (
                    <Box
                        sx={{
                            mb: 2,
                            p: 1.25,
                            borderRadius: 2,
                            bgcolor: invTokens.bgDarkInset,
                            border: `1px solid ${invTokens.border}`,
                            display: 'flex',
                            gap: 1,
                            alignItems: 'flex-start',
                        }}
                    >
                        <CommentOutlinedIcon sx={{ fontSize: 17, color: invTokens.accent, mt: 0.2 }} />
                        <Typography variant="body2" sx={{ color: invTokens.textSecondary }}>
                            {report.observaciones}
                        </Typography>
                    </Box>
                )}

                {/* Barra de % completado del scope */}
                <Box
                    sx={{
                        p: 1.5,
                        borderRadius: 2,
                        bgcolor: invTokens.bgDarkInset,
                        border: `1px solid ${invTokens.border}`,
                    }}
                >
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mb: 0.75, flexWrap: 'wrap', gap: 1 }}>
                        <Typography variant="body2" sx={{ fontWeight: 700, color: invTokens.text }}>
                            Alcance completado: <span style={{ color: invTokens.accent }}>{completionPct}%</span>
                        </Typography>
                        <Typography variant="caption" sx={{ color: invTokens.textMuted }}>
                            {checked} de {total} posiciones revisadas · Precisión sobre revisadas:{' '}
                            <strong style={{ color: accuracyPct >= 90 ? invTokens.success : invTokens.warning }}>
                                {accuracyPct}%
                            </strong>
                        </Typography>
                    </Box>
                    <LinearProgress
                        variant="determinate"
                        value={Math.min(100, Math.max(0, completionPct))}
                        sx={{
                            height: 8,
                            borderRadius: 4,
                            bgcolor: 'rgba(255,255,255,0.08)',
                            '& .MuiLinearProgress-bar': {
                                borderRadius: 4,
                                bgcolor: completionPct === 100 ? invTokens.success : invTokens.accent,
                            },
                        }}
                    />
                </Box>
            </Paper>

            {/* 4 KPI Cards principales */}
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)',
                    gap: 1.5,
                }}
            >
                {[
                    {
                        label: 'Correctas',
                        value: correcto,
                        color: invTokens.success,
                        bg: invTokens.successSoft,
                        border: invTokens.successBorder,
                        icon: <CheckCircleOutlineIcon sx={{ fontSize: 20, color: invTokens.success }} />,
                        sub: total > 0 ? `${Math.round((correcto / total) * 100)}% del alcance` : '—',
                    },
                    {
                        label: 'A chequear',
                        value: aChequear,
                        color: invTokens.warning,
                        bg: invTokens.warningSoft,
                        border: invTokens.warningBorder,
                        icon: <WarningAmberIcon sx={{ fontSize: 20, color: invTokens.warning }} />,
                        sub: 'Requieren verificación',
                    },
                    {
                        label: 'Incorrectas',
                        value: incorrectoTotal,
                        color: invTokens.danger,
                        bg: invTokens.dangerSoft,
                        border: invTokens.dangerBorder,
                        icon: <ErrorOutlineIcon sx={{ fontSize: 20, color: invTokens.danger }} />,
                        sub: [
                            summary.falta ? `${summary.falta} falta` : null,
                            summary.sobra ? `${summary.sobra} sobra` : null,
                            summary.movido ? `${summary.movido} mov.` : null,
                            summary.incorrecta ? `${summary.incorrecta} vacía` : null,
                        ]
                            .filter(Boolean)
                            .join(' · ') || 'Sin diferencias',
                    },
                    {
                        label: 'Pendientes',
                        value: pendiente,
                        color: invTokens.textMuted,
                        bg: 'rgba(255,255,255,0.04)',
                        border: invTokens.border,
                        icon: <HourglassEmptyIcon sx={{ fontSize: 20, color: invTokens.textMuted }} />,
                        sub: 'Sin revisar',
                    },
                ].map((k) => (
                    <Paper
                        key={k.label}
                        sx={{
                            p: 2,
                            bgcolor: invTokens.bgSurface,
                            border: `1px solid ${k.value > 0 ? k.border : invTokens.border}`,
                            borderRadius: 2.5,
                        }}
                    >
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                            <Typography variant="caption" sx={{ color: invTokens.textMuted, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                                {k.label}
                            </Typography>
                            <Box sx={{ p: 0.6, borderRadius: 1.5, bgcolor: k.bg, display: 'flex' }}>{k.icon}</Box>
                        </Box>
                        <Typography variant="h4" sx={{ fontWeight: 900, color: k.color, lineHeight: 1.1 }}>
                            {k.value}
                        </Typography>
                        <Typography variant="caption" sx={{ color: invTokens.textMuted, display: 'block', mt: 0.5 }}>
                            {k.sub}
                        </Typography>
                    </Paper>
                ))}
            </Box>

            {/* Feedback de aplicación de cambios */}
            {applyError && (
                <Alert severity="error" onClose={() => setApplyError(null)} sx={{ borderRadius: 2 }}>
                    {applyError}
                </Alert>
            )}
            {applyResult && (
                <Alert
                    severity={applyResult.errorCount > 0 ? 'warning' : 'success'}
                    onClose={() => setApplyResult(null)}
                    sx={{ borderRadius: 2 }}
                >
                    <strong>
                        Se aplicaron {applyResult.appliedCount} cambio(s) en el stock
                        {applyResult.errorCount > 0 ? ` (${applyResult.errorCount} con error)` : ''}.
                    </strong>
                    {applyResult.results
                        ?.filter((r: any) => r.status === 'ERROR')
                        .map((r: any, idx: number) => (
                            <div key={idx} style={{ fontSize: '12px', marginTop: '4px' }}>
                                • {r.posicionCodigo || r.itemId}: {r.message}
                            </div>
                        ))}
                </Alert>
            )}

            {/* Panel de Posiciones con Problema y Cambios a Realizar */}
            <Paper
                sx={{
                    bgcolor: invTokens.bgSurface,
                    border: `1px solid ${invTokens.border}`,
                    borderRadius: 2.5,
                    overflow: 'hidden',
                }}
            >
                <Box
                    sx={{
                        p: 2,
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
                        <Typography variant="subtitle1" sx={{ fontWeight: 800, color: invTokens.text }}>
                            Posiciones con novedades y cambios a realizar
                        </Typography>
                        <Typography variant="caption" sx={{ color: invTokens.textMuted }}>
                            {summary.compacted
                                ? 'Reporte compacto: solo se conservaron en BD las posiciones con diferencias u observaciones.'
                                : 'Podés filtrar novedades y tildar las correcciones que quieras impactar en el stock.'}
                        </Typography>
                    </Box>

                    {onApplyChanges && pendingActionableCount > 0 && (
                        <Button
                            variant="contained"
                            size="small"
                            disableElevation
                            disabled={selectedActions.length === 0 || applyingChanges}
                            startIcon={<BuildOutlinedIcon />}
                            onClick={() => setConfirmModal(true)}
                            sx={{
                                bgcolor: invTokens.success,
                                color: '#000',
                                fontWeight: 800,
                                borderRadius: 2,
                                textTransform: 'none',
                                '&:hover': { bgcolor: '#059669' },
                                '&.Mui-disabled': { bgcolor: 'rgba(255,255,255,0.08)', color: invTokens.textMuted },
                            }}
                        >
                            {applyingChanges
                                ? 'Aplicando...'
                                : `Aplicar cambios al stock (${selectedActions.length})`}
                        </Button>
                    )}
                </Box>

                {/* Filtros rápidos */}
                <Box sx={{ px: 2, py: 1.25, borderBottom: `1px solid ${invTokens.border}`, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                    {(
                        [
                            { id: 'PROBLEMS', label: `Con problema (${problemItems.length})` },
                            { id: 'INCORRECT', label: `Incorrectas (${allItems.filter(i => isProblemTag(i.tag) && i.tag !== 'A_CHEQUEAR').length})` },
                            { id: 'A_CHEQUEAR', label: `A chequear (${allItems.filter(i => i.tag === 'A_CHEQUEAR').length})` },
                            { id: 'OBSERVED', label: `Con observación (${allItems.filter(i => i.observacion || i.notaLibre).length})` },
                            { id: 'ALL', label: `Todas guardadas (${allItems.length})` },
                        ] as { id: FilterView; label: string }[]
                    ).map((tab) => {
                        const active = filterView === tab.id;
                        return (
                            <Chip
                                key={tab.id}
                                size="small"
                                label={tab.label}
                                onClick={() => setFilterView(tab.id)}
                                sx={{
                                    cursor: 'pointer',
                                    fontWeight: 700,
                                    fontSize: '0.75rem',
                                    bgcolor: active ? invTokens.accentSoft : 'rgba(255,255,255,0.04)',
                                    color: active ? invTokens.accent : invTokens.textMuted,
                                    border: `1px solid ${active ? invTokens.accentBorder : invTokens.border}`,
                                }}
                            />
                        );
                    })}
                </Box>

                {filteredItems.length === 0 ? (
                    <Box sx={{ p: 5, textAlign: 'center' }}>
                        <CheckCircleOutlineIcon sx={{ fontSize: 40, color: invTokens.success, mb: 1 }} />
                        <Typography variant="subtitle1" sx={{ fontWeight: 700, color: invTokens.text }}>
                            No hay posiciones en esta vista
                        </Typography>
                        <Typography variant="caption" sx={{ color: invTokens.textMuted }}>
                            {filterView === 'PROBLEMS'
                                ? 'Todas las posiciones revisadas estuvieron correctas.'
                                : 'Probá cambiar el filtro superior.'}
                        </Typography>
                    </Box>
                ) : (
                    <Box>
                        {filteredItems.map((item: any, idx: number) => {
                            const meta = TAG_META[item.tag as CheckTag] || TAG_META.PENDIENTE;
                            const d: InventoryCheckDiscrepancy | null = item.discrepancyData || null;
                            const isActionable = Boolean(
                                onApplyChanges &&
                                    d &&
                                    d.itemId &&
                                    d.lotId &&
                                    ['SOBRA', 'FALTA', 'MOVIDO', 'VACIA'].includes(d.actionType),
                            );
                            const isApplied = Boolean(d?.applied);
                            const isVacia = d?.actionType === 'VACIA';
                            const choice = emptyChoices[item.id] || { mode: '', targetPositionId: '' };
                            const canCheck =
                                isActionable &&
                                !isApplied &&
                                (!isVacia ||
                                    choice.mode === 'BAJA_TOTAL' ||
                                    (choice.mode === 'TRASLADO' && Boolean(choice.targetPositionId)));
                            const isChecked = Boolean(checkedIds[item.id]) && canCheck;
                            const sobraHint =
                                isVacia && d?.itemId && d?.lotId ? sobraByLot.get(`${d.itemId}:${d.lotId}`) : null;

                            return (
                                <Box
                                    key={item.id || idx}
                                    sx={{
                                        p: isMobile ? 1.5 : 2,
                                        borderBottom: idx < filteredItems.length - 1 ? `1px solid ${invTokens.border}` : 'none',
                                        bgcolor: isChecked ? 'rgba(16, 185, 129, 0.06)' : 'transparent',
                                        display: 'flex',
                                        gap: 1.5,
                                        alignItems: 'flex-start',
                                    }}
                                >
                                    {isActionable && (
                                        <Checkbox
                                            size="small"
                                            checked={isChecked}
                                            disabled={!canCheck}
                                            onChange={(e) =>
                                                setCheckedIds((prev) => ({ ...prev, [item.id]: e.target.checked }))
                                            }
                                            sx={{
                                                mt: -0.5,
                                                color: invTokens.textMuted,
                                                '&.Mui-checked': { color: invTokens.success },
                                            }}
                                        />
                                    )}

                                    <Box sx={{ flex: 1, minWidth: 0 }}>
                                        {/* Línea superior: posición + tag + aplicado */}
                                        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 1, mb: 0.75 }}>
                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                                                <Typography
                                                    sx={{
                                                        fontFamily: 'monospace',
                                                        fontWeight: 900,
                                                        fontSize: '1.05rem',
                                                        color: invTokens.text,
                                                        bgcolor: invTokens.bgDarkInset,
                                                        px: 1.1,
                                                        py: 0.25,
                                                        borderRadius: 1.5,
                                                        border: `1px solid ${invTokens.border}`,
                                                    }}
                                                >
                                                    {item.posicionCodigo}
                                                </Typography>
                                                <Chip
                                                    size="small"
                                                    label={meta.label}
                                                    sx={{
                                                        bgcolor: meta.bg,
                                                        color: meta.color,
                                                        border: `1px solid ${meta.border}`,
                                                        fontWeight: 700,
                                                        fontSize: '0.73rem',
                                                    }}
                                                />
                                                {isApplied && (
                                                    <Chip
                                                        size="small"
                                                        icon={<CheckCircleOutlineIcon sx={{ fontSize: 14, color: `${invTokens.success} !important` }} />}
                                                        label="Aplicado en stock"
                                                        sx={{
                                                            bgcolor: invTokens.successSoft,
                                                            color: invTokens.success,
                                                            border: `1px solid ${invTokens.successBorder}`,
                                                            fontWeight: 700,
                                                            fontSize: '0.72rem',
                                                        }}
                                                    />
                                                )}
                                            </Box>
                                        </Box>

                                        {/* Material / lote afectado */}
                                        {d?.itemName ? (
                                            <Typography variant="body2" sx={{ color: invTokens.text, fontWeight: 700, mb: 0.5 }}>
                                                {d.itemName}
                                                {d.lotNumber && (
                                                    <span style={{ color: invTokens.info, fontWeight: 600, marginLeft: 8 }}>
                                                        Lote: {d.lotNumber}
                                                    </span>
                                                )}
                                                {d.supplierName && (
                                                    <span style={{ color: invTokens.textMuted, fontWeight: 500, marginLeft: 8 }}>
                                                        ({d.supplierName})
                                                    </span>
                                                )}
                                            </Typography>
                                        ) : item.stockSnapshot?.length > 0 ? (
                                            <Typography variant="caption" sx={{ color: invTokens.textSecondary, display: 'block', mb: 0.5 }}>
                                                {item.stockSnapshot
                                                    .map(
                                                        (s: any) =>
                                                            `${s.itemName || s.itemCodigo || 'Material'}${s.lotNumber ? ` (Lote ${s.lotNumber})` : ''} — ${
                                                                s.qtySecundaria != null && Number(s.qtySecundaria) > 0
                                                                    ? `${fmtNum(s.qtySecundaria)} ${s.unidadSecundaria || 'cajas'} / `
                                                                    : ''
                                                            }${fmtNum(s.qtyPrincipal)} ${s.unidadPrincipal || 'kg'}`,
                                                    )
                                                    .join(' | ')}
                                            </Typography>
                                        ) : null}

                                        {/* Cambio a realizar */}
                                        <Box
                                            sx={{
                                                mt: 0.75,
                                                p: 1,
                                                borderRadius: 1.5,
                                                bgcolor: isApplied ? invTokens.successSoft : invTokens.bgDarkInset,
                                                border: `1px solid ${isApplied ? invTokens.successBorder : meta.border}`,
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 1,
                                            }}
                                        >
                                            <SwapHorizIcon sx={{ fontSize: 17, color: isApplied ? invTokens.success : meta.color }} />
                                            <Typography
                                                variant="body2"
                                                sx={{
                                                    fontWeight: 700,
                                                    color: isApplied ? invTokens.success : meta.color,
                                                    fontSize: '0.84rem',
                                                }}
                                            >
                                                {isApplied ? d?.appliedSummary || 'Cambio aplicado' : describeRequiredChange(item)}
                                            </Typography>
                                        </Box>

                                        {/* Observación y Nota */}
                                        {(item.observacion || item.notaLibre) && (
                                            <Box sx={{ mt: 1, display: 'flex', flexDirection: 'column', gap: 0.35 }}>
                                                {item.observacion && (
                                                    <Typography variant="body2" sx={{ color: invTokens.accent, fontWeight: 600, fontSize: '0.83rem' }}>
                                                        Observación: {item.observacion}
                                                    </Typography>
                                                )}
                                                {item.notaLibre && (
                                                    <Typography variant="body2" sx={{ color: invTokens.textSecondary, fontSize: '0.82rem', fontStyle: 'italic' }}>
                                                        Nota: {item.notaLibre}
                                                    </Typography>
                                                )}
                                            </Box>
                                        )}

                                        {/* Selector de resolución para VACIA si aún no se aplicó */}
                                        {isActionable && isVacia && !isApplied && (
                                            <Box sx={{ mt: 1.25 }}>
                                                {sobraHint && (
                                                    <Box
                                                        sx={{
                                                            mb: 1,
                                                            p: 1,
                                                            borderRadius: 1.5,
                                                            bgcolor: invTokens.accentSoft,
                                                            border: `1px solid ${invTokens.accentBorder}`,
                                                            display: 'flex',
                                                            justifyContent: 'space-between',
                                                            alignItems: 'center',
                                                            flexWrap: 'wrap',
                                                            gap: 1,
                                                        }}
                                                    >
                                                        <Typography variant="caption" sx={{ color: invTokens.accent, fontWeight: 700, display: 'flex', alignItems: 'center', gap: 0.5 }}>
                                                            <AutoFixHighIcon sx={{ fontSize: 15 }} />
                                                            Este lote tuvo sobrante en {sobraHint.posicionCodigo}. ¿Se movió allí?
                                                        </Typography>
                                                        <Button
                                                            size="small"
                                                            variant="outlined"
                                                            onClick={() =>
                                                                setEmptyChoices((prev) => ({
                                                                    ...prev,
                                                                    [item.id]: { mode: 'TRASLADO', targetPositionId: sobraHint.posicionId },
                                                                }))
                                                            }
                                                            sx={{
                                                                borderColor: invTokens.accentBorder,
                                                                color: invTokens.accent,
                                                                fontSize: '0.72rem',
                                                                fontWeight: 700,
                                                                py: 0.25,
                                                                textTransform: 'none',
                                                            }}
                                                        >
                                                            Usar {sobraHint.posicionCodigo}
                                                        </Button>
                                                    </Box>
                                                )}

                                                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                                    <TextField
                                                        select
                                                        size="small"
                                                        label="Acción para posición vacía"
                                                        value={choice.mode}
                                                        onChange={(e) => {
                                                            const mode = e.target.value as EmptyResolutionChoice['mode'];
                                                            setEmptyChoices((prev) => ({
                                                                ...prev,
                                                                [item.id]: {
                                                                    mode,
                                                                    targetPositionId: mode === 'TRASLADO' ? prev[item.id]?.targetPositionId || '' : '',
                                                                },
                                                            }));
                                                            if (!mode) {
                                                                setCheckedIds((prev) => ({ ...prev, [item.id]: false }));
                                                            }
                                                        }}
                                                        sx={{ minWidth: 230, ...invFieldSx }}
                                                    >
                                                        <MenuItem value="">
                                                            <em>Elegir resolución...</em>
                                                        </MenuItem>
                                                        <MenuItem value="BAJA_TOTAL">Dar de baja a 0 (Consumo / faltante)</MenuItem>
                                                        <MenuItem value="TRASLADO">Trasladar a otra posición</MenuItem>
                                                    </TextField>

                                                    {choice.mode === 'TRASLADO' && (
                                                        <TextField
                                                            select
                                                            size="small"
                                                            label="Posición destino"
                                                            value={choice.targetPositionId}
                                                            onChange={(e) =>
                                                                setEmptyChoices((prev) => ({
                                                                    ...prev,
                                                                    [item.id]: { mode: 'TRASLADO', targetPositionId: e.target.value },
                                                                }))
                                                            }
                                                            sx={{ minWidth: 180, ...invFieldSx }}
                                                        >
                                                            <MenuItem value="">
                                                                <em>Elegir destino...</em>
                                                            </MenuItem>
                                                            {depotPositions
                                                                .filter((p: any) => p.id !== item.posicionId)
                                                                .map((p: any) => (
                                                                    <MenuItem key={p.id} value={p.id}>
                                                                        {p.codigo}
                                                                    </MenuItem>
                                                                ))}
                                                        </TextField>
                                                    )}
                                                </Box>
                                            </Box>
                                        )}
                                    </Box>
                                </Box>
                            );
                        })}
                    </Box>
                )}
            </Paper>

            {/* Modal de confirmación para aplicar cambios al stock */}
            <Dialog
                open={confirmModal}
                onClose={() => !applyingChanges && setConfirmModal(false)}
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
                <DialogTitle sx={{ fontWeight: 800 }}>Confirmar cambios en el stock real</DialogTitle>
                <DialogContent>
                    <Typography variant="body2" sx={{ color: invTokens.textMuted, mb: 1.5 }}>
                        Se van a ejecutar {selectedActions.length} movimiento(s) en el stock. Revisá el detalle antes de confirmar:
                    </Typography>
                    <Box
                        sx={{
                            maxHeight: 280,
                            overflowY: 'auto',
                            p: 1.5,
                            borderRadius: 2,
                            bgcolor: invTokens.bgDarkInset,
                            border: `1px solid ${invTokens.border}`,
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 1,
                        }}
                    >
                        {selectedActions.map((a, i) => (
                            <Box key={a.item.id || i}>
                                <Typography variant="body2" sx={{ color: invTokens.text, fontWeight: 600, fontSize: '0.84rem' }}>
                                    • {a.summaryText}
                                </Typography>
                                {i < selectedActions.length - 1 && <Divider sx={{ borderColor: invTokens.border, mt: 1 }} />}
                            </Box>
                        ))}
                    </Box>
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button
                        variant="outlined"
                        disabled={applyingChanges}
                        onClick={() => setConfirmModal(false)}
                        sx={{ borderColor: invTokens.borderStrong, color: invTokens.textMuted, textTransform: 'none' }}
                    >
                        Cancelar
                    </Button>
                    <Button
                        variant="contained"
                        disableElevation
                        disabled={applyingChanges}
                        onClick={handleConfirmApply}
                        sx={{
                            bgcolor: invTokens.success,
                            color: '#000',
                            fontWeight: 800,
                            textTransform: 'none',
                            '&:hover': { bgcolor: '#059669' },
                        }}
                    >
                        {applyingChanges ? 'Aplicando...' : 'Confirmar y aplicar'}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}
