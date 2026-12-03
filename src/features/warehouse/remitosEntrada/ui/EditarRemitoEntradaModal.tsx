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
    Autocomplete,
    Chip,
    Paper,
    CircularProgress,
    Divider,
    Alert,
    Tooltip,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import EditIcon from '@mui/icons-material/Edit';
import CallSplitIcon from '@mui/icons-material/CallSplit';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import SaveIcon from '@mui/icons-material/Save';

import {
    useGetRemitoEntradaImpactQuery,
    useUpdateRemitoEntradaMutation,
} from '../api/remitos-entrada.api';
import { useGetPartnersQuery } from '../../../config/partners/api/partners.api';
import { useGetItemsQuery } from '../../materiales/api/items.api';
import { useGetDepotsQuery } from '../../deposito/api/deposito.api';
import { createSmartFilterOptions, getItemSearchFields } from '../../../../shared/utils/search';
import { SubdividirPartidaModal } from './SubdividirPartidaModal';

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

const filterItems = createSmartFilterOptions(getItemSearchFields);

interface EditableLineState {
    movementId: string;
    lotNumber: string;
    qtyPrincipal: string;
    qtySecundaria: string;
    observaciones: string;
}

interface NewLineState {
    itemId: string;
    lotNumber: string;
    posicionId: string;
    qtyPrincipal: string;
    qtySecundaria: string;
    kilosPorCaja: number | null;
}

interface Props {
    open: boolean;
    remitoId: string;
    onClose: () => void;
    onSuccess: (updatedRemito?: any) => void;
}

const getStatusBadge = (estado: string) => {
    switch (estado) {
        case 'INTACTO':
            return { label: 'En posición original', bg: 'rgba(16,185,129,0.15)', color: '#10b981' };
        case 'REUBICADO':
            return { label: 'Reubicado en depósito', bg: 'rgba(56,189,248,0.15)', color: '#38bdf8' };
        case 'CONSUMO_PARCIAL':
            return { label: 'Consumo parcial', bg: 'rgba(245,158,11,0.15)', color: '#f59e0b' };
        case 'CONSUMO_TOTAL':
            return { label: 'Consumido totalmente', bg: 'rgba(239,68,68,0.15)', color: '#ef4444' };
        default:
            return { label: estado, bg: 'rgba(255,255,255,0.08)', color: '#9ca3af' };
    }
};

export function EditarRemitoEntradaModal({ open, remitoId, onClose, onSuccess }: Props) {
    const {
        data: impact,
        isLoading: isLoadingImpact,
        isFetching: isFetchingImpact,
        refetch: refetchImpact,
    } = useGetRemitoEntradaImpactQuery(remitoId, { skip: !open || !remitoId });

    const { data: rawSuppliers = [] } = useGetPartnersQuery({ type: 'SUPPLIER' });
    const suppliers = useMemo(() => rawSuppliers.filter((s: any) => s.activo !== false), [rawSuppliers]);
    const { data: rawItems = [] } = useGetItemsQuery({});
    const items = useMemo(() => rawItems.filter((it: any) => it.activo !== false), [rawItems]);
    const { data: rawDepots = [] } = useGetDepotsQuery();

    const [updateRemito, { isLoading: isSaving }] = useUpdateRemitoEntradaMutation();

    // Cabecera
    const [numero, setNumero] = useState('');
    const [fecha, setFecha] = useState('');
    const [supplierId, setSupplierId] = useState('');
    const [observaciones, setObservaciones] = useState('');

    // Líneas existentes editables
    const [editedLines, setEditedLines] = useState<Record<string, EditableLineState>>({});

    // Nuevas líneas a agregar
    const [newLines, setNewLines] = useState<NewLineState[]>([]);

    // Modal de subdividir partida
    const [splitLineTarget, setSplitLineTarget] = useState<any | null>(null);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!impact?.remito) return;
        setNumero(impact.remito.numero || '');
        setFecha(String(impact.remito.fecha || '').slice(0, 10));
        setSupplierId(impact.remito.partnerId || '');
        setObservaciones(impact.remito.observaciones || '');
        setNewLines([]);
        setError('');

        const map: Record<string, EditableLineState> = {};
        (impact.lines || []).forEach((l: any) => {
            map[l.movementId] = {
                movementId: l.movementId,
                lotNumber: l.lotNumber || '',
                qtyPrincipal: String(l.qtyIngresadaPrincipal ?? ''),
                qtySecundaria: l.qtyIngresadaSecundaria != null && Number(l.qtyIngresadaSecundaria) > 0 ? String(l.qtyIngresadaSecundaria) : '',
                observaciones: l.observaciones || '',
            };
        });
        setEditedLines(map);
    }, [impact]);

    const availablePositions = useMemo(() => {
        const depId = impact?.remito?.depositoId;
        if (!depId) return [];
        const depot = rawDepots.find((d: any) => d.id === depId);
        return (depot?.positions || []).filter((p: any) => p.activo !== false);
    }, [rawDepots, impact?.remito?.depositoId]);

    const defaultPosId = useMemo(() => {
        const entrada = availablePositions.find((p: any) => p.codigo?.trim().toUpperCase() === 'ENTRADA');
        return entrada?.id || availablePositions[0]?.id || 'ENTRADA';
    }, [availablePositions]);

    const availableItems = useMemo(() => {
        if (!supplierId) return items;
        const filtered = items.filter((it: any) => it.supplierId === supplierId);
        return filtered.length > 0 ? filtered : items;
    }, [items, supplierId]);

    const updateExistingLine = (movementId: string, field: keyof EditableLineState, val: string) => {
        setEditedLines((prev) => ({
            ...prev,
            [movementId]: {
                ...prev[movementId],
                [field]: val,
            },
        }));
    };

    const addNewLine = () => {
        setNewLines((prev) => [
            ...prev,
            { itemId: '', lotNumber: '', posicionId: defaultPosId, qtyPrincipal: '', qtySecundaria: '', kilosPorCaja: null },
        ]);
    };

    const updateNewLine = (idx: number, patch: Partial<NewLineState>) => {
        setNewLines((prev) => {
            const next = [...prev];
            next[idx] = { ...next[idx], ...patch };
            return next;
        });
    };

    const removeNewLine = (idx: number) => {
        setNewLines((prev) => prev.filter((_, i) => i !== idx));
    };

    const handleSave = async () => {
        if (!impact?.remito) return;
        setError('');

        if (!numero.trim()) {
            setError('El número de remito es obligatorio.');
            return;
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
            setError('La fecha debe tener formato válido.');
            return;
        }
        if (!supplierId) {
            setError('Seleccioná un proveedor.');
            return;
        }

        const linesPayload: any[] = [];
        for (const orig of impact.lines || []) {
            const curr = editedLines[orig.movementId];
            if (!curr) continue;

            const nextQtyP = parseFloat(String(curr.qtyPrincipal || '').replace(',', '.'));
            const nextQtyS = curr.qtySecundaria.trim() !== ''
                ? parseFloat(String(curr.qtySecundaria).replace(',', '.'))
                : null;

            if (!curr.lotNumber.trim()) {
                setError(`El número de partida de "${orig.descripcion}" no puede estar vacío.`);
                return;
            }
            if (!Number.isFinite(nextQtyP) || nextQtyP <= 0) {
                setError(`La cantidad de kilos de "${orig.descripcion}" debe ser mayor a cero.`);
                return;
            }

            const origQtyP = Number(orig.qtyIngresadaPrincipal || 0);
            const origQtyS = orig.qtyIngresadaSecundaria != null && Number(orig.qtyIngresadaSecundaria) > 0
                ? Number(orig.qtyIngresadaSecundaria)
                : null;

            const changed =
                curr.lotNumber.trim() !== (orig.lotNumber || '') ||
                Math.abs(nextQtyP - origQtyP) > 0.005 ||
                (nextQtyS ?? 0) !== (origQtyS ?? 0) ||
                curr.observaciones.trim() !== (orig.observaciones || '');

            if (changed) {
                linesPayload.push({
                    movementId: orig.movementId,
                    lotNumber: curr.lotNumber.trim(),
                    qtyPrincipal: nextQtyP,
                    qtySecundaria: nextQtyS,
                    observaciones: curr.observaciones.trim() || null,
                });
            }
        }

        const newLinesPayload: any[] = [];
        for (const nl of newLines) {
            if (!nl.itemId) {
                setError('Seleccioná un material en todas las líneas nuevas.');
                return;
            }
            const qtyP = parseFloat(String(nl.qtyPrincipal || '').replace(',', '.'));
            if (!Number.isFinite(qtyP) || qtyP <= 0) {
                setError('Todas las líneas nuevas deben tener kilos mayores a cero.');
                return;
            }
            const qtyS = nl.qtySecundaria.trim() !== '' ? parseFloat(String(nl.qtySecundaria).replace(',', '.')) : undefined;
            newLinesPayload.push({
                itemId: nl.itemId,
                lotNumber: nl.lotNumber.trim() || undefined,
                posicionId: nl.posicionId || defaultPosId,
                qtyPrincipal: qtyP,
                qtySecundaria: qtyS !== undefined && Number.isFinite(qtyS) ? qtyS : undefined,
            });
        }

        try {
            const updated = await updateRemito({
                id: remitoId,
                body: {
                    numero: numero.trim(),
                    fecha,
                    supplierId,
                    observaciones: observaciones.trim() || null,
                    lines: linesPayload,
                    newLines: newLinesPayload.length > 0 ? newLinesPayload : undefined,
                },
            }).unwrap();
            onSuccess(updated);
        } catch (err: any) {
            setError(err?.data?.message || err?.message || 'Error al actualizar el remito de entrada.');
        }
    };

    const selectedSupplier = useMemo(
        () => suppliers.find((s: any) => s.id === supplierId) || null,
        [suppliers, supplierId],
    );

    return (
        <>
            <Dialog
                open={open}
                onClose={() => !isSaving && onClose()}
                fullWidth
                maxWidth="lg"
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
                        <EditIcon sx={{ color: colors.primary }} />
                        <Box>
                            <Typography variant="h6" sx={{ fontWeight: 900, color: colors.primary, lineHeight: 1.2 }}>
                                Editar Remito de Entrada {impact?.remito?.numero ? `#${impact.remito.numero}` : ''}
                            </Typography>
                            <Typography variant="caption" sx={{ color: colors.textDim }}>
                                Corregí datos de cabecera, renombrá o dividí partidas y ajustá cantidades sin afectar los consumos ya registrados
                            </Typography>
                        </Box>
                    </Box>
                    <IconButton onClick={onClose} disabled={isSaving} sx={{ color: colors.textDim }}>
                        <CloseIcon />
                    </IconButton>
                </DialogTitle>

                <DialogContent dividers sx={{ borderColor: colors.border, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
                    {isLoadingImpact || !impact ? (
                        <Box sx={{ display: 'flex', justifyContent: 'center', p: 6 }}>
                            <CircularProgress sx={{ color: colors.primary }} />
                        </Box>
                    ) : (
                        <>
                            {/* Cabecera */}
                            <Paper sx={{ p: 2, bgcolor: colors.cardBg, border: `1px solid ${colors.border}`, borderRadius: 2 }}>
                                <Typography variant="caption" sx={{ color: colors.primary, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.5px', mb: 1.5, display: 'block' }}>
                                    Datos de Cabecera
                                </Typography>
                                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1.6fr' }, gap: 1.5 }}>
                                    <TextField
                                        label="N° Remito"
                                        size="small"
                                        value={numero}
                                        onChange={(e) => setNumero(e.target.value)}
                                        sx={{ '& .MuiInputLabel-root': { color: colors.textDim }, '& .MuiOutlinedInput-root': { bgcolor: colors.inputBg, color: '#fff', fontWeight: 700 } }}
                                    />
                                    <TextField
                                        label="Fecha"
                                        type="date"
                                        size="small"
                                        value={fecha}
                                        onChange={(e) => setFecha(e.target.value)}
                                        InputLabelProps={{ shrink: true, sx: { color: colors.textDim } }}
                                        sx={{ '& .MuiOutlinedInput-root': { bgcolor: colors.inputBg, color: '#fff' } }}
                                    />
                                    <Autocomplete
                                        options={suppliers}
                                        value={selectedSupplier}
                                        getOptionLabel={(opt: any) => opt?.name || ''}
                                        onChange={(_, val: any) => setSupplierId(val?.id || '')}
                                        renderInput={(params) => (
                                            <TextField
                                                {...params}
                                                label="Proveedor"
                                                size="small"
                                                sx={{ '& .MuiInputLabel-root': { color: colors.textDim }, '& .MuiOutlinedInput-root': { bgcolor: colors.inputBg, color: '#fff' } }}
                                            />
                                        )}
                                    />
                                </Box>
                                <TextField
                                    label="Observaciones"
                                    size="small"
                                    fullWidth
                                    value={observaciones}
                                    onChange={(e) => setObservaciones(e.target.value)}
                                    sx={{ mt: 1.5, '& .MuiInputLabel-root': { color: colors.textDim }, '& .MuiOutlinedInput-root': { bgcolor: colors.inputBg, color: '#fff' } }}
                                />
                            </Paper>

                            {/* Líneas existentes */}
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                                    <Typography variant="subtitle2" sx={{ fontWeight: 800, color: '#fff' }}>
                                        Líneas del Remito ({impact.lines?.length || 0})
                                        {isFetchingImpact && <CircularProgress size={14} sx={{ ml: 1, color: colors.primary }} />}
                                    </Typography>
                                    <Button
                                        size="small"
                                        variant="outlined"
                                        startIcon={<AddIcon />}
                                        onClick={addNewLine}
                                        sx={{ color: colors.success, borderColor: 'rgba(16, 185, 129, 0.5)', fontWeight: 700, borderRadius: 2 }}
                                    >
                                        Agregar material al remito
                                    </Button>
                                </Box>

                                {(impact.lines || []).map((line: any) => {
                                    const state = editedLines[line.movementId];
                                    if (!state) return null;
                                    const badge = getStatusBadge(line.estado);
                                    const minAllowedKg = Math.max(0, Number(line.qtyIngresadaPrincipal || 0) - Number(line.stockActualTotalPrincipal || 0));

                                    return (
                                        <Paper
                                            key={line.movementId}
                                            sx={{
                                                p: 1.8,
                                                bgcolor: 'rgba(255,255,255,0.025)',
                                                border: `1px solid ${colors.border}`,
                                                borderRadius: 2,
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: 1.2,
                                            }}
                                        >
                                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                                                    <Typography variant="body2" sx={{ fontWeight: 800, color: colors.primary }}>
                                                        {line.codigoInterno}
                                                    </Typography>
                                                    <Typography variant="body2" sx={{ fontWeight: 700, color: '#fff' }}>
                                                        {line.descripcion}
                                                    </Typography>
                                                    <Chip
                                                        size="small"
                                                        label={badge.label}
                                                        sx={{ bgcolor: badge.bg, color: badge.color, fontWeight: 700, fontSize: '0.68rem', height: 22 }}
                                                    />
                                                </Box>

                                                <Tooltip title="Subdividir esta partida en 2 o más lotes independientes (conservando posiciones y consumos)">
                                                    <Button
                                                        size="small"
                                                        variant="outlined"
                                                        startIcon={<CallSplitIcon />}
                                                        onClick={() => setSplitLineTarget(line)}
                                                        sx={{
                                                            color: colors.primary,
                                                            borderColor: 'rgba(245, 158, 11, 0.55)',
                                                            fontWeight: 800,
                                                            borderRadius: 2,
                                                            fontSize: '0.75rem',
                                                            '&:hover': { bgcolor: 'rgba(245, 158, 11, 0.12)', borderColor: colors.primary },
                                                        }}
                                                    >
                                                        Dividir Partida
                                                    </Button>
                                                </Tooltip>
                                            </Box>

                                            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1.5fr 1fr 0.9fr 1.6fr' }, gap: 1.2 }}>
                                                <TextField
                                                    label="Partida / Lote"
                                                    size="small"
                                                    value={state.lotNumber}
                                                    onChange={(e) => updateExistingLine(line.movementId, 'lotNumber', e.target.value)}
                                                    sx={{
                                                        '& .MuiInputLabel-root': { color: colors.textDim },
                                                        '& .MuiOutlinedInput-root': { bgcolor: colors.inputBg, color: '#fff', fontFamily: 'monospace', fontWeight: 700 },
                                                    }}
                                                />
                                                <TextField
                                                    label="Kilos Ingresados"
                                                    type="number"
                                                    size="small"
                                                    inputProps={{ step: '0.1', min: minAllowedKg > 0 ? minAllowedKg : 0.001 }}
                                                    value={state.qtyPrincipal}
                                                    onChange={(e) => updateExistingLine(line.movementId, 'qtyPrincipal', e.target.value)}
                                                    helperText={minAllowedKg > 0.01 ? `Mín. ${minAllowedKg.toLocaleString('es-AR')} kg (ya consumido)` : undefined}
                                                    FormHelperTextProps={{ sx: { color: colors.primary, fontWeight: 700, mx: 0 } }}
                                                    sx={{
                                                        '& .MuiInputLabel-root': { color: colors.textDim },
                                                        '& .MuiOutlinedInput-root': { bgcolor: colors.inputBg, color: colors.primary, fontWeight: 800 },
                                                    }}
                                                />
                                                <TextField
                                                    label="Bultos / Un."
                                                    type="number"
                                                    size="small"
                                                    inputProps={{ step: '1', min: '0' }}
                                                    value={state.qtySecundaria}
                                                    onChange={(e) => updateExistingLine(line.movementId, 'qtySecundaria', e.target.value)}
                                                    sx={{
                                                        '& .MuiInputLabel-root': { color: colors.textDim },
                                                        '& .MuiOutlinedInput-root': { bgcolor: colors.inputBg, color: colors.success, fontWeight: 700 },
                                                    }}
                                                />
                                                <TextField
                                                    label="Observación de línea"
                                                    size="small"
                                                    value={state.observaciones}
                                                    onChange={(e) => updateExistingLine(line.movementId, 'observaciones', e.target.value)}
                                                    sx={{
                                                        '& .MuiInputLabel-root': { color: colors.textDim },
                                                        '& .MuiOutlinedInput-root': { bgcolor: colors.inputBg, color: '#fff' },
                                                    }}
                                                />
                                            </Box>

                                            {/* Info rápida de stock actual y consumos */}
                                            <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}>
                                                <Typography variant="caption" sx={{ color: colors.textDim }}>
                                                    En stock hoy: <strong style={{ color: colors.success }}>{Number(line.stockActualTotalPrincipal).toLocaleString('es-AR')} kg</strong>
                                                    {line.posicionesActuales?.length > 0 && (
                                                        <> ({line.posicionesActuales.map((p: any) => `${p.posicionCodigo}: ${Number(p.qtyPrincipal).toLocaleString('es-AR')} kg`).join(', ')})</>
                                                    )}
                                                </Typography>
                                                {Number(line.totalConsumidoPrincipal) > 0 && (
                                                    <Typography variant="caption" sx={{ color: colors.danger, fontWeight: 700 }}>
                                                        · Consumido: {Number(line.totalConsumidoPrincipal).toLocaleString('es-AR')} kg ({line.consumos?.length || 0} {line.consumos?.length === 1 ? 'salida' : 'salidas'})
                                                    </Typography>
                                                )}
                                            </Box>
                                        </Paper>
                                    );
                                })}
                            </Box>

                            {/* Nuevas líneas opcionales */}
                            {newLines.length > 0 && (
                                <>
                                    <Divider sx={{ borderColor: colors.border }} />
                                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.2 }}>
                                        <Typography variant="subtitle2" sx={{ fontWeight: 800, color: colors.success }}>
                                            Nuevos materiales a agregar al remito ({newLines.length})
                                        </Typography>
                                        {newLines.map((nl, idx) => (
                                            <Box
                                                key={idx}
                                                sx={{
                                                    display: 'grid',
                                                    gridTemplateColumns: { xs: '1fr', sm: '2fr 1.1fr 1fr 0.8fr 0.8fr auto' },
                                                    gap: 1.2,
                                                    alignItems: 'center',
                                                    p: 1.2,
                                                    borderRadius: 2,
                                                    bgcolor: 'rgba(16, 185, 129, 0.05)',
                                                    border: '1px solid rgba(16, 185, 129, 0.25)',
                                                }}
                                            >
                                                <Autocomplete
                                                    options={availableItems}
                                                    filterOptions={filterItems}
                                                    value={items.find((it: any) => it.id === nl.itemId) || null}
                                                    getOptionLabel={(it: any) => it ? `${it.codigoInterno} - ${it.descripcion}` : ''}
                                                    onChange={(_, val: any) =>
                                                        updateNewLine(idx, {
                                                            itemId: val?.id || '',
                                                            kilosPorCaja: val?.kilosPorCaja ? Number(val.kilosPorCaja) : null,
                                                        })
                                                    }
                                                    renderInput={(params) => (
                                                        <TextField
                                                            {...params}
                                                            label="Material"
                                                            size="small"
                                                            sx={{ '& .MuiInputLabel-root': { color: colors.textDim }, '& .MuiOutlinedInput-root': { bgcolor: colors.inputBg, color: '#fff' } }}
                                                        />
                                                    )}
                                                />
                                                <TextField
                                                    label="Partida / Lote"
                                                    size="small"
                                                    value={nl.lotNumber}
                                                    onChange={(e) => updateNewLine(idx, { lotNumber: e.target.value })}
                                                    sx={{ '& .MuiInputLabel-root': { color: colors.textDim }, '& .MuiOutlinedInput-root': { bgcolor: colors.inputBg, color: '#fff', fontFamily: 'monospace' } }}
                                                />
                                                <TextField
                                                    select
                                                    label="Posición"
                                                    size="small"
                                                    value={nl.posicionId}
                                                    onChange={(e) => updateNewLine(idx, { posicionId: e.target.value })}
                                                    sx={{ '& .MuiInputLabel-root': { color: colors.textDim }, '& .MuiOutlinedInput-root': { bgcolor: colors.inputBg, color: '#fff' } }}
                                                >
                                                    {availablePositions.map((p: any) => (
                                                        <MenuItem key={p.id} value={p.id}>{p.codigo}</MenuItem>
                                                    ))}
                                                </TextField>
                                                <TextField
                                                    label="Kilos"
                                                    type="number"
                                                    size="small"
                                                    value={nl.qtyPrincipal}
                                                    onChange={(e) => updateNewLine(idx, { qtyPrincipal: e.target.value })}
                                                    sx={{ '& .MuiInputLabel-root': { color: colors.textDim }, '& .MuiOutlinedInput-root': { bgcolor: colors.inputBg, color: colors.primary, fontWeight: 700 } }}
                                                />
                                                <TextField
                                                    label="Bultos"
                                                    type="number"
                                                    size="small"
                                                    value={nl.qtySecundaria}
                                                    onChange={(e) => {
                                                        const val = e.target.value;
                                                        const patch: Partial<NewLineState> = { qtySecundaria: val };
                                                        const bultos = parseFloat(val.replace(',', '.'));
                                                        if (Number.isFinite(bultos) && bultos > 0 && nl.kilosPorCaja) {
                                                            patch.qtyPrincipal = (bultos * nl.kilosPorCaja).toFixed(1);
                                                        }
                                                        updateNewLine(idx, patch);
                                                    }}
                                                    sx={{ '& .MuiInputLabel-root': { color: colors.textDim }, '& .MuiOutlinedInput-root': { bgcolor: colors.inputBg, color: colors.success } }}
                                                />
                                                <IconButton size="small" color="error" onClick={() => removeNewLine(idx)}>
                                                    <DeleteIcon fontSize="small" />
                                                </IconButton>
                                            </Box>
                                        ))}
                                    </Box>
                                </>
                            )}

                            {error && (
                                <Alert severity="error" sx={{ bgcolor: 'rgba(239, 68, 68, 0.14)', color: '#fecaca', border: `1px solid ${colors.danger}` }}>
                                    {error}
                                </Alert>
                            )}
                        </>
                    )}
                </DialogContent>

                <DialogActions sx={{ px: 3, py: 2, gap: 1 }}>
                    <Button onClick={onClose} disabled={isSaving} sx={{ color: colors.textDim, fontWeight: 700 }}>
                        Cancelar
                    </Button>
                    <Button
                        variant="contained"
                        onClick={handleSave}
                        disabled={isSaving || isLoadingImpact}
                        startIcon={isSaving ? <CircularProgress size={16} sx={{ color: '#000' }} /> : <SaveIcon />}
                        sx={{
                            bgcolor: colors.primary,
                            color: '#000',
                            fontWeight: 800,
                            borderRadius: 2,
                            '&:hover': { bgcolor: '#d97706' },
                        }}
                    >
                        {isSaving ? 'Guardando...' : 'Guardar Cambios'}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Sub-modal para subdividir una partida */}
            {splitLineTarget && (
                <SubdividirPartidaModal
                    open={Boolean(splitLineTarget)}
                    remitoId={remitoId}
                    remitoNumero={impact?.remito?.numero || ''}
                    lineImpact={splitLineTarget}
                    onClose={() => setSplitLineTarget(null)}
                    onSuccess={(updatedRemito) => {
                        setSplitLineTarget(null);
                        refetchImpact();
                        onSuccess(updatedRemito);
                    }}
                />
            )}
        </>
    );
}
