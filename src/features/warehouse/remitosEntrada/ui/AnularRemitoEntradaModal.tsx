import { useState, useEffect } from 'react';
import {
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Box,
    Typography,
    Button,
    Chip,
    Paper,
    CircularProgress,
    Checkbox,
    FormControlLabel,
    Alert,
} from '@mui/material';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import EditIcon from '@mui/icons-material/Edit';
import DeleteForeverIcon from '@mui/icons-material/DeleteForever';

import {
    useGetRemitoEntradaImpactQuery,
    useDeleteRemitoEntradaMutation,
} from '../api/remitos-entrada.api';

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
};

interface Props {
    open: boolean;
    remito: any | null;
    onClose: () => void;
    onSuccess: () => void;
    onSwitchToEdit: (remitoId: string) => void;
}

export function AnularRemitoEntradaModal({
    open,
    remito,
    onClose,
    onSuccess,
    onSwitchToEdit,
}: Props) {
    const remitoId = remito?.id || '';
    const { data: impact, isLoading } = useGetRemitoEntradaImpactQuery(remitoId, {
        skip: !open || !remitoId,
    });
    const [deleteRemito, { isLoading: isDeleting }] = useDeleteRemitoEntradaMutation();

    const [confirmKeepConsumptions, setConfirmKeepConsumptions] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (open) {
            setConfirmKeepConsumptions(false);
            setError('');
        }
    }, [open, remitoId]);

    if (!remito) return null;

    const hasConsumos = Boolean(impact?.hasConsumos || Number(impact?.totalConsumidoPrincipal || 0) > 0.005);
    const hasReubicaciones = Boolean(impact?.hasReubicaciones || !impact?.canCancelStrict);
    const totalIngresado = Number(impact?.totalIngresadoPrincipal || 0);
    const totalRetirable = Number(impact?.totalRetirablePrincipal || 0);
    const totalConsumido = Number(impact?.totalConsumidoPrincipal || 0);
    const consumos: any[] = impact?.consumos || [];

    const handleConfirm = async () => {
        setError('');
        try {
            await deleteRemito({
                id: remito.id,
                fromCurrentPositions: hasReubicaciones || hasConsumos,
                keepConsumptions: hasConsumos ? confirmKeepConsumptions : false,
            }).unwrap();
            onSuccess();
        } catch (err: any) {
            setError(err?.data?.message || err?.message || 'Error al anular el remito de entrada.');
        }
    };

    const canSubmit = !isLoading && !isDeleting && (!hasConsumos || confirmKeepConsumptions);

    return (
        <Dialog
            open={open}
            onClose={() => !isDeleting && onClose()}
            fullWidth
            maxWidth="sm"
            PaperProps={{
                sx: {
                    bgcolor: colors.bg,
                    color: colors.text,
                    border: `1px solid ${colors.danger}`,
                    borderRadius: 3,
                },
            }}
        >
            <DialogTitle sx={{ fontWeight: 900, color: colors.danger, display: 'flex', alignItems: 'center', gap: 1 }}>
                <WarningAmberIcon />
                Anular Remito de Entrada #{remito.numero || remito.documentId || 'S/N'}
            </DialogTitle>

            <DialogContent dividers sx={{ borderColor: colors.border, display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Typography variant="body2" sx={{ color: colors.textDim }}>
                    Proveedor: <strong style={{ color: '#fff' }}>{remito.partner?.name || remito.supplier?.name || '—'}</strong>
                </Typography>

                {isLoading || !impact ? (
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1.5, py: 4 }}>
                        <CircularProgress size={22} sx={{ color: colors.primary }} />
                        <Typography variant="body2" sx={{ color: colors.textDim }}>
                            Analizando stock actual y consumos del remito...
                        </Typography>
                    </Box>
                ) : (
                    <>
                        {/* Resumen numérico */}
                        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 1.2 }}>
                            <Paper sx={{ p: 1.2, bgcolor: colors.cardBg, border: `1px solid ${colors.border}`, borderRadius: 2 }}>
                                <Typography variant="caption" sx={{ color: colors.textDim, fontWeight: 700, fontSize: '0.65rem', display: 'block' }}>
                                    INGRESADO
                                </Typography>
                                <Typography variant="body1" sx={{ fontWeight: 900, color: '#fff' }}>
                                    {totalIngresado.toLocaleString('es-AR')} kg
                                </Typography>
                            </Paper>
                            <Paper sx={{ p: 1.2, bgcolor: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)', borderRadius: 2 }}>
                                <Typography variant="caption" sx={{ color: colors.success, fontWeight: 700, fontSize: '0.65rem', display: 'block' }}>
                                    EN STOCK HOY
                                </Typography>
                                <Typography variant="body1" sx={{ fontWeight: 900, color: colors.success }}>
                                    {totalRetirable.toLocaleString('es-AR')} kg
                                </Typography>
                            </Paper>
                            <Paper
                                sx={{
                                    p: 1.2,
                                    bgcolor: hasConsumos ? 'rgba(239, 68, 68, 0.12)' : colors.cardBg,
                                    border: `1px solid ${hasConsumos ? 'rgba(239, 68, 68, 0.35)' : colors.border}`,
                                    borderRadius: 2,
                                }}
                            >
                                <Typography variant="caption" sx={{ color: hasConsumos ? colors.danger : colors.textDim, fontWeight: 700, fontSize: '0.65rem', display: 'block' }}>
                                    YA CONSUMIDO
                                </Typography>
                                <Typography variant="body1" sx={{ fontWeight: 900, color: hasConsumos ? colors.danger : colors.textDim }}>
                                    {totalConsumido.toLocaleString('es-AR')} kg
                                </Typography>
                            </Paper>
                        </Box>

                        {/* Caso 1: Hay consumos previos */}
                        {hasConsumos ? (
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                                <Alert
                                    severity="warning"
                                    sx={{
                                        bgcolor: 'rgba(245, 158, 11, 0.12)',
                                        color: '#fef3c7',
                                        border: '1px solid rgba(245, 158, 11, 0.4)',
                                    }}
                                >
                                    <Typography variant="body2" sx={{ fontWeight: 800, mb: 0.5 }}>
                                        Ya se consumieron {totalConsumido.toLocaleString('es-AR')} kg de este remito.
                                    </Typography>
                                    <Typography variant="caption" sx={{ display: 'block', lineHeight: 1.4 }}>
                                        Si el error fue de lote, cantidad o proveedor, te conviene <strong>Editar o Dividir el remito</strong> en lugar de anularlo para mantener la trazabilidad exacta y no generar diferencias de stock.
                                    </Typography>
                                </Alert>

                                {consumos.length > 0 && (
                                    <Box sx={{ p: 1.2, bgcolor: 'rgba(255,255,255,0.025)', borderRadius: 2, border: `1px solid ${colors.border}` }}>
                                        <Typography variant="caption" sx={{ color: colors.textDim, fontWeight: 800, textTransform: 'uppercase', display: 'block', mb: 0.8 }}>
                                            Salidas registradas ({consumos.length}):
                                        </Typography>
                                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, maxHeight: 120, overflowY: 'auto' }}>
                                            {consumos.map((c: any) => (
                                                <Typography key={c.movementId} variant="caption" sx={{ color: '#fff' }}>
                                                    • <strong>#{c.documentoNumero}</strong> ({c.fecha}) —{' '}
                                                    <span style={{ color: colors.primary, fontWeight: 700 }}>{Number(c.qtyPrincipal).toLocaleString('es-AR')} kg</span>{' '}
                                                    [{c.lotNumber}]
                                                </Typography>
                                            ))}
                                        </Box>
                                    </Box>
                                )}

                                <Button
                                    variant="outlined"
                                    startIcon={<EditIcon />}
                                    onClick={() => onSwitchToEdit(remito.id)}
                                    sx={{
                                        color: colors.primary,
                                        borderColor: colors.primary,
                                        fontWeight: 800,
                                        borderRadius: 2,
                                        py: 1,
                                        '&:hover': { bgcolor: 'rgba(245, 158, 11, 0.12)' },
                                    }}
                                >
                                    Mejor Editar / Dividir Partida (Recomendado)
                                </Button>

                                <Paper sx={{ p: 1.5, bgcolor: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: 2 }}>
                                    <FormControlLabel
                                        control={
                                            <Checkbox
                                                checked={confirmKeepConsumptions}
                                                onChange={(e) => setConfirmKeepConsumptions(e.target.checked)}
                                                sx={{ color: colors.danger, '&.Mui-checked': { color: colors.danger } }}
                                            />
                                        }
                                        label={
                                            <Typography variant="body2" sx={{ fontWeight: 700, color: '#fff' }}>
                                                Mantener los {totalConsumido.toLocaleString('es-AR')} kg ya consumidos y retirar solo el remanente ({totalRetirable.toLocaleString('es-AR')} kg) de sus posiciones actuales.
                                            </Typography>
                                        }
                                    />
                                    <Typography variant="caption" sx={{ color: colors.textDim, display: 'block', pl: 4, mt: 0.3 }}>
                                        Los consumos NO se borran ni se duplican (se usa <code>ANULACION_ENTRADA</code>). Recordá: si después volvés a cargar el remito, descontá los {totalConsumido.toLocaleString('es-AR')} kg ya consumidos para que el stock físico coincida.
                                    </Typography>
                                </Paper>
                            </Box>
                        ) : hasReubicaciones ? (
                            /* Caso 2: Reubicado sin consumos */
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.2 }}>
                                <Alert
                                    severity="info"
                                    sx={{
                                        bgcolor: 'rgba(56, 189, 248, 0.1)',
                                        color: '#e0f2fe',
                                        border: '1px solid rgba(56, 189, 248, 0.35)',
                                    }}
                                >
                                    La mercadería ya fue trasladada de su posición de ingreso. Al confirmar, el sistema retirará automáticamente los <strong>{totalRetirable.toLocaleString('es-AR')} kg</strong> de sus posiciones actuales mediante <code>ANULACION_ENTRADA</code> (sin afectar cuentas de consumo).
                                </Alert>

                                <Box sx={{ display: 'flex', gap: 0.8, flexWrap: 'wrap' }}>
                                    {(impact.lines || []).flatMap((l: any) =>
                                        (l.posicionesActuales || []).map((p: any) => (
                                            <Chip
                                                key={`${l.movementId}-${p.posicionId}`}
                                                size="small"
                                                label={`📍 ${p.posicionCodigo}: ${Number(p.qtyPrincipal).toLocaleString('es-AR')} kg (${l.lotNumber})`}
                                                sx={{ bgcolor: 'rgba(255,255,255,0.06)', color: '#fff', fontWeight: 700, fontSize: '0.72rem' }}
                                            />
                                        ))
                                    )}
                                </Box>
                            </Box>
                        ) : (
                            /* Caso 3: Intacto */
                            <Typography variant="body2" sx={{ color: colors.text, bgcolor: 'rgba(239, 68, 68, 0.1)', p: 1.5, borderRadius: 2, borderLeft: `3px solid ${colors.danger}` }}>
                                El stock ingresado ({totalRetirable.toLocaleString('es-AR')} kg) se encuentra intacto en su posición original y será revertido mediante <code>ANULACION_ENTRADA</code> sin afectar consumos.
                            </Typography>
                        )}
                    </>
                )}

                {error && (
                    <Alert severity="error" sx={{ bgcolor: 'rgba(239, 68, 68, 0.15)', color: '#fecaca', border: `1px solid ${colors.danger}` }}>
                        {error}
                    </Alert>
                )}
            </DialogContent>

            <DialogActions sx={{ px: 3, py: 2, gap: 1 }}>
                <Button onClick={onClose} disabled={isDeleting} sx={{ color: colors.textDim, fontWeight: 700 }}>
                    Cancelar
                </Button>
                <Button
                    variant="contained"
                    onClick={handleConfirm}
                    disabled={!canSubmit}
                    startIcon={isDeleting ? <CircularProgress size={16} sx={{ color: '#fff' }} /> : <DeleteForeverIcon />}
                    sx={{
                        bgcolor: colors.danger,
                        color: '#fff',
                        fontWeight: 800,
                        borderRadius: 2,
                        '&:hover': { bgcolor: '#dc2626' },
                    }}
                >
                    {isDeleting
                        ? 'Anulando...'
                        : hasConsumos
                            ? 'Anular y mantener consumos'
                            : 'Sí, anular remito'}
                </Button>
            </DialogActions>
        </Dialog>
    );
}
