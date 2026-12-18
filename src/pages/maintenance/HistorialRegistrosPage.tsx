import { useState, useEffect, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
    Box,
    Typography,
    Paper,
    Chip,
    TextField,
    MenuItem,
    IconButton,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Button,
    Tooltip,
    Grid,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Autocomplete,
    Switch,
} from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import SearchIcon from '@mui/icons-material/Search';
import RefreshIcon from '@mui/icons-material/Refresh';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import AddIcon from '@mui/icons-material/Add';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import FilterListIcon from '@mui/icons-material/FilterList';
import HistoryIcon from '@mui/icons-material/History';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import PrecisionManufacturingOutlinedIcon from '@mui/icons-material/PrecisionManufacturingOutlined';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import { Spinner, useIsMobile } from '../../shared/ui';
import { createSmartFilterOptions } from '../../shared/utils/search';
import { useDispatch, useSelector } from 'react-redux';
import {
    useGetLogsQuery,
    useLazyGetLogsQuery,
    useGetPlantsQuery,
    useDeleteLogMutation,
    useUpdateLogMutation,
} from '../../entities/maintenance/api/maintenance.api';
import {
    selectHistoryFilters,
    setHistoryFilters,
    resetHistoryFilters,
} from '../../entities/maintenance/model/maintenanceSlice';
import {
    FAILURE_TYPES as failureTypes,
    RESPONSABLES as responsables,
    MAINTENANCE_STATUS_COLORS as statusColors,
    MAINTENANCE_STATUS_LABELS as statusLabels,
} from '../../features/maintenance/constants/maintenanceConstants';

type DatePreset = 'today' | '7d' | '30d' | 'thisMonth' | 'all' | 'custom';

const themeTokens = {
    accent: '#f59e0b',
    accentHover: '#d97706',
    accentTextOnFill: '#000000',
    accentSoft: 'rgba(245, 158, 11, 0.12)',
    accentBorder: 'rgba(245, 158, 11, 0.34)',
    bgPrimary: 'var(--bg-primary, #0f1117)',
    bgDialog: 'var(--bg-secondary, #141821)',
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
    successSoft: 'rgba(16, 185, 129, 0.14)',
    successBorder: 'rgba(16, 185, 129, 0.34)',
    info: '#38bdf8',
    infoSoft: 'rgba(56, 189, 248, 0.13)',
    infoBorder: 'rgba(56, 189, 248, 0.36)',
    purple: '#a78bfa',
    danger: '#ef4444',
    dangerSoft: 'rgba(239, 68, 68, 0.12)',
    dangerBorder: 'rgba(239, 68, 68, 0.32)',
};

const fieldSx = {
    '& .MuiInputLabel-root': { color: themeTokens.textMuted, fontSize: '0.82rem' },
    '& .MuiInputLabel-root.Mui-focused': { color: themeTokens.accent },
    '& .MuiOutlinedInput-root': {
        bgcolor: themeTokens.inputBg,
        color: themeTokens.text,
        borderRadius: 2,
        fontSize: '0.85rem',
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

const tableHeadCellSx = {
    fontSize: '0.68rem',
    fontWeight: 700,
    letterSpacing: '0.06em',
    textTransform: 'uppercase' as const,
    color: themeTokens.textMuted,
    bgcolor: themeTokens.bgSubtle,
    borderBottom: `1px solid ${themeTokens.border}`,
    py: 1.4,
    whiteSpace: 'nowrap' as const,
};

const DATE_PRESETS: Array<{ key: Exclude<DatePreset, 'custom'>; label: string }> = [
    { key: 'today', label: 'Hoy' },
    { key: '7d', label: '7 días' },
    { key: '30d', label: '30 días' },
    { key: 'thisMonth', label: 'Este mes' },
    { key: 'all', label: 'Todo' },
];

export default function HistorialRegistrosPage() {
    const location = useLocation();
    const navigate = useNavigate();
    const isMobile = useIsMobile();
    const dispatch = useDispatch();
    const registroRoute = '/mantenimiento/registro';

    // Redux filters state triggers the actual query
    const filters = useSelector(selectHistoryFilters);

    // Local state for fast inputs without triggering API calls on typing
    const [localMachineNumber, setLocalMachineNumber] = useState(filters.machineNumber);
    const [localStartDate, setLocalStartDate] = useState(filters.startDate);
    const [localEndDate, setLocalEndDate] = useState(filters.endDate);
    const [localPlantId, setLocalPlantId] = useState(filters.plantId);
    const [localStatusFilter, setLocalStatusFilter] = useState(filters.statusFilter);
    const [localUseTimeFilter, setLocalUseTimeFilter] = useState(filters.useTimeFilter);
    const [localStartTime, setLocalStartTime] = useState(filters.startTime);
    const [localEndTime, setLocalEndTime] = useState(filters.endTime);
    const [activePreset, setActivePreset] = useState<DatePreset>('30d');
    const [visibleCount, setVisibleCount] = useState(50);

    // Synchronize local state if filters change externally
    useEffect(() => {
        setLocalMachineNumber(filters.machineNumber);
        setLocalStartDate(filters.startDate);
        setLocalEndDate(filters.endDate);
        setLocalPlantId(filters.plantId);
        setLocalStatusFilter(filters.statusFilter);
        setLocalUseTimeFilter(filters.useTimeFilter);
        setLocalStartTime(filters.startTime);
        setLocalEndTime(filters.endTime);
    }, [filters]);

    // Handle pre-selection from location state (navigation from specific machines)
    useEffect(() => {
        const state = location.state as { machineNumber?: number | string } | null;
        if (state?.machineNumber) {
            const numStr = String(state.machineNumber);
            const thirtyDaysAgo = new Date();
            thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
            const startStr = thirtyDaysAgo.toISOString().split('T')[0];

            setLocalMachineNumber(numStr);
            setLocalStartDate(startStr);
            setActivePreset('30d');

            dispatch(
                setHistoryFilters({
                    machineNumber: numStr,
                    startDate: startStr,
                })
            );
        }
    }, [location.state, dispatch]);

    // RTK Query API fetch using Redux store parameters
    const { data: plants = [] } = useGetPlantsQuery();
    const { data: logs = [], isLoading, isFetching, refetch } = useGetLogsQuery({
        startDate: filters.startDate,
        endDate: filters.endDate,
        plantId: filters.plantId || undefined,
        status: filters.statusFilter || undefined,
        machineNumber: filters.machineNumber || undefined,
    });
    const [triggerGetLogs, { isFetching: isExporting }] = useLazyGetLogsQuery();

    // Reset pagination when filters or data changes
    useEffect(() => {
        setVisibleCount(50);
    }, [filters, logs]);

    // Deletion state
    const [deleteLogItem, setDeleteLogItem] = useState<any | null>(null);
    const [deleteLog, { isLoading: isDeleting }] = useDeleteLogMutation();

    // Edit state
    const [editLogData, setEditLogData] = useState<any | null>(null);
    const [updateLog, { isLoading: isUpdating }] = useUpdateLogMutation();

    const filterStrings = useMemo(() => createSmartFilterOptions<string>((opt) => [opt]), []);

    const hasPendingFilterChanges = useMemo(() => {
        return (
            localMachineNumber.trim() !== (filters.machineNumber || '') ||
            localStartDate !== filters.startDate ||
            localEndDate !== filters.endDate ||
            localPlantId !== filters.plantId ||
            localStatusFilter !== filters.statusFilter ||
            localUseTimeFilter !== filters.useTimeFilter ||
            localStartTime !== filters.startTime ||
            localEndTime !== filters.endTime
        );
    }, [
        localMachineNumber,
        localStartDate,
        localEndDate,
        localPlantId,
        localStatusFilter,
        localUseTimeFilter,
        localStartTime,
        localEndTime,
        filters,
    ]);

    // Trigger update to Redux store
    const handleApplyFilters = () => {
        dispatch(
            setHistoryFilters({
                machineNumber: localMachineNumber.trim(),
                startDate: localStartDate,
                endDate: localEndDate,
                plantId: localPlantId,
                statusFilter: localStatusFilter,
                useTimeFilter: localUseTimeFilter,
                startTime: localStartTime,
                endTime: localEndTime,
            })
        );
    };

    const handleResetFilters = () => {
        setActivePreset('30d');
        dispatch(resetHistoryFilters());
    };

    const setPreset = (preset: Exclude<DatePreset, 'custom'>) => {
        const now = new Date();
        const end = now.toISOString().split('T')[0];
        let start = end;

        if (preset === 'today') {
            start = end;
        } else if (preset === '7d') {
            const d = new Date();
            d.setDate(d.getDate() - 7);
            start = d.toISOString().split('T')[0];
        } else if (preset === '30d') {
            const d = new Date();
            d.setDate(d.getDate() - 30);
            start = d.toISOString().split('T')[0];
        } else if (preset === 'thisMonth') {
            const d = new Date(now.getFullYear(), now.getMonth(), 1);
            start = d.toISOString().split('T')[0];
        } else if (preset === 'all') {
            start = '2024-01-01';
        }

        setActivePreset(preset);
        setLocalStartDate(start);
        setLocalEndDate(end);
        dispatch(setHistoryFilters({ startDate: start, endDate: end }));
    };

    const escapeXml = (unsafe: string) => {
        if (!unsafe) return '';
        return unsafe.replace(/[<>&'"]/g, (c) => {
            switch (c) {
                case '<': return '&lt;';
                case '>': return '&gt;';
                case '&': return '&amp;';
                case '\'': return '&apos;';
                case '"': return '&quot;';
                default: return c;
            }
        });
    };

    const handleExportExcel = async () => {
        try {
            dispatch(
                setHistoryFilters({
                    machineNumber: localMachineNumber.trim(),
                    startDate: localStartDate,
                    endDate: localEndDate,
                    plantId: localPlantId,
                    statusFilter: localStatusFilter,
                    useTimeFilter: localUseTimeFilter,
                    startTime: localStartTime,
                    endTime: localEndTime,
                })
            );

            const response = await triggerGetLogs({
                startDate: localStartDate,
                endDate: localEndDate,
                plantId: localPlantId || undefined,
                status: localStatusFilter || undefined,
                machineNumber: localMachineNumber.trim() || undefined,
            }).unwrap();

            let exportLogs = response;
            if (localUseTimeFilter) {
                exportLogs = response.filter((log: any) => {
                    const timeStr = new Date(log.timestamp).toTimeString().slice(0, 5);
                    if (localStartTime <= localEndTime) {
                        return timeStr >= localStartTime && timeStr <= localEndTime;
                    } else {
                        return timeStr >= localStartTime || timeStr <= localEndTime;
                    }
                });
            }

            if (exportLogs.length === 0) {
                alert('No hay registros para exportar con los filtros seleccionados.');
                return;
            }

            let xml = `<?xml version="1.0" encoding="utf-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:navigator"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
 <DocumentProperties xmlns="urn:schemas-microsoft-com:office:office">
  <Author>Sistema de Inventario</Author>
  <Created>${new Date().toISOString()}</Created>
 </DocumentProperties>
 <Styles>
  <Style ss:ID="Default" ss:Name="Normal">
   <Alignment ss:Vertical="Bottom"/>
   <Borders/>
   <Font ss:FontName="Segoe UI" x:Family="Swiss" ss:Size="10" ss:Color="#333333"/>
   <Interior/>
   <NumberFormat/>
   <Protection/>
  </Style>
  <Style ss:ID="Header">
   <Font ss:FontName="Segoe UI" x:Family="Swiss" ss:Size="10" ss:Color="#ffffff" ss:Bold="1"/>
   <Interior ss:Color="#1f2937" ss:Pattern="Solid"/>
   <Alignment ss:Horizontal="Center" ss:Vertical="Center"/>
  </Style>
  <Style ss:ID="RowStyle">
   <Alignment ss:Vertical="Center"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="Historial">
  <Table ss:DefaultColumnWidth="120">
   <Column ss:Width="120"/>
   <Column ss:Width="80"/>
   <Column ss:Width="100"/>
   <Column ss:Width="120"/>
   <Column ss:Width="120"/>
   <Column ss:Width="90"/>
   <Column ss:Width="120"/>
   <Column ss:Width="120"/>
   <Column ss:Width="250"/>
   <Row ss:AutoFitHeight="0" ss:Height="24">
    <Cell ss:StyleID="Header"><Data ss:Type="String">Fecha / Hora</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Máquina</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Planta</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Estado Anterior</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Estado Nuevo</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Duración</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Tipo de Falla</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Responsable</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Observaciones</Data></Cell>
   </Row>`;

            exportLogs.forEach((log: any) => {
                const dateStr = new Date(log.timestamp).toLocaleString('es-AR', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                });
                const machineNum = log.machine?.number || log.machineId?.slice(0, 6) || '-';
                const plantName =
                    log.machine?.plant?.name ||
                    plants.find((p: any) => p.id === log.machine?.plantId)?.name ||
                    '-';
                const fromStatus = statusLabels[log.fromStatus] || log.fromStatus || '-';
                const toStatus = statusLabels[log.toStatus] || log.toStatus || '-';
                const duration = log.durationFormatted || '-';
                const failureType = log.failureType || 'Ninguna';
                const generatedBy = log.generatedBy || '-';
                const observation = log.observation || '';

                xml += `
   <Row ss:AutoFitHeight="1" ss:StyleID="RowStyle">
    <Cell><Data ss:Type="String">${escapeXml(dateStr)}</Data></Cell>
    <Cell><Data ss:Type="String">${escapeXml(String(machineNum))}</Data></Cell>
    <Cell><Data ss:Type="String">${escapeXml(plantName)}</Data></Cell>
    <Cell><Data ss:Type="String">${escapeXml(fromStatus)}</Data></Cell>
    <Cell><Data ss:Type="String">${escapeXml(toStatus)}</Data></Cell>
    <Cell><Data ss:Type="String">${escapeXml(duration)}</Data></Cell>
    <Cell><Data ss:Type="String">${escapeXml(failureType)}</Data></Cell>
    <Cell><Data ss:Type="String">${escapeXml(generatedBy)}</Data></Cell>
    <Cell><Data ss:Type="String">${escapeXml(observation)}</Data></Cell>
   </Row>`;
            });

            xml += `
  </Table>
 </Worksheet>
</Workbook>`;

            const blob = new Blob([xml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.setAttribute('download', `historial_mantenimiento_${new Date().toISOString().split('T')[0]}.xls`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        } catch (error) {
            console.error('Error al exportar a Excel:', error);
            alert('Error al descargar el archivo de Excel.');
        }
    };

    const handleDelete = async () => {
        if (!deleteLogItem) return;
        try {
            await deleteLog(deleteLogItem.id).unwrap();
            setDeleteLogItem(null);
        } catch (error) {
            console.error('Error deleting log:', error);
            alert('Error al eliminar el registro.');
        }
    };

    // Local memory filter for specific hours if time filter is enabled
    const filteredLogs = useMemo(() => {
        if (!filters.useTimeFilter) return logs;
        return logs.filter((log: any) => {
            const timeStr = new Date(log.timestamp).toTimeString().slice(0, 5);
            if (filters.startTime <= filters.endTime) {
                return timeStr >= filters.startTime && timeStr <= filters.endTime;
            } else {
                return timeStr >= filters.startTime || timeStr <= filters.endTime;
            }
        });
    }, [logs, filters.useTimeFilter, filters.startTime, filters.endTime]);

    // Summary metrics
    const metrics = useMemo(() => {
        let issuesCount = 0;
        let reactivationsCount = 0;
        const uniqueMachines = new Set<string>();

        filteredLogs.forEach((log: any) => {
            if (log.toStatus === 'ACTIVA') {
                reactivationsCount++;
            } else {
                issuesCount++;
            }
            const mKey = log.machineId || log.machine?.id || log.machine?.number;
            if (mKey) uniqueMachines.add(String(mKey));
        });

        return {
            total: filteredLogs.length,
            issuesCount,
            reactivationsCount,
            uniqueMachinesCount: uniqueMachines.size,
        };
    }, [filteredLogs]);

    const visibleLogs = useMemo(() => filteredLogs.slice(0, visibleCount), [filteredLogs, visibleCount]);

    const formatDateTime = (iso?: string | null) => {
        if (!iso) return '—';
        return new Date(iso).toLocaleString('es-AR', {
            day: '2-digit',
            month: '2-digit',
            year: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
        });
    };

    const renderStatusTransition = (fromStatus?: string, toStatus?: string) => {
        const toColor = statusColors[toStatus || ''] || themeTokens.textMuted;
        const fromLabel = statusLabels[fromStatus || ''] || fromStatus || '—';
        const toLabel = statusLabels[toStatus || ''] || toStatus || '—';

        return (
            <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.65, flexWrap: 'wrap' }}>
                <Chip
                    label={fromLabel}
                    size="small"
                    sx={{
                        height: 21,
                        borderRadius: 1.5,
                        bgcolor: themeTokens.inputBg,
                        color: themeTokens.textMuted,
                        border: `1px solid ${themeTokens.border}`,
                        fontSize: '0.67rem',
                        fontWeight: 600,
                        '& .MuiChip-label': { px: 0.8 },
                    }}
                />
                <Typography component="span" sx={{ color: themeTokens.textMuted, fontSize: '0.75rem', fontWeight: 800 }}>
                    →
                </Typography>
                <Chip
                    size="small"
                    icon={
                        <Box
                            sx={{
                                width: 6,
                                height: 6,
                                borderRadius: '50%',
                                bgcolor: toColor,
                                ml: '6px !important',
                            }}
                        />
                    }
                    label={toLabel}
                    sx={{
                        height: 22,
                        borderRadius: 1.5,
                        bgcolor: `${toColor}1e`,
                        color: themeTokens.text,
                        border: `1px solid ${toColor}48`,
                        fontSize: '0.7rem',
                        fontWeight: 800,
                        '& .MuiChip-label': { px: 0.85 },
                    }}
                />
            </Box>
        );
    };

    return (
        <Box
            sx={{
                p: isMobile ? 1.5 : 3,
                maxWidth: '1380px',
                margin: '0 auto',
                color: themeTokens.text,
                display: 'flex',
                flexDirection: 'column',
                gap: 2.5,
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
                        Historial de Mantenimiento
                    </Typography>
                    <Typography variant="caption" sx={{ color: themeTokens.textMuted, display: 'block', mt: 0.4 }}>
                        Consulta, auditoría, edición y exportación de novedades, fallas y paradas en máquinas
                    </Typography>
                </Box>

                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap', width: { xs: '100%', sm: 'auto' } }}>
                    <Button
                        variant="outlined"
                        size="small"
                        startIcon={<RefreshIcon sx={{ fontSize: 17 }} />}
                        onClick={() => refetch()}
                        disabled={isFetching}
                        sx={{
                            borderColor: themeTokens.border,
                            color: themeTokens.textSecondary,
                            bgcolor: themeTokens.bgSurface,
                            fontWeight: 700,
                            borderRadius: 2,
                            px: 1.5,
                            py: 0.85,
                            textTransform: 'none',
                            '&:hover': {
                                borderColor: themeTokens.borderStrong,
                                bgcolor: themeTokens.bgHover,
                                color: themeTokens.text,
                            },
                        }}
                    >
                        Recargar
                    </Button>

                    <Button
                        variant="outlined"
                        size="small"
                        startIcon={<FileDownloadIcon sx={{ fontSize: 17 }} />}
                        onClick={handleExportExcel}
                        disabled={isExporting || isFetching}
                        sx={{
                            borderColor: themeTokens.successBorder,
                            color: themeTokens.success,
                            bgcolor: themeTokens.successSoft,
                            fontWeight: 700,
                            borderRadius: 2,
                            px: 1.6,
                            py: 0.85,
                            textTransform: 'none',
                            '&:hover': {
                                borderColor: themeTokens.success,
                                bgcolor: 'rgba(16, 185, 129, 0.22)',
                            },
                            '&.Mui-disabled': {
                                borderColor: themeTokens.border,
                                color: themeTokens.textMuted,
                                bgcolor: 'transparent',
                            },
                        }}
                    >
                        {isExporting ? 'Exportando...' : 'Exportar Excel'}
                    </Button>

                    <Button
                        variant="contained"
                        size="small"
                        startIcon={<AddIcon sx={{ fontSize: 18 }} />}
                        onClick={() => navigate(registroRoute)}
                        sx={{
                            bgcolor: themeTokens.accent,
                            color: themeTokens.accentTextOnFill,
                            fontWeight: 800,
                            borderRadius: 2,
                            px: 1.9,
                            py: 0.85,
                            textTransform: 'none',
                            boxShadow: 'none',
                            '&:hover': {
                                bgcolor: themeTokens.accentHover,
                                boxShadow: 'none',
                            },
                        }}
                    >
                        Nueva Novedad
                    </Button>
                </Box>
            </Box>

            {/* KPI Summary Strip */}
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' },
                    gap: 1.5,
                }}
            >
                <Paper
                    elevation={0}
                    sx={{
                        bgcolor: themeTokens.bgSurface,
                        border: `1px solid ${themeTokens.border}`,
                        borderRadius: 2.5,
                        p: { xs: 1.75, sm: 2 },
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 0.75,
                    }}
                >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, color: themeTokens.textMuted }}>
                        <HistoryIcon sx={{ fontSize: 16, color: themeTokens.info }} />
                        <Typography sx={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                            Total Registros
                        </Typography>
                    </Box>
                    <Typography
                        variant="h5"
                        sx={{ fontWeight: 800, color: themeTokens.text, fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}
                    >
                        {metrics.total}
                    </Typography>
                </Paper>

                <Paper
                    elevation={0}
                    sx={{
                        bgcolor: themeTokens.bgSurface,
                        border: `1px solid ${themeTokens.border}`,
                        borderRadius: 2.5,
                        p: { xs: 1.75, sm: 2 },
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 0.75,
                    }}
                >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, color: themeTokens.textMuted }}>
                        <WarningAmberRoundedIcon sx={{ fontSize: 16, color: themeTokens.accent }} />
                        <Typography sx={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                            Paradas / Novedades
                        </Typography>
                    </Box>
                    <Typography
                        variant="h5"
                        sx={{ fontWeight: 800, color: themeTokens.accent, fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}
                    >
                        {metrics.issuesCount}
                    </Typography>
                </Paper>

                <Paper
                    elevation={0}
                    sx={{
                        bgcolor: themeTokens.bgSurface,
                        border: `1px solid ${themeTokens.border}`,
                        borderRadius: 2.5,
                        p: { xs: 1.75, sm: 2 },
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 0.75,
                    }}
                >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, color: themeTokens.textMuted }}>
                        <CheckCircleOutlineIcon sx={{ fontSize: 16, color: themeTokens.success }} />
                        <Typography sx={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                            Puestas en Marcha
                        </Typography>
                    </Box>
                    <Typography
                        variant="h5"
                        sx={{ fontWeight: 800, color: themeTokens.success, fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}
                    >
                        {metrics.reactivationsCount}
                    </Typography>
                </Paper>

                <Paper
                    elevation={0}
                    sx={{
                        bgcolor: themeTokens.bgSurface,
                        border: `1px solid ${themeTokens.border}`,
                        borderRadius: 2.5,
                        p: { xs: 1.75, sm: 2 },
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 0.75,
                    }}
                >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, color: themeTokens.textMuted }}>
                        <PrecisionManufacturingOutlinedIcon sx={{ fontSize: 16, color: themeTokens.purple }} />
                        <Typography sx={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                            Máq. Intervenidas
                        </Typography>
                    </Box>
                    <Typography
                        variant="h5"
                        sx={{ fontWeight: 800, color: themeTokens.purple, fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}
                    >
                        {metrics.uniqueMachinesCount}
                    </Typography>
                </Paper>
            </Box>

            {/* Filters Panel */}
            <Paper
                elevation={0}
                sx={{
                    bgcolor: themeTokens.bgSurface,
                    border: `1px solid ${themeTokens.border}`,
                    borderRadius: 3,
                    p: { xs: 2, sm: 2.5 },
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 2,
                }}
            >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.85 }}>
                        <FilterListIcon sx={{ fontSize: 17, color: themeTokens.accent }} />
                        <Typography sx={{ ...sectionLabelSx, mb: 0, color: themeTokens.textSecondary }}>
                            Filtros de búsqueda
                        </Typography>
                    </Box>

                    {/* Quick date presets */}
                    <Box sx={{ display: 'flex', gap: 0.6, flexWrap: 'wrap', alignItems: 'center' }}>
                        {DATE_PRESETS.map((p) => {
                            const active = activePreset === p.key;
                            return (
                                <Chip
                                    key={p.key}
                                    label={p.label}
                                    size="small"
                                    clickable
                                    onClick={() => setPreset(p.key)}
                                    sx={{
                                        height: 26,
                                        borderRadius: 1.75,
                                        fontSize: '0.73rem',
                                        fontWeight: active ? 800 : 600,
                                        bgcolor: active ? themeTokens.accentSoft : 'transparent',
                                        color: active ? themeTokens.accent : themeTokens.textMuted,
                                        border: `1px solid ${active ? themeTokens.accentBorder : themeTokens.border}`,
                                        '&:hover': {
                                            bgcolor: active ? themeTokens.accentSoft : themeTokens.bgHover,
                                            color: active ? themeTokens.accent : themeTokens.text,
                                        },
                                    }}
                                />
                            );
                        })}
                    </Box>
                </Box>

                <Grid container spacing={1.75} alignItems="center">
                    <Grid size={{ xs: 6, sm: 4, md: 1.8 }}>
                        <TextField
                            label="N° Máquina"
                            fullWidth
                            size="small"
                            placeholder="Ej: 12"
                            value={localMachineNumber}
                            onChange={(e) => setLocalMachineNumber(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleApplyFilters()}
                            slotProps={{ htmlInput: { inputMode: 'numeric' } }}
                            sx={fieldSx}
                        />
                    </Grid>

                    <Grid size={{ xs: 6, sm: 4, md: 2.6 }}>
                        <TextField
                            select
                            label="Planta"
                            value={localPlantId}
                            onChange={(e) => setLocalPlantId(e.target.value)}
                            size="small"
                            fullWidth
                            sx={fieldSx}
                        >
                            <MenuItem value="">Todas las plantas</MenuItem>
                            {plants.map((p: any) => (
                                <MenuItem key={p.id} value={p.id}>
                                    {p.name}
                                </MenuItem>
                            ))}
                        </TextField>
                    </Grid>

                    <Grid size={{ xs: 12, sm: 4, md: 2.6 }}>
                        <TextField
                            select
                            label="Movimiento / Estado"
                            value={localStatusFilter}
                            onChange={(e) => setLocalStatusFilter(e.target.value)}
                            size="small"
                            fullWidth
                            sx={fieldSx}
                        >
                            <MenuItem value="">Todos los movimientos</MenuItem>
                            {Object.keys(statusLabels).map((key) => (
                                <MenuItem key={key} value={key}>
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                        <Box
                                            sx={{
                                                width: 8,
                                                height: 8,
                                                borderRadius: '50%',
                                                bgcolor: statusColors[key] || themeTokens.textMuted,
                                            }}
                                        />
                                        {statusLabels[key]}
                                    </Box>
                                </MenuItem>
                            ))}
                        </TextField>
                    </Grid>

                    <Grid size={{ xs: 6, sm: 6, md: 2.5 }}>
                        <TextField
                            label="Desde"
                            type="date"
                            fullWidth
                            size="small"
                            value={localStartDate}
                            onChange={(e) => {
                                setLocalStartDate(e.target.value);
                                setActivePreset('custom');
                            }}
                            onKeyDown={(e) => e.key === 'Enter' && handleApplyFilters()}
                            InputLabelProps={{ shrink: true }}
                            sx={fieldSx}
                        />
                    </Grid>

                    <Grid size={{ xs: 6, sm: 6, md: 2.5 }}>
                        <TextField
                            label="Hasta"
                            type="date"
                            fullWidth
                            size="small"
                            value={localEndDate}
                            onChange={(e) => {
                                setLocalEndDate(e.target.value);
                                setActivePreset('custom');
                            }}
                            onKeyDown={(e) => e.key === 'Enter' && handleApplyFilters()}
                            InputLabelProps={{ shrink: true }}
                            sx={fieldSx}
                        />
                    </Grid>

                    {/* Franja horaria opcional + acciones */}
                    <Grid size={{ xs: 12 }}>
                        <Box
                            sx={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                gap: 1.5,
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                pt: 0.5,
                            }}
                        >
                            <Box sx={{ display: 'flex', gap: 1.25, alignItems: 'center', flexWrap: 'wrap' }}>
                                <Box
                                    onClick={() => setLocalUseTimeFilter((prev) => !prev)}
                                    sx={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: 0.5,
                                        px: 1.25,
                                        py: 0.35,
                                        borderRadius: 2,
                                        cursor: 'pointer',
                                        userSelect: 'none',
                                        bgcolor: localUseTimeFilter ? themeTokens.infoSoft : themeTokens.bgSubtle,
                                        border: `1px solid ${localUseTimeFilter ? themeTokens.infoBorder : themeTokens.border}`,
                                    }}
                                >
                                    <AccessTimeIcon
                                        sx={{
                                            fontSize: 15,
                                            color: localUseTimeFilter ? themeTokens.info : themeTokens.textMuted,
                                        }}
                                    />
                                    <Typography
                                        variant="caption"
                                        sx={{
                                            fontWeight: 700,
                                            color: localUseTimeFilter ? themeTokens.info : themeTokens.textSecondary,
                                        }}
                                    >
                                        Filtrar por horario
                                    </Typography>
                                    <Switch
                                        size="small"
                                        checked={localUseTimeFilter}
                                        onChange={(e) => setLocalUseTimeFilter(e.target.checked)}
                                        onClick={(e) => e.stopPropagation()}
                                        sx={{
                                            '& .MuiSwitch-switchBase.Mui-checked': { color: themeTokens.info },
                                            '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                                                bgcolor: themeTokens.info,
                                            },
                                        }}
                                    />
                                </Box>

                                {localUseTimeFilter && (
                                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                                        <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'center' }}>
                                            <TextField
                                                select
                                                label="H. Inicio"
                                                size="small"
                                                value={localStartTime ? localStartTime.split(':')[0] : '00'}
                                                onChange={(e) => {
                                                    const m = localStartTime ? localStartTime.split(':')[1] : '00';
                                                    setLocalStartTime(`${e.target.value}:${m}`);
                                                }}
                                                sx={{ width: 84, ...fieldSx }}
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
                                            <TextField
                                                select
                                                label="M. Inicio"
                                                size="small"
                                                value={localStartTime ? localStartTime.split(':')[1] : '00'}
                                                onChange={(e) => {
                                                    const h = localStartTime ? localStartTime.split(':')[0] : '00';
                                                    setLocalStartTime(`${h}:${e.target.value}`);
                                                }}
                                                sx={{ width: 84, ...fieldSx }}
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
                                        </Box>

                                        <Typography variant="caption" sx={{ color: themeTokens.textMuted, fontWeight: 700 }}>
                                            a
                                        </Typography>

                                        <Box sx={{ display: 'flex', gap: 0.75, alignItems: 'center' }}>
                                            <TextField
                                                select
                                                label="H. Fin"
                                                size="small"
                                                value={localEndTime ? localEndTime.split(':')[0] : '23'}
                                                onChange={(e) => {
                                                    const m = localEndTime ? localEndTime.split(':')[1] : '59';
                                                    setLocalEndTime(`${e.target.value}:${m}`);
                                                }}
                                                sx={{ width: 84, ...fieldSx }}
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
                                            <TextField
                                                select
                                                label="M. Fin"
                                                size="small"
                                                value={localEndTime ? localEndTime.split(':')[1] : '59'}
                                                onChange={(e) => {
                                                    const h = localEndTime ? localEndTime.split(':')[0] : '23';
                                                    setLocalEndTime(`${h}:${e.target.value}`);
                                                }}
                                                sx={{ width: 84, ...fieldSx }}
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
                                        </Box>
                                    </Box>
                                )}
                            </Box>

                            <Box sx={{ display: 'flex', gap: 1, width: { xs: '100%', sm: 'auto' } }}>
                                <Button
                                    variant="outlined"
                                    size="small"
                                    startIcon={<RestartAltIcon sx={{ fontSize: 17 }} />}
                                    onClick={handleResetFilters}
                                    sx={{
                                        borderColor: themeTokens.border,
                                        color: themeTokens.textSecondary,
                                        fontWeight: 700,
                                        borderRadius: 2,
                                        px: 1.6,
                                        py: 0.85,
                                        textTransform: 'none',
                                        flex: { xs: 1, sm: 'none' },
                                        '&:hover': {
                                            borderColor: themeTokens.borderStrong,
                                            bgcolor: themeTokens.bgHover,
                                            color: themeTokens.text,
                                        },
                                    }}
                                >
                                    Limpiar
                                </Button>
                                <Button
                                    variant="contained"
                                    size="small"
                                    startIcon={<SearchIcon sx={{ fontSize: 17 }} />}
                                    onClick={handleApplyFilters}
                                    disabled={isFetching}
                                    sx={{
                                        bgcolor: hasPendingFilterChanges ? themeTokens.accent : themeTokens.inputBg,
                                        color: hasPendingFilterChanges ? themeTokens.accentTextOnFill : themeTokens.text,
                                        border: `1px solid ${
                                            hasPendingFilterChanges ? themeTokens.accent : themeTokens.borderStrong
                                        }`,
                                        fontWeight: 800,
                                        borderRadius: 2,
                                        px: 2.2,
                                        py: 0.85,
                                        textTransform: 'none',
                                        boxShadow: 'none',
                                        flex: { xs: 1, sm: 'none' },
                                        '&:hover': {
                                            bgcolor: hasPendingFilterChanges ? themeTokens.accentHover : themeTokens.bgHover,
                                            boxShadow: 'none',
                                        },
                                    }}
                                >
                                    {isFetching ? 'Buscando...' : 'Buscar'}
                                </Button>
                            </Box>
                        </Box>
                    </Grid>
                </Grid>
            </Paper>

            {/* Results Panel */}
            <Paper
                elevation={0}
                sx={{
                    bgcolor: themeTokens.bgSurface,
                    border: `1px solid ${themeTokens.border}`,
                    borderRadius: 3,
                    overflow: 'hidden',
                }}
            >
                <Box
                    sx={{
                        px: { xs: 2, sm: 2.5 },
                        py: 1.75,
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 1,
                        borderBottom: `1px solid ${themeTokens.border}`,
                    }}
                >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
                        <Typography variant="subtitle1" sx={{ fontWeight: 800, color: themeTokens.text }}>
                            Movimientos Registrados
                        </Typography>
                        <Chip
                            label={filteredLogs.length}
                            size="small"
                            sx={{
                                height: 22,
                                fontWeight: 800,
                                fontSize: '0.75rem',
                                bgcolor: themeTokens.accentSoft,
                                color: themeTokens.accent,
                                border: `1px solid ${themeTokens.accentBorder}`,
                                fontVariantNumeric: 'tabular-nums',
                            }}
                        />
                    </Box>

                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
                        {filteredLogs.length > 0 && (
                            <Typography variant="caption" sx={{ color: themeTokens.textMuted }}>
                                Mostrando {Math.min(visibleCount, filteredLogs.length)} de {filteredLogs.length}
                            </Typography>
                        )}
                        {isFetching && <Spinner />}
                    </Box>
                </Box>

                {isLoading ? (
                    <Box sx={{ p: 5, display: 'flex', justifyContent: 'center' }}>
                        <Spinner />
                    </Box>
                ) : filteredLogs.length === 0 ? (
                    <Box sx={{ p: { xs: 4, sm: 6 }, textAlign: 'center' }}>
                        <HistoryIcon sx={{ fontSize: 44, color: themeTokens.textMuted, opacity: 0.35, mb: 1 }} />
                        <Typography variant="body1" sx={{ color: themeTokens.text, fontWeight: 700 }}>
                            No se encontraron registros con los filtros aplicados
                        </Typography>
                        <Typography variant="body2" sx={{ color: themeTokens.textMuted, mt: 0.5 }}>
                            Probá cambiando el rango de fechas o limpiando los filtros para ver más movimientos.
                        </Typography>
                    </Box>
                ) : isMobile ? (
                    /* Mobile Cards */
                    <Box sx={{ p: 1.5, display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                        {visibleLogs.map((log: any) => {
                            const machineNumber = log.machine?.number || log.machineId?.slice(0, 6) || '—';
                            const plantName =
                                log.machine?.plant?.name ||
                                plants.find((p: any) => p.id === log.machine?.plantId)?.name ||
                                '—';
                            const toColor = statusColors[log.toStatus] || themeTokens.accent;

                            return (
                                <Box
                                    key={log.id}
                                    sx={{
                                        p: 1.75,
                                        borderRadius: 2.5,
                                        bgcolor: themeTokens.bgSubtle,
                                        border: `1px solid ${themeTokens.border}`,
                                        borderLeft: `3px solid ${toColor}`,
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: 1.25,
                                    }}
                                >
                                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1 }}>
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                            <Chip
                                                label={`Máq. ${machineNumber}`}
                                                size="small"
                                                sx={{
                                                    height: 24,
                                                    fontWeight: 800,
                                                    fontSize: '0.76rem',
                                                    bgcolor: themeTokens.inputBg,
                                                    color: themeTokens.text,
                                                    border: `1px solid ${themeTokens.border}`,
                                                    fontVariantNumeric: 'tabular-nums',
                                                }}
                                            />
                                            <Typography variant="caption" sx={{ color: themeTokens.textMuted, fontWeight: 600 }}>
                                                {plantName}
                                            </Typography>
                                        </Box>

                                        <Typography
                                            variant="caption"
                                            sx={{
                                                color: themeTokens.success,
                                                fontWeight: 800,
                                                fontVariantNumeric: 'tabular-nums',
                                            }}
                                        >
                                            {log.durationFormatted || '—'}
                                        </Typography>
                                    </Box>

                                    {renderStatusTransition(log.fromStatus, log.toStatus)}

                                    <Box
                                        sx={{
                                            display: 'grid',
                                            gridTemplateColumns: '1fr 1fr',
                                            gap: 1,
                                            p: 1,
                                            borderRadius: 1.75,
                                            bgcolor: themeTokens.bgSurface,
                                            border: `1px solid ${themeTokens.border}`,
                                        }}
                                    >
                                        <Box>
                                            <Typography sx={{ fontSize: '0.64rem', color: themeTokens.textMuted, fontWeight: 700, textTransform: 'uppercase' }}>
                                                Fecha / Hora
                                            </Typography>
                                            <Typography variant="caption" sx={{ color: themeTokens.textSecondary, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                                                {formatDateTime(log.timestamp)}
                                            </Typography>
                                        </Box>
                                        <Box>
                                            <Typography sx={{ fontSize: '0.64rem', color: themeTokens.textMuted, fontWeight: 700, textTransform: 'uppercase' }}>
                                                Falla
                                            </Typography>
                                            <Typography variant="caption" sx={{ color: themeTokens.textSecondary, fontWeight: 600 }}>
                                                {log.failureType || 'Ninguna'}
                                            </Typography>
                                        </Box>
                                    </Box>

                                    {(log.generatedBy || log.observation) && (
                                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.35 }}>
                                            {log.generatedBy && (
                                                <Typography variant="caption" sx={{ color: themeTokens.textSecondary }}>
                                                    <strong style={{ color: themeTokens.textMuted }}>Resp.:</strong> {log.generatedBy}
                                                </Typography>
                                            )}
                                            {log.observation && (
                                                <Typography variant="caption" sx={{ color: themeTokens.textMuted, whiteSpace: 'pre-line' }}>
                                                    {log.observation}
                                                </Typography>
                                            )}
                                        </Box>
                                    )}

                                    <Box sx={{ display: 'flex', gap: 0.75, justifyContent: 'flex-end', pt: 0.5, borderTop: `1px solid ${themeTokens.border}` }}>
                                        <IconButton
                                            size="small"
                                            onClick={() => setEditLogData(log)}
                                            sx={{
                                                color: themeTokens.textSecondary,
                                                border: `1px solid ${themeTokens.border}`,
                                                borderRadius: 1.75,
                                                '&:hover': { color: themeTokens.accent, borderColor: themeTokens.accentBorder },
                                            }}
                                        >
                                            <EditOutlinedIcon fontSize="small" />
                                        </IconButton>
                                        <IconButton
                                            size="small"
                                            onClick={() => setDeleteLogItem(log)}
                                            sx={{
                                                color: themeTokens.danger,
                                                border: `1px solid ${themeTokens.dangerBorder}`,
                                                borderRadius: 1.75,
                                                bgcolor: themeTokens.dangerSoft,
                                            }}
                                        >
                                            <DeleteOutlineIcon fontSize="small" />
                                        </IconButton>
                                    </Box>
                                </Box>
                            );
                        })}
                    </Box>
                ) : (
                    /* Desktop Table */
                    <TableContainer sx={{ bgcolor: 'transparent' }}>
                        <Table size="small">
                            <TableHead>
                                <TableRow>
                                    <TableCell sx={tableHeadCellSx}>Máquina</TableCell>
                                    <TableCell sx={tableHeadCellSx}>Planta</TableCell>
                                    <TableCell sx={tableHeadCellSx}>Fecha / Hora</TableCell>
                                    <TableCell sx={tableHeadCellSx}>Transición</TableCell>
                                    <TableCell sx={tableHeadCellSx}>Duración</TableCell>
                                    <TableCell sx={tableHeadCellSx}>Tipo de Falla</TableCell>
                                    <TableCell sx={tableHeadCellSx}>Responsable</TableCell>
                                    <TableCell sx={tableHeadCellSx}>Observaciones</TableCell>
                                    <TableCell align="right" sx={{ ...tableHeadCellSx, width: 92 }}>
                                        Acciones
                                    </TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {visibleLogs.map((log: any) => {
                                    const machineNumber = log.machine?.number || log.machineId?.slice(0, 6) || '—';
                                    const plantName =
                                        log.machine?.plant?.name ||
                                        plants.find((p: any) => p.id === log.machine?.plantId)?.name ||
                                        '—';
                                    const toColor = statusColors[log.toStatus] || themeTokens.textMuted;

                                    return (
                                        <TableRow
                                            key={log.id}
                                            sx={{
                                                transition: 'background-color 0.12s ease',
                                                '&:hover': { bgcolor: themeTokens.bgHover },
                                                '& td': {
                                                    borderBottom: `1px solid ${themeTokens.border}`,
                                                    py: 1.35,
                                                },
                                            }}
                                        >
                                            <TableCell sx={{ borderLeft: `3px solid ${toColor}`, whiteSpace: 'nowrap' }}>
                                                <Chip
                                                    label={`Máq. ${machineNumber}`}
                                                    size="small"
                                                    sx={{
                                                        height: 24,
                                                        fontWeight: 800,
                                                        fontSize: '0.76rem',
                                                        bgcolor: themeTokens.inputBg,
                                                        color: themeTokens.text,
                                                        border: `1px solid ${themeTokens.border}`,
                                                        fontVariantNumeric: 'tabular-nums',
                                                    }}
                                                />
                                            </TableCell>

                                            <TableCell sx={{ color: themeTokens.textMuted, fontSize: '0.83rem', whiteSpace: 'nowrap' }}>
                                                {plantName}
                                            </TableCell>

                                            <TableCell
                                                sx={{
                                                    color: themeTokens.textSecondary,
                                                    fontSize: '0.82rem',
                                                    whiteSpace: 'nowrap',
                                                    fontVariantNumeric: 'tabular-nums',
                                                }}
                                            >
                                                {formatDateTime(log.timestamp)}
                                            </TableCell>

                                            <TableCell sx={{ whiteSpace: 'nowrap' }}>
                                                {renderStatusTransition(log.fromStatus, log.toStatus)}
                                            </TableCell>

                                            <TableCell
                                                sx={{
                                                    color: themeTokens.success,
                                                    fontWeight: 800,
                                                    fontSize: '0.83rem',
                                                    whiteSpace: 'nowrap',
                                                    fontVariantNumeric: 'tabular-nums',
                                                }}
                                            >
                                                {log.durationFormatted || '—'}
                                            </TableCell>

                                            <TableCell sx={{ color: themeTokens.textSecondary, fontSize: '0.83rem', whiteSpace: 'nowrap' }}>
                                                {log.failureType || 'Ninguna'}
                                            </TableCell>

                                            <TableCell sx={{ color: themeTokens.textSecondary, fontSize: '0.83rem', whiteSpace: 'nowrap' }}>
                                                {log.generatedBy || '—'}
                                            </TableCell>

                                            <TableCell
                                                sx={{
                                                    color: themeTokens.textMuted,
                                                    fontSize: '0.82rem',
                                                    maxWidth: 230,
                                                    overflow: 'hidden',
                                                    textOverflow: 'ellipsis',
                                                    whiteSpace: 'nowrap',
                                                }}
                                            >
                                                <Tooltip title={log.observation || ''} arrow>
                                                    <span>{log.observation || '—'}</span>
                                                </Tooltip>
                                            </TableCell>

                                            <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                                                <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.4 }}>
                                                    <Tooltip title="Editar registro" arrow>
                                                        <IconButton
                                                            size="small"
                                                            onClick={() => setEditLogData(log)}
                                                            sx={{
                                                                color: themeTokens.textMuted,
                                                                borderRadius: 1.5,
                                                                '&:hover': {
                                                                    color: themeTokens.accent,
                                                                    bgcolor: themeTokens.accentSoft,
                                                                },
                                                            }}
                                                        >
                                                            <EditOutlinedIcon fontSize="small" />
                                                        </IconButton>
                                                    </Tooltip>
                                                    <Tooltip title="Eliminar registro" arrow>
                                                        <IconButton
                                                            size="small"
                                                            onClick={() => setDeleteLogItem(log)}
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
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </TableContainer>
                )}

                {/* Load more */}
                {filteredLogs.length > visibleCount && (
                    <Box
                        sx={{
                            p: 2,
                            textAlign: 'center',
                            borderTop: `1px solid ${themeTokens.border}`,
                            bgcolor: themeTokens.bgSubtle,
                        }}
                    >
                        <Button
                            variant="outlined"
                            size="small"
                            onClick={() => setVisibleCount((prev) => prev + 50)}
                            sx={{
                                borderColor: themeTokens.borderStrong,
                                color: themeTokens.text,
                                fontWeight: 700,
                                borderRadius: 2,
                                px: 2.5,
                                textTransform: 'none',
                                '&:hover': {
                                    borderColor: themeTokens.accent,
                                    bgcolor: themeTokens.accentSoft,
                                },
                            }}
                        >
                            Ver más ({visibleCount} de {filteredLogs.length})
                        </Button>
                    </Box>
                )}
            </Paper>

            {/* Delete Confirmation Dialog */}
            <Dialog
                open={!!deleteLogItem}
                onClose={() => setDeleteLogItem(null)}
                maxWidth="xs"
                fullWidth
                PaperProps={{
                    sx: {
                        bgcolor: themeTokens.bgDialog,
                        color: themeTokens.text,
                        borderRadius: 3,
                        border: `1px solid ${themeTokens.borderStrong}`,
                        backgroundImage: 'none',
                    },
                }}
            >
                <DialogTitle
                    sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1.25,
                        borderBottom: `1px solid ${themeTokens.border}`,
                        px: 2.5,
                        py: 2,
                    }}
                >
                    <Box
                        sx={{
                            width: 32,
                            height: 32,
                            borderRadius: 2,
                            bgcolor: themeTokens.dangerSoft,
                            border: `1px solid ${themeTokens.dangerBorder}`,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: themeTokens.danger,
                        }}
                    >
                        <DeleteOutlineIcon sx={{ fontSize: 18 }} />
                    </Box>
                    <Typography variant="subtitle1" sx={{ fontWeight: 800, color: themeTokens.text }}>
                        Eliminar registro
                    </Typography>
                </DialogTitle>

                <DialogContent sx={{ px: 2.5, py: 2.25 }}>
                    <Typography variant="body2" sx={{ color: themeTokens.textSecondary, mb: 2 }}>
                        Esta acción quitará el movimiento permanentemente de la{' '}
                        <strong style={{ color: themeTokens.text }}>
                            Máquina {deleteLogItem?.machine?.number || deleteLogItem?.machineId?.slice(0, 6) || ''}
                        </strong>
                        .
                    </Typography>
                    {deleteLogItem && (
                        <Box
                            sx={{
                                p: 1.75,
                                bgcolor: themeTokens.bgSurface,
                                borderRadius: 2,
                                border: `1px solid ${themeTokens.border}`,
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 0.75,
                            }}
                        >
                            <Typography variant="caption" sx={{ color: themeTokens.textSecondary }}>
                                <strong style={{ color: themeTokens.textMuted }}>Fecha / Hora:</strong>{' '}
                                {formatDateTime(deleteLogItem.timestamp)}
                            </Typography>
                            <Box>{renderStatusTransition(deleteLogItem.fromStatus, deleteLogItem.toStatus)}</Box>
                            <Typography variant="caption" sx={{ color: themeTokens.textSecondary }}>
                                <strong style={{ color: themeTokens.textMuted }}>Falla:</strong>{' '}
                                {deleteLogItem.failureType || 'Ninguna'}
                            </Typography>
                        </Box>
                    )}
                </DialogContent>

                <DialogActions sx={{ px: 2.5, py: 1.75, borderTop: `1px solid ${themeTokens.border}`, gap: 1 }}>
                    <Button
                        onClick={() => setDeleteLogItem(null)}
                        sx={{ color: themeTokens.textSecondary, fontWeight: 700, textTransform: 'none', borderRadius: 2 }}
                    >
                        Cancelar
                    </Button>
                    <Button
                        onClick={handleDelete}
                        color="error"
                        variant="contained"
                        disabled={isDeleting}
                        sx={{ fontWeight: 800, textTransform: 'none', borderRadius: 2, boxShadow: 'none' }}
                    >
                        {isDeleting ? 'Eliminando...' : 'Confirmar eliminación'}
                    </Button>
                </DialogActions>
            </Dialog>

            {/* Edit Dialog */}
            <Dialog
                open={!!editLogData}
                onClose={() => setEditLogData(null)}
                fullWidth
                maxWidth="sm"
                PaperProps={{
                    sx: {
                        bgcolor: themeTokens.bgDialog,
                        color: themeTokens.text,
                        borderRadius: 3,
                        border: `1px solid ${themeTokens.borderStrong}`,
                        backgroundImage: 'none',
                    },
                }}
            >
                <DialogTitle
                    sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1.25,
                        borderBottom: `1px solid ${themeTokens.border}`,
                        px: 3,
                        py: 2,
                    }}
                >
                    <Box
                        sx={{
                            width: 32,
                            height: 32,
                            borderRadius: 2,
                            bgcolor: themeTokens.accentSoft,
                            border: `1px solid ${themeTokens.accentBorder}`,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: themeTokens.accent,
                        }}
                    >
                        <EditOutlinedIcon sx={{ fontSize: 18 }} />
                    </Box>
                    <Box>
                        <Typography variant="subtitle1" sx={{ fontWeight: 800, lineHeight: 1.2 }}>
                            Editar Movimiento en el Historial
                        </Typography>
                        {editLogData?.machine?.number && (
                            <Typography variant="caption" sx={{ color: themeTokens.textMuted }}>
                                Máquina {editLogData.machine.number}
                            </Typography>
                        )}
                    </Box>
                </DialogTitle>

                <DialogContent sx={{ px: 3, py: 2.5 }}>
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.25, mt: 0.5 }}>
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                            <Typography component="span" sx={{ ...sectionLabelSx, mb: 0 }}>
                                Fecha y hora del movimiento
                            </Typography>
                            <TextField
                                type="date"
                                label="Fecha"
                                fullWidth
                                size="small"
                                InputLabelProps={{ shrink: true }}
                                value={
                                    editLogData?.timestamp
                                        ? new Date(
                                              new Date(editLogData.timestamp).getTime() -
                                                  new Date().getTimezoneOffset() * 60000
                                          )
                                              .toISOString()
                                              .split('T')[0]
                                        : ''
                                }
                                onChange={(e) => {
                                    const datePart = e.target.value;
                                    const currentISO = editLogData?.timestamp
                                        ? new Date(
                                              new Date(editLogData.timestamp).getTime() -
                                                  new Date().getTimezoneOffset() * 60000
                                          ).toISOString()
                                        : new Date().toISOString();
                                    const timePart = currentISO.slice(11, 16);
                                    setEditLogData({
                                        ...editLogData,
                                        timestamp: new Date(`${datePart}T${timePart}:00`).toISOString(),
                                    });
                                }}
                                sx={fieldSx}
                            />
                            <Box sx={{ display: 'flex', gap: 1.25 }}>
                                <TextField
                                    select
                                    fullWidth
                                    size="small"
                                    label="Hora"
                                    value={
                                        editLogData?.timestamp
                                            ? new Date(
                                                  new Date(editLogData.timestamp).getTime() -
                                                      new Date().getTimezoneOffset() * 60000
                                              )
                                                  .toISOString()
                                                  .slice(11, 13)
                                            : '00'
                                    }
                                    onChange={(e) => {
                                        const h = e.target.value;
                                        const currentISO = editLogData?.timestamp
                                            ? new Date(
                                                  new Date(editLogData.timestamp).getTime() -
                                                      new Date().getTimezoneOffset() * 60000
                                              ).toISOString()
                                            : new Date().toISOString();
                                        const datePart = currentISO.slice(0, 10);
                                        const m = currentISO.slice(14, 16);
                                        setEditLogData({
                                            ...editLogData,
                                            timestamp: new Date(`${datePart}T${h}:${m}:00`).toISOString(),
                                        });
                                    }}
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
                                <TextField
                                    select
                                    fullWidth
                                    size="small"
                                    label="Minuto"
                                    value={
                                        editLogData?.timestamp
                                            ? new Date(
                                                  new Date(editLogData.timestamp).getTime() -
                                                      new Date().getTimezoneOffset() * 60000
                                              )
                                                  .toISOString()
                                                  .slice(14, 16)
                                            : '00'
                                    }
                                    onChange={(e) => {
                                        const m = e.target.value;
                                        const currentISO = editLogData?.timestamp
                                            ? new Date(
                                                  new Date(editLogData.timestamp).getTime() -
                                                      new Date().getTimezoneOffset() * 60000
                                              ).toISOString()
                                            : new Date().toISOString();
                                        const datePart = currentISO.slice(0, 10);
                                        const h = currentISO.slice(11, 13);
                                        setEditLogData({
                                            ...editLogData,
                                            timestamp: new Date(`${datePart}T${h}:${m}:00`).toISOString(),
                                        });
                                    }}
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
                            </Box>
                        </Box>

                        <TextField
                            select
                            fullWidth
                            size="small"
                            disabled
                            label="Estado registrado (solo lectura)"
                            value={editLogData?.toStatus || ''}
                            sx={{ ...fieldSx, opacity: 0.7 }}
                        >
                            {Object.keys(statusLabels).map((key) => (
                                <MenuItem key={key} value={key}>
                                    {statusLabels[key]}
                                </MenuItem>
                            ))}
                        </TextField>

                        <Autocomplete
                            freeSolo
                            options={failureTypes}
                            value={editLogData?.failureType || ''}
                            onChange={(_, val) => setEditLogData({ ...editLogData, failureType: val || '' })}
                            onInputChange={(_, val) => setEditLogData({ ...editLogData, failureType: val })}
                            filterOptions={filterStrings}
                            autoHighlight
                            selectOnFocus
                            openOnFocus
                            handleHomeEndKeys
                            renderInput={(params) => (
                                <TextField {...params} fullWidth size="small" label="Tipo de falla" sx={fieldSx} />
                            )}
                        />

                        <Autocomplete
                            freeSolo
                            options={responsables}
                            value={editLogData?.generatedBy || ''}
                            onChange={(_, val) => setEditLogData({ ...editLogData, generatedBy: val || '' })}
                            onInputChange={(_, val) => setEditLogData({ ...editLogData, generatedBy: val })}
                            filterOptions={filterStrings}
                            autoHighlight
                            selectOnFocus
                            openOnFocus
                            handleHomeEndKeys
                            renderInput={(params) => (
                                <TextField {...params} fullWidth size="small" label="Responsable" sx={fieldSx} />
                            )}
                        />

                        <TextField
                            fullWidth
                            multiline
                            size="small"
                            rows={3}
                            label="Observaciones"
                            value={editLogData?.observation || ''}
                            onChange={(e) => setEditLogData({ ...editLogData, observation: e.target.value })}
                            sx={fieldSx}
                        />
                    </Box>
                </DialogContent>

                <DialogActions sx={{ px: 3, py: 2, borderTop: `1px solid ${themeTokens.border}`, gap: 1 }}>
                    <Button
                        onClick={() => setEditLogData(null)}
                        sx={{ color: themeTokens.textSecondary, fontWeight: 700, textTransform: 'none', borderRadius: 2 }}
                    >
                        Cancelar
                    </Button>
                    <Button
                        onClick={async () => {
                            if (!editLogData) return;
                            try {
                                await updateLog({
                                    id: editLogData.id,
                                    toStatus: editLogData.toStatus,
                                    generatedBy: editLogData.generatedBy,
                                    failureType: editLogData.failureType,
                                    observation: editLogData.observation,
                                    timestamp: editLogData.timestamp,
                                }).unwrap();
                                setEditLogData(null);
                            } catch {
                                alert('Error al actualizar el registro.');
                            }
                        }}
                        variant="contained"
                        disabled={isUpdating}
                        sx={{
                            bgcolor: themeTokens.accent,
                            color: themeTokens.accentTextOnFill,
                            fontWeight: 800,
                            textTransform: 'none',
                            borderRadius: 2,
                            px: 2.5,
                            boxShadow: 'none',
                            '&:hover': { bgcolor: themeTokens.accentHover, boxShadow: 'none' },
                        }}
                    >
                        {isUpdating ? 'Guardando...' : 'Guardar Cambios'}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}
