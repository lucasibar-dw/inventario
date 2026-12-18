import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Box,
    Typography,
    Button,
    TextField,
    Paper,
    Autocomplete,
    IconButton,
    Chip,
    Grid,
    MenuItem,
    Divider,
    Tooltip,
    Switch,
} from '@mui/material';
import { Spinner, useIsMobile } from '../../shared/ui';
import { createSmartFilterOptions } from '../../shared/utils/search';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import SendIcon from '@mui/icons-material/Send';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import HistoryIcon from '@mui/icons-material/History';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import PauseCircleOutlineIcon from '@mui/icons-material/PauseCircleOutline';
import CheckIcon from '@mui/icons-material/Check';
import {
    useGetPlantsQuery,
    useGetMachineTypesQuery,
    useGetMachinesQuery,
    useCreateMachineChangesBulkMutation,
} from '../../entities/maintenance/api/maintenance.api';
import { CHANGE_TYPES, CHANGE_TYPE_COLORS } from '../../features/maintenance/constants/maintenanceConstants';

interface PendingChange {
    id: string;
    machineId: string;
    machineLabel: string;
    changeTypes: string[];
    startTime: string;
    endTime: string | null;
    observation: string;
    generatedBy: string;
}

const themeTokens = {
    accent: '#f59e0b',
    accentHover: '#d97706',
    accentTextOnFill: '#000000',
    accentSoft: 'rgba(245, 158, 11, 0.12)',
    accentBorder: 'rgba(245, 158, 11, 0.32)',
    bgPrimary: 'var(--bg-primary, #0f1117)',
    bgSurface: 'var(--bg-hover-row, rgba(255, 255, 255, 0.03))',
    bgSubtle: 'var(--bg-alt-row, rgba(255, 255, 255, 0.02))',
    bgHover: 'var(--bg-hover-dynamic, rgba(255, 255, 255, 0.05))',
    inputBg: 'var(--bg-action-btn, rgba(255, 255, 255, 0.05))',
    border: 'var(--border-dynamic-transparent, rgba(255, 255, 255, 0.08))',
    borderStrong: 'var(--border-dynamic-transparent-strong, rgba(255, 255, 255, 0.16))',
    text: 'var(--text-primary, #f3f4f6)',
    textSecondary: 'var(--text-secondary, #d1d5db)',
    textMuted: 'var(--text-muted, #9ca3af)',
    success: '#10b981',
    successHover: '#059669',
    successSoft: 'rgba(16, 185, 129, 0.14)',
    successBorder: 'rgba(16, 185, 129, 0.32)',
    ongoing: '#38bdf8',
    ongoingSoft: 'rgba(56, 189, 248, 0.12)',
    ongoingBorder: 'rgba(56, 189, 248, 0.34)',
    danger: '#ef4444',
    dangerSoft: 'rgba(239, 68, 68, 0.12)',
    dangerBorder: 'rgba(239, 68, 68, 0.3)',
};

const fieldSx = {
    '& .MuiInputLabel-root': { color: themeTokens.textMuted, fontSize: '0.82rem' },
    '& .MuiInputLabel-root.Mui-focused': { color: themeTokens.accent },
    '& .MuiOutlinedInput-root': {
        bgcolor: themeTokens.inputBg,
        color: themeTokens.text,
        borderRadius: 2,
        fontSize: '0.86rem',
        '& fieldset': { borderColor: themeTokens.border },
        '&:hover fieldset': { borderColor: themeTokens.borderStrong },
        '&.Mui-focused fieldset': { borderColor: themeTokens.accent },
    },
    '& .MuiSvgIcon-root': { color: themeTokens.textMuted },
    '& .MuiFormHelperText-root': { color: themeTokens.textMuted, fontSize: '0.72rem' },
};

const sectionLabelSx = {
    fontSize: '0.7rem',
    fontWeight: 700,
    letterSpacing: '0.07em',
    textTransform: 'uppercase' as const,
    color: themeTokens.textMuted,
    display: 'block',
    mb: 1,
};

export default function CambioArticuloPage() {
    const navigate = useNavigate();
    const isMobile = useIsMobile();
    const historialRoute = '/mantenimiento/historial-cambios';
    const machineSearchRef = useRef<HTMLInputElement>(null);

    // Selectors
    const [selectedPlantId, setSelectedPlantId] = useState<string | null>(null);
    const [tejTypeId, setTejTypeId] = useState<string | null>(null);
    const [selectedMachineId, setSelectedMachineId] = useState<string | null>(null);
    const [pendingChanges, setPendingChanges] = useState<PendingChange[]>([]);

    // Form state
    const [selectedChangeTypes, setSelectedChangeTypes] = useState<string[]>([]);
    const defaultDate = useMemo(() => new Date().toISOString().split('T')[0], []);
    const [startDate, setStartDate] = useState(defaultDate);
    const [startHour, setStartHour] = useState(String(new Date().getHours()).padStart(2, '0'));
    const [startMinute, setStartMinute] = useState('00');
    const [isOngoing, setIsOngoing] = useState(false);
    const [endDate, setEndDate] = useState(defaultDate);
    const [endHour, setEndHour] = useState('');
    const [endMinute, setEndMinute] = useState('');
    const [observation, setObservation] = useState('');
    const [generatedBy, setGeneratedBy] = useState('');

    // Queries
    const { data: plants = [], isLoading: loadingPlants } = useGetPlantsQuery();
    const { data: machineTypes = [], isLoading: loadingTypes } = useGetMachineTypesQuery();
    const { data: machines = [], isLoading: loadingMachines } = useGetMachinesQuery(
        { plantId: selectedPlantId || '', typeId: tejTypeId || '' },
        { skip: !selectedPlantId || !tejTypeId }
    );
    const [createChangesBulk, { isLoading: isCreating }] = useCreateMachineChangesBulkMutation();

    // Auto-select defaults
    useEffect(() => {
        if (plants.length > 0 && !selectedPlantId) {
            const derWill = plants.find((p: any) => p.name.toLowerCase().includes('der will'));
            setSelectedPlantId(derWill?.id || plants[0].id);
        }
    }, [plants, selectedPlantId]);

    useEffect(() => {
        if (machineTypes.length > 0 && !tejTypeId) {
            const tej = machineTypes.find((t: any) => t.name.trim().toLowerCase() === 'tejeduría' || t.name.trim().toLowerCase() === 'tejeduria')
                || machineTypes.find((t: any) => t.category === 'TEJEDURIA' || t.name.toLowerCase().includes('tejedur'));
            if (tej) setTejTypeId(tej.id);
        }
    }, [machineTypes, tejTypeId]);

    const machineOptions = useMemo(() => machines.map((m: any) => ({
        value: m.id,
        label: `Máquina ${m.number}`,
        number: m.number,
        codigoInterno: m.codigoInterno,
        nombre: m.nombre,
    })), [machines]);

    const filterMachineOptions = useMemo(
        () => createSmartFilterOptions<any>((o) => [o.label, o.number, o.codigoInterno, o.nombre]),
        []
    );

    const ongoingInQueueCount = useMemo(
        () => pendingChanges.filter((pc) => !pc.endTime).length,
        [pendingChanges]
    );

    const toggleChangeType = (value: string) => {
        setSelectedChangeTypes((prev) =>
            prev.includes(value) ? prev.filter((t) => t !== value) : [...prev, value]
        );
    };

    const handleToggleOngoing = (checked: boolean) => {
        setIsOngoing(checked);
        if (checked) {
            setEndHour('');
            setEndMinute('');
        }
    };

    const addToQueue = () => {
        if (!selectedMachineId) return alert('Seleccioná una máquina.');
        if (selectedChangeTypes.length === 0) return alert('Seleccioná al menos un tipo de cambio.');

        const matchedMachine = machineOptions.find((m: any) => m.value === selectedMachineId);

        const sH = parseInt(startHour, 10);
        const sM = parseInt(startMinute, 10);

        if (isNaN(sH) || sH < 0 || sH > 23 || isNaN(sM) || sM < 0 || sM > 59) {
            return alert('La hora de inicio no es válida. Usá valores entre 00-23 para hora y 00-59 para minutos.');
        }

        const startStr = `${startDate}T${String(sH).padStart(2, '0')}:${String(sM).padStart(2, '0')}:00`;
        const startDt = new Date(startStr);

        if (isNaN(startDt.getTime())) {
            return alert('La fecha y hora de inicio no son válidas. Revisá los campos.');
        }

        let endTimeIso: string | null = null;
        const hasEndHour = endHour.trim() !== '';
        const hasEndMinute = endMinute.trim() !== '';
        const isActuallyOngoing = isOngoing || (!hasEndHour && !hasEndMinute);

        if (!isActuallyOngoing) {
            const eH = parseInt(endHour, 10);
            const eM = hasEndMinute ? parseInt(endMinute, 10) : 0;

            if (isNaN(eH) || eH < 0 || eH > 23 || isNaN(eM) || eM < 0 || eM > 59) {
                return alert('La hora de fin/arranque no es válida. Usá valores entre 00-23 para hora y 00-59 para minutos, o dejala vacía si el cambio sigue en curso.');
            }

            const endStr = `${endDate}T${String(eH).padStart(2, '0')}:${String(eM).padStart(2, '0')}:00`;
            const endDt = new Date(endStr);

            if (isNaN(endDt.getTime())) {
                return alert('La fecha y hora de arranque no son válidas.');
            }

            if (endDt <= startDt) {
                return alert('La hora de arranque debe ser posterior a la hora de inicio.');
            }

            endTimeIso = endDt.toISOString();
        }

        const pending: PendingChange = {
            id: Math.random().toString(36).substr(2, 9),
            machineId: selectedMachineId,
            machineLabel: matchedMachine?.label || `ID: ${selectedMachineId}`,
            changeTypes: [...selectedChangeTypes],
            startTime: startDt.toISOString(),
            endTime: endTimeIso,
            observation,
            generatedBy,
        };

        setPendingChanges((prev) => [...prev, pending]);
        setSelectedMachineId(null);
        setObservation('');
        setSelectedChangeTypes([]);
        setEndHour('');
        setEndMinute('');

        setTimeout(() => machineSearchRef.current?.focus(), 50);
    };

    const removeFromQueue = (id: string) => {
        setPendingChanges((prev) => prev.filter((p) => p.id !== id));
    };

    const submitAll = async () => {
        if (pendingChanges.length === 0) return;
        try {
            await createChangesBulk({
                items: pendingChanges.map((pc) => ({
                    machineId: pc.machineId,
                    changeTypes: pc.changeTypes,
                    startTime: pc.startTime,
                    endTime: pc.endTime,
                    observation: pc.observation || undefined,
                    generatedBy: pc.generatedBy,
                })),
            }).unwrap();
            alert(`Se registraron ${pendingChanges.length} cambios correctamente.`);
            setPendingChanges([]);
            setSelectedMachineId(null);
            setSelectedChangeTypes([]);
            setObservation('');
            setEndHour('');
            setEndMinute('');
        } catch (error: any) {
            console.error('Error submitting changes:', error);
            const errMsg = error?.data?.message || error?.message || 'Error al procesar los cambios.';
            alert(`Error al procesar los cambios: ${errMsg}`);
        }
    };

    const formatTime = (iso: string | null | undefined) => {
        if (!iso) return 'En curso';
        const d = new Date(iso);
        return d.toLocaleString('es-AR', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
        });
    };

    if (loadingPlants || loadingTypes) return <Spinner />;

    return (
        <Box
            sx={{
                p: isMobile ? 1.5 : 3,
                maxWidth: '1320px',
                margin: '0 auto',
                color: themeTokens.text,
                display: 'flex',
                flexDirection: 'column',
                gap: 3,
            }}
        >
            {/* Header */}
            <Box
                sx={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: { xs: 'flex-start', sm: 'center' },
                    flexWrap: 'wrap',
                    gap: 2,
                }}
            >
                <Box>
                    <Typography
                        variant="h5"
                        sx={{
                            fontWeight: 800,
                            color: themeTokens.text,
                            letterSpacing: '-0.4px',
                            lineHeight: 1.2,
                        }}
                    >
                        Registrar Cambios de Artículo
                    </Typography>
                    <Typography variant="caption" sx={{ color: themeTokens.textMuted, display: 'block', mt: 0.4 }}>
                        Cargá uno o múltiples cambios en máquinas de tejeduría y envialos juntos en un solo lote
                    </Typography>
                </Box>

                <Box sx={{ display: 'flex', gap: 1.25, alignItems: 'center', flexWrap: 'wrap', width: { xs: '100%', sm: 'auto' } }}>
                    <TextField
                        select
                        label="Planta"
                        value={selectedPlantId || ''}
                        onChange={(e) => {
                            setSelectedPlantId(e.target.value);
                            setSelectedMachineId(null);
                        }}
                        size="small"
                        sx={{ minWidth: { xs: '100%', sm: 195 }, ...fieldSx }}
                    >
                        {plants.map((p: any) => (
                            <MenuItem key={p.id} value={p.id}>
                                {p.name}
                            </MenuItem>
                        ))}
                    </TextField>

                    <Button
                        variant="outlined"
                        size="small"
                        startIcon={<HistoryIcon sx={{ fontSize: 18 }} />}
                        onClick={() => navigate(historialRoute)}
                        sx={{
                            borderColor: themeTokens.border,
                            color: themeTokens.text,
                            fontWeight: 700,
                            borderRadius: 2,
                            px: 1.8,
                            py: 0.9,
                            textTransform: 'none',
                            bgcolor: themeTokens.bgSurface,
                            width: { xs: '100%', sm: 'auto' },
                            '&:hover': {
                                borderColor: themeTokens.accent,
                                bgcolor: themeTokens.accentSoft,
                                color: themeTokens.text,
                            },
                        }}
                    >
                        Ir al Historial
                    </Button>
                </Box>
            </Box>

            {/* Contenido principal: Carga + Cola */}
            <Grid container spacing={3} alignItems="flex-start">
                {/* Panel de carga */}
                <Grid size={{ xs: 12, lg: 7 }}>
                    <Paper
                        elevation={0}
                        sx={{
                            bgcolor: themeTokens.bgSurface,
                            border: `1px solid ${themeTokens.border}`,
                            borderRadius: 3,
                            p: { xs: 2, sm: 3 },
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 2.75,
                        }}
                    >
                        {/* Cabecera del panel */}
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                                <Box
                                    sx={{
                                        width: 34,
                                        height: 34,
                                        borderRadius: 2,
                                        bgcolor: themeTokens.accentSoft,
                                        border: `1px solid ${themeTokens.accentBorder}`,
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: themeTokens.accent,
                                    }}
                                >
                                    <SwapHorizIcon fontSize="small" />
                                </Box>
                                <Box>
                                    <Typography variant="subtitle1" sx={{ fontWeight: 800, color: themeTokens.text, lineHeight: 1.2 }}>
                                        Nuevo cambio
                                    </Typography>
                                    <Typography variant="caption" sx={{ color: themeTokens.textMuted }}>
                                        Completá los datos y sumalo a la cola
                                    </Typography>
                                </Box>
                            </Box>

                            <Chip
                                size="small"
                                label={loadingMachines ? 'Cargando...' : `${machines.length} máquinas`}
                                sx={{
                                    height: 24,
                                    fontSize: '0.72rem',
                                    fontWeight: 700,
                                    bgcolor: themeTokens.bgPrimary,
                                    color: themeTokens.textMuted,
                                    border: `1px solid ${themeTokens.border}`,
                                }}
                            />
                        </Box>

                        {/* 1. Máquina */}
                        <Box>
                            <Typography component="span" sx={sectionLabelSx}>
                                Máquina <span style={{ color: themeTokens.accent }}>*</span>
                            </Typography>
                            <Autocomplete
                                options={machineOptions}
                                getOptionLabel={(opt: any) => opt.label}
                                value={machineOptions.find((m: any) => m.value === selectedMachineId) || null}
                                onChange={(_, val: any) => setSelectedMachineId(val?.value || null)}
                                loading={loadingMachines}
                                filterOptions={filterMachineOptions}
                                autoHighlight
                                selectOnFocus
                                openOnFocus
                                handleHomeEndKeys
                                renderInput={(params) => (
                                    <TextField
                                        {...params}
                                        placeholder="Buscar por número o código..."
                                        size="small"
                                        inputRef={machineSearchRef}
                                        sx={fieldSx}
                                    />
                                )}
                                isOptionEqualToValue={(opt: any, val: any) => opt.value === val.value}
                            />
                        </Box>

                        {/* 2. Tipos de cambio */}
                        <Box>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                                <Typography component="span" sx={{ ...sectionLabelSx, mb: 0 }}>
                                    Tipos de cambio <span style={{ color: themeTokens.accent }}>*</span>
                                </Typography>
                                {selectedChangeTypes.length > 0 && (
                                    <Typography variant="caption" sx={{ color: themeTokens.accent, fontWeight: 700 }}>
                                        {selectedChangeTypes.length} {selectedChangeTypes.length === 1 ? 'seleccionado' : 'seleccionados'}
                                    </Typography>
                                )}
                            </Box>

                            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                                {CHANGE_TYPES.map((ct) => {
                                    const active = selectedChangeTypes.includes(ct.value);
                                    const color = CHANGE_TYPE_COLORS[ct.value] || themeTokens.accent;
                                    return (
                                        <Chip
                                            key={ct.value}
                                            clickable
                                            onClick={() => toggleChangeType(ct.value)}
                                            icon={
                                                active ? (
                                                    <CheckIcon sx={{ fontSize: '15px !important', color: `${color} !important` }} />
                                                ) : (
                                                    <Box
                                                        sx={{
                                                            width: 7,
                                                            height: 7,
                                                            borderRadius: '50%',
                                                            bgcolor: color,
                                                            ml: '8px !important',
                                                            opacity: 0.75,
                                                        }}
                                                    />
                                                )
                                            }
                                            label={ct.label}
                                            sx={{
                                                height: 34,
                                                px: 0.5,
                                                borderRadius: 2,
                                                fontSize: '0.82rem',
                                                fontWeight: active ? 800 : 600,
                                                bgcolor: active ? `${color}24` : themeTokens.bgSubtle,
                                                color: active ? themeTokens.text : themeTokens.textSecondary,
                                                border: `1px solid ${active ? `${color}88` : themeTokens.border}`,
                                                transition: 'all 0.14s ease',
                                                '&:hover': {
                                                    bgcolor: active ? `${color}30` : themeTokens.bgHover,
                                                    borderColor: active ? color : themeTokens.borderStrong,
                                                },
                                            }}
                                        />
                                    );
                                })}
                            </Box>
                        </Box>

                        <Divider sx={{ borderColor: themeTokens.border }} />

                        {/* 3. Horarios */}
                        <Grid container spacing={2}>
                            {/* Inicio */}
                            <Grid size={{ xs: 12, sm: 6 }}>
                                <Box
                                    sx={{
                                        bgcolor: themeTokens.bgSubtle,
                                        border: `1px solid ${themeTokens.border}`,
                                        borderRadius: 2.5,
                                        p: 2,
                                        height: '100%',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: 1.5,
                                    }}
                                >
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8 }}>
                                        <AccessTimeIcon sx={{ fontSize: 16, color: themeTokens.accent }} />
                                        <Typography sx={{ fontSize: '0.78rem', fontWeight: 800, color: themeTokens.text }}>
                                            Hora de inicio <span style={{ color: themeTokens.accent }}>*</span>
                                        </Typography>
                                    </Box>

                                    <TextField
                                        type="date"
                                        label="Fecha"
                                        value={startDate}
                                        onChange={(e) => setStartDate(e.target.value)}
                                        size="small"
                                        fullWidth
                                        InputLabelProps={{ shrink: true }}
                                        sx={fieldSx}
                                    />

                                    <Box sx={{ display: 'flex', gap: 1 }}>
                                        <TextField
                                            value={startHour}
                                            onChange={(e) => setStartHour(e.target.value)}
                                            size="small"
                                            label="Hora"
                                            placeholder="HH"
                                            fullWidth
                                            inputProps={{ maxLength: 2, inputMode: 'numeric' }}
                                            sx={fieldSx}
                                        />
                                        <TextField
                                            value={startMinute}
                                            onChange={(e) => setStartMinute(e.target.value)}
                                            size="small"
                                            label="Min"
                                            placeholder="MM"
                                            fullWidth
                                            inputProps={{ maxLength: 2, inputMode: 'numeric' }}
                                            sx={fieldSx}
                                        />
                                    </Box>
                                </Box>
                            </Grid>

                            {/* Arranque / En curso */}
                            <Grid size={{ xs: 12, sm: 6 }}>
                                <Box
                                    sx={{
                                        bgcolor: isOngoing ? themeTokens.ongoingSoft : themeTokens.bgSubtle,
                                        border: `1px solid ${isOngoing ? themeTokens.ongoingBorder : themeTokens.border}`,
                                        borderRadius: 2.5,
                                        p: 2,
                                        height: '100%',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: 1.5,
                                        transition: 'all 0.16s ease',
                                    }}
                                >
                                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.7 }}>
                                            {isOngoing ? (
                                                <PauseCircleOutlineIcon sx={{ fontSize: 16, color: themeTokens.ongoing }} />
                                            ) : (
                                                <PlayArrowRoundedIcon sx={{ fontSize: 18, color: themeTokens.success }} />
                                            )}
                                            <Typography sx={{ fontSize: '0.78rem', fontWeight: 800, color: themeTokens.text }}>
                                                Hora de arranque
                                            </Typography>
                                        </Box>

                                        <Box
                                            onClick={() => handleToggleOngoing(!isOngoing)}
                                            sx={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 0.4,
                                                cursor: 'pointer',
                                                userSelect: 'none',
                                            }}
                                        >
                                            <Typography
                                                variant="caption"
                                                sx={{
                                                    fontSize: '0.72rem',
                                                    fontWeight: 700,
                                                    color: isOngoing ? themeTokens.ongoing : themeTokens.textMuted,
                                                }}
                                            >
                                                En curso
                                            </Typography>
                                            <Switch
                                                size="small"
                                                checked={isOngoing}
                                                onChange={(e) => handleToggleOngoing(e.target.checked)}
                                                onClick={(e) => e.stopPropagation()}
                                                sx={{
                                                    '& .MuiSwitch-switchBase.Mui-checked': { color: themeTokens.ongoing },
                                                    '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                                                        bgcolor: themeTokens.ongoing,
                                                    },
                                                }}
                                            />
                                        </Box>
                                    </Box>

                                    <Box sx={{ opacity: isOngoing ? 0.42 : 1, transition: 'opacity 0.16s ease', display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                                        <TextField
                                            type="date"
                                            label="Fecha"
                                            value={endDate}
                                            onChange={(e) => setEndDate(e.target.value)}
                                            size="small"
                                            fullWidth
                                            disabled={isOngoing}
                                            InputLabelProps={{ shrink: true }}
                                            sx={fieldSx}
                                        />

                                        <Box sx={{ display: 'flex', gap: 1 }}>
                                            <TextField
                                                value={endHour}
                                                onChange={(e) => {
                                                    setEndHour(e.target.value);
                                                    if (isOngoing && e.target.value) setIsOngoing(false);
                                                }}
                                                placeholder="HH"
                                                size="small"
                                                label="Hora"
                                                fullWidth
                                                disabled={isOngoing}
                                                inputProps={{ maxLength: 2, inputMode: 'numeric' }}
                                                sx={fieldSx}
                                            />
                                            <TextField
                                                value={endMinute}
                                                onChange={(e) => {
                                                    setEndMinute(e.target.value);
                                                    if (isOngoing && e.target.value) setIsOngoing(false);
                                                }}
                                                placeholder="MM"
                                                size="small"
                                                label="Min"
                                                fullWidth
                                                disabled={isOngoing}
                                                inputProps={{ maxLength: 2, inputMode: 'numeric' }}
                                                sx={fieldSx}
                                            />
                                        </Box>
                                    </Box>

                                    <Typography
                                        variant="caption"
                                        sx={{
                                            fontSize: '0.7rem',
                                            lineHeight: 1.35,
                                            color: isOngoing ? themeTokens.ongoing : themeTokens.textMuted,
                                            fontWeight: isOngoing ? 600 : 400,
                                        }}
                                    >
                                        {isOngoing
                                            ? 'Se registrará como PARADA por cambio. Podrás cargar el arranque desde el Historial.'
                                            : 'Opcional: dejá vacío si la máquina sigue parada.'}
                                    </Typography>
                                </Box>
                            </Grid>
                        </Grid>

                        {/* 4. Responsable y Observación */}
                        <Grid container spacing={2}>
                            <Grid size={{ xs: 12, sm: 5 }}>
                                <Typography component="span" sx={sectionLabelSx}>
                                    Registrado por
                                </Typography>
                                <TextField
                                    value={generatedBy}
                                    onChange={(e) => setGeneratedBy(e.target.value)}
                                    placeholder="Ej: Gastón, Rubén..."
                                    size="small"
                                    fullWidth
                                    sx={fieldSx}
                                />
                            </Grid>

                            <Grid size={{ xs: 12, sm: 7 }}>
                                <Typography component="span" sx={sectionLabelSx}>
                                    Observación
                                </Typography>
                                <TextField
                                    value={observation}
                                    onChange={(e) => setObservation(e.target.value)}
                                    placeholder="Nota breve opcional..."
                                    size="small"
                                    fullWidth
                                    multiline
                                    minRows={1}
                                    maxRows={3}
                                    sx={fieldSx}
                                />
                            </Grid>
                        </Grid>

                        {/* Acción principal */}
                        <Box sx={{ display: 'flex', justifyContent: 'flex-end', pt: 0.5 }}>
                            <Button
                                variant="contained"
                                disableElevation
                                startIcon={<AddIcon />}
                                onClick={addToQueue}
                                sx={{
                                    bgcolor: themeTokens.accent,
                                    color: themeTokens.accentTextOnFill,
                                    fontWeight: 800,
                                    borderRadius: 2,
                                    px: 3,
                                    py: 1.05,
                                    textTransform: 'none',
                                    width: { xs: '100%', sm: 'auto' },
                                    '&:hover': { bgcolor: themeTokens.accentHover },
                                }}
                            >
                                Agregar a la cola
                            </Button>
                        </Box>
                    </Paper>
                </Grid>

                {/* Panel de cola de envío */}
                <Grid size={{ xs: 12, lg: 5 }}>
                    <Paper
                        elevation={0}
                        sx={{
                            bgcolor: themeTokens.bgSurface,
                            border: `1px solid ${pendingChanges.length > 0 ? themeTokens.borderStrong : themeTokens.border}`,
                            borderRadius: 3,
                            p: { xs: 2, sm: 3 },
                            position: { lg: 'sticky' },
                            top: { lg: 24 },
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 2,
                        }}
                    >
                        {/* Cabecera de la cola */}
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                <Typography variant="subtitle1" sx={{ fontWeight: 800, color: themeTokens.text }}>
                                    Cola de envío
                                </Typography>
                                <Chip
                                    size="small"
                                    label={pendingChanges.length}
                                    sx={{
                                        height: 22,
                                        minWidth: 28,
                                        fontSize: '0.75rem',
                                        fontWeight: 800,
                                        bgcolor: pendingChanges.length > 0 ? themeTokens.accentSoft : themeTokens.bgPrimary,
                                        color: pendingChanges.length > 0 ? themeTokens.accent : themeTokens.textMuted,
                                        border: `1px solid ${pendingChanges.length > 0 ? themeTokens.accentBorder : themeTokens.border}`,
                                    }}
                                />
                            </Box>

                            {ongoingInQueueCount > 0 && (
                                <Chip
                                    size="small"
                                    label={`${ongoingInQueueCount} en curso`}
                                    sx={{
                                        height: 22,
                                        fontSize: '0.7rem',
                                        fontWeight: 800,
                                        bgcolor: themeTokens.ongoingSoft,
                                        color: themeTokens.ongoing,
                                        border: `1px solid ${themeTokens.ongoingBorder}`,
                                    }}
                                />
                            )}
                        </Box>

                        {/* Lista o estado vacío */}
                        {pendingChanges.length === 0 ? (
                            <Box
                                sx={{
                                    py: 7,
                                    px: 2,
                                    textAlign: 'center',
                                    borderRadius: 2.5,
                                    border: `1px dashed ${themeTokens.border}`,
                                    bgcolor: themeTokens.bgSubtle,
                                    display: 'flex',
                                    flexDirection: 'column',
                                    alignItems: 'center',
                                    gap: 1.25,
                                }}
                            >
                                <Box
                                    sx={{
                                        width: 44,
                                        height: 44,
                                        borderRadius: '50%',
                                        bgcolor: themeTokens.bgPrimary,
                                        border: `1px solid ${themeTokens.border}`,
                                        display: 'flex',
                                        alignItems: 'center',
                                        justifyContent: 'center',
                                        color: themeTokens.textMuted,
                                    }}
                                >
                                    <SwapHorizIcon />
                                </Box>
                                <Typography variant="body2" sx={{ fontWeight: 700, color: themeTokens.textSecondary }}>
                                    Todavía no hay cambios en cola
                                </Typography>
                                <Typography variant="caption" sx={{ color: themeTokens.textMuted, maxWidth: 260 }}>
                                    Completá el formulario de la izquierda para ir acumulando cambios antes de enviarlos.
                                </Typography>
                            </Box>
                        ) : (
                            <Box
                                sx={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 1.25,
                                    maxHeight: { lg: '54vh' },
                                    overflowY: 'auto',
                                    pr: 0.5,
                                }}
                            >
                                {pendingChanges.map((pc) => {
                                    const itemOngoing = !pc.endTime;
                                    return (
                                        <Box
                                            key={pc.id}
                                            sx={{
                                                bgcolor: themeTokens.bgPrimary,
                                                border: `1px solid ${itemOngoing ? themeTokens.ongoingBorder : themeTokens.border}`,
                                                borderRadius: 2.5,
                                                p: 1.75,
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: 1,
                                            }}
                                        >
                                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 1 }}>
                                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                                                    <Typography variant="body2" sx={{ fontWeight: 800, color: themeTokens.text }}>
                                                        {pc.machineLabel}
                                                    </Typography>
                                                    {itemOngoing && (
                                                        <Chip
                                                            label="EN CURSO"
                                                            size="small"
                                                            sx={{
                                                                height: 19,
                                                                fontSize: '0.64rem',
                                                                fontWeight: 900,
                                                                bgcolor: themeTokens.ongoingSoft,
                                                                color: themeTokens.ongoing,
                                                                border: `1px solid ${themeTokens.ongoingBorder}`,
                                                            }}
                                                        />
                                                    )}
                                                </Box>

                                                <Tooltip title="Quitar de la cola">
                                                    <IconButton
                                                        size="small"
                                                        onClick={() => removeFromQueue(pc.id)}
                                                        sx={{
                                                            color: themeTokens.textMuted,
                                                            p: 0.4,
                                                            '&:hover': {
                                                                color: themeTokens.danger,
                                                                bgcolor: themeTokens.dangerSoft,
                                                            },
                                                        }}
                                                    >
                                                        <DeleteOutlineIcon fontSize="small" />
                                                    </IconButton>
                                                </Tooltip>
                                            </Box>

                                            <Box sx={{ display: 'flex', gap: 0.6, flexWrap: 'wrap' }}>
                                                {pc.changeTypes.map((ct) => {
                                                    const color = CHANGE_TYPE_COLORS[ct] || themeTokens.textMuted;
                                                    return (
                                                        <Chip
                                                            key={ct}
                                                            label={CHANGE_TYPES.find((c) => c.value === ct)?.label || ct}
                                                            size="small"
                                                            sx={{
                                                                height: 21,
                                                                fontSize: '0.7rem',
                                                                fontWeight: 700,
                                                                bgcolor: `${color}22`,
                                                                color,
                                                                border: `1px solid ${color}44`,
                                                            }}
                                                        />
                                                    );
                                                })}
                                            </Box>

                                            <Typography
                                                variant="caption"
                                                sx={{
                                                    color: themeTokens.textSecondary,
                                                    fontVariantNumeric: 'tabular-nums',
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: 0.75,
                                                    flexWrap: 'wrap',
                                                }}
                                            >
                                                <span>{formatTime(pc.startTime)}</span>
                                                <span style={{ color: themeTokens.textMuted }}>→</span>
                                                <span style={{ color: itemOngoing ? themeTokens.ongoing : themeTokens.textSecondary, fontWeight: itemOngoing ? 700 : 400 }}>
                                                    {itemOngoing ? 'Parada (sin arranque)' : formatTime(pc.endTime)}
                                                </span>
                                            </Typography>

                                            {(pc.generatedBy || pc.observation) && (
                                                <Typography
                                                    variant="caption"
                                                    sx={{
                                                        color: themeTokens.textMuted,
                                                        fontSize: '0.72rem',
                                                        borderTop: `1px solid ${themeTokens.border}`,
                                                        pt: 0.8,
                                                    }}
                                                >
                                                    {pc.generatedBy && (
                                                        <strong style={{ color: themeTokens.textSecondary }}>{pc.generatedBy}</strong>
                                                    )}
                                                    {pc.generatedBy && pc.observation ? ' · ' : ''}
                                                    {pc.observation}
                                                </Typography>
                                            )}
                                        </Box>
                                    );
                                })}
                            </Box>
                        )}

                        {pendingChanges.length > 0 && (
                            <>
                                <Divider sx={{ borderColor: themeTokens.border }} />
                                <Button
                                    variant="contained"
                                    disableElevation
                                    fullWidth
                                    startIcon={<SendIcon />}
                                    onClick={submitAll}
                                    disabled={isCreating}
                                    sx={{
                                        bgcolor: themeTokens.success,
                                        color: '#000',
                                        fontWeight: 800,
                                        borderRadius: 2,
                                        py: 1.15,
                                        textTransform: 'none',
                                        '&:hover': { bgcolor: themeTokens.successHover },
                                        '&.Mui-disabled': {
                                            bgcolor: themeTokens.successSoft,
                                            color: themeTokens.textMuted,
                                        },
                                    }}
                                >
                                    {isCreating
                                        ? 'Enviando cambios...'
                                        : `Enviar ${pendingChanges.length} ${pendingChanges.length === 1 ? 'cambio' : 'cambios'}`}
                                </Button>
                            </>
                        )}
                    </Paper>
                </Grid>
            </Grid>
        </Box>
    );
}
