import { useState, useEffect, useMemo } from 'react';
import {
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Button,
    TextField,
    MenuItem,
    Typography,
    Box,
    Autocomplete,
    IconButton,
    Chip,
    Collapse,
    CircularProgress,
    Divider,
    Tooltip,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import AddIcon from '@mui/icons-material/Add';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import LinkIcon from '@mui/icons-material/Link';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import {
    useCreateItemMutation,
    useUpdateItemMutation,
    useGetItemCategoriesQuery,
    useCreateItemCategoryMutation,
    useGetItemsQuery,
} from '../api/items.api';
import { useGetBoxTypesQuery } from '../api/box-types.api';
import { useGetPartnersQuery } from '../../../config/partners/api/partners.api';
import { useGetDepotsQuery } from '../../deposito/api/deposito.api';
import {
    useGetEquivalenciasByItemQuery,
    useGetArticulosQuery,
    useAsociarItemMutation,
    useDesasociarItemMutation,
} from '../../../desarrollo/api/articulos.api';
import { createSmartFilterOptions, getItemSearchFields } from '../../../../shared/utils/search';

const ROTACIONES = [
    { value: 'ALTA', label: 'Alta', color: '#ef4444' },
    { value: 'MEDIA', label: 'Media', color: '#f59e0b' },
    { value: 'BAJA', label: 'Baja', color: '#64748b' },
    { value: 'TEMPORAL', label: 'Temporal', color: '#8b5cf6' },
];

const UNIDADES_PRINCIPALES = ['KG', 'UN', 'MT', 'PAR', 'DOC', 'LT', 'ROLLO', 'M2'];
const UNIDADES_SECUNDARIAS = ['Cajas', 'Bolsas', 'Conos', 'Bultos', 'Packs', 'Pallets', 'Rollos'];

const TONOS = [
    { value: '', label: 'Sin tono' },
    { value: 'AMARILLO', label: '🟡 Amarillo' },
    { value: 'NARANJA', label: '🟠 Naranja' },
    { value: 'AZUL', label: '🔵 Azul' },
    { value: 'ROJO', label: '🔴 Rojo' },
    { value: 'VERDE', label: '🟢 Verde' },
    { value: 'MARRÓN', label: '🟫 Marrón' },
    { value: 'GRIS', label: '🔘 Gris' },
    { value: 'VIOLETA', label: '🟣 Violeta' },
    { value: 'ROSA', label: '🌸 Rosa' },
    { value: 'CELESTE', label: '🩵 Celeste' },
    { value: 'BLANCO', label: '⬜ Blanco' },
    { value: 'NEGRO', label: '⬛ Negro' },
];

const inputSx = {
    '& .MuiInputLabel-root': {
        color: 'var(--text-muted, #9ca3af)',
        fontSize: '0.82rem',
    },
    '& .MuiInputLabel-root.Mui-focused': {
        color: '#6366f1',
    },
    '& .MuiOutlinedInput-root': {
        bgcolor: 'var(--bg-primary, #0f1117)',
        color: 'var(--text-primary, #f3f4f6)',
        borderRadius: 2,
        fontSize: '0.86rem',
        '& fieldset': {
            borderColor: 'var(--border-color, #2a2d3e)',
        },
        '&:hover fieldset': {
            borderColor: 'var(--border-secondary, #374151)',
        },
        '&.Mui-focused fieldset': {
            borderColor: '#6366f1',
            borderWidth: '1.5px',
        },
    },
    '& .MuiFormHelperText-root': {
        color: 'var(--text-muted, #9ca3af)',
        fontSize: '0.7rem',
        mx: 0.5,
    },
};

const sectionTitleSx = {
    fontSize: '0.7rem',
    fontWeight: 800,
    letterSpacing: '0.07em',
    textTransform: 'uppercase' as const,
    color: 'var(--text-muted, #9ca3af)',
    mb: 1.25,
};

const sectionCardSx = {
    p: 2,
    borderRadius: 2.5,
    bgcolor: 'var(--bg-tertiary, rgba(255,255,255,0.02))',
    border: '1px solid var(--border-color, #2a2d3e)',
};

interface CreateItemDialogProps {
    open: boolean;
    onClose: () => void;
    onSuccess?: (newItem: any) => void;
    initialSupplierId?: string;
    initialSupplierName?: string;
    depositoId?: string;
    editTarget?: any;
}

const buildEmptyForm = (depositoId = '', supplierId = '', supplierName = '') => ({
    codigoInterno: '',
    descripcion: '',
    categoryId: '',
    depositoId,
    rotacion: 'MEDIA',
    stockMinimo: '',
    stockMaximo: '',
    kilosPorCaja: '',
    pesoConoKg: '',
    costoUnitario: '',
    leadTime: '7',
    unidadPrincipal: 'KG',
    unidadSecundaria: '',
    tono: '',
    boxTypeId: '',
    supplierId,
    supplierName,
    observaciones: '',
});

export const CreateItemDialog = ({
    open,
    onClose,
    onSuccess,
    initialSupplierId,
    initialSupplierName,
    depositoId,
    editTarget,
}: CreateItemDialogProps) => {
    const [createItem, { isLoading: isCreating }] = useCreateItemMutation();
    const [updateItem, { isLoading: isUpdating }] = useUpdateItemMutation();
    const isLoading = isCreating || isUpdating;

    const { data: rawDepots = [] } = useGetDepotsQuery();
    const depots = useMemo(() => rawDepots.filter((d: any) => d.activo !== false), [rawDepots]);

    const [form, setForm] = useState(() =>
        buildEmptyForm(editTarget?.category?.depositoId || depositoId || '', initialSupplierId || '', initialSupplierName || ''),
    );

    const [showHiladoSection, setShowHiladoSection] = useState(false);
    const [showPackingSection, setShowPackingSection] = useState(false);

    // Equivalencias con catálogo de artículos (solo en modo edición)
    const [artSearch, setArtSearch] = useState('');
    const [debouncedArtSearch, setDebouncedArtSearch] = useState('');
    const [selectedArticuloToLink, setSelectedArticuloToLink] = useState<any | null>(null);
    const [equivError, setEquivError] = useState('');

    useEffect(() => {
        const t = setTimeout(() => setDebouncedArtSearch(artSearch.trim()), 250);
        return () => clearTimeout(t);
    }, [artSearch]);

    const { data: itemEquivalencias = [], isFetching: loadingEquivs } = useGetEquivalenciasByItemQuery(editTarget?.id || '', {
        skip: !open || !editTarget?.id,
    });

    const { data: articulosSearchRes, isFetching: searchingArticulos } = useGetArticulosQuery(
        { search: debouncedArtSearch, limit: 25 },
        { skip: !open || !editTarget?.id || debouncedArtSearch.length < 2 },
    );
    const articulosOptions = useMemo(() => {
        const list = articulosSearchRes?.items || [];
        const linkedIds = new Set(itemEquivalencias.map((e) => e.articuloId));
        return list.filter((a) => !linkedIds.has(a.id));
    }, [articulosSearchRes, itemEquivalencias]);

    const [asociarItem, { isLoading: isLinking }] = useAsociarItemMutation();
    const [desasociarItem, { isLoading: isUnlinking }] = useDesasociarItemMutation();

    const { data: categories = [], isLoading: isLoadingCats } = useGetItemCategoriesQuery(form.depositoId || '', {
        skip: !form.depositoId,
    });
    const [createCategory] = useCreateItemCategoryMutation();
    const { data: boxTypes = [] } = useGetBoxTypesQuery();
    const { data: rawPartners = [], isLoading: isLoadingPartners } = useGetPartnersQuery({ type: 'SUPPLIER' });
    const partners = useMemo(() => rawPartners.filter((p: any) => p.activo !== false), [rawPartners]);

    const { data: rawAllItems = [] } = useGetItemsQuery({});
    const allItems = useMemo(() => rawAllItems.filter((it: any) => it.activo !== false), [rawAllItems]);

    const [error, setError] = useState('');
    const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
    const [categoryDialogOpen, setCategoryDialogOpen] = useState(false);
    const [newCategoryName, setNewCategoryName] = useState('');
    const [isCreatingCategory, setIsCreatingCategory] = useState(false);

    useEffect(() => {
        if (!open) return;

        const initialDepot =
            editTarget?.category?.depositoId ||
            editTarget?.depositoId ||
            depositoId ||
            (depots.length === 1 ? depots[0].id : '');

        if (editTarget) {
            const hasHiladoData = Boolean(editTarget.pesoConoKg || editTarget.tono);
            const hasPackingData = Boolean(editTarget.kilosPorCaja || editTarget.boxTypeId);
            setForm({
                codigoInterno: editTarget.codigoInterno || '',
                descripcion: editTarget.descripcion || '',
                categoryId: editTarget.categoryId || editTarget.category?.id || '',
                depositoId: initialDepot,
                rotacion: editTarget.rotacion || 'MEDIA',
                stockMinimo: editTarget.stockMinimo != null ? String(editTarget.stockMinimo) : '',
                stockMaximo: editTarget.stockMaximo != null ? String(editTarget.stockMaximo) : '',
                kilosPorCaja: editTarget.kilosPorCaja != null ? String(editTarget.kilosPorCaja) : '',
                pesoConoKg: editTarget.pesoConoKg != null ? String(editTarget.pesoConoKg) : '',
                costoUnitario:
                    editTarget.costoUnitario != null
                        ? String(editTarget.costoUnitario)
                        : editTarget.meta?.costoUnitario != null
                        ? String(editTarget.meta.costoUnitario)
                        : '',
                leadTime: editTarget.leadTime != null ? String(editTarget.leadTime) : '7',
                unidadPrincipal: editTarget.unidadPrincipal || 'KG',
                unidadSecundaria: editTarget.unidadSecundaria || '',
                tono: editTarget.tono || '',
                boxTypeId: editTarget.boxTypeId || editTarget.boxType?.id || '',
                supplierId: editTarget.supplierId || editTarget.supplier?.id || '',
                supplierName: editTarget.supplier?.name || editTarget.supplierName || '',
                observaciones: editTarget.meta?.observaciones || '',
            });
            setShowHiladoSection(hasHiladoData);
            setShowPackingSection(hasPackingData);
        } else {
            const depotObj = depots.find((d: any) => d.id === initialDepot);
            const isHiladoDepot = (depotObj?.nombre || '').toLowerCase().includes('hilado');
            setForm(buildEmptyForm(initialDepot, initialSupplierId || '', initialSupplierName || ''));
            setShowHiladoSection(isHiladoDepot);
            setShowPackingSection(false);
        }

        setError('');
        setEquivError('');
        setFieldErrors({});
        setArtSearch('');
        setSelectedArticuloToLink(null);
    }, [open, initialSupplierId, initialSupplierName, editTarget, depositoId, depots]);

    const handleCreateCategorySubmit = async () => {
        if (!newCategoryName.trim() || !form.depositoId) return;
        setIsCreatingCategory(true);
        try {
            const res = await createCategory({ nombre: newCategoryName.trim(), depositoId: form.depositoId }).unwrap();
            setForm((prev) => ({ ...prev, categoryId: res.id }));
            setNewCategoryName('');
            setCategoryDialogOpen(false);
        } catch (e: any) {
            alert(e?.data?.message || e?.message || 'Error al crear la categoría');
        } finally {
            setIsCreatingCategory(false);
        }
    };

    const handleLinkArticulo = async () => {
        if (!editTarget?.id || !selectedArticuloToLink?.id) return;
        setEquivError('');
        try {
            await asociarItem({
                articuloId: selectedArticuloToLink.id,
                itemId: editTarget.id,
            }).unwrap();
            setSelectedArticuloToLink(null);
            setArtSearch('');
        } catch (e: any) {
            setEquivError(e?.data?.message || e?.message || 'No se pudo vincular el artículo');
        }
    };

    const handleUnlinkArticulo = async (equivId: string) => {
        setEquivError('');
        try {
            await desasociarItem(equivId).unwrap();
        } catch (e: any) {
            setEquivError(e?.data?.message || e?.message || 'No se pudo desvincular el artículo');
        }
    };

    const handleSave = async () => {
        const errors: Record<string, string> = {};
        if (!form.depositoId) {
            errors.depositoId = 'Seleccioná un depósito';
        }
        if (!form.codigoInterno.trim()) {
            errors.codigoInterno = 'Ingresá el código interno';
        } else {
            const isDuplicate = rawAllItems.some(
                (item: any) =>
                    item.codigoInterno.trim().toLowerCase() === form.codigoInterno.trim().toLowerCase() &&
                    (!editTarget || item.id !== editTarget.id),
            );
            if (isDuplicate) {
                errors.codigoInterno = 'Este código interno ya está registrado';
            }
        }
        if (!form.descripcion.trim()) {
            errors.descripcion = 'Ingresá la descripción';
        }
        if (!form.categoryId && categories.length > 0) {
            errors.categoryId = 'Seleccioná una categoría';
        }
        if (!form.unidadPrincipal.trim()) {
            errors.unidadPrincipal = 'Ingresá la unidad principal';
        }

        if (Object.keys(errors).length > 0) {
            setFieldErrors(errors);
            return;
        }

        setFieldErrors({});
        setError('');
        try {
            const { depositoId: _, ...rest } = form;
            const toNumOrNull = (v: string) => (v.trim() !== '' ? Number(v) : null);

            const dto: Record<string, any> = {
                ...rest,
                codigoInterno: form.codigoInterno.trim(),
                descripcion: form.descripcion.trim(),
                unidadPrincipal: form.unidadPrincipal.trim(),
                unidadSecundaria: form.unidadSecundaria.trim() || null,
                stockMinimo: toNumOrNull(form.stockMinimo),
                stockMaximo: toNumOrNull(form.stockMaximo),
                kilosPorCaja: toNumOrNull(form.kilosPorCaja),
                pesoConoKg: toNumOrNull(form.pesoConoKg),
                costoUnitario: form.costoUnitario.trim() !== '' ? Number(form.costoUnitario) : 0,
                leadTime: form.leadTime.trim() !== '' ? Number(form.leadTime) : 7,
                observaciones: form.observaciones.trim() || null,
            };

            let result;
            if (editTarget) {
                result = await updateItem({ id: editTarget.id, data: dto }).unwrap();
            } else {
                result = await createItem(dto).unwrap();
            }

            if (onSuccess) onSuccess(result);
            onClose();
            setForm(buildEmptyForm(depositoId || ''));
        } catch (err: any) {
            setError(err?.data?.message || err?.message || 'Error al guardar el material');
        }
    };

    const conversionLabel =
        form.unidadPrincipal && form.unidadSecundaria
            ? `${form.unidadPrincipal} por ${form.unidadSecundaria}`
            : 'Cant. por bulto / empaque';

    return (
        <>
            <Dialog
                open={open}
                onClose={onClose}
                fullWidth
                maxWidth="md"
                PaperProps={{
                    sx: {
                        bgcolor: 'var(--bg-secondary, #1a1d2e)',
                        color: 'var(--text-primary, #f3f4f6)',
                        border: '1px solid var(--border-color, #2a2d3e)',
                        borderRadius: { xs: 0, sm: 3 },
                        m: { xs: 0, sm: 2 },
                        maxHeight: { xs: '100vh', sm: '92vh' },
                        boxShadow: '0 24px 64px rgba(0,0,0,0.45)',
                    },
                }}
            >
                {/* Header */}
                <DialogTitle
                    sx={{
                        px: 3,
                        py: 2,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        borderBottom: '1px solid var(--border-color, #2a2d3e)',
                    }}
                >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        <Box
                            sx={{
                                width: 38,
                                height: 38,
                                borderRadius: 2,
                                bgcolor: 'rgba(99, 102, 241, 0.14)',
                                border: '1px solid rgba(99, 102, 241, 0.28)',
                                color: '#6366f1',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                            }}
                        >
                            <Inventory2OutlinedIcon sx={{ fontSize: 20 }} />
                        </Box>
                        <Box>
                            <Typography variant="h6" sx={{ fontWeight: 800, color: 'var(--text-primary, #f3f4f6)', lineHeight: 1.2, fontSize: '1.05rem' }}>
                                {editTarget ? 'Editar Ficha de Material' : 'Nuevo Material'}
                            </Typography>
                            <Typography variant="caption" sx={{ color: 'var(--text-muted, #9ca3af)' }}>
                                {editTarget
                                    ? `Código ${editTarget.codigoInterno} · Configuración general, unidades y equivalencias`
                                    : 'Registrá un material para cualquier depósito (hilados, insumos, intermedios o terminados)'}
                            </Typography>
                        </Box>
                    </Box>
                    <IconButton onClick={onClose} size="small" sx={{ color: 'var(--text-muted, #9ca3af)' }}>
                        <CloseIcon fontSize="small" />
                    </IconButton>
                </DialogTitle>

                <DialogContent sx={{ px: 3, py: 2.5, display: 'flex', flexDirection: 'column', gap: 2.2 }}>
                    {/* Copiar de existente (solo al crear) */}
                    {!editTarget && (
                        <Autocomplete
                            size="small"
                            options={allItems}
                            getOptionLabel={(option: any) => `${option.codigoInterno} — ${option.descripcion}`}
                            isOptionEqualToValue={(option: any, value: any) => option?.id === value?.id}
                            filterOptions={createSmartFilterOptions(getItemSearchFields)}
                            autoHighlight
                            openOnFocus
                            selectOnFocus
                            handleHomeEndKeys
                            onChange={(_, newValue) => {
                                if (!newValue) return;
                                const targetDepotId = depositoId || newValue.category?.depositoId || '';
                                const sameDepot = !depositoId || newValue.category?.depositoId === depositoId;
                                setForm({
                                    codigoInterno: newValue.codigoInterno || '',
                                    descripcion: newValue.descripcion || '',
                                    categoryId: sameDepot ? newValue.categoryId || '' : '',
                                    depositoId: targetDepotId,
                                    rotacion: newValue.rotacion || 'MEDIA',
                                    stockMinimo: newValue.stockMinimo != null ? String(newValue.stockMinimo) : '',
                                    stockMaximo: newValue.stockMaximo != null ? String(newValue.stockMaximo) : '',
                                    kilosPorCaja: newValue.kilosPorCaja != null ? String(newValue.kilosPorCaja) : '',
                                    pesoConoKg: newValue.pesoConoKg != null ? String(newValue.pesoConoKg) : '',
                                    costoUnitario: newValue.costoUnitario != null ? String(newValue.costoUnitario) : '',
                                    leadTime: newValue.leadTime != null ? String(newValue.leadTime) : '7',
                                    unidadPrincipal: newValue.unidadPrincipal || 'KG',
                                    unidadSecundaria: newValue.unidadSecundaria || '',
                                    tono: newValue.tono || '',
                                    boxTypeId: newValue.boxTypeId || '',
                                    supplierId: newValue.supplierId || '',
                                    supplierName: newValue.supplier?.name || '',
                                    observaciones: newValue.meta?.observaciones || '',
                                });
                            }}
                            renderInput={(params) => (
                                <TextField
                                    {...params}
                                    label="Copiar datos de un material existente (Opcional)"
                                    placeholder="Buscar por código o descripción..."
                                    sx={inputSx}
                                />
                            )}
                        />
                    )}

                    {/* SECCIÓN 1: Identificación */}
                    <Box sx={sectionCardSx}>
                        <Typography sx={sectionTitleSx}>1. Identificación</Typography>
                        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.8 }}>
                            <TextField
                                select
                                size="small"
                                label="Depósito *"
                                fullWidth
                                value={form.depositoId}
                                disabled={!!depositoId}
                                onChange={(e) => {
                                    setForm({ ...form, depositoId: e.target.value, categoryId: '' });
                                    setFieldErrors((prev) => ({ ...prev, depositoId: '' }));
                                }}
                                error={!!fieldErrors.depositoId}
                                helperText={fieldErrors.depositoId}
                                sx={inputSx}
                            >
                                <MenuItem value="" disabled>
                                    Seleccione un depósito...
                                </MenuItem>
                                {depots.map((d: any) => (
                                    <MenuItem key={d.id} value={d.id}>
                                        {d.nombre}
                                    </MenuItem>
                                ))}
                            </TextField>

                            <TextField
                                size="small"
                                label="Código Interno *"
                                fullWidth
                                value={form.codigoInterno}
                                onChange={(e) => {
                                    setForm({ ...form, codigoInterno: e.target.value });
                                    setFieldErrors((prev) => ({ ...prev, codigoInterno: '' }));
                                }}
                                error={!!fieldErrors.codigoInterno}
                                helperText={fieldErrors.codigoInterno}
                                sx={inputSx}
                            />

                            <Box sx={{ gridColumn: { xs: 'span 1', sm: 'span 2' } }}>
                                <TextField
                                    size="small"
                                    label="Descripción *"
                                    fullWidth
                                    value={form.descripcion}
                                    onChange={(e) => {
                                        setForm({ ...form, descripcion: e.target.value });
                                        setFieldErrors((prev) => ({ ...prev, descripcion: '' }));
                                    }}
                                    error={!!fieldErrors.descripcion}
                                    helperText={fieldErrors.descripcion}
                                    sx={inputSx}
                                />
                            </Box>

                            <Box sx={{ gridColumn: { xs: 'span 1', sm: 'span 2' }, display: 'flex', gap: 1, alignItems: 'flex-start' }}>
                                <Autocomplete
                                    size="small"
                                    value={
                                        categories.find((c: any) => c.id === form.categoryId) ||
                                        (editTarget?.category?.id === form.categoryId ? editTarget.category : null) ||
                                        null
                                    }
                                    onChange={(_, newValue) => {
                                        setForm({ ...form, categoryId: newValue?.id || '' });
                                        setFieldErrors((prev) => ({ ...prev, categoryId: '' }));
                                    }}
                                    options={categories}
                                    getOptionLabel={(option) => option.nombre || ''}
                                    isOptionEqualToValue={(option: any, value: any) => option?.id === value?.id}
                                    filterOptions={createSmartFilterOptions((c: any) => [c.nombre])}
                                    autoHighlight
                                    openOnFocus
                                    selectOnFocus
                                    handleHomeEndKeys
                                    loading={isLoadingCats}
                                    sx={{ flex: 1 }}
                                    renderInput={(params) => (
                                        <TextField
                                            {...params}
                                            label="Categoría *"
                                            placeholder="Seleccionar categoría..."
                                            error={!!fieldErrors.categoryId}
                                            helperText={fieldErrors.categoryId}
                                            sx={inputSx}
                                        />
                                    )}
                                />
                                <Tooltip title="Crear nueva categoría en este depósito">
                                    <span>
                                        <IconButton
                                            onClick={() => setCategoryDialogOpen(true)}
                                            disabled={!form.depositoId}
                                            sx={{
                                                height: 40,
                                                width: 40,
                                                borderRadius: 2,
                                                bgcolor: 'rgba(99, 102, 241, 0.12)',
                                                border: '1px solid rgba(99, 102, 241, 0.3)',
                                                color: '#6366f1',
                                                '&:hover': { bgcolor: 'rgba(99, 102, 241, 0.22)' },
                                            }}
                                        >
                                            <AddIcon fontSize="small" />
                                        </IconButton>
                                    </span>
                                </Tooltip>
                            </Box>

                            <Box sx={{ gridColumn: { xs: 'span 1', sm: 'span 2' } }}>
                                <TextField
                                    size="small"
                                    label="Observaciones del material (Opcional)"
                                    placeholder="Notas técnicas, uso, cuidados de almacenamiento..."
                                    fullWidth
                                    multiline
                                    minRows={2}
                                    maxRows={4}
                                    value={form.observaciones}
                                    onChange={(e) => setForm({ ...form, observaciones: e.target.value })}
                                    sx={inputSx}
                                />
                            </Box>
                        </Box>
                    </Box>

                    {/* SECCIÓN 2: Unidades y Stock */}
                    <Box sx={sectionCardSx}>
                        <Typography sx={sectionTitleSx}>2. Unidades y Control de Stock</Typography>
                        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.8 }}>
                            <Autocomplete
                                freeSolo
                                size="small"
                                options={UNIDADES_PRINCIPALES}
                                value={form.unidadPrincipal}
                                onInputChange={(_, val) => {
                                    setForm((prev) => ({ ...prev, unidadPrincipal: val }));
                                    setFieldErrors((prev) => ({ ...prev, unidadPrincipal: '' }));
                                }}
                                renderInput={(params) => (
                                    <TextField
                                        {...params}
                                        label="Unidad Principal *"
                                        placeholder="Ej: KG, UN, MT, PAR, LT..."
                                        error={!!fieldErrors.unidadPrincipal}
                                        helperText={fieldErrors.unidadPrincipal || 'Unidad en la que se mide el stock'}
                                        sx={inputSx}
                                    />
                                )}
                            />

                            <Autocomplete
                                freeSolo
                                size="small"
                                options={UNIDADES_SECUNDARIAS}
                                value={form.unidadSecundaria}
                                onInputChange={(_, val) => setForm((prev) => ({ ...prev, unidadSecundaria: val }))}
                                renderInput={(params) => (
                                    <TextField
                                        {...params}
                                        label="Unidad Secundaria / Bulto (Opcional)"
                                        placeholder="Ej: Cajas, Bolsas, Packs, Conos..."
                                        helperText="Dejalo vacío si este material no se agrupa en bultos"
                                        sx={inputSx}
                                    />
                                )}
                            />

                            <Box sx={{ gridColumn: { xs: 'span 1', sm: 'span 2' }, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' }, gap: 1.8 }}>
                                <TextField
                                    size="small"
                                    label={`Stock Mínimo (${form.unidadPrincipal || 'un'})`}
                                    type="number"
                                    fullWidth
                                    placeholder="Ej: 100"
                                    value={form.stockMinimo}
                                    onChange={(e) => setForm({ ...form, stockMinimo: e.target.value })}
                                    sx={inputSx}
                                />
                                <TextField
                                    size="small"
                                    label={`Stock Máximo (${form.unidadPrincipal || 'un'})`}
                                    type="number"
                                    fullWidth
                                    value={form.stockMaximo}
                                    onChange={(e) => setForm({ ...form, stockMaximo: e.target.value })}
                                    sx={inputSx}
                                />
                                <TextField
                                    select
                                    size="small"
                                    label="Rotación"
                                    fullWidth
                                    value={form.rotacion}
                                    onChange={(e) => setForm({ ...form, rotacion: e.target.value })}
                                    sx={inputSx}
                                >
                                    {ROTACIONES.map((rot) => (
                                        <MenuItem key={rot.value} value={rot.value}>
                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                                <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: rot.color }} />
                                                <span>{rot.label}</span>
                                            </Box>
                                        </MenuItem>
                                    ))}
                                </TextField>
                            </Box>
                        </Box>
                    </Box>

                    {/* SECCIÓN 3: Proveedor y Compras */}
                    <Box sx={sectionCardSx}>
                        <Typography sx={sectionTitleSx}>3. Proveedor y Compras</Typography>
                        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '2fr 1fr 1fr' }, gap: 1.8 }}>
                            <Autocomplete
                                size="small"
                                options={partners}
                                getOptionLabel={(option: any) => `${option.name} ${option.taxId ? `(${option.taxId})` : ''}`}
                                isOptionEqualToValue={(option: any, value: any) => option?.id === value?.id}
                                filterOptions={createSmartFilterOptions((p: any) => [p.name, p.taxId])}
                                autoHighlight
                                openOnFocus
                                selectOnFocus
                                handleHomeEndKeys
                                value={
                                    partners.find((p: any) => p.id === form.supplierId) ||
                                    (editTarget?.supplier?.id === form.supplierId ? editTarget.supplier : null) ||
                                    null
                                }
                                loading={isLoadingPartners}
                                onChange={(_, newValue) => {
                                    setForm({
                                        ...form,
                                        supplierId: newValue?.id || '',
                                        supplierName: newValue?.name || '',
                                    });
                                }}
                                renderInput={(params) => (
                                    <TextField
                                        {...params}
                                        label="Proveedor Principal"
                                        placeholder="Seleccionar proveedor..."
                                        fullWidth
                                        sx={inputSx}
                                    />
                                )}
                            />

                            <TextField
                                size="small"
                                label="Costo Unit. (USD)"
                                type="number"
                                fullWidth
                                helperText={`Por ${form.unidadPrincipal || 'unidad'}`}
                                value={form.costoUnitario}
                                onChange={(e) => setForm({ ...form, costoUnitario: e.target.value })}
                                sx={inputSx}
                            />

                            <TextField
                                size="small"
                                label="Lead Time (días)"
                                type="number"
                                fullWidth
                                helperText="Reposición"
                                value={form.leadTime}
                                onChange={(e) => setForm({ ...form, leadTime: e.target.value })}
                                sx={inputSx}
                            />
                        </Box>
                    </Box>

                    {/* SECCIÓN 4: Equivalencias con Catálogo de Artículos (en edición) */}
                    {editTarget?.id && (
                        <Box sx={sectionCardSx}>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.25 }}>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8 }}>
                                    <LinkIcon sx={{ fontSize: 16, color: '#6366f1' }} />
                                    <Typography sx={{ ...sectionTitleSx, mb: 0 }}>
                                        4. Códigos Equivalentes del Catálogo ({itemEquivalencias.length})
                                    </Typography>
                                </Box>
                                {loadingEquivs && <CircularProgress size={14} sx={{ color: '#6366f1' }} />}
                            </Box>

                            <Typography variant="caption" sx={{ color: 'var(--text-muted, #9ca3af)', display: 'block', mb: 1.5 }}>
                                Vinculá este material físico con códigos de artículos / componentes del sistema (BOM, TOTVS o SUSI).
                            </Typography>

                            {itemEquivalencias.length > 0 ? (
                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.8, mb: 1.5 }}>
                                    {itemEquivalencias.map((eq) => (
                                        <Box
                                            key={eq.id}
                                            sx={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                gap: 1,
                                                px: 1.4,
                                                py: 0.9,
                                                borderRadius: 2,
                                                bgcolor: 'var(--bg-primary, #0f1117)',
                                                border: '1px solid var(--border-color, #2a2d3e)',
                                            }}
                                        >
                                            <Box sx={{ minWidth: 0, flex: 1 }}>
                                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8, flexWrap: 'wrap' }}>
                                                    <Typography variant="body2" sx={{ fontWeight: 800, color: '#6366f1', fontSize: '0.8rem' }}>
                                                        {eq.codigoArticulo}
                                                    </Typography>
                                                    {eq.articulo?.codigoSusi && (
                                                        <Chip
                                                            size="small"
                                                            label={`SUSI: ${eq.articulo.codigoSusi}`}
                                                            sx={{
                                                                height: 18,
                                                                fontSize: '0.65rem',
                                                                fontWeight: 700,
                                                                bgcolor: 'rgba(99, 102, 241, 0.14)',
                                                                color: 'var(--text-accent, #a5b4fc)',
                                                            }}
                                                        />
                                                    )}
                                                    {eq.esPrincipal && (
                                                        <Chip
                                                            size="small"
                                                            label="Principal"
                                                            sx={{
                                                                height: 18,
                                                                fontSize: '0.64rem',
                                                                fontWeight: 700,
                                                                bgcolor: 'rgba(16, 185, 129, 0.14)',
                                                                color: '#10b981',
                                                            }}
                                                        />
                                                    )}
                                                </Box>
                                                {eq.articulo?.descripcion && (
                                                    <Typography
                                                        variant="caption"
                                                        sx={{
                                                            color: 'var(--text-muted, #9ca3af)',
                                                            display: 'block',
                                                            whiteSpace: 'nowrap',
                                                            overflow: 'hidden',
                                                            textOverflow: 'ellipsis',
                                                        }}
                                                    >
                                                        {eq.articulo.descripcion}
                                                    </Typography>
                                                )}
                                            </Box>
                                            <Tooltip title="Desvincular equivalencia">
                                                <IconButton
                                                    size="small"
                                                    disabled={isUnlinking}
                                                    onClick={() => handleUnlinkArticulo(eq.id)}
                                                    sx={{
                                                        color: 'var(--text-muted, #9ca3af)',
                                                        '&:hover': { color: '#ef4444', bgcolor: 'rgba(239, 68, 68, 0.1)' },
                                                    }}
                                                >
                                                    <DeleteOutlineIcon fontSize="small" />
                                                </IconButton>
                                            </Tooltip>
                                        </Box>
                                    ))}
                                </Box>
                            ) : (
                                <Box
                                    sx={{
                                        px: 1.5,
                                        py: 1,
                                        mb: 1.5,
                                        borderRadius: 2,
                                        border: '1px dashed var(--border-color, #2a2d3e)',
                                        color: 'var(--text-muted, #9ca3af)',
                                        fontSize: '0.78rem',
                                    }}
                                >
                                    Sin códigos equivalentes vinculados todavía.
                                </Box>
                            )}

                            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                                <Autocomplete
                                    size="small"
                                    fullWidth
                                    options={articulosOptions}
                                    loading={searchingArticulos}
                                    value={selectedArticuloToLink}
                                    inputValue={artSearch}
                                    onInputChange={(_, val) => setArtSearch(val)}
                                    onChange={(_, val) => setSelectedArticuloToLink(val)}
                                    getOptionLabel={(opt: any) =>
                                        `${opt.codigo}${opt.codigoSusi ? ` [SUSI: ${opt.codigoSusi}]` : ''} — ${opt.descripcion}`
                                    }
                                    isOptionEqualToValue={(opt: any, val: any) => opt?.id === val?.id}
                                    filterOptions={(x) => x}
                                    noOptionsText={
                                        debouncedArtSearch.length < 2
                                            ? 'Escribí al menos 2 caracteres para buscar...'
                                            : 'Sin resultados en el catálogo'
                                    }
                                    renderInput={(params) => (
                                        <TextField
                                            {...params}
                                            label="Agregar código equivalente"
                                            placeholder="Buscar artículo por código, SUSI o descripción..."
                                            sx={inputSx}
                                        />
                                    )}
                                />
                                <Button
                                    variant="contained"
                                    size="small"
                                    disabled={!selectedArticuloToLink || isLinking}
                                    onClick={handleLinkArticulo}
                                    sx={{
                                        height: 40,
                                        px: 2,
                                        borderRadius: 2,
                                        fontWeight: 700,
                                        textTransform: 'none',
                                        bgcolor: '#6366f1',
                                        color: '#fff',
                                        whiteSpace: 'nowrap',
                                        '&:hover': { bgcolor: '#4f46e5' },
                                    }}
                                >
                                    {isLinking ? 'Vinculando...' : 'Vincular'}
                                </Button>
                            </Box>
                            {equivError && (
                                <Typography variant="caption" color="error" sx={{ display: 'block', mt: 0.8, fontWeight: 600 }}>
                                    {equivError}
                                </Typography>
                            )}
                        </Box>
                    )}

                    {/* SECCIONES OPCIONALES COLAPSABLES: Empaque + Hilado/Producción */}
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.2 }}>
                        {/* Acordeón Empaque / Conversión */}
                        <Box sx={{ borderRadius: 2.5, border: '1px solid var(--border-color, #2a2d3e)', overflow: 'hidden' }}>
                            <Box
                                onClick={() => setShowPackingSection((v) => !v)}
                                sx={{
                                    px: 2,
                                    py: 1.2,
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    cursor: 'pointer',
                                    bgcolor: 'var(--bg-tertiary, rgba(255,255,255,0.02))',
                                    '&:hover': { bgcolor: 'var(--bg-hover-dynamic, rgba(255,255,255,0.04))' },
                                }}
                            >
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <Typography sx={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-primary, #f3f4f6)' }}>
                                        Empaque y Conversión (Opcional)
                                    </Typography>
                                    {(form.kilosPorCaja || form.boxTypeId) && (
                                        <Chip
                                            size="small"
                                            label="Configurado"
                                            sx={{ height: 18, fontSize: '0.62rem', fontWeight: 700, bgcolor: 'rgba(99, 102, 241, 0.14)', color: '#6366f1' }}
                                        />
                                    )}
                                </Box>
                                {showPackingSection ? (
                                    <ExpandLessIcon fontSize="small" sx={{ color: 'var(--text-muted, #9ca3af)' }} />
                                ) : (
                                    <ExpandMoreIcon fontSize="small" sx={{ color: 'var(--text-muted, #9ca3af)' }} />
                                )}
                            </Box>
                            <Collapse in={showPackingSection}>
                                <Divider sx={{ borderColor: 'var(--border-color, #2a2d3e)' }} />
                                <Box sx={{ p: 2, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.8 }}>
                                    <TextField
                                        size="small"
                                        label={conversionLabel}
                                        type="number"
                                        fullWidth
                                        placeholder="Ej: 25"
                                        helperText="Solo referencial para autocompletar bultos en remitos y movimientos"
                                        value={form.kilosPorCaja}
                                        onChange={(e) => setForm({ ...form, kilosPorCaja: e.target.value })}
                                        sx={inputSx}
                                    />
                                    <Autocomplete
                                        size="small"
                                        options={boxTypes}
                                        getOptionLabel={(option) => option.nombre}
                                        isOptionEqualToValue={(option: any, value: any) => option?.id === value?.id}
                                        filterOptions={createSmartFilterOptions((bt: any) => [bt.nombre])}
                                        autoHighlight
                                        openOnFocus
                                        selectOnFocus
                                        handleHomeEndKeys
                                        value={boxTypes.find((bt: any) => bt.id === form.boxTypeId) || null}
                                        onChange={(_, newValue) => setForm({ ...form, boxTypeId: newValue?.id || '' })}
                                        renderInput={(params) => (
                                            <TextField
                                                {...params}
                                                label="Tipo de Embalaje (para cálculo de m³)"
                                                placeholder="Seleccionar embalaje..."
                                                sx={inputSx}
                                            />
                                        )}
                                    />
                                </Box>
                            </Collapse>
                        </Box>

                        {/* Acordeón Hilado / Producción */}
                        <Box sx={{ borderRadius: 2.5, border: '1px solid var(--border-color, #2a2d3e)', overflow: 'hidden' }}>
                            <Box
                                onClick={() => setShowHiladoSection((v) => !v)}
                                sx={{
                                    px: 2,
                                    py: 1.2,
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    cursor: 'pointer',
                                    bgcolor: 'var(--bg-tertiary, rgba(255,255,255,0.02))',
                                    '&:hover': { bgcolor: 'var(--bg-hover-dynamic, rgba(255,255,255,0.04))' },
                                }}
                            >
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <Typography sx={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-primary, #f3f4f6)' }}>
                                        Datos de Hilado / Tejeduría (Opcional)
                                    </Typography>
                                    {(form.pesoConoKg || form.tono) && (
                                        <Chip
                                            size="small"
                                            label="Configurado"
                                            sx={{ height: 18, fontSize: '0.62rem', fontWeight: 700, bgcolor: 'rgba(16, 185, 129, 0.14)', color: '#10b981' }}
                                        />
                                    )}
                                </Box>
                                {showHiladoSection ? (
                                    <ExpandLessIcon fontSize="small" sx={{ color: 'var(--text-muted, #9ca3af)' }} />
                                ) : (
                                    <ExpandMoreIcon fontSize="small" sx={{ color: 'var(--text-muted, #9ca3af)' }} />
                                )}
                            </Box>
                            <Collapse in={showHiladoSection}>
                                <Divider sx={{ borderColor: 'var(--border-color, #2a2d3e)' }} />
                                <Box sx={{ p: 2, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 1.8 }}>
                                    <TextField
                                        size="small"
                                        label="Peso por Cono (kg)"
                                        type="number"
                                        fullWidth
                                        helperText="Usado por Producción para calcular conos a preparar"
                                        value={form.pesoConoKg}
                                        onChange={(e) => setForm({ ...form, pesoConoKg: e.target.value })}
                                        sx={inputSx}
                                    />
                                    <TextField
                                        select
                                        size="small"
                                        label="Tono (solo hilados)"
                                        fullWidth
                                        value={form.tono}
                                        onChange={(e) => setForm({ ...form, tono: e.target.value })}
                                        sx={inputSx}
                                    >
                                        {TONOS.map((t) => (
                                            <MenuItem key={t.value} value={t.value}>
                                                {t.label}
                                            </MenuItem>
                                        ))}
                                    </TextField>
                                </Box>
                            </Collapse>
                        </Box>
                    </Box>

                    {error && (
                        <Box
                            sx={{
                                p: 1.5,
                                borderRadius: 2,
                                bgcolor: 'rgba(239, 68, 68, 0.1)',
                                border: '1px solid rgba(239, 68, 68, 0.3)',
                            }}
                        >
                            <Typography color="error" variant="caption" sx={{ fontWeight: 700 }}>
                                {error}
                            </Typography>
                        </Box>
                    )}
                </DialogContent>

                <DialogActions
                    sx={{
                        px: 3,
                        py: 2,
                        borderTop: '1px solid var(--border-color, #2a2d3e)',
                        justifyContent: 'flex-end',
                        gap: 1.2,
                    }}
                >
                    <Button
                        onClick={onClose}
                        sx={{
                            color: 'var(--text-muted, #9ca3af)',
                            fontWeight: 700,
                            textTransform: 'none',
                            borderRadius: 2,
                        }}
                    >
                        Cancelar
                    </Button>
                    <Button
                        onClick={handleSave}
                        variant="contained"
                        disableElevation
                        disabled={isLoading || !form.descripcion.trim()}
                        sx={{
                            bgcolor: '#6366f1',
                            color: '#fff',
                            fontWeight: 800,
                            px: 3,
                            borderRadius: 2,
                            textTransform: 'none',
                            '&:hover': { bgcolor: '#4f46e5' },
                        }}
                    >
                        {isLoading ? (editTarget ? 'Guardando...' : 'Creando...') : editTarget ? 'Guardar Cambios' : 'Crear Material'}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Subdialog Nueva Categoría */}
            <Dialog
                open={categoryDialogOpen}
                onClose={() => setCategoryDialogOpen(false)}
                maxWidth="xs"
                fullWidth
                PaperProps={{
                    sx: {
                        bgcolor: 'var(--bg-secondary, #1a1d2e)',
                        color: 'var(--text-primary, #f3f4f6)',
                        border: '1px solid var(--border-color, #2a2d3e)',
                        borderRadius: 3,
                    },
                }}
            >
                <DialogTitle sx={{ fontWeight: 800, fontSize: '1rem' }}>Nueva Categoría de Material</DialogTitle>
                <DialogContent>
                    <Typography variant="body2" sx={{ color: 'var(--text-muted, #9ca3af)', mb: 2, fontSize: '0.82rem' }}>
                        Ingresá el nombre de la nueva categoría para este depósito.
                    </Typography>
                    <TextField
                        autoFocus
                        size="small"
                        label="Nombre de Categoría"
                        fullWidth
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && newCategoryName.trim() && !isCreatingCategory) {
                                handleCreateCategorySubmit();
                            }
                        }}
                        sx={inputSx}
                    />
                </DialogContent>
                <DialogActions sx={{ px: 3, pb: 2 }}>
                    <Button onClick={() => setCategoryDialogOpen(false)} sx={{ color: 'var(--text-muted, #9ca3af)', textTransform: 'none' }}>
                        Cancelar
                    </Button>
                    <Button
                        onClick={handleCreateCategorySubmit}
                        disabled={isCreatingCategory || !newCategoryName.trim()}
                        variant="contained"
                        disableElevation
                        sx={{ bgcolor: '#6366f1', color: '#fff', fontWeight: 700, borderRadius: 2, textTransform: 'none', '&:hover': { bgcolor: '#4f46e5' } }}
                    >
                        {isCreatingCategory ? 'Creando...' : 'Crear'}
                    </Button>
                </DialogActions>
            </Dialog>
        </>
    );
};
