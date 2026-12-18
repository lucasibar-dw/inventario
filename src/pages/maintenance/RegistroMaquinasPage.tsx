import { useState, useEffect, useMemo, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
    Box,
    Typography,
    Button,
    TextField,
    MenuItem,
    Paper,
    Divider,
    Autocomplete,
    IconButton,
    Chip,
    Grid,
    Switch,
    Tooltip,
} from '@mui/material';
import { useForm, Controller } from 'react-hook-form';
import { useSelector } from 'react-redux';
import { Spinner, useIsMobile } from '../../shared/ui';
import { createSmartFilterOptions } from '../../shared/utils/search';
import { selectCurrentUser } from '../../entities/auth/model/authSlice';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import SendIcon from '@mui/icons-material/Send';
import HistoryIcon from '@mui/icons-material/History';
import CheckIcon from '@mui/icons-material/Check';
import {
    useGetPlantsQuery,
    useGetMachineTypesQuery,
    useGetMachinesQuery,
    useUpdateMachineStatusMutation,
} from '../../entities/maintenance/api/maintenance.api';
import {
    FAILURE_TYPES as failureTypes,
    RESPONSABLES as responsables,
    MAINTENANCE_STATUS_COLORS as statusColors,
} from '../../features/maintenance/constants/maintenanceConstants';

const targetStatuses = [
    { value: 'ACTIVA', label: 'Activa', color: statusColors.ACTIVA },
    { value: 'REVISAR', label: 'Revisar', color: statusColors.REVISAR },
    { value: 'VELOCIDAD_REDUCIDA', label: 'Velocidad Reducida', color: statusColors.VELOCIDAD_REDUCIDA },
    { value: 'FALTA_COSTURA', label: 'Falta Costura', color: statusColors.FALTA_COSTURA },
    { value: 'MUESTRAS', label: 'Muestras', color: statusColors.MUESTRAS },
    { value: 'PARADA', label: 'Parada', color: statusColors.PARADA },
    { value: 'ELECTRONIC', label: 'Electronic', color: statusColors.ELECTRONIC },
    { value: 'FALTA_PROGRAMA', label: 'Falta Programa', color: statusColors.FALTA_PROGRAMA },
    { value: 'REPUESTOS', label: 'Repuestos', color: statusColors.REPUESTOS },
];

interface PendingEvent {
    id: string;
    plantId: string | null;
    typeId: string | null;
    targetStatus: string;
    failureType: string;
    observation: string;
    generatedBy: string;
    timestamp: string;
    machineId: string;
    machineLabel: string;
}

const themeTokens = {
    accent: '#f59e0b',
    accentHover: '#d97706',
    accentTextOnFill: '#000000',
    accentSoft: 'rgba(245, 158, 11, 0.12)',
    accentBorder: 'rgba(245, 158, 11, 0.34)',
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
    successBorder: 'rgba(16, 185, 129, 0.34)',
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

export default function RegistroMaquinasPage() {
    const location = useLocation();
    const navigate = useNavigate();
    const isMobile = useIsMobile();
    const user = useSelector(selectCurrentUser);
    const historialRoute = '/mantenimiento/historial';
    const machineSearchRef = useRef<HTMLInputElement>(null);
    const preselectedAppliedRef = useRef(false);

    // Selectors state
    const [selectedPlantId, setSelectedPlantId] = useState<string | null>(null);
    const [selectedTypeId, setSelectedTypeId] = useState<string | null>(null);
    const [selectedMachineId, setSelectedMachineId] = useState<string | null>(null);
    const [pendingEvents, setPendingEvents] = useState<PendingEvent[]>([]);

    // Read handoff state if present
    useEffect(() => {
        if (preselectedAppliedRef.current) return;
        const state = location.state as { preselectedMachine?: any; plantId?: string } | null;
        if (state?.preselectedMachine || state?.plantId) {
            preselectedAppliedRef.current = true;
            const m = state.preselectedMachine;
            if (state.plantId || m?.plantId) setSelectedPlantId(state.plantId || m.plantId);
            if (m?.typeId) setSelectedTypeId(m.typeId);
            if (m?.id) setSelectedMachineId(m.id);
        }
    }, [location.state]);

    const [enableSecondState, setEnableSecondState] = useState<boolean>(false);

    const defaultDate = useMemo(() => new Date().toISOString().split('T')[0], []);
    const defaultHour = useMemo(() => String(new Date().getHours()).padStart(2, '0'), []);
    const defaultMinute = useMemo(() => String(new Date().getMinutes()).padStart(2, '0'), []);

    const [secondStatus, setSecondStatus] = useState('ACTIVA');
    const [secondDate, setSecondDate] = useState(defaultDate);
    const [secondHour, setSecondHour] = useState('05');
    const [secondMinute, setSecondMinute] = useState('00');
    const [secondFailure, setSecondFailure] = useState('Ninguna');
    const [secondObservation, setSecondObservation] = useState('');

    // Queries
    const { data: plants = [], isLoading: loadingPlants } = useGetPlantsQuery();
    const { data: machineTypes = [], isLoading: loadingTypes } = useGetMachineTypesQuery();
    const { data: machines = [], isLoading: loadingMachines } = useGetMachinesQuery(
        { plantId: selectedPlantId || '', typeId: selectedTypeId || '' },
        { skip: !selectedPlantId || !selectedTypeId }
    );
    const [updateStatus, { isLoading: isUpdating }] = useUpdateMachineStatusMutation();

    // Defaults
    useEffect(() => {
        if (plants.length > 0 && !selectedPlantId) {
            const derWill = plants.find(
                (p: any) => p.name.toLowerCase().includes('der will') || p.name.toLowerCase().includes('derwill')
            );
            setSelectedPlantId(derWill?.id || plants[0].id);
        }
    }, [plants, selectedPlantId]);

    useEffect(() => {
        if (machineTypes.length > 0 && !selectedTypeId) {
            const tej =
                machineTypes.find(
                    (t: any) =>
                        t.name.trim().toLowerCase() === 'tejeduría' || t.name.trim().toLowerCase() === 'tejeduria'
                ) ||
                machineTypes.find(
                    (t: any) => t.category === 'TEJEDURIA' || t.name.toLowerCase().includes('tejedur')
                );
            setSelectedTypeId(tej?.id || machineTypes[0].id);
        }
    }, [machineTypes, selectedTypeId]);

    const { control, reset, setValue, getValues } = useForm({
        defaultValues: {
            targetStatus: 'PARADA',
            failureType: 'Ninguna',
            observation: '',
            generatedBy: (user as any)?.name || (user as any)?.username || '',
            date: defaultDate,
            hour: defaultHour,
            minute: defaultMinute,
        },
    });

    // Auto-focus on machine search when plant/type loads
    useEffect(() => {
        if (machineSearchRef.current) {
            machineSearchRef.current.focus();
        }
    }, [loadingMachines]);

    const machineOptions = useMemo(
        () =>
            machines.map((m: any) => ({
                value: m.id,
                label: m.codigoInterno ? `Máquina ${m.number} · ${m.codigoInterno}` : `Máquina ${m.number}`,
                number: m.number,
                codigoInterno: m.codigoInterno,
                nombre: m.nombre,
            })),
        [machines]
    );
    const filterMachineOptions = useMemo(
        () => createSmartFilterOptions<any>((m) => [m.number, `maquina ${m.number}`, m.codigoInterno, m.nombre]),
        []
    );
    const filterStrings = useMemo(() => createSmartFilterOptions<string>((opt) => [opt]), []);

    const addEvent = () => {
        if (!selectedMachineId) {
            return alert('Por favor seleccioná una máquina del listado desplegable primero.');
        }

        const values = getValues();
        const matchedMachine = machineOptions.find((m: any) => m.value === selectedMachineId);
        const machineLabelVal = matchedMachine ? matchedMachine.label : `Máquina ID: ${selectedMachineId}`;

        const dt1 = new Date(`${values.date}T${values.hour}:${values.minute}:00`);
        if (isNaN(dt1.getTime())) {
            return alert('La fecha y hora del evento principal no son válidas.');
        }

        const event1: PendingEvent = {
            id: Math.random().toString(36).substr(2, 9),
            plantId: selectedPlantId,
            typeId: selectedTypeId,
            targetStatus: values.targetStatus,
            failureType: values.failureType,
            observation: values.observation,
            generatedBy: values.generatedBy,
            timestamp: dt1.toISOString(),
            machineId: selectedMachineId,
            machineLabel: machineLabelVal,
        };

        const newEventsList = [event1];

        if (enableSecondState) {
            const dt2 = new Date(`${secondDate}T${secondHour}:${secondMinute}:00`);
            if (isNaN(dt2.getTime())) {
                return alert('La fecha y hora del segundo estado no son válidas.');
            }
            const event2: PendingEvent = {
                id: Math.random().toString(36).substr(2, 9),
                plantId: selectedPlantId,
                typeId: selectedTypeId,
                targetStatus: secondStatus,
                failureType: secondFailure,
                observation: secondObservation,
                generatedBy: values.generatedBy,
                timestamp: dt2.toISOString(),
                machineId: selectedMachineId,
                machineLabel: machineLabelVal,
            };
            newEventsList.push(event2);
        }

        setPendingEvents((prev) =>
            [...prev, ...newEventsList].sort(
                (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
            )
        );

        setSelectedMachineId(null);
        setValue('observation', '');
        setSecondObservation('');

        setTimeout(() => {
            machineSearchRef.current?.focus();
        }, 50);
    };

    const removeEvent = (id: string) => {
        setPendingEvents((prev) => prev.filter((e) => e.id !== id));
    };

    const submitAll = async () => {
        if (pendingEvents.length === 0) return;

        try {
            for (const event of pendingEvents) {
                await updateStatus({
                    id: event.machineId,
                    plantId: event.plantId,
                    typeId: event.typeId,
                    status: event.targetStatus,
                    failureType: event.failureType,
                    observation: event.observation,
                    generatedBy: event.generatedBy,
                    timestamp: event.timestamp,
                    isBatch: true,
                }).unwrap();
            }

            alert(`Se registraron ${pendingEvents.length} movimientos correctamente.`);
            setPendingEvents([]);
            setSelectedMachineId(null);
            reset({
                targetStatus: 'PARADA',
                failureType: 'Ninguna',
                observation: '',
                generatedBy: (user as any)?.name || (user as any)?.username || '',
                date: defaultDate,
                hour: defaultHour,
                minute: defaultMinute,
            });
        } catch (error) {
            console.error('Error submitting events:', error);
            alert('Error al procesar algunos cambios. Revisá el historial.');
        }
    };

    const formatTimestamp = (iso: string) =>
        new Date(iso).toLocaleString('es-AR', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
        });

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
                    alignItems: { xs: 'flex-start', md: 'center' },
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
                        Registrar Novedades de Máquinas
                    </Typography>
                    <Typography variant="caption" sx={{ color: themeTokens.textMuted, display: 'block', mt: 0.4 }}>
                        Cargá fallas, paradas o cambios de estado en lote y envialos ordenados cronológicamente
                    </Typography>
                </Box>

                <Box sx={{ display: 'flex', gap: 1.25, alignItems: 'center', flexWrap: 'wrap', width: { xs: '100%', md: 'auto' } }}>
                    <TextField
                        select
                        label="Planta"
                        value={selectedPlantId || ''}
                        onChange={(e) => {
                            setSelectedPlantId(e.target.value);
                            setSelectedMachineId(null);
                        }}
                        size="small"
                        sx={{ minWidth: { xs: '100%', sm: 175 }, ...fieldSx }}
                    >
                        {plants.map((p: any) => (
                            <MenuItem key={p.id} value={p.id}>
                                {p.name}
                            </MenuItem>
                        ))}
                    </TextField>

                    <TextField
                        select
                        label="Tipo de máquina"
                        value={selectedTypeId || ''}
                        onChange={(e) => {
                            setSelectedTypeId(e.target.value);
                            setSelectedMachineId(null);
                        }}
                        size="small"
                        sx={{ minWidth: { xs: '100%', sm: 175 }, ...fieldSx }}
                    >
                        {machineTypes.map((t: any) => (
                            <MenuItem key={t.id} value={t.id}>
                                {t.name}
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
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', lg: 'minmax(0, 7fr) minmax(0, 5fr)' },
                    gap: 3,
                    alignItems: 'stretch',
                }}
            >
                {/* Panel de carga */}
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
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 1 }}>
                        <Typography variant="subtitle1" sx={{ fontWeight: 800, color: themeTokens.text }}>
                            Nueva novedad
                        </Typography>
                        <Typography variant="caption" sx={{ color: themeTokens.textMuted }}>
                            {loadingMachines ? 'Cargando máquinas...' : `${machines.length} máquinas disponibles`}
                        </Typography>
                    </Box>

                    {/* 1. Máquina */}
                    <Box>
                        <Typography component="span" sx={sectionLabelSx}>
                            Máquina <span style={{ color: themeTokens.accent }}>*</span>
                        </Typography>
                        <Autocomplete
                            options={machineOptions}
                            getOptionLabel={(opt) => opt.label}
                            value={machineOptions.find((o: any) => o.value === selectedMachineId) || null}
                            onChange={(_e, newVal) => setSelectedMachineId(newVal?.value || null)}
                            isOptionEqualToValue={(opt, val) => opt.value === val.value}
                            loading={loadingMachines}
                            filterOptions={filterMachineOptions}
                            autoHighlight
                            selectOnFocus
                            openOnFocus
                            handleHomeEndKeys
                            renderInput={(params) => (
                                <TextField
                                    {...params}
                                    inputRef={machineSearchRef}
                                    placeholder="Buscar por número o código..."
                                    size="small"
                                    sx={fieldSx}
                                />
                            )}
                        />
                    </Box>

                    {/* 2. Estado Destino (chips rápidos) */}
                    <Box>
                        <Typography component="span" sx={sectionLabelSx}>
                            Estado destino <span style={{ color: themeTokens.accent }}>*</span>
                        </Typography>
                        <Controller
                            name="targetStatus"
                            control={control}
                            render={({ field }) => (
                                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.9 }}>
                                    {targetStatuses.map((opt) => {
                                        const active = field.value === opt.value;
                                        return (
                                            <Chip
                                                key={opt.value}
                                                clickable
                                                onClick={() => field.onChange(opt.value)}
                                                icon={
                                                    active ? (
                                                        <CheckIcon
                                                            sx={{
                                                                fontSize: '15px !important',
                                                                color: `${opt.color} !important`,
                                                            }}
                                                        />
                                                    ) : (
                                                        <Box
                                                            sx={{
                                                                width: 7,
                                                                height: 7,
                                                                borderRadius: '50%',
                                                                bgcolor: opt.color,
                                                                ml: '8px !important',
                                                                opacity: 0.8,
                                                            }}
                                                        />
                                                    )
                                                }
                                                label={opt.label}
                                                sx={{
                                                    height: 33,
                                                    px: 0.4,
                                                    borderRadius: 2,
                                                    fontSize: '0.8rem',
                                                    fontWeight: active ? 800 : 600,
                                                    bgcolor: active ? `${opt.color}24` : 'transparent',
                                                    color: active ? themeTokens.text : themeTokens.textSecondary,
                                                    border: `1px solid ${active ? `${opt.color}88` : themeTokens.border}`,
                                                    transition: 'all 0.14s ease',
                                                    '&:hover': {
                                                        bgcolor: active ? `${opt.color}30` : themeTokens.bgHover,
                                                        borderColor: active ? opt.color : themeTokens.borderStrong,
                                                    },
                                                }}
                                            />
                                        );
                                    })}
                                </Box>
                            )}
                        />
                    </Box>

                    <Divider sx={{ borderColor: themeTokens.border }} />

                    {/* 3. Fecha, Hora, Falla y Responsable */}
                    <Grid container spacing={2}>
                        <Grid size={{ xs: 12, sm: 6 }}>
                            <Typography component="span" sx={sectionLabelSx}>
                                Fecha y hora del evento <span style={{ color: themeTokens.accent }}>*</span>
                            </Typography>
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                                <Controller
                                    name="date"
                                    control={control}
                                    render={({ field }) => (
                                        <TextField
                                            {...field}
                                            fullWidth
                                            size="small"
                                            type="date"
                                            label="Fecha"
                                            InputLabelProps={{ shrink: true }}
                                            sx={fieldSx}
                                        />
                                    )}
                                />
                                <Box sx={{ display: 'flex', gap: 1 }}>
                                    <Controller
                                        name="hour"
                                        control={control}
                                        render={({ field }) => (
                                            <TextField {...field} select fullWidth size="small" label="Hora" sx={fieldSx}>
                                                {Array.from({ length: 24 }).map((_, h) => {
                                                    const hStr = String(h).padStart(2, '0');
                                                    return (
                                                        <MenuItem key={hStr} value={hStr}>
                                                            {hStr}
                                                        </MenuItem>
                                                    );
                                                })}
                                            </TextField>
                                        )}
                                    />
                                    <Controller
                                        name="minute"
                                        control={control}
                                        render={({ field }) => (
                                            <TextField {...field} select fullWidth size="small" label="Min" sx={fieldSx}>
                                                {Array.from({ length: 60 }).map((_, m) => {
                                                    const mStr = String(m).padStart(2, '0');
                                                    return (
                                                        <MenuItem key={mStr} value={mStr}>
                                                            {mStr}
                                                        </MenuItem>
                                                    );
                                                })}
                                            </TextField>
                                        )}
                                    />
                                </Box>
                            </Box>
                        </Grid>

                        <Grid size={{ xs: 12, sm: 6 }}>
                            <Typography component="span" sx={sectionLabelSx}>
                                Falla y responsable
                            </Typography>
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                                <Controller
                                    name="failureType"
                                    control={control}
                                    render={({ field }) => (
                                        <Autocomplete
                                            options={failureTypes}
                                            value={field.value || 'Ninguna'}
                                            onChange={(_, val) => field.onChange(val || 'Ninguna')}
                                            filterOptions={filterStrings}
                                            autoHighlight
                                            selectOnFocus
                                            openOnFocus
                                            handleHomeEndKeys
                                            renderInput={(params) => (
                                                <TextField
                                                    {...params}
                                                    fullWidth
                                                    size="small"
                                                    label="Tipo de falla"
                                                    sx={fieldSx}
                                                />
                                            )}
                                        />
                                    )}
                                />
                                <Controller
                                    name="generatedBy"
                                    control={control}
                                    render={({ field }) => (
                                        <Autocomplete
                                            freeSolo
                                            options={responsables}
                                            value={field.value || ''}
                                            onChange={(_, val) => field.onChange(val || '')}
                                            onInputChange={(_, val) => field.onChange(val)}
                                            filterOptions={filterStrings}
                                            autoHighlight
                                            selectOnFocus
                                            openOnFocus
                                            handleHomeEndKeys
                                            renderInput={(params) => (
                                                <TextField
                                                    {...params}
                                                    fullWidth
                                                    size="small"
                                                    label="Responsable"
                                                    sx={fieldSx}
                                                />
                                            )}
                                        />
                                    )}
                                />
                            </Box>
                        </Grid>

                        <Grid size={{ xs: 12 }}>
                            <Controller
                                name="observation"
                                control={control}
                                render={({ field }) => (
                                    <TextField
                                        {...field}
                                        fullWidth
                                        size="small"
                                        multiline
                                        rows={2}
                                        label="Observación"
                                        placeholder="Detalle del problema, repuesto o intervención..."
                                        sx={fieldSx}
                                    />
                                )}
                            />
                        </Grid>
                    </Grid>

                    {/* 4. Segundo cambio de estado consecutivo (opcional) */}
                    <Box
                        sx={{
                            borderRadius: 2.5,
                            border: `1px ${enableSecondState ? 'solid' : 'dashed'} ${
                                enableSecondState ? themeTokens.successBorder : themeTokens.borderStrong
                            }`,
                            bgcolor: enableSecondState ? themeTokens.successSoft : themeTokens.bgSubtle,
                            p: 1.75,
                            transition: 'all 0.16s ease',
                        }}
                    >
                        <Box
                            onClick={() => setEnableSecondState((prev) => !prev)}
                            sx={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 1,
                                cursor: 'pointer',
                                userSelect: 'none',
                            }}
                        >
                            <Box>
                                <Typography
                                    variant="body2"
                                    sx={{
                                        color: enableSecondState ? themeTokens.success : themeTokens.textSecondary,
                                        fontWeight: 700,
                                    }}
                                >
                                    Segundo cambio de estado consecutivo
                                </Typography>
                                <Typography variant="caption" sx={{ color: themeTokens.textMuted }}>
                                    Ej: registrar la parada y a continuación el arranque de la misma máquina
                                </Typography>
                            </Box>
                            <Switch
                                size="small"
                                checked={enableSecondState}
                                onChange={(e) => setEnableSecondState(e.target.checked)}
                                onClick={(e) => e.stopPropagation()}
                                sx={{
                                    '& .MuiSwitch-switchBase.Mui-checked': { color: themeTokens.success },
                                    '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                                        bgcolor: themeTokens.success,
                                    },
                                }}
                            />
                        </Box>

                        {enableSecondState && (
                            <Box sx={{ mt: 2, pt: 2, borderTop: `1px solid ${themeTokens.successBorder}`, display: 'flex', flexDirection: 'column', gap: 1.75 }}>
                                <Grid container spacing={1.5}>
                                    <Grid size={{ xs: 12, sm: 6 }}>
                                        <TextField
                                            select
                                            fullWidth
                                            size="small"
                                            label="Estado posterior"
                                            value={secondStatus}
                                            onChange={(e) => setSecondStatus(e.target.value)}
                                            sx={fieldSx}
                                        >
                                            {targetStatuses.map((opt) => (
                                                <MenuItem key={opt.value} value={opt.value}>
                                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                                        <Box
                                                            sx={{
                                                                width: 8,
                                                                height: 8,
                                                                borderRadius: '50%',
                                                                bgcolor: opt.color,
                                                            }}
                                                        />
                                                        {opt.label}
                                                    </Box>
                                                </MenuItem>
                                            ))}
                                        </TextField>
                                    </Grid>

                                    <Grid size={{ xs: 12, sm: 6 }}>
                                        <Autocomplete
                                            options={failureTypes}
                                            value={secondFailure || 'Ninguna'}
                                            onChange={(_, val) => setSecondFailure(val || 'Ninguna')}
                                            filterOptions={filterStrings}
                                            autoHighlight
                                            selectOnFocus
                                            openOnFocus
                                            handleHomeEndKeys
                                            renderInput={(params) => (
                                                <TextField
                                                    {...params}
                                                    fullWidth
                                                    size="small"
                                                    label="Tipo de falla"
                                                    sx={fieldSx}
                                                />
                                            )}
                                        />
                                    </Grid>

                                    <Grid size={{ xs: 12, sm: 6 }}>
                                        <TextField
                                            fullWidth
                                            size="small"
                                            type="date"
                                            label="Fecha posterior"
                                            value={secondDate}
                                            onChange={(e) => setSecondDate(e.target.value)}
                                            InputLabelProps={{ shrink: true }}
                                            sx={fieldSx}
                                        />
                                    </Grid>

                                    <Grid size={{ xs: 6, sm: 3 }}>
                                        <TextField
                                            select
                                            fullWidth
                                            size="small"
                                            label="Hora"
                                            value={secondHour}
                                            onChange={(e) => setSecondHour(e.target.value)}
                                            sx={fieldSx}
                                        >
                                            {Array.from({ length: 24 }).map((_, h) => {
                                                const hStr = String(h).padStart(2, '0');
                                                return (
                                                    <MenuItem key={hStr} value={hStr}>
                                                        {hStr}
                                                    </MenuItem>
                                                );
                                            })}
                                        </TextField>
                                    </Grid>

                                    <Grid size={{ xs: 6, sm: 3 }}>
                                        <TextField
                                            select
                                            fullWidth
                                            size="small"
                                            label="Min"
                                            value={secondMinute}
                                            onChange={(e) => setSecondMinute(e.target.value)}
                                            sx={fieldSx}
                                        >
                                            {Array.from({ length: 60 }).map((_, m) => {
                                                const mStr = String(m).padStart(2, '0');
                                                return (
                                                    <MenuItem key={mStr} value={mStr}>
                                                        {mStr}
                                                    </MenuItem>
                                                );
                                            })}
                                        </TextField>
                                    </Grid>

                                    <Grid size={{ xs: 12 }}>
                                        <TextField
                                            fullWidth
                                            size="small"
                                            multiline
                                            rows={2}
                                            label="Observación posterior"
                                            value={secondObservation}
                                            onChange={(e) => setSecondObservation(e.target.value)}
                                            sx={fieldSx}
                                        />
                                    </Grid>
                                </Grid>
                            </Box>
                        )}
                    </Box>

                    {/* Add to Queue CTA */}
                    <Button
                        variant="contained"
                        fullWidth
                        startIcon={<AddIcon />}
                        onClick={addEvent}
                        sx={{
                            py: 1.35,
                            borderRadius: 2,
                            fontWeight: 800,
                            textTransform: 'none',
                            bgcolor: themeTokens.accent,
                            color: themeTokens.accentTextOnFill,
                            boxShadow: 'none',
                            '&:hover': {
                                bgcolor: themeTokens.accentHover,
                                boxShadow: 'none',
                            },
                        }}
                    >
                        {enableSecondState ? 'Añadir ambos estados a la cola' : 'Añadir a la cola'}
                    </Button>
                </Paper>

                {/* Panel Cola de Envío */}
                <Paper
                    elevation={0}
                    sx={{
                        bgcolor: themeTokens.bgSurface,
                        border: `1px solid ${themeTokens.border}`,
                        borderRadius: 3,
                        p: { xs: 2, sm: 3 },
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 2,
                        minHeight: { xs: 320, lg: 0 },
                    }}
                >
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Typography variant="subtitle1" sx={{ fontWeight: 800, color: themeTokens.text }}>
                                Cola de envío
                            </Typography>
                            <Chip
                                label={pendingEvents.length}
                                size="small"
                                sx={{
                                    height: 22,
                                    fontWeight: 800,
                                    fontSize: '0.75rem',
                                    bgcolor: pendingEvents.length > 0 ? themeTokens.accentSoft : themeTokens.inputBg,
                                    color: pendingEvents.length > 0 ? themeTokens.accent : themeTokens.textMuted,
                                    border: `1px solid ${
                                        pendingEvents.length > 0 ? themeTokens.accentBorder : themeTokens.border
                                    }`,
                                    fontVariantNumeric: 'tabular-nums',
                                }}
                            />
                        </Box>

                        {pendingEvents.length > 0 && (
                            <Button
                                size="small"
                                onClick={() => setPendingEvents([])}
                                sx={{
                                    color: themeTokens.textMuted,
                                    fontWeight: 700,
                                    fontSize: '0.74rem',
                                    textTransform: 'none',
                                    minWidth: 'auto',
                                    px: 1,
                                    '&:hover': { color: themeTokens.danger, bgcolor: themeTokens.dangerSoft },
                                }}
                            >
                                Vaciar cola
                            </Button>
                        )}
                    </Box>

                    {pendingEvents.length === 0 ? (
                        <Box
                            sx={{
                                flex: 1,
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                textAlign: 'center',
                                p: 3,
                                borderRadius: 2.5,
                                border: `1px dashed ${themeTokens.border}`,
                                bgcolor: themeTokens.bgSubtle,
                                minHeight: 240,
                            }}
                        >
                            <HistoryIcon sx={{ fontSize: 36, color: themeTokens.textMuted, opacity: 0.35, mb: 1 }} />
                            <Typography variant="body2" sx={{ color: themeTokens.textSecondary, fontWeight: 700 }}>
                                Todavía no hay movimientos en cola
                            </Typography>
                            <Typography variant="caption" sx={{ color: themeTokens.textMuted, mt: 0.5, maxWidth: 260 }}>
                                Seleccioná una máquina, elegí el estado y sumala acá para enviar todo junto en lote.
                            </Typography>
                        </Box>
                    ) : (
                        <Box
                            sx={{
                                flex: 1,
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 1.25,
                                overflowY: 'auto',
                                maxHeight: { lg: 560 },
                                pr: 0.5,
                            }}
                        >
                            {pendingEvents.map((event) => {
                                const stMeta = targetStatuses.find((s) => s.value === event.targetStatus);
                                const stColor = stMeta?.color || themeTokens.accent;

                                return (
                                    <Box
                                        key={event.id}
                                        sx={{
                                            p: 1.5,
                                            borderRadius: 2,
                                            bgcolor: themeTokens.bgSubtle,
                                            border: `1px solid ${themeTokens.border}`,
                                            borderLeft: `3px solid ${stColor}`,
                                            display: 'flex',
                                            alignItems: 'flex-start',
                                            justifyContent: 'space-between',
                                            gap: 1,
                                        }}
                                    >
                                        <Box sx={{ minWidth: 0, flex: 1, display: 'flex', flexDirection: 'column', gap: 0.65 }}>
                                            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
                                                <Typography
                                                    variant="body2"
                                                    sx={{ color: themeTokens.text, fontWeight: 800, fontSize: '0.84rem' }}
                                                >
                                                    {event.machineLabel}
                                                </Typography>
                                                <Typography
                                                    variant="caption"
                                                    sx={{
                                                        color: themeTokens.textMuted,
                                                        fontWeight: 600,
                                                        fontVariantNumeric: 'tabular-nums',
                                                    }}
                                                >
                                                    {formatTimestamp(event.timestamp)}
                                                </Typography>
                                            </Box>

                                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                                                <Chip
                                                    size="small"
                                                    icon={
                                                        <Box
                                                            sx={{
                                                                width: 6,
                                                                height: 6,
                                                                borderRadius: '50%',
                                                                bgcolor: stColor,
                                                                ml: '6px !important',
                                                            }}
                                                        />
                                                    }
                                                    label={stMeta?.label || event.targetStatus}
                                                    sx={{
                                                        height: 22,
                                                        borderRadius: 1.5,
                                                        bgcolor: `${stColor}20`,
                                                        color: themeTokens.text,
                                                        border: `1px solid ${stColor}45`,
                                                        fontWeight: 700,
                                                        fontSize: '0.7rem',
                                                    }}
                                                />
                                                {event.failureType && event.failureType !== 'Ninguna' && (
                                                    <Chip
                                                        size="small"
                                                        label={event.failureType}
                                                        sx={{
                                                            height: 22,
                                                            borderRadius: 1.5,
                                                            bgcolor: themeTokens.inputBg,
                                                            color: themeTokens.textSecondary,
                                                            border: `1px solid ${themeTokens.border}`,
                                                            fontWeight: 600,
                                                            fontSize: '0.7rem',
                                                        }}
                                                    />
                                                )}
                                            </Box>

                                            {(event.generatedBy || event.observation) && (
                                                <Typography
                                                    variant="caption"
                                                    sx={{ color: themeTokens.textMuted, lineHeight: 1.35 }}
                                                >
                                                    {event.generatedBy && <span>{event.generatedBy}</span>}
                                                    {event.generatedBy && event.observation && ' · '}
                                                    {event.observation && <span>{event.observation}</span>}
                                                </Typography>
                                            )}
                                        </Box>

                                        <Tooltip title="Quitar de la cola" arrow>
                                            <IconButton
                                                size="small"
                                                onClick={() => removeEvent(event.id)}
                                                sx={{
                                                    color: themeTokens.textMuted,
                                                    borderRadius: 1.5,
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
                                );
                            })}
                        </Box>
                    )}

                    <Box sx={{ mt: 'auto', pt: 1.5, borderTop: `1px solid ${themeTokens.border}` }}>
                        <Button
                            variant="contained"
                            fullWidth
                            size="large"
                            disabled={pendingEvents.length === 0 || isUpdating}
                            startIcon={<SendIcon sx={{ fontSize: 18 }} />}
                            onClick={submitAll}
                            sx={{
                                py: 1.4,
                                borderRadius: 2,
                                fontWeight: 800,
                                textTransform: 'none',
                                bgcolor: themeTokens.success,
                                color: '#ffffff',
                                boxShadow: 'none',
                                '&:hover': {
                                    bgcolor: themeTokens.successHover,
                                    boxShadow: 'none',
                                },
                                '&.Mui-disabled': {
                                    bgcolor: themeTokens.inputBg,
                                    color: themeTokens.textMuted,
                                },
                            }}
                        >
                            {isUpdating
                                ? 'Procesando lote...'
                                : `Confirmar y registrar (${pendingEvents.length})`}
                        </Button>
                    </Box>
                </Paper>
            </Box>
        </Box>
    );
}
