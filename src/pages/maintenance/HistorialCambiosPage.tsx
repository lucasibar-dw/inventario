import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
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
    Divider,
    Switch,
} from '@mui/material';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import SearchIcon from '@mui/icons-material/Search';
import RefreshIcon from '@mui/icons-material/Refresh';
import FileDownloadIcon from '@mui/icons-material/FileDownload';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import AddIcon from '@mui/icons-material/Add';
import TimerOutlinedIcon from '@mui/icons-material/TimerOutlined';
import PrecisionManufacturingOutlinedIcon from '@mui/icons-material/PrecisionManufacturingOutlined';
import AvTimerIcon from '@mui/icons-material/AvTimer';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import CheckIcon from '@mui/icons-material/Check';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import FilterListIcon from '@mui/icons-material/FilterList';

import { Spinner, useIsMobile } from '../../shared/ui';
import { createSmartFilterOptions } from '../../shared/utils/search';
import {
    useGetPlantsQuery,
    useGetMachinesQuery,
    useGetMachineChangesQuery,
    useLazyGetMachineChangesQuery,
    useUpdateMachineChangeMutation,
    useDeleteMachineChangeMutation,
} from '../../entities/maintenance/api/maintenance.api';
import type { MachineChange } from '../../entities/maintenance/api/maintenance.api';
import {
    CHANGE_TYPES,
    CHANGE_TYPE_COLORS,
    RESPONSABLES,
} from '../../features/maintenance/constants/maintenanceConstants';

interface EditChangeState {
    id: string;
    plantId: string;
    machineId: string;
    machineNumber: number | string;
    changeTypes: string[];
    startDate: string;
    startHour: string;
    startMinute: string;
    isOngoing: boolean;
    endDate: string;
    endHour: string;
    endMinute: string;
    observation: string;
    generatedBy: string;
}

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
    ongoing: '#38bdf8',
    ongoingSoft: 'rgba(56, 189, 248, 0.13)',
    ongoingBorder: 'rgba(56, 189, 248, 0.36)',
    purple: '#a78bfa',
    purpleSoft: 'rgba(167, 139, 250, 0.13)',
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

export default function HistorialCambiosPage() {
    const navigate = useNavigate();
    const isMobile = useIsMobile();
    const registroRoute = '/mantenimiento/cambios';

    // Default dates: last 30 days
    const todayStr = useMemo(() => new Date().toISOString().split('T')[0], []);
    const thirtyDaysAgoStr = useMemo(() => {
        const d = new Date();
        d.setDate(d.getDate() - 30);
        return d.toISOString().split('T')[0];
    }, []);

    // Filter fields (Applied state triggers the API query)
    const [appliedFilters, setAppliedFilters] = useState({
        plantId: '',
        machineNumber: '',
        startDate: thirtyDaysAgoStr,
        endDate: todayStr,
        changeType: '',
        generatedBy: '',
        search: '',
    });

    // Local inputs for fast editing before clicking "Buscar"
    const [localPlantId, setLocalPlantId] = useState('');
    const [localMachineNumber, setLocalMachineNumber] = useState('');
    const [localStartDate, setLocalStartDate] = useState(thirtyDaysAgoStr);
    const [localEndDate, setLocalEndDate] = useState(todayStr);
    const [localChangeType, setLocalChangeType] = useState('');
    const [localGeneratedBy, setLocalGeneratedBy] = useState('');
    const [localSearch, setLocalSearch] = useState('');
    const [activePreset, setActivePreset] = useState<DatePreset>('30d');
    const [onlyOngoing, setOnlyOngoing] = useState(false);
    const [visibleCount, setVisibleCount] = useState(50);

    // Queries
    const { data: plants = [] } = useGetPlantsQuery();
    const { data: changes = [], isLoading: loadingChanges, isFetching, refetch } = useGetMachineChangesQuery({
        plantId: appliedFilters.plantId || undefined,
        machineNumber: appliedFilters.machineNumber || undefined,
        startDate: appliedFilters.startDate || undefined,
        endDate: appliedFilters.endDate || undefined,
        changeType: appliedFilters.changeType || undefined,
        generatedBy: appliedFilters.generatedBy || undefined,
        search: appliedFilters.search || undefined,
    });
    const [triggerGetChanges, { isFetching: isExporting }] = useLazyGetMachineChangesQuery();

    // Deletion modal state
    const [deleteItem, setDeleteItem] = useState<MachineChange | null>(null);
    const [deleteMachineChange, { isLoading: isDeleting }] = useDeleteMachineChangeMutation();

    // Edit modal state
    const [editData, setEditData] = useState<EditChangeState | null>(null);
    const [updateMachineChange, { isLoading: isUpdating }] = useUpdateMachineChangeMutation();

    // For editing machine selection
    const { data: editPlantMachines = [], isLoading: loadingEditMachines } = useGetMachinesQuery(
        { plantId: editData?.plantId || '' },
        { skip: !editData?.plantId }
    );

    const filterEditMachines = useMemo(
        () => createSmartFilterOptions<any>((opt) => [`maquina ${opt.number}`, opt.number, opt.codigoInterno, opt.nombre]),
        []
    );
    const filterResponsables = useMemo(
        () => createSmartFilterOptions<string>((opt) => [opt]),
        []
    );

    // Filtered list (instant client toggle for ongoing changes)
    const displayedChanges = useMemo(() => {
        if (!onlyOngoing) return changes;
        return changes.filter((c: any) => !c.endTime);
    }, [changes, onlyOngoing]);

    const hasPendingFilterChanges = useMemo(() => {
        return (
            localPlantId !== appliedFilters.plantId ||
            localMachineNumber.trim() !== appliedFilters.machineNumber ||
            localStartDate !== appliedFilters.startDate ||
            localEndDate !== appliedFilters.endDate ||
            localChangeType !== appliedFilters.changeType ||
            localGeneratedBy !== appliedFilters.generatedBy ||
            localSearch.trim() !== appliedFilters.search
        );
    }, [
        localPlantId,
        localMachineNumber,
        localStartDate,
        localEndDate,
        localChangeType,
        localGeneratedBy,
        localSearch,
        appliedFilters,
    ]);

    // Filter Apply / Reset
    const handleApplyFilters = () => {
        setAppliedFilters({
            plantId: localPlantId,
            machineNumber: localMachineNumber.trim(),
            startDate: localStartDate,
            endDate: localEndDate,
            changeType: localChangeType,
            generatedBy: localGeneratedBy,
            search: localSearch.trim(),
        });
        setVisibleCount(50);
    };

    const handleResetFilters = () => {
        setLocalPlantId('');
        setLocalMachineNumber('');
        setLocalStartDate(thirtyDaysAgoStr);
        setLocalEndDate(todayStr);
        setLocalChangeType('');
        setLocalGeneratedBy('');
        setLocalSearch('');
        setActivePreset('30d');
        setOnlyOngoing(false);
        setAppliedFilters({
            plantId: '',
            machineNumber: '',
            startDate: thirtyDaysAgoStr,
            endDate: todayStr,
            changeType: '',
            generatedBy: '',
            search: '',
        });
        setVisibleCount(50);
    };

    // Quick Date Range Presets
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
        setAppliedFilters((prev) => ({ ...prev, startDate: start, endDate: end }));
        setVisibleCount(50);
    };

    // Metrics calculations
    const metrics = useMemo(() => {
        const totalChanges = changes.length;
        let ongoingCount = 0;
        let completedCount = 0;
        let totalMs = 0;
        const uniqueMachines = new Set<string>();

        changes.forEach((c: any) => {
            if (!c.endTime) {
                ongoingCount++;
            } else {
                completedCount++;
            }
            const ms =
                c.durationMs ||
                (c.endTime ? new Date(c.endTime).getTime() - new Date(c.startTime).getTime() : 0) ||
                0;
            if (ms > 0) totalMs += ms;
            if (c.machineId) uniqueMachines.add(c.machineId);
        });

        const avgMs = completedCount > 0 ? Math.round(totalMs / completedCount) : 0;

        const formatDuration = (ms: number) => {
            if (ms <= 0) return '0m';
            const totalMins = Math.floor(ms / 60000);
            const hours = Math.floor(totalMins / 60);
            const mins = totalMins % 60;
            const days = Math.floor(hours / 24);
            const remainingHours = hours % 24;

            if (days > 0) return `${days}d ${remainingHours}h ${mins}m`;
            if (hours > 0) return `${hours}h ${mins}m`;
            return `${mins}m`;
        };

        return {
            totalChanges,
            ongoingCount,
            totalTimeFormatted: formatDuration(totalMs),
            avgTimeFormatted: formatDuration(avgMs),
            uniqueMachinesCount: uniqueMachines.size,
        };
    }, [changes]);

    // Handle Edit Open
    const handleOpenEdit = (change: MachineChange, defaultToFinish = false) => {
        const startDt = new Date(change.startTime);
        const hasEnd = !!change.endTime;
        const endDt = hasEnd ? new Date(change.endTime!) : new Date();

        const sYear = startDt.getFullYear();
        const sMonth = String(startDt.getMonth() + 1).padStart(2, '0');
        const sDay = String(startDt.getDate()).padStart(2, '0');
        const sHours = String(startDt.getHours()).padStart(2, '0');
        const sMins = String(startDt.getMinutes()).padStart(2, '0');

        const eYear = endDt.getFullYear();
        const eMonth = String(endDt.getMonth() + 1).padStart(2, '0');
        const eDay = String(endDt.getDate()).padStart(2, '0');
        const eHours = String(endDt.getHours()).padStart(2, '0');
        const eMins = String(endDt.getMinutes()).padStart(2, '0');

        const plantId = (change as any).machine?.plantId || (change as any).machine?.plant?.id || plants[0]?.id || '';

        setEditData({
            id: change.id,
            plantId,
            machineId: change.machineId,
            machineNumber: change.machine?.number || '',
            changeTypes: [...(change.changeTypes || [])],
            startDate: `${sYear}-${sMonth}-${sDay}`,
            startHour: sHours,
            startMinute: sMins,
            isOngoing: defaultToFinish ? false : !hasEnd,
            endDate: `${eYear}-${eMonth}-${eDay}`,
            endHour: eHours,
            endMinute: eMins,
            observation: change.observation || '',
            generatedBy: change.generatedBy || '',
        });
    };

    const toggleEditChangeType = (value: string) => {
        if (!editData) return;
        setEditData((prev) => {
            if (!prev) return null;
            const exists = prev.changeTypes.includes(value);
            return {
                ...prev,
                changeTypes: exists
                    ? prev.changeTypes.filter((t) => t !== value)
                    : [...prev.changeTypes, value],
            };
        });
    };

    const handleSaveEdit = async () => {
        if (!editData) return;
        if (!editData.machineId) {
            return alert('Seleccioná una máquina.');
        }
        if (editData.changeTypes.length === 0) {
            return alert('Seleccioná al menos un tipo de cambio.');
        }

        const sH = parseInt(editData.startHour, 10);
        const sM = parseInt(editData.startMinute, 10);

        if (isNaN(sH) || sH < 0 || sH > 23 || isNaN(sM) || sM < 0 || sM > 59) {
            return alert('Hora de inicio no válida (00-23 para hora, 00-59 para minutos).');
        }

        const startStr = `${editData.startDate}T${String(sH).padStart(2, '0')}:${String(sM).padStart(2, '0')}:00`;
        const startDt = new Date(startStr);

        if (isNaN(startDt.getTime())) {
            return alert('Las fechas ingresadas no son válidas.');
        }

        let endTimeIso: string | null = null;

        if (!editData.isOngoing) {
            const eH = parseInt(editData.endHour, 10);
            const eM = parseInt(editData.endMinute, 10);

            if (isNaN(eH) || eH < 0 || eH > 23 || isNaN(eM) || eM < 0 || eM > 59) {
                return alert('Hora de arranque no válida (00-23 para hora, 00-59 para minutos).');
            }

            const endStr = `${editData.endDate}T${String(eH).padStart(2, '0')}:${String(eM).padStart(2, '0')}:00`;
            const endDt = new Date(endStr);

            if (isNaN(endDt.getTime())) {
                return alert('Las fechas de arranque ingresadas no son válidas.');
            }

            if (endDt <= startDt) {
                return alert('La hora de arranque debe ser posterior a la hora de inicio.');
            }

            endTimeIso = endDt.toISOString();
        }

        try {
            await updateMachineChange({
                id: editData.id,
                machineId: editData.machineId,
                changeTypes: editData.changeTypes,
                startTime: startDt.toISOString(),
                endTime: endTimeIso,
                observation: editData.observation || undefined,
                generatedBy: editData.generatedBy || undefined,
            }).unwrap();

            setEditData(null);
        } catch (error) {
            console.error('Error updating machine change:', error);
            alert('Error al actualizar el cambio.');
        }
    };

    // Handle Delete / Dar de baja
    const handleConfirmDelete = async () => {
        if (!deleteItem) return;
        try {
            await deleteMachineChange(deleteItem.id).unwrap();
            setDeleteItem(null);
        } catch (error) {
            console.error('Error deleting machine change:', error);
            alert('Error al dar de baja el cambio.');
        }
    };

    // Excel Export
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
            const dataToExport = await triggerGetChanges({
                plantId: appliedFilters.plantId || undefined,
                machineNumber: appliedFilters.machineNumber || undefined,
                startDate: appliedFilters.startDate || undefined,
                endDate: appliedFilters.endDate || undefined,
                changeType: appliedFilters.changeType || undefined,
                generatedBy: appliedFilters.generatedBy || undefined,
                search: appliedFilters.search || undefined,
            }).unwrap();

            if (!dataToExport || dataToExport.length === 0) {
                return alert('No hay cambios para exportar con los filtros seleccionados.');
            }

            let xml = `<?xml version="1.0" encoding="utf-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:navigator"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:html="http://www.w3.org/TR/REC-html40">
 <DocumentProperties xmlns="urn:schemas-microsoft-com:office:office">
  <Author>Sistema de Inventario y Mantenimiento</Author>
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
 <Worksheet ss:Name="Historial de Cambios">
  <Table ss:DefaultColumnWidth="120">
   <Column ss:Width="80"/>
   <Column ss:Width="110"/>
   <Column ss:Width="130"/>
   <Column ss:Width="130"/>
   <Column ss:Width="90"/>
   <Column ss:Width="160"/>
   <Column ss:Width="120"/>
   <Column ss:Width="250"/>
   <Row ss:AutoFitHeight="0" ss:Height="24">
    <Cell ss:StyleID="Header"><Data ss:Type="String">Máquina</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Planta</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Fecha Inicio</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Fecha Arranque</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Duración</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Tipos de Cambio</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Responsable</Data></Cell>
    <Cell ss:StyleID="Header"><Data ss:Type="String">Observaciones</Data></Cell>
   </Row>`;

            dataToExport.forEach((item: any) => {
                const machineNum = item.machine?.number || '-';
                const plantName =
                    item.machine?.plant?.name ||
                    plants.find((p: any) => p.id === item.machine?.plantId)?.name ||
                    '-';
                const startStr = new Date(item.startTime).toLocaleString('es-AR', {
                    day: '2-digit',
                    month: '2-digit',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: false,
                });
                const endStr = item.endTime
                    ? new Date(item.endTime).toLocaleString('es-AR', {
                          day: '2-digit',
                          month: '2-digit',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                          hour12: false,
                      })
                    : 'En curso';
                const duration = item.durationFormatted || (item.endTime ? '-' : 'En curso');
                const comboLabels = (item.changeTypes || [])
                    .map((ct: string) => CHANGE_TYPES.find((c) => c.value === ct)?.label || ct)
                    .join(', ');
                const generatedBy = item.generatedBy || '-';
                const observation = item.observation || '';

                xml += `
   <Row ss:AutoFitHeight="1" ss:StyleID="RowStyle">
    <Cell><Data ss:Type="String">${escapeXml(String(machineNum))}</Data></Cell>
    <Cell><Data ss:Type="String">${escapeXml(plantName)}</Data></Cell>
    <Cell><Data ss:Type="String">${escapeXml(startStr)}</Data></Cell>
    <Cell><Data ss:Type="String">${escapeXml(endStr)}</Data></Cell>
    <Cell><Data ss:Type="String">${escapeXml(duration)}</Data></Cell>
    <Cell><Data ss:Type="String">${escapeXml(comboLabels)}</Data></Cell>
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
            link.setAttribute('download', `historial_cambios_${new Date().toISOString().split('T')[0]}.xls`);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        } catch (error) {
            console.error('Error exporting to Excel:', error);
            alert('Error al generar la exportación a Excel.');
        }
    };

    const formatDateTime = (iso?: string | null) => {
        if (!iso) return '—';
        const d = new Date(iso);
        return d.toLocaleString('es-AR', {
            day: '2-digit',
            month: '2-digit',
            year: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
        });
    };

    const renderChangeTypeChips = (types: string[]) => (
        <Box sx={{ display: 'flex', gap: 0.6, flexWrap: 'wrap' }}>
            {(types || []).map((ct: string) => {
                const color = CHANGE_TYPE_COLORS[ct] || themeTokens.accent;
                const label = CHANGE_TYPES.find((c) => c.value === ct)?.label || ct;
                return (
                    <Chip
                        key={ct}
                        size="small"
                        icon={
                            <Box
                                sx={{
                                    width: 6,
                                    height: 6,
                                    borderRadius: '50%',
                                    bgcolor: color,
                                    ml: '6px !important',
                                }}
                            />
                        }
                        label={label}
                        sx={{
                            height: 23,
                            borderRadius: 1.5,
                            bgcolor: `${color}1c`,
                            color: themeTokens.text,
                            border: `1px solid ${color}45`,
                            fontWeight: 700,
                            fontSize: '0.7rem',
                            '& .MuiChip-label': { px: 0.9 },
                        }}
                    />
                );
            })}
        </Box>
    );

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
                        Historial de Cambios de Artículo
                    </Typography>
                    <Typography variant="caption" sx={{ color: themeTokens.textMuted, display: 'block', mt: 0.4 }}>
                        Consulta, auditoría, cierre de arranques y edición de combos de cambio en máquinas
                    </Typography>
                </Box>

                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap', width: { xs: '100%', sm: 'auto' } }}>
                    <Tooltip title="Recargar datos" arrow>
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
                    </Tooltip>

                    <Button
                        variant="outlined"
                        size="small"
                        startIcon={<FileDownloadIcon sx={{ fontSize: 17 }} />}
                        onClick={handleExportExcel}
                        disabled={isExporting || changes.length === 0}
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
                        Nuevo Cambio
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
                {/* Total Cambios */}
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
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, color: themeTokens.textMuted }}>
                            <SwapHorizIcon sx={{ fontSize: 16, color: themeTokens.ongoing }} />
                            <Typography sx={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                                Total Cambios
                            </Typography>
                        </Box>
                        {metrics.ongoingCount > 0 && (
                            <Chip
                                label={`${metrics.ongoingCount} en curso`}
                                size="small"
                                onClick={() => setOnlyOngoing((prev) => !prev)}
                                clickable
                                sx={{
                                    height: 20,
                                    fontSize: '0.66rem',
                                    fontWeight: 800,
                                    bgcolor: onlyOngoing ? themeTokens.ongoing : themeTokens.ongoingSoft,
                                    color: onlyOngoing ? '#000' : themeTokens.ongoing,
                                    border: `1px solid ${themeTokens.ongoingBorder}`,
                                    '& .MuiChip-label': { px: 0.8 },
                                }}
                            />
                        )}
                    </Box>
                    <Typography
                        variant="h5"
                        sx={{
                            fontWeight: 800,
                            color: themeTokens.text,
                            fontVariantNumeric: 'tabular-nums',
                            lineHeight: 1.1,
                        }}
                    >
                        {metrics.totalChanges}
                    </Typography>
                </Paper>

                {/* Tiempo Total Parada */}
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
                        <TimerOutlinedIcon sx={{ fontSize: 16, color: themeTokens.accent }} />
                        <Typography sx={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                            Parada Total
                        </Typography>
                    </Box>
                    <Typography
                        variant="h5"
                        sx={{
                            fontWeight: 800,
                            color: themeTokens.accent,
                            fontVariantNumeric: 'tabular-nums',
                            lineHeight: 1.1,
                        }}
                    >
                        {metrics.totalTimeFormatted}
                    </Typography>
                </Paper>

                {/* Duración Promedio */}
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
                        <AvTimerIcon sx={{ fontSize: 16, color: themeTokens.purple }} />
                        <Typography sx={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                            Duración Prom.
                        </Typography>
                    </Box>
                    <Typography
                        variant="h5"
                        sx={{
                            fontWeight: 800,
                            color: themeTokens.purple,
                            fontVariantNumeric: 'tabular-nums',
                            lineHeight: 1.1,
                        }}
                    >
                        {metrics.avgTimeFormatted}
                    </Typography>
                </Paper>

                {/* Máquinas Intervenidas */}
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
                        <PrecisionManufacturingOutlinedIcon sx={{ fontSize: 16, color: themeTokens.success }} />
                        <Typography sx={{ fontSize: '0.68rem', fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                            Máq. Intervenidas
                        </Typography>
                    </Box>
                    <Typography
                        variant="h5"
                        sx={{
                            fontWeight: 800,
                            color: themeTokens.success,
                            fontVariantNumeric: 'tabular-nums',
                            lineHeight: 1.1,
                        }}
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
                        {metrics.ongoingCount > 0 && (
                            <Chip
                                label={`Solo en curso (${metrics.ongoingCount})`}
                                size="small"
                                clickable
                                onClick={() => setOnlyOngoing((prev) => !prev)}
                                sx={{
                                    height: 26,
                                    borderRadius: 1.75,
                                    fontSize: '0.73rem',
                                    fontWeight: onlyOngoing ? 800 : 600,
                                    bgcolor: onlyOngoing ? themeTokens.ongoingSoft : 'transparent',
                                    color: onlyOngoing ? themeTokens.ongoing : themeTokens.textMuted,
                                    border: `1px solid ${onlyOngoing ? themeTokens.ongoingBorder : themeTokens.border}`,
                                    '&:hover': {
                                        bgcolor: themeTokens.ongoingSoft,
                                        color: themeTokens.ongoing,
                                    },
                                }}
                            />
                        )}
                    </Box>
                </Box>

                <Grid container spacing={1.75}>
                    <Grid size={{ xs: 12, sm: 6, md: 2.5 }}>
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

                    <Grid size={{ xs: 6, sm: 6, md: 1.75 }}>
                        <TextField
                            label="N° Máquina"
                            value={localMachineNumber}
                            onChange={(e) => setLocalMachineNumber(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleApplyFilters()}
                            placeholder="Ej: 104"
                            size="small"
                            fullWidth
                            inputProps={{ inputMode: 'numeric' }}
                            sx={fieldSx}
                        />
                    </Grid>

                    <Grid size={{ xs: 6, sm: 6, md: 2.75 }}>
                        <TextField
                            select
                            label="Tipo de cambio"
                            value={localChangeType}
                            onChange={(e) => setLocalChangeType(e.target.value)}
                            size="small"
                            fullWidth
                            sx={fieldSx}
                        >
                            <MenuItem value="">Todos los tipos</MenuItem>
                            {CHANGE_TYPES.map((ct) => (
                                <MenuItem key={ct.value} value={ct.value}>
                                    {ct.label}
                                </MenuItem>
                            ))}
                        </TextField>
                    </Grid>

                    <Grid size={{ xs: 12, sm: 6, md: 2.5 }}>
                        <TextField
                            select
                            label="Responsable"
                            value={localGeneratedBy}
                            onChange={(e) => setLocalGeneratedBy(e.target.value)}
                            size="small"
                            fullWidth
                            sx={fieldSx}
                        >
                            <MenuItem value="">Todos los responsables</MenuItem>
                            {RESPONSABLES.filter((r) => r !== 'Sin Asignar').map((r) => (
                                <MenuItem key={r} value={r}>
                                    {r}
                                </MenuItem>
                            ))}
                        </TextField>
                    </Grid>

                    <Grid size={{ xs: 12, sm: 12, md: 2.5 }}>
                        <TextField
                            label="Buscar texto / obs."
                            value={localSearch}
                            onChange={(e) => setLocalSearch(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && handleApplyFilters()}
                            placeholder="Artículo, nota..."
                            size="small"
                            fullWidth
                            sx={fieldSx}
                        />
                    </Grid>

                    <Grid size={{ xs: 6, sm: 4, md: 2.5 }}>
                        <TextField
                            label="Desde"
                            type="date"
                            value={localStartDate}
                            onChange={(e) => {
                                setLocalStartDate(e.target.value);
                                setActivePreset('custom');
                            }}
                            size="small"
                            fullWidth
                            InputLabelProps={{ shrink: true }}
                            sx={fieldSx}
                        />
                    </Grid>

                    <Grid size={{ xs: 6, sm: 4, md: 2.5 }}>
                        <TextField
                            label="Hasta"
                            type="date"
                            value={localEndDate}
                            onChange={(e) => {
                                setLocalEndDate(e.target.value);
                                setActivePreset('custom');
                            }}
                            size="small"
                            fullWidth
                            InputLabelProps={{ shrink: true }}
                            sx={fieldSx}
                        />
                    </Grid>

                    <Grid size={{ xs: 12, sm: 4, md: 7 }}>
                        <Box
                            sx={{
                                display: 'flex',
                                gap: 1,
                                justifyContent: { xs: 'stretch', sm: 'flex-end' },
                                alignItems: 'center',
                                height: '100%',
                            }}
                        >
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
                                sx={{
                                    bgcolor: hasPendingFilterChanges ? themeTokens.accent : themeTokens.inputBg,
                                    color: hasPendingFilterChanges ? themeTokens.accentTextOnFill : themeTokens.text,
                                    border: `1px solid ${hasPendingFilterChanges ? themeTokens.accent : themeTokens.borderStrong}`,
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
                                Buscar
                            </Button>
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
                            Registros de Cambios
                        </Typography>
                        <Chip
                            label={displayedChanges.length}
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
                        {displayedChanges.length > 0 && (
                            <Typography variant="caption" sx={{ color: themeTokens.textMuted }}>
                                Mostrando {Math.min(visibleCount, displayedChanges.length)} de {displayedChanges.length}
                            </Typography>
                        )}
                        {isFetching && <Spinner />}
                    </Box>
                </Box>

                {loadingChanges ? (
                    <Box sx={{ p: 5, display: 'flex', justifyContent: 'center' }}>
                        <Spinner />
                    </Box>
                ) : displayedChanges.length === 0 ? (
                    <Box sx={{ p: { xs: 4, sm: 6 }, textAlign: 'center' }}>
                        <SwapHorizIcon sx={{ fontSize: 44, color: themeTokens.textMuted, opacity: 0.35, mb: 1 }} />
                        <Typography variant="body1" sx={{ color: themeTokens.text, fontWeight: 700 }}>
                            No se encontraron cambios con los filtros aplicados
                        </Typography>
                        <Typography variant="body2" sx={{ color: themeTokens.textMuted, mt: 0.5 }}>
                            Probá ampliando el rango de fechas o limpiando los filtros para ver más resultados.
                        </Typography>
                    </Box>
                ) : isMobile ? (
                    /* Mobile Card List */
                    <Box sx={{ p: 1.5, display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                        {displayedChanges.slice(0, visibleCount).map((change: any) => {
                            const machineNumber = change.machine?.number || '—';
                            const plantName =
                                change.machine?.plant?.name ||
                                plants.find((p: any) => p.id === change.machine?.plantId)?.name ||
                                '—';
                            const isOngoingRow = !change.endTime;

                            return (
                                <Box
                                    key={change.id}
                                    sx={{
                                        p: 1.75,
                                        borderRadius: 2.5,
                                        bgcolor: themeTokens.bgSubtle,
                                        border: `1px solid ${isOngoingRow ? themeTokens.ongoingBorder : themeTokens.border}`,
                                        borderLeft: isOngoingRow ? `3px solid ${themeTokens.ongoing}` : undefined,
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
                                                    bgcolor: themeTokens.accentSoft,
                                                    color: themeTokens.accent,
                                                    border: `1px solid ${themeTokens.accentBorder}`,
                                                    fontVariantNumeric: 'tabular-nums',
                                                }}
                                            />
                                            <Typography variant="caption" sx={{ color: themeTokens.textMuted, fontWeight: 600 }}>
                                                {plantName}
                                            </Typography>
                                        </Box>

                                        {isOngoingRow ? (
                                            <Chip
                                                label="EN CURSO"
                                                size="small"
                                                sx={{
                                                    height: 22,
                                                    bgcolor: themeTokens.ongoingSoft,
                                                    color: themeTokens.ongoing,
                                                    border: `1px solid ${themeTokens.ongoingBorder}`,
                                                    fontWeight: 800,
                                                    fontSize: '0.68rem',
                                                }}
                                            />
                                        ) : (
                                            <Typography
                                                variant="caption"
                                                sx={{
                                                    color: themeTokens.accent,
                                                    fontWeight: 800,
                                                    fontVariantNumeric: 'tabular-nums',
                                                }}
                                            >
                                                {change.durationFormatted || '—'}
                                            </Typography>
                                        )}
                                    </Box>

                                    {renderChangeTypeChips(change.changeTypes || [])}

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
                                            <Typography sx={{ fontSize: '0.65rem', color: themeTokens.textMuted, fontWeight: 700, textTransform: 'uppercase' }}>
                                                Inicio
                                            </Typography>
                                            <Typography variant="caption" sx={{ color: themeTokens.textSecondary, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>
                                                {formatDateTime(change.startTime)}
                                            </Typography>
                                        </Box>
                                        <Box>
                                            <Typography sx={{ fontSize: '0.65rem', color: themeTokens.textMuted, fontWeight: 700, textTransform: 'uppercase' }}>
                                                Arranque
                                            </Typography>
                                            <Typography
                                                variant="caption"
                                                sx={{
                                                    color: isOngoingRow ? themeTokens.ongoing : themeTokens.textSecondary,
                                                    fontWeight: 600,
                                                    fontVariantNumeric: 'tabular-nums',
                                                }}
                                            >
                                                {isOngoingRow ? 'Pendiente' : formatDateTime(change.endTime)}
                                            </Typography>
                                        </Box>
                                    </Box>

                                    {(change.generatedBy || change.observation) && (
                                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.35 }}>
                                            {change.generatedBy && (
                                                <Typography variant="caption" sx={{ color: themeTokens.textSecondary }}>
                                                    <strong style={{ color: themeTokens.textMuted }}>Resp.:</strong> {change.generatedBy}
                                                </Typography>
                                            )}
                                            {change.observation && (
                                                <Typography variant="caption" sx={{ color: themeTokens.textMuted }}>
                                                    {change.observation}
                                                </Typography>
                                            )}
                                        </Box>
                                    )}

                                    <Box sx={{ display: 'flex', gap: 0.75, justifyContent: 'flex-end', pt: 0.5, borderTop: `1px solid ${themeTokens.border}` }}>
                                        {isOngoingRow && (
                                            <Button
                                                size="small"
                                                variant="outlined"
                                                startIcon={<PlayArrowRoundedIcon sx={{ fontSize: 16 }} />}
                                                onClick={() => handleOpenEdit(change, true)}
                                                sx={{
                                                    borderColor: themeTokens.successBorder,
                                                    color: themeTokens.success,
                                                    bgcolor: themeTokens.successSoft,
                                                    fontWeight: 700,
                                                    fontSize: '0.74rem',
                                                    borderRadius: 1.75,
                                                    textTransform: 'none',
                                                    mr: 'auto',
                                                }}
                                            >
                                                Cargar arranque
                                            </Button>
                                        )}
                                        <IconButton
                                            size="small"
                                            onClick={() => handleOpenEdit(change)}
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
                                            onClick={() => setDeleteItem(change)}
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
                                    <TableCell sx={tableHeadCellSx}>Inicio</TableCell>
                                    <TableCell sx={tableHeadCellSx}>Arranque</TableCell>
                                    <TableCell sx={tableHeadCellSx}>Duración</TableCell>
                                    <TableCell sx={tableHeadCellSx}>Tipos de Cambio</TableCell>
                                    <TableCell sx={tableHeadCellSx}>Responsable</TableCell>
                                    <TableCell sx={tableHeadCellSx}>Observaciones</TableCell>
                                    <TableCell align="right" sx={{ ...tableHeadCellSx, width: 112 }}>
                                        Acciones
                                    </TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {displayedChanges.slice(0, visibleCount).map((change: any) => {
                                    const machineNumber = change.machine?.number || '—';
                                    const plantName =
                                        change.machine?.plant?.name ||
                                        plants.find((p: any) => p.id === change.machine?.plantId)?.name ||
                                        '—';
                                    const isOngoingRow = !change.endTime;

                                    return (
                                        <TableRow
                                            key={change.id}
                                            sx={{
                                                bgcolor: isOngoingRow ? 'rgba(56, 189, 248, 0.035)' : 'transparent',
                                                transition: 'background-color 0.12s ease',
                                                '&:hover': { bgcolor: themeTokens.bgHover },
                                                '& td': {
                                                    borderBottom: `1px solid ${themeTokens.border}`,
                                                    py: 1.35,
                                                },
                                            }}
                                        >
                                            {/* Machine */}
                                            <TableCell
                                                sx={{
                                                    borderLeft: isOngoingRow
                                                        ? `3px solid ${themeTokens.ongoing}`
                                                        : '3px solid transparent',
                                                    whiteSpace: 'nowrap',
                                                }}
                                            >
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

                                            {/* Plant */}
                                            <TableCell sx={{ color: themeTokens.textMuted, fontSize: '0.83rem', whiteSpace: 'nowrap' }}>
                                                {plantName}
                                            </TableCell>

                                            {/* Start Time */}
                                            <TableCell
                                                sx={{
                                                    color: themeTokens.textSecondary,
                                                    fontSize: '0.82rem',
                                                    whiteSpace: 'nowrap',
                                                    fontVariantNumeric: 'tabular-nums',
                                                }}
                                            >
                                                {formatDateTime(change.startTime)}
                                            </TableCell>

                                            {/* End Time */}
                                            <TableCell
                                                sx={{
                                                    color: themeTokens.textSecondary,
                                                    fontSize: '0.82rem',
                                                    whiteSpace: 'nowrap',
                                                    fontVariantNumeric: 'tabular-nums',
                                                }}
                                            >
                                                {change.endTime ? (
                                                    formatDateTime(change.endTime)
                                                ) : (
                                                    <Chip
                                                        label="EN CURSO"
                                                        size="small"
                                                        sx={{
                                                            bgcolor: themeTokens.ongoingSoft,
                                                            color: themeTokens.ongoing,
                                                            fontWeight: 800,
                                                            fontSize: '0.68rem',
                                                            height: 22,
                                                            border: `1px solid ${themeTokens.ongoingBorder}`,
                                                        }}
                                                    />
                                                )}
                                            </TableCell>

                                            {/* Duration */}
                                            <TableCell
                                                sx={{
                                                    color: isOngoingRow ? themeTokens.ongoing : themeTokens.accent,
                                                    fontWeight: 800,
                                                    fontSize: '0.83rem',
                                                    whiteSpace: 'nowrap',
                                                    fontVariantNumeric: 'tabular-nums',
                                                }}
                                            >
                                                {change.durationFormatted || (isOngoingRow ? 'En curso' : '—')}
                                            </TableCell>

                                            {/* Change Types */}
                                            <TableCell>{renderChangeTypeChips(change.changeTypes || [])}</TableCell>

                                            {/* Responsible */}
                                            <TableCell sx={{ color: themeTokens.textSecondary, fontSize: '0.83rem', whiteSpace: 'nowrap' }}>
                                                {change.generatedBy || '—'}
                                            </TableCell>

                                            {/* Observations */}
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
                                                <Tooltip title={change.observation || ''} arrow>
                                                    <span>{change.observation || '—'}</span>
                                                </Tooltip>
                                            </TableCell>

                                            {/* Actions */}
                                            <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                                                <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.4 }}>
                                                    {isOngoingRow && (
                                                        <Tooltip title="Cargar arranque (cerrar cambio)" arrow>
                                                            <IconButton
                                                                size="small"
                                                                onClick={() => handleOpenEdit(change, true)}
                                                                sx={{
                                                                    color: themeTokens.success,
                                                                    bgcolor: themeTokens.successSoft,
                                                                    border: `1px solid ${themeTokens.successBorder}`,
                                                                    borderRadius: 1.5,
                                                                    '&:hover': { bgcolor: 'rgba(16, 185, 129, 0.25)' },
                                                                }}
                                                            >
                                                                <PlayArrowRoundedIcon fontSize="small" />
                                                            </IconButton>
                                                        </Tooltip>
                                                    )}
                                                    <Tooltip title="Editar cambio" arrow>
                                                        <IconButton
                                                            size="small"
                                                            onClick={() => handleOpenEdit(change)}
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
                                                    <Tooltip title="Dar de baja / eliminar" arrow>
                                                        <IconButton
                                                            size="small"
                                                            onClick={() => setDeleteItem(change)}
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

                {/* Pagination / Load more */}
                {displayedChanges.length > visibleCount && (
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
                            Cargar más ({visibleCount} de {displayedChanges.length})
                        </Button>
                    </Box>
                )}
            </Paper>

            {/* Edit Modal */}
            <Dialog
                open={!!editData}
                onClose={() => setEditData(null)}
                maxWidth="sm"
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
                        justifyContent: 'space-between',
                        borderBottom: `1px solid ${themeTokens.border}`,
                        px: 3,
                        py: 2,
                    }}
                >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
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
                                Editar Registro de Cambio
                            </Typography>
                            {editData?.machineNumber && (
                                <Typography variant="caption" sx={{ color: themeTokens.textMuted }}>
                                    Máquina {editData.machineNumber}
                                </Typography>
                            )}
                        </Box>
                    </Box>
                </DialogTitle>

                <DialogContent sx={{ px: 3, py: 2.5, display: 'flex', flexDirection: 'column', gap: 2.5 }}>
                    {editData && (
                        <>
                            {/* Plant & Machine Selection */}
                            <Grid container spacing={2} sx={{ mt: 0.25 }}>
                                <Grid size={{ xs: 12, sm: 6 }}>
                                    <TextField
                                        select
                                        label="Planta"
                                        value={editData.plantId}
                                        onChange={(e) => {
                                            setEditData((prev) =>
                                                prev ? { ...prev, plantId: e.target.value, machineId: '' } : null
                                            );
                                        }}
                                        size="small"
                                        fullWidth
                                        sx={fieldSx}
                                    >
                                        {plants.map((p: any) => (
                                            <MenuItem key={p.id} value={p.id}>
                                                {p.name}
                                            </MenuItem>
                                        ))}
                                    </TextField>
                                </Grid>
                                <Grid size={{ xs: 12, sm: 6 }}>
                                    <Autocomplete
                                        options={editPlantMachines}
                                        getOptionLabel={(opt: any) => `Máquina ${opt.number}`}
                                        value={editPlantMachines.find((m: any) => m.id === editData.machineId) || null}
                                        onChange={(_, val: any) => {
                                            setEditData((prev) =>
                                                prev
                                                    ? {
                                                          ...prev,
                                                          machineId: val?.id || '',
                                                          machineNumber: val?.number ?? '',
                                                      }
                                                    : null
                                            );
                                        }}
                                        filterOptions={filterEditMachines}
                                        autoHighlight
                                        selectOnFocus
                                        openOnFocus
                                        handleHomeEndKeys
                                        loading={loadingEditMachines}
                                        renderInput={(params) => (
                                            <TextField
                                                {...params}
                                                label="Máquina"
                                                variant="outlined"
                                                size="small"
                                                sx={fieldSx}
                                            />
                                        )}
                                        isOptionEqualToValue={(opt: any, val: any) => opt.id === val.id}
                                    />
                                </Grid>
                            </Grid>

                            {/* Change Types (Interactive Chips matching CambioArticuloPage) */}
                            <Box>
                                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                                    <Typography component="span" sx={{ ...sectionLabelSx, mb: 0 }}>
                                        Tipos de cambio <span style={{ color: themeTokens.accent }}>*</span>
                                    </Typography>
                                    {editData.changeTypes.length > 0 && (
                                        <Typography variant="caption" sx={{ color: themeTokens.accent, fontWeight: 700 }}>
                                            {editData.changeTypes.length}{' '}
                                            {editData.changeTypes.length === 1 ? 'seleccionado' : 'seleccionados'}
                                        </Typography>
                                    )}
                                </Box>
                                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.9 }}>
                                    {CHANGE_TYPES.map((ct) => {
                                        const active = editData.changeTypes.includes(ct.value);
                                        const color = CHANGE_TYPE_COLORS[ct.value] || themeTokens.accent;
                                        return (
                                            <Chip
                                                key={ct.value}
                                                clickable
                                                onClick={() => toggleEditChangeType(ct.value)}
                                                icon={
                                                    active ? (
                                                        <CheckIcon
                                                            sx={{
                                                                fontSize: '15px !important',
                                                                color: `${color} !important`,
                                                            }}
                                                        />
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
                                                    height: 32,
                                                    px: 0.4,
                                                    borderRadius: 2,
                                                    fontSize: '0.8rem',
                                                    fontWeight: active ? 800 : 600,
                                                    bgcolor: active ? `${color}24` : 'transparent',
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

                            {/* Horarios */}
                            <Grid container spacing={2.5}>
                                <Grid size={{ xs: 12, sm: 6 }}>
                                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                                        <Box sx={{ display: 'flex', alignItems: 'center', minHeight: 28 }}>
                                            <Typography component="span" sx={{ ...sectionLabelSx, mb: 0 }}>
                                                Hora de inicio <span style={{ color: themeTokens.accent }}>*</span>
                                            </Typography>
                                        </Box>
                                        <TextField
                                            type="date"
                                            label="Fecha"
                                            value={editData.startDate}
                                            onChange={(e) =>
                                                setEditData((prev) =>
                                                    prev ? { ...prev, startDate: e.target.value } : null
                                                )
                                            }
                                            size="small"
                                            fullWidth
                                            InputLabelProps={{ shrink: true }}
                                            sx={fieldSx}
                                        />
                                        <Box sx={{ display: 'flex', gap: 1 }}>
                                            <TextField
                                                label="Hora"
                                                value={editData.startHour}
                                                onChange={(e) =>
                                                    setEditData((prev) =>
                                                        prev ? { ...prev, startHour: e.target.value } : null
                                                    )
                                                }
                                                size="small"
                                                fullWidth
                                                inputProps={{ maxLength: 2, inputMode: 'numeric' }}
                                                sx={fieldSx}
                                            />
                                            <TextField
                                                label="Min"
                                                value={editData.startMinute}
                                                onChange={(e) =>
                                                    setEditData((prev) =>
                                                        prev ? { ...prev, startMinute: e.target.value } : null
                                                    )
                                                }
                                                size="small"
                                                fullWidth
                                                inputProps={{ maxLength: 2, inputMode: 'numeric' }}
                                                sx={fieldSx}
                                            />
                                        </Box>
                                    </Box>
                                </Grid>

                                <Grid size={{ xs: 12, sm: 6 }}>
                                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
                                        <Box
                                            sx={{
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                minHeight: 28,
                                            }}
                                        >
                                            <Typography component="span" sx={{ ...sectionLabelSx, mb: 0 }}>
                                                Hora de arranque
                                            </Typography>
                                            <Box
                                                onClick={() => {
                                                    const next = !editData.isOngoing;
                                                    const now = new Date();
                                                    setEditData((prev) =>
                                                        prev
                                                            ? {
                                                                  ...prev,
                                                                  isOngoing: next,
                                                                  endDate: next
                                                                      ? prev.endDate
                                                                      : now.toISOString().split('T')[0],
                                                                  endHour: next
                                                                      ? prev.endHour
                                                                      : String(now.getHours()).padStart(2, '0'),
                                                                  endMinute: next
                                                                      ? prev.endMinute
                                                                      : String(now.getMinutes()).padStart(2, '0'),
                                                              }
                                                            : null
                                                    );
                                                }}
                                                sx={{
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: 0.25,
                                                    cursor: 'pointer',
                                                    userSelect: 'none',
                                                }}
                                            >
                                                <Typography
                                                    variant="caption"
                                                    sx={{
                                                        fontSize: '0.72rem',
                                                        fontWeight: 700,
                                                        color: editData.isOngoing
                                                            ? themeTokens.ongoing
                                                            : themeTokens.textMuted,
                                                    }}
                                                >
                                                    En curso
                                                </Typography>
                                                <Switch
                                                    size="small"
                                                    checked={editData.isOngoing}
                                                    onChange={(e) => {
                                                        const checked = e.target.checked;
                                                        const now = new Date();
                                                        setEditData((prev) =>
                                                            prev
                                                                ? {
                                                                      ...prev,
                                                                      isOngoing: checked,
                                                                      endDate: checked
                                                                          ? prev.endDate
                                                                          : now.toISOString().split('T')[0],
                                                                      endHour: checked
                                                                          ? prev.endHour
                                                                          : String(now.getHours()).padStart(2, '0'),
                                                                      endMinute: checked
                                                                          ? prev.endMinute
                                                                          : String(now.getMinutes()).padStart(2, '0'),
                                                                  }
                                                                : null
                                                        );
                                                    }}
                                                    onClick={(e) => e.stopPropagation()}
                                                    sx={{
                                                        '& .MuiSwitch-switchBase.Mui-checked': {
                                                            color: themeTokens.ongoing,
                                                        },
                                                        '& .MuiSwitch-switchBase.Mui-checked + .MuiSwitch-track': {
                                                            bgcolor: themeTokens.ongoing,
                                                        },
                                                    }}
                                                />
                                            </Box>
                                        </Box>

                                        <Box
                                            sx={{
                                                opacity: editData.isOngoing ? 0.38 : 1,
                                                transition: 'opacity 0.16s ease',
                                                display: 'flex',
                                                flexDirection: 'column',
                                                gap: 1.25,
                                            }}
                                        >
                                            <TextField
                                                type="date"
                                                label="Fecha"
                                                value={editData.endDate}
                                                disabled={editData.isOngoing}
                                                onChange={(e) =>
                                                    setEditData((prev) =>
                                                        prev ? { ...prev, endDate: e.target.value } : null
                                                    )
                                                }
                                                size="small"
                                                fullWidth
                                                InputLabelProps={{ shrink: true }}
                                                sx={fieldSx}
                                            />
                                            <Box sx={{ display: 'flex', gap: 1 }}>
                                                <TextField
                                                    label="Hora"
                                                    value={editData.endHour}
                                                    disabled={editData.isOngoing}
                                                    onChange={(e) =>
                                                        setEditData((prev) =>
                                                            prev ? { ...prev, endHour: e.target.value } : null
                                                        )
                                                    }
                                                    size="small"
                                                    fullWidth
                                                    inputProps={{ maxLength: 2, inputMode: 'numeric' }}
                                                    sx={fieldSx}
                                                />
                                                <TextField
                                                    label="Min"
                                                    value={editData.endMinute}
                                                    disabled={editData.isOngoing}
                                                    onChange={(e) =>
                                                        setEditData((prev) =>
                                                            prev ? { ...prev, endMinute: e.target.value } : null
                                                        )
                                                    }
                                                    size="small"
                                                    fullWidth
                                                    inputProps={{ maxLength: 2, inputMode: 'numeric' }}
                                                    sx={fieldSx}
                                                />
                                            </Box>
                                        </Box>
                                    </Box>
                                </Grid>
                            </Grid>

                            <Box
                                sx={{
                                    px: 1.5,
                                    py: 1,
                                    borderRadius: 2,
                                    bgcolor: editData.isOngoing ? themeTokens.ongoingSoft : themeTokens.successSoft,
                                    border: `1px solid ${editData.isOngoing ? themeTokens.ongoingBorder : themeTokens.successBorder}`,
                                }}
                            >
                                <Typography
                                    variant="caption"
                                    sx={{
                                        color: editData.isOngoing ? themeTokens.ongoing : themeTokens.success,
                                        fontWeight: 600,
                                        display: 'block',
                                    }}
                                >
                                    {editData.isOngoing
                                        ? 'La máquina continúa figurando como "En Cambio" (parada). Desactivá "En curso" para asentar el arranque.'
                                        : 'Al guardar con hora de arranque, el cambio quedará finalizado y la máquina volverá a figurar operativa.'}
                                </Typography>
                            </Box>

                            {/* Responsable */}
                            <Autocomplete
                                freeSolo
                                options={RESPONSABLES.filter((r) => r !== 'Sin Asignar')}
                                value={editData.generatedBy}
                                onChange={(_, val) =>
                                    setEditData((prev) => (prev ? { ...prev, generatedBy: val || '' } : null))
                                }
                                onInputChange={(_, val) =>
                                    setEditData((prev) => (prev ? { ...prev, generatedBy: val } : null))
                                }
                                filterOptions={filterResponsables}
                                autoHighlight
                                selectOnFocus
                                renderInput={(params) => (
                                    <TextField
                                        {...params}
                                        label="Responsable / Registrado por"
                                        size="small"
                                        sx={fieldSx}
                                    />
                                )}
                            />

                            {/* Observations */}
                            <TextField
                                label="Observaciones"
                                value={editData.observation}
                                onChange={(e) =>
                                    setEditData((prev) => (prev ? { ...prev, observation: e.target.value } : null))
                                }
                                multiline
                                rows={2}
                                fullWidth
                                size="small"
                                sx={fieldSx}
                            />
                        </>
                    )}
                </DialogContent>

                <DialogActions sx={{ px: 3, py: 2, borderTop: `1px solid ${themeTokens.border}`, gap: 1 }}>
                    <Button
                        onClick={() => setEditData(null)}
                        sx={{
                            color: themeTokens.textSecondary,
                            fontWeight: 700,
                            textTransform: 'none',
                            borderRadius: 2,
                        }}
                    >
                        Cancelar
                    </Button>
                    <Button
                        variant="contained"
                        onClick={handleSaveEdit}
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

            {/* Delete / Dar de baja confirmation modal */}
            <Dialog
                open={!!deleteItem}
                onClose={() => setDeleteItem(null)}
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
                        Dar de baja Cambio
                    </Typography>
                </DialogTitle>

                <DialogContent sx={{ px: 2.5, py: 2.25 }}>
                    <Typography variant="body2" sx={{ color: themeTokens.textSecondary, mb: 2 }}>
                        ¿Estás seguro de que deseás eliminar este registro de cambio de la{' '}
                        <strong style={{ color: themeTokens.text }}>
                            Máquina {deleteItem?.machine?.number || ''}
                        </strong>
                        ?
                    </Typography>
                    {deleteItem && (
                        <Box
                            sx={{
                                p: 1.75,
                                bgcolor: themeTokens.bgSurface,
                                borderRadius: 2,
                                border: `1px solid ${themeTokens.border}`,
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 0.6,
                            }}
                        >
                            <Typography variant="caption" sx={{ color: themeTokens.textSecondary }}>
                                <strong style={{ color: themeTokens.textMuted }}>Inicio:</strong>{' '}
                                {formatDateTime(deleteItem.startTime)}
                            </Typography>
                            <Typography variant="caption" sx={{ color: themeTokens.textSecondary }}>
                                <strong style={{ color: themeTokens.textMuted }}>Arranque:</strong>{' '}
                                {deleteItem.endTime ? formatDateTime(deleteItem.endTime) : 'En curso'}
                            </Typography>
                            <Typography variant="caption" sx={{ color: themeTokens.accent, fontWeight: 700 }}>
                                Duración: {deleteItem.durationFormatted || (deleteItem.endTime ? '—' : 'En curso')}
                            </Typography>
                            <Typography variant="caption" sx={{ color: themeTokens.textSecondary }}>
                                <strong style={{ color: themeTokens.textMuted }}>Tipos:</strong>{' '}
                                {(deleteItem.changeTypes || [])
                                    .map((ct) => CHANGE_TYPES.find((c) => c.value === ct)?.label || ct)
                                    .join(', ')}
                            </Typography>
                        </Box>
                    )}
                </DialogContent>

                <DialogActions sx={{ px: 2.5, py: 1.75, borderTop: `1px solid ${themeTokens.border}`, gap: 1 }}>
                    <Button
                        onClick={() => setDeleteItem(null)}
                        sx={{
                            color: themeTokens.textSecondary,
                            fontWeight: 700,
                            textTransform: 'none',
                            borderRadius: 2,
                        }}
                    >
                        Cancelar
                    </Button>
                    <Button
                        variant="contained"
                        color="error"
                        onClick={handleConfirmDelete}
                        disabled={isDeleting}
                        sx={{
                            fontWeight: 800,
                            textTransform: 'none',
                            borderRadius: 2,
                            boxShadow: 'none',
                        }}
                    >
                        {isDeleting ? 'Eliminando...' : 'Confirmar Baja'}
                    </Button>
                </DialogActions>
            </Dialog>
        </Box>
    );
}
