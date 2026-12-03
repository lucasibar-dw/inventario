import { useState, useEffect } from 'react';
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
    Chip
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';

interface AdjustStockDialogProps {
    open: boolean;
    onClose: () => void;
    entry: any;
    onConfirm: (entry: any, newPrincipal: number, newSecundaria: number | null) => Promise<void>;
}

export function AdjustStockDialog({
    open,
    onClose,
    entry,
    onConfirm
}: AdjustStockDialogProps) {
    const [principal, setPrincipal] = useState('');
    const [secundaria, setSecundaria] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (entry) {
            setPrincipal(String(entry.qtyPrincipal ?? ''));
            setSecundaria(entry.qtySecundaria != null ? String(entry.qtySecundaria) : '');
        }
    }, [entry, open]);

    if (!entry) return null;

    const item = entry.batch?.item || {};
    const unitP = item.unidadPrincipal || 'kg';
    const hasUnitS = Boolean(item.unidadSecundaria);
    const unitS = item.unidadSecundaria || 'bultos';

    const handleSecundariaChange = (val: string) => {
        setSecundaria(val);
        const sNum = parseFloat(val.replace(',', '.'));
        if (!isNaN(sNum) && sNum >= 0) {
            const kpc = item.kilosPorCaja;
            if (kpc != null && Number(kpc) > 0) {
                setPrincipal(String(Math.round(sNum * Number(kpc) * 100) / 100));
            } else if (Number(entry.qtySecundaria) > 0 && Number(entry.qtyPrincipal) > 0) {
                const ratio = Number(entry.qtyPrincipal) / Number(entry.qtySecundaria);
                setPrincipal(String(Math.round(sNum * ratio * 100) / 100));
            }
        }
    };

    const handleSave = async () => {
        const pNum = Number(principal);
        if (isNaN(pNum) || pNum < 0) {
            alert('Ingresá una cantidad principal válida mayor o igual a 0');
            return;
        }
        const sNum = secundaria.trim() !== '' ? Number(secundaria) : null;
        if (sNum !== null && (isNaN(sNum) || sNum < 0)) {
            alert('Ingresá una cantidad secundaria válida mayor o igual a 0');
            return;
        }

        setIsSaving(true);
        try {
            await onConfirm(entry, pNum, sNum);
            onClose();
        } catch {
            // Error manejado en parent
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Dialog
            open={open}
            onClose={onClose}
            maxWidth="sm"
            fullWidth
            PaperProps={{
                sx: {
                    bgcolor: 'var(--bg-secondary, #1a1d2e)',
                    color: 'var(--text-primary, #f3f4f6)',
                    border: '1px solid var(--border-color, #2a2d3e)',
                    borderRadius: 3
                }
            }}
        >
            <DialogTitle sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', pb: 1.5, borderBottom: '1px solid var(--border-color, #2a2d3e)' }}>
                <Typography variant="h6" sx={{ fontWeight: 800, color: 'var(--text-primary, #f3f4f6)', fontSize: '1.05rem' }}>
                    Ajustar Stock Manual
                </Typography>
                <IconButton size="small" onClick={onClose} sx={{ color: 'var(--text-muted, #9ca3af)' }}>
                    <CloseIcon fontSize="small" />
                </IconButton>
            </DialogTitle>

            <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 2.5 }}>
                <Box sx={{ p: 1.5, bgcolor: 'var(--bg-tertiary, rgba(255, 255, 255, 0.02))', borderRadius: 2, border: '1px solid var(--border-color, #2a2d3e)' }}>
                    <Typography variant="body2" sx={{ fontWeight: 800, color: 'var(--text-primary, #f3f4f6)' }}>
                        {item.descripcion}
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1, mt: 0.75, flexWrap: 'wrap' }}>
                        <Chip size="small" label={`Posición: ${entry.posicion?.codigo || 'S/P'}`} sx={{ fontSize: '0.7rem', fontWeight: 700, bgcolor: 'rgba(99, 102, 241, 0.14)', color: 'var(--text-accent, #a5b4fc)' }} />
                        <Chip size="small" label={`Lote: ${entry.batch?.lotNumber || 'S/L'}`} sx={{ fontSize: '0.7rem', fontWeight: 700, bgcolor: 'var(--bg-action-btn, rgba(255,255,255,0.06))', color: 'var(--text-primary, #f3f4f6)' }} />
                    </Box>
                </Box>

                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: hasUnitS || entry.qtySecundaria != null ? '1fr 1fr' : '1fr' }, gap: 2 }}>
                    {(hasUnitS || entry.qtySecundaria != null) && (
                        <TextField
                            size="small"
                            label={`Cantidad Secundaria (${unitS})`}
                            type="number"
                            fullWidth
                            value={secundaria}
                            onChange={(e) => handleSecundariaChange(e.target.value)}
                            helperText={entry.qtySecundaria != null ? `Actual: ${entry.qtySecundaria} ${unitS}` : 'Opcional'}
                            sx={{
                                '& .MuiInputLabel-root': { color: 'var(--text-muted, #9ca3af)' },
                                '& .MuiOutlinedInput-root': {
                                    bgcolor: 'var(--bg-primary, #0f1117)',
                                    color: 'var(--text-primary, #f3f4f6)',
                                    borderRadius: 2,
                                    '& fieldset': { borderColor: 'var(--border-color, #2a2d3e)' },
                                },
                                '& .MuiFormHelperText-root': { color: 'var(--text-muted, #9ca3af)' },
                            }}
                        />
                    )}

                    <TextField
                        size="small"
                        label={`Cantidad Principal (${unitP})`}
                        type="number"
                        fullWidth
                        value={principal}
                        onChange={(e) => setPrincipal(e.target.value)}
                        helperText={`Actual: ${entry.qtyPrincipal} ${unitP}`}
                        sx={{
                            '& .MuiInputLabel-root': { color: 'var(--text-muted, #9ca3af)' },
                            '& .MuiOutlinedInput-root': {
                                bgcolor: 'var(--bg-primary, #0f1117)',
                                color: 'var(--text-primary, #f3f4f6)',
                                borderRadius: 2,
                                '& fieldset': { borderColor: 'var(--border-color, #2a2d3e)' },
                            },
                            '& .MuiFormHelperText-root': { color: 'var(--text-muted, #9ca3af)' },
                        }}
                    />
                </Box>
            </DialogContent>

            <DialogActions sx={{ px: 3, py: 2, borderTop: '1px solid var(--border-color, #2a2d3e)' }}>
                <Button onClick={onClose} sx={{ color: 'var(--text-muted, #9ca3af)', textTransform: 'none', fontWeight: 700 }}>
                    Cancelar
                </Button>
                <Button
                    variant="contained"
                    disableElevation
                    onClick={handleSave}
                    disabled={isSaving}
                    sx={{ bgcolor: '#6366f1', color: '#fff', fontWeight: 800, borderRadius: 2, textTransform: 'none', px: 2.5, '&:hover': { bgcolor: '#4f46e5' } }}
                >
                    {isSaving ? 'Guardando...' : 'Aplicar Ajuste'}
                </Button>
            </DialogActions>
        </Dialog>
    );
}
