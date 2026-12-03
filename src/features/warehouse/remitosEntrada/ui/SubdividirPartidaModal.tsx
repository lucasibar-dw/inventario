import { useState, useMemo, useEffect } from 'react';
import {
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Box,
    Typography,
    TextField,
    Button,
    IconButton,
    MenuItem,
    Chip,
    Paper,
    CircularProgress,
    Divider,
    Alert,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import CallSplitIcon from '@mui/icons-material/CallSplit';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';

import { useSplitRemitoEntradaLineLotMutation } from '../api/remitos-entrada.api';

const colors = {
    primary: '#f59e0b',
    bg: 'var(--bg-primary, #0f1117)',
    cardBg: 'var(--bg-hover-row, rgba(255,255,255,0.03))',
    border: 'rgba(255, 255, 255, 0.1)',
    text: 'var(--text-primary, #f3f4f6)',
    textDim: 'var(--text-muted, #9ca3af)',
    danger: '#ef4444',
    success: '#10b981',
    info: '#38bdf8',
    inputBg: 'var(--bg-action-btn, rgba(255,255,255,0.05))',
};

interface SplitRow {
    lotNumber: string;
    posicionId: string;
    qtyPrincipal: string;
    qtySecundaria: string;
}

interface Props {
    open: boolean;
    remitoId: string;
    remitoNumero: string;
    lineImpact: any;
    onClose: () => void;
    onSuccess: (updatedRemito: any) => void;
}

const round3 = (n: number) => Math.round((Number(n) || 0) * 1000) / 1000;

export function SubdividirPartidaModal({
    open,
    remitoId,
    remitoNumero,
    lineImpact,
    onClose,
    onSuccess,
}: Props) {
    const [splitLineLot, { isLoading: isSaving }] = useSplitRemitoEntradaLineLotMutation();

    const posiciones: any[] = lineImpact?.posicionesActuales || [];
    const consumos: any[] = lineImpact?.consumos || [];
    const stockDisponible = round3(Number(lineImpact?.stockActualTotalPrincipal || 0));
    const stockDisponibleSec = round3(Number(lineImpact?.stockActualTotalSecundaria || 0));
    const kilosPorCaja = lineImpact?.kilosPorCaja ? Number(lineImpact.kilosPorCaja) : null;
    const hasMultiplePositions = posiciones.length > 1;

    const [rows, setRows] = useState<SplitRow[]>([]);
    const [consumptionMap, setConsumptionMap] = useState<Record<string, string>>({});
    const [observaciones, setObservaciones] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
        if (!open || !lineImpact) return;
        setError('');
        setObservaciones('');

        const baseLot = lineImpact.lotNumber || '';
        if (posiciones.length === 0) {
            setRows([]);
        } else if (posiciones.length === 1) {
            const half = round3(stockDisponible / 2);
            const rest = round3(stockDisponible - half);
            setRows([
                {
                    lotNumber: baseLot ? `${baseLot}-A` : '',
                    posicionId: posiciones[0].posicionId,
                    qtyPrincipal: String(half),
                    qtySecundaria: '',
                },
                {
                    lotNumber: baseLot ? `${baseLot}-B` : '',
                    posicionId: posiciones[0].posicionId,
                    qtyPrincipal: String(rest),
                    qtySecundaria: '',
                },
            ]);
        } else {
            // Pre-armar una fila por posición actual
            setRows(
                posiciones.map((pos: any, idx: number) => ({
                    lotNumber: baseLot ? `${baseLot}-${String.fromCharCode(65 + idx)}` : '',
                    posicionId: pos.posicionId,
                    qtyPrincipal: String(round3(Number(pos.qtyPrincipal || 0))),
                    qtySecundaria: pos.qtySecundaria ? String(round3(Number(pos.qtySecundaria))) : '',
                }))
            );
        }

        const initCons: Record<string, string> = {};
        consumos.forEach((c: any) => {
            initCons[c.movementId] = '';
        });
        setConsumptionMap(initCons);
    }, [open, lineImpact?.movementId]);

    const distinctNewLots = useMemo(() => {
        const set = new Set<string>();
        rows.forEach((r) => {
            const clean = r.lotNumber.trim();
            if (clean) set.add(clean);
        });
        return Array.from(set);
    }, [rows]);

    const totalAssigned = useMemo(() => {
        return round3(
            rows.reduce((acc, r) => {
                const v = parseFloat(String(r.qtyPrincipal || '0').replace(',', '.'));
                return acc + (Number.isFinite(v) ? v : 0);
            }, 0)
        );
    }, [rows]);

    const diffGlobal = round3(stockDisponible - totalAssigned);
    const matchesGlobal = Math.abs(diffGlobal) <= 0.02;

    const positionStatus = useMemo(() => {
        if (!hasMultiplePositions) return [];
        return posiciones.map((pos: any) => {
            const assigned = round3(
                rows
                    .filter((r) => r.posicionId === pos.posicionId)
                    .reduce((acc, r) => {
                        const v = parseFloat(String(r.qtyPrincipal || '0').replace(',', '.'));
                        return acc + (Number.isFinite(v) ? v : 0);
                    }, 0)
            );
            const avail = round3(Number(pos.qtyPrincipal || 0));
            const diff = round3(avail - assigned);
            return {
                posicionId: pos.posicionId,
                codigo: pos.posicionCodigo,
                avail,
                assigned,
                diff,
                ok: Math.abs(diff) <= 0.02,
            };
        });
    }, [hasMultiplePositions, posiciones, rows]);

    const allPositionsOk = !hasMultiplePositions || positionStatus.every((p) => p.ok);

    const handleAddRow = () => {
        const defaultPos =
            hasMultiplePositions
                ? positionStatus.find((p) => p.diff > 0.02)?.posicionId || posiciones[0]?.posicionId || ''
                : posiciones[0]?.posicionId || '';

        const suggestedQty =
            hasMultiplePositions
                ? Math.max(0, positionStatus.find((p) => p.posicionId === defaultPos)?.diff || 0)
                : Math.max(0, diffGlobal);

        const nextLetter = String.fromCharCode(65 + rows.length);
        setRows((prev) => [
            ...prev,
            {
                lotNumber: lineImpact?.lotNumber ? `${lineImpact.lotNumber}-${nextLetter}` : '',
                posicionId: defaultPos,
                qtyPrincipal: suggestedQty > 0 ? String(round3(suggestedQty)) : '',
                qtySecundaria: '',
            },
        ]);
    };

    const handleUpdateRow = (idx: number, field: keyof SplitRow, val: string) => {
        setRows((prev) => {
            const next = [...prev];
            next[idx] = { ...next[idx], [field]: val };
            if (field === 'qtySecundaria' && kilosPorCaja && kilosPorCaja > 0) {
                const bultos = parseFloat(val.replace(',', '.'));
                if (Number.isFinite(bultos) && bultos > 0) {
                    next[idx].qtyPrincipal = String(round3(bultos * kilosPorCaja));
                }
            }
            return next;
        });
    };

    const handleRemoveRow = (idx: number) => {
        setRows((prev) => prev.filter((_, i) => i !== idx));
    };

    const handleSubmit = async () => {
        setError('');

        if (stockDisponible > 0.005) {
            if (rows.length === 0) {
                setError('Agregá al menos una partida destino.');
                return;
            }
            for (const r of rows) {
                if (!r.lotNumber.trim()) {
                    setError('Todas las filas deben tener un número de lote / partida.');
                    return;
                }
                const qty = parseFloat(r.qtyPrincipal.replace(',', '.'));
                if (!Number.isFinite(qty) || qty <= 0) {
                    setError(`La cantidad de kilos para "${r.lotNumber}" debe ser mayor a cero.`);
                    return;
                }
            }
            if (!matchesGlobal) {
                setError(`La suma asignada (${totalAssigned} kg) debe coincidir con el stock disponible (${stockDisponible} kg).`);
                return;
            }
            if (!allPositionsOk) {
                const bad = positionStatus.find((p) => !p.ok);
                setError(`En la posición ${bad?.codigo}, la suma asignada (${bad?.assigned} kg) no coincide con el disponible (${bad?.avail} kg).`);
                return;
            }
        }

        const allocations = rows.map((r) => {
            const qtyP = parseFloat(r.qtyPrincipal.replace(',', '.'));
            const qtyS = r.qtySecundaria.trim() !== '' ? parseFloat(r.qtySecundaria.replace(',', '.')) : null;
            return {
                lotNumber: r.lotNumber.trim(),
                qtyPrincipal: round3(qtyP),
                qtySecundaria: qtyS !== null && Number.isFinite(qtyS) ? round3(qtyS) : null,
                posicionId: r.posicionId || undefined,
            };
        });

        const reassignConsumptions = Object.entries(consumptionMap)
            .filter(([, lot]) => lot.trim() !== '')
            .map(([movementId, lotNumber]) => ({
                movementId,
                lotNumber: lotNumber.trim(),
            }));

        if (allocations.length === 0 && reassignConsumptions.length === 0) {
            setError('No hay stock disponible ni consumos seleccionados para reasignar.');
            return;
        }

        try {
            const updated = await splitLineLot({
                remitoId,
                movementId: lineImpact.movementId,
                allocations,
                reassignConsumptions,
                observaciones: observaciones.trim() || undefined,
            }).unwrap();
            onSuccess(updated);
        } catch (err: any) {
            setError(err?.data?.message || err?.message || 'Error al subdividir la partida.');
        }
    };

    if (!lineImpact) return null;

    return (
        <Dialog
            open={open}
            onClose={() => !isSaving && onClose()}
            fullWidth
            maxWidth="md"
            PaperProps={{
                sx: {
                    bgcolor: colors.bg,
                    color: colors.text,
                    border: `1px solid ${colors.border}`,
                    borderRadius: 3,
                },
            }}
        >
            <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1.5 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2 }}>
                    <CallSplitIcon sx={{ color: colors.primary }} />
                    <Box>
                        <Typography variant="h6" sx={{ fontWeight: 900, color: colors.primary, lineHeight: 1.2 }}>
                            Dividir Partida / Subdividir Lote
                        </Typography>
                        <Typography variant="caption" sx={{ color: colors.textDim }}>
                            Remito #{remitoNumero} · Cada lote creado pasará a ser una partida independiente en todo el sistema
                        </Typography>
                    </Box>
                </Box>
                <IconButton onClick={onClose} disabled={isSaving} sx={{ color: colors.textDim }}>
                    <CloseIcon />
                </IconButton>
            </DialogTitle>

            <DialogContent dividers sx={{ borderColor: colors.border, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
                {/* Resumen de la partida original */}
                <Paper sx={{ p: 2, bgcolor: colors.cardBg, border: `1px solid ${colors.border}`, borderRadius: 2 }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 1.5 }}>
                        <Box>
                            <Typography variant="caption" sx={{ color: colors.textDim, fontWeight: 700, textTransform: 'uppercase' }}>
                                Material y Partida Actual
                            </Typography>
                            <Typography variant="subtitle1" sx={{ fontWeight: 800, color: '#fff' }}>
                                [{lineImpact.codigoInterno}] {lineImpact.descripcion}
                            </Typography>
                            <Chip
                                label={`Partida original: ${lineImpact.lotNumber}`}
                                size="small"
                                sx={{ mt: 0.5, fontFamily: 'monospace', fontWeight: 800, bgcolor: 'rgba(245, 158, 11, 0.15)', color: colors.primary }}
                            />
                        </Box>

                        <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
                            <Box sx={{ px: 1.5, py: 0.8, borderRadius: 2, bgcolor: 'rgba(56, 189, 248, 0.1)', border: '1px solid rgba(56, 189, 248, 0.25)' }}>
                                <Typography variant="caption" sx={{ color: colors.info, fontWeight: 700, display: 'block', fontSize: '0.65rem' }}>
                                    INGRESADO EN REMITO
                                </Typography>
                                <Typography variant="body2" sx={{ fontWeight: 900, color: '#fff' }}>
                                    {Number(lineImpact.qtyIngresadaPrincipal).toLocaleString('es-AR')} kg
                                    {lineImpact.qtyIngresadaSecundaria > 0 ? ` (${lineImpact.qtyIngresadaSecundaria} un)` : ''}
                                </Typography>
                            </Box>

                            {Number(lineImpact.totalConsumidoPrincipal) > 0 && (
                                <Box sx={{ px: 1.5, py: 0.8, borderRadius: 2, bgcolor: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.25)' }}>
                                    <Typography variant="caption" sx={{ color: colors.danger, fontWeight: 700, display: 'block', fontSize: '0.65rem' }}>
                                        YA CONSUMIDO
                                    </Typography>
                                    <Typography variant="body2" sx={{ fontWeight: 900, color: colors.danger }}>
                                        {Number(lineImpact.totalConsumidoPrincipal).toLocaleString('es-AR')} kg
                                    </Typography>
                                </Box>
                            )}

                            <Box sx={{ px: 1.5, py: 0.8, borderRadius: 2, bgcolor: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.25)' }}>
                                <Typography variant="caption" sx={{ color: colors.success, fontWeight: 700, display: 'block', fontSize: '0.65rem' }}>
                                    DISPONIBLE EN DEPÓSITO
                                </Typography>
                                <Typography variant="body2" sx={{ fontWeight: 900, color: colors.success }}>
                                    {stockDisponible.toLocaleString('es-AR')} kg
                                    {stockDisponibleSec > 0 ? ` (${stockDisponibleSec} un)` : ''}
                                </Typography>
                            </Box>
                        </Box>
                    </Box>

                    {posiciones.length > 0 && (
                        <Box sx={{ mt: 1.5, display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
                            <Typography variant="caption" sx={{ color: colors.textDim, fontWeight: 700 }}>
                                Ubicaciones actuales:
                            </Typography>
                            {posiciones.map((p: any) => (
                                <Chip
                                    key={p.posicionId}
                                    size="small"
                                    label={`📍 ${p.posicionCodigo}: ${Number(p.qtyPrincipal).toLocaleString('es-AR')} kg${p.qtySecundaria > 0 ? ` (${p.qtySecundaria} un)` : ''}`}
                                    sx={{ bgcolor: 'rgba(255,255,255,0.06)', color: '#fff', fontWeight: 700, fontSize: '0.72rem' }}
                                />
                            ))}
                        </Box>
                    )}
                </Paper>

                {/* Sección 1: Distribución del stock remanente */}
                {stockDisponible > 0.005 ? (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                            <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#fff' }}>
                                1. Distribuir stock disponible ({stockDisponible.toLocaleString('es-AR')} kg) en partidas
                            </Typography>
                            <Button
                                size="small"
                                variant="outlined"
                                startIcon={<AddIcon />}
                                onClick={handleAddRow}
                                sx={{ color: colors.primary, borderColor: 'rgba(245, 158, 11, 0.5)', fontWeight: 700, borderRadius: 2 }}
                            >
                                Agregar partida
                            </Button>
                        </Box>

                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.2 }}>
                            {rows.map((row, idx) => (
                                <Box
                                    key={idx}
                                    sx={{
                                        display: 'grid',
                                        gridTemplateColumns: hasMultiplePositions
                                            ? { xs: '1fr', sm: '1.6fr 1.2fr 1fr 0.9fr auto' }
                                            : { xs: '1fr', sm: '2fr 1fr 1fr auto' },
                                        gap: 1.2,
                                        alignItems: 'center',
                                        p: 1.2,
                                        borderRadius: 2,
                                        bgcolor: 'rgba(255,255,255,0.025)',
                                        border: `1px solid ${colors.border}`,
                                    }}
                                >
                                    <TextField
                                        label="N° de Partida / Lote"
                                        size="small"
                                        value={row.lotNumber}
                                        onChange={(e) => handleUpdateRow(idx, 'lotNumber', e.target.value)}
                                        placeholder="Ej: L-101"
                                        sx={{
                                            '& .MuiInputLabel-root': { color: colors.textDim },
                                            '& .MuiOutlinedInput-root': { bgcolor: colors.inputBg, color: '#fff', fontFamily: 'monospace', fontWeight: 700 },
                                        }}
                                    />

                                    {hasMultiplePositions && (
                                        <TextField
                                            select
                                            label="Posición"
                                            size="small"
                                            value={row.posicionId}
                                            onChange={(e) => handleUpdateRow(idx, 'posicionId', e.target.value)}
                                            sx={{
                                                '& .MuiInputLabel-root': { color: colors.textDim },
                                                '& .MuiOutlinedInput-root': { bgcolor: colors.inputBg, color: '#fff' },
                                            }}
                                        >
                                            {posiciones.map((pos: any) => (
                                                <MenuItem key={pos.posicionId} value={pos.posicionId}>
                                                    {pos.posicionCodigo} ({Number(pos.qtyPrincipal).toLocaleString('es-AR')} kg)
                                                </MenuItem>
                                            ))}
                                        </TextField>
                                    )}

                                    <TextField
                                        label="Kilos"
                                        type="number"
                                        size="small"
                                        inputProps={{ step: '0.1', min: '0' }}
                                        value={row.qtyPrincipal}
                                        onChange={(e) => handleUpdateRow(idx, 'qtyPrincipal', e.target.value)}
                                        sx={{
                                            '& .MuiInputLabel-root': { color: colors.textDim },
                                            '& .MuiOutlinedInput-root': { bgcolor: colors.inputBg, color: colors.primary, fontWeight: 800 },
                                        }}
                                    />

                                    <TextField
                                        label="Bultos (opc.)"
                                        type="number"
                                        size="small"
                                        inputProps={{ step: '1', min: '0' }}
                                        value={row.qtySecundaria}
                                        onChange={(e) => handleUpdateRow(idx, 'qtySecundaria', e.target.value)}
                                        placeholder="Auto"
                                        sx={{
                                            '& .MuiInputLabel-root': { color: colors.textDim },
                                            '& .MuiOutlinedInput-root': { bgcolor: colors.inputBg, color: colors.success, fontWeight: 700 },
                                        }}
                                    />

                                    <IconButton
                                        size="small"
                                        color="error"
                                        disabled={rows.length <= 1}
                                        onClick={() => handleRemoveRow(idx)}
                                    >
                                        <DeleteIcon fontSize="small" />
                                    </IconButton>
                                </Box>
                            ))}
                        </Box>

                        {/* Balance en vivo */}
                        <Box
                            sx={{
                                p: 1.2,
                                px: 1.8,
                                borderRadius: 2,
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                flexWrap: 'wrap',
                                gap: 1,
                                bgcolor: matchesGlobal && allPositionsOk ? 'rgba(16, 185, 129, 0.1)' : 'rgba(245, 158, 11, 0.1)',
                                border: `1px solid ${matchesGlobal && allPositionsOk ? 'rgba(16, 185, 129, 0.35)' : 'rgba(245, 158, 11, 0.35)'}`,
                            }}
                        >
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                {matchesGlobal && allPositionsOk ? (
                                    <CheckCircleIcon sx={{ color: colors.success, fontSize: 20 }} />
                                ) : (
                                    <WarningAmberIcon sx={{ color: colors.primary, fontSize: 20 }} />
                                )}
                                <Typography variant="body2" sx={{ fontWeight: 700, color: '#fff' }}>
                                    Asignado: {totalAssigned.toLocaleString('es-AR')} kg / Disponible: {stockDisponible.toLocaleString('es-AR')} kg
                                </Typography>
                            </Box>
                            {!matchesGlobal && (
                                <Typography variant="body2" sx={{ fontWeight: 800, color: diffGlobal > 0 ? colors.primary : colors.danger }}>
                                    {diffGlobal > 0
                                        ? `Faltan asignar: ${diffGlobal.toLocaleString('es-AR')} kg`
                                        : `Excedido por: ${Math.abs(diffGlobal).toLocaleString('es-AR')} kg`}
                                </Typography>
                            )}
                            {matchesGlobal && allPositionsOk && (
                                <Typography variant="body2" sx={{ fontWeight: 800, color: colors.success }}>
                                    Cuadra exacto ✓
                                </Typography>
                            )}
                        </Box>

                        {hasMultiplePositions && !allPositionsOk && (
                            <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                                {positionStatus.map((p) => (
                                    <Chip
                                        key={p.posicionId}
                                        size="small"
                                        label={`${p.codigo}: ${p.assigned}/${p.avail} kg ${p.ok ? '✓' : `(dif: ${p.diff})`}`}
                                        sx={{
                                            bgcolor: p.ok ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)',
                                            color: p.ok ? colors.success : colors.danger,
                                            fontWeight: 700,
                                        }}
                                    />
                                ))}
                            </Box>
                        )}
                    </Box>
                ) : (
                    <Alert severity="info" sx={{ bgcolor: 'rgba(56, 189, 248, 0.1)', color: '#fff' }}>
                        Esta partida ya no tiene stock remanente en depósito. Podés reasignar los consumos previos a otra partida abajo si lo necesitás.
                    </Alert>
                )}

                {/* Sección 2: Consumos previos opcionales */}
                {consumos.length > 0 && (
                    <>
                        <Divider sx={{ borderColor: colors.border }} />
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.2 }}>
                            <Box>
                                <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#fff' }}>
                                    2. Consumos ya realizados de esta partida (opcional)
                                </Typography>
                                <Typography variant="caption" sx={{ color: colors.textDim }}>
                                    Si sabés a cuál de las partidas nuevas pertenecía lo que ya se consumió, seleccionala acá. Solo corrige el número de lote en la salida: no modifica kilos, fecha ni reportes de consumo.
                                </Typography>
                            </Box>

                            {consumos.map((c: any) => (
                                <Box
                                    key={c.movementId}
                                    sx={{
                                        display: 'grid',
                                        gridTemplateColumns: { xs: '1fr', sm: '1.5fr 1fr' },
                                        gap: 1.5,
                                        alignItems: 'center',
                                        p: 1.2,
                                        borderRadius: 2,
                                        bgcolor: 'rgba(239, 68, 68, 0.06)',
                                        border: '1px solid rgba(239, 68, 68, 0.2)',
                                    }}
                                >
                                    <Box>
                                        <Typography variant="body2" sx={{ fontWeight: 800, color: '#fff' }}>
                                            {c.tipo === 'REMITO_SALIDA' ? `Remito Salida #${c.documentoNumero}` : `Entrega Producción #${c.documentoNumero}`}
                                            {' · '}
                                            <span style={{ color: colors.primary }}>{Number(c.qtyPrincipal).toLocaleString('es-AR')} kg</span>
                                            {c.qtySecundaria ? ` (${c.qtySecundaria} un)` : ''}
                                        </Typography>
                                        <Typography variant="caption" sx={{ color: colors.textDim }}>
                                            Fecha: {c.fecha} · Posición: {c.posicionCodigo}
                                            {c.partnerName ? ` · Destino: ${c.partnerName}` : ''}
                                        </Typography>
                                    </Box>

                                    <TextField
                                        select
                                        label="Asignar consumo a partida"
                                        size="small"
                                        value={consumptionMap[c.movementId] ?? ''}
                                        onChange={(e) =>
                                            setConsumptionMap((prev) => ({ ...prev, [c.movementId]: e.target.value }))
                                        }
                                        sx={{
                                            '& .MuiInputLabel-root': { color: colors.textDim },
                                            '& .MuiOutlinedInput-root': { bgcolor: colors.inputBg, color: '#fff' },
                                        }}
                                    >
                                        <MenuItem value="">
                                            <em>Mantener en original ({lineImpact.lotNumber})</em>
                                        </MenuItem>
                                        {distinctNewLots.map((lot) => (
                                            <MenuItem key={lot} value={lot}>
                                                {lot}
                                            </MenuItem>
                                        ))}
                                    </TextField>
                                </Box>
                            ))}
                        </Box>
                    </>
                )}

                <TextField
                    label="Motivo / Observación de auditoría (opcional)"
                    size="small"
                    value={observaciones}
                    onChange={(e) => setObservaciones(e.target.value)}
                    placeholder="Ej: Corrección de ingreso, el proveedor mandó 3 partidas distintas"
                    fullWidth
                    sx={{
                        '& .MuiInputLabel-root': { color: colors.textDim },
                        '& .MuiOutlinedInput-root': { bgcolor: colors.inputBg, color: '#fff' },
                    }}
                />

                {error && (
                    <Alert severity="error" sx={{ bgcolor: 'rgba(239, 68, 68, 0.14)', color: '#fecaca', border: `1px solid ${colors.danger}` }}>
                        {error}
                    </Alert>
                )}
            </DialogContent>

            <DialogActions sx={{ px: 3, py: 2, gap: 1 }}>
                <Button onClick={onClose} disabled={isSaving} sx={{ color: colors.textDim, fontWeight: 700 }}>
                    Cancelar
                </Button>
                <Button
                    variant="contained"
                    onClick={handleSubmit}
                    disabled={isSaving || (stockDisponible > 0.005 && (!matchesGlobal || !allPositionsOk))}
                    startIcon={isSaving ? <CircularProgress size={16} sx={{ color: '#000' }} /> : <CallSplitIcon />}
                    sx={{
                        bgcolor: colors.primary,
                        color: '#000',
                        fontWeight: 800,
                        borderRadius: 2,
                        '&:hover': { bgcolor: '#d97706' },
                    }}
                >
                    {isSaving ? 'Dividiendo...' : 'Confirmar División de Partida'}
                </Button>
            </DialogActions>
        </Dialog>
    );
}
