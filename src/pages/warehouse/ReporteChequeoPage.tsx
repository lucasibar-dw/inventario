import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
    Box,
    Button,
    CircularProgress,
    MenuItem,
    Paper,
    TextField,
    Typography,
} from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import AddIcon from '@mui/icons-material/Add';
import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined';
import { useGetDepotsQuery } from '../../features/warehouse/deposito/api/deposito.api';
import {
    type ApplyCheckActionPayload,
    useApplyCheckChangesMutation,
    useGetCheckReportQuery,
    useGetInventoryChecksQuery,
} from '../../features/warehouse/inventoryCheck/api/inventory-check.api';
import { CheckReportView } from '../../features/warehouse/inventoryCheck/ui/CheckReportView';
import {
    invFieldSx,
    invTokens,
    naturalSort,
} from '../../features/warehouse/inventoryCheck/ui/inventoryCheckTheme';
import { useIsMobile } from '../../shared/ui';

export default function ReporteChequeoPage() {
    const isMobile = useIsMobile();
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();

    const urlCheckId = searchParams.get('id') || '';
    const [depotFilter, setDepotFilter] = useState('');
    const [selectedCheckId, setSelectedCheckId] = useState(urlCheckId);

    const { data: depots = [] } = useGetDepotsQuery();
    const {
        data: checks = [],
        isFetching: loadingList,
        refetch: refetchList,
    } = useGetInventoryChecksQuery(depotFilter ? { depositoId: depotFilter } : {});

    useEffect(() => {
        if (urlCheckId && urlCheckId !== selectedCheckId) {
            setSelectedCheckId(urlCheckId);
        }
    }, [urlCheckId, selectedCheckId]);

    // Si no hay uno seleccionado en URL, preseleccionar el más reciente de la lista
    useEffect(() => {
        if (!selectedCheckId && checks.length > 0) {
            setSelectedCheckId(checks[0].id);
        }
    }, [selectedCheckId, checks]);

    const {
        data: report,
        isFetching: loadingReport,
        refetch: refetchReport,
    } = useGetCheckReportQuery(selectedCheckId, {
        skip: !selectedCheckId,
    });

    const [applyCheckChanges, { isLoading: applyingChanges }] = useApplyCheckChangesMutation();

    const activeDepots = useMemo(
        () => depots.filter((d: any) => d.activo !== false).map((d: any) => ({ value: d.id, label: d.nombre })),
        [depots],
    );

    const depotPositions = useMemo(() => {
        const targetDepotId = report?.depositoId || depotFilter;
        const depotObj = depots.find((d: any) => d.id === targetDepotId);
        const list = (depotObj?.positions || []).filter((p: any) => p.activo !== false);
        return [...list].sort((a: any, b: any) => naturalSort(a.codigo || '', b.codigo || ''));
    }, [depots, report?.depositoId, depotFilter]);

    const handleSelectCheck = (id: string) => {
        setSelectedCheckId(id);
        if (id) {
            setSearchParams({ id }, { replace: true });
        } else {
            setSearchParams({}, { replace: true });
        }
    };

    const handleApplyChanges = async (actions: ApplyCheckActionPayload[]) => {
        if (!selectedCheckId || actions.length === 0) return null;
        const res = await applyCheckChanges({ checkId: selectedCheckId, actions }).unwrap();
        refetchReport();
        refetchList();
        return res;
    };

    const handleRefresh = () => {
        refetchList();
        if (selectedCheckId) refetchReport();
    };

    return (
        <Box
            sx={{
                p: isMobile ? 1.5 : 3,
                maxWidth: '1120px',
                margin: '0 auto',
                color: invTokens.text,
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
            }}
        >
            {/* Header */}
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1.5 }}>
                <Box>
                    <Typography variant="h5" sx={{ fontWeight: 800, color: invTokens.text, letterSpacing: '-0.4px' }}>
                        Reporte de Chequeo
                    </Typography>
                    <Typography variant="caption" sx={{ color: invTokens.textMuted }}>
                        Detalle de resultados, posiciones con diferencias, observaciones y aplicación de ajustes
                    </Typography>
                </Box>

                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                    <Button
                        variant="outlined"
                        size="small"
                        startIcon={<RefreshIcon />}
                        onClick={handleRefresh}
                        sx={{
                            borderColor: invTokens.borderStrong,
                            color: invTokens.text,
                            fontWeight: 700,
                            borderRadius: 2,
                            textTransform: 'none',
                            bgcolor: invTokens.bgSurface,
                        }}
                    >
                        Actualizar
                    </Button>
                    <Button
                        variant="contained"
                        size="small"
                        disableElevation
                        startIcon={<AddIcon />}
                        onClick={() => navigate('/chequeo-inventario')}
                        sx={{
                            bgcolor: invTokens.accent,
                            color: invTokens.accentTextOnFill,
                            fontWeight: 800,
                            borderRadius: 2,
                            textTransform: 'none',
                            '&:hover': { bgcolor: invTokens.accentHover },
                        }}
                    >
                        Nuevo chequeo
                    </Button>
                </Box>
            </Box>

            {/* Barra de selección de reporte */}
            <Paper
                sx={{
                    p: 2,
                    bgcolor: invTokens.bgSurface,
                    border: `1px solid ${invTokens.border}`,
                    borderRadius: 2.5,
                    display: 'grid',
                    gridTemplateColumns: isMobile ? '1fr' : '240px 1fr',
                    gap: 1.5,
                }}
            >
                <TextField
                    select
                    size="small"
                    label="Filtrar por depósito"
                    value={depotFilter}
                    onChange={(e) => {
                        setDepotFilter(e.target.value);
                        setSelectedCheckId('');
                        setSearchParams({}, { replace: true });
                    }}
                    sx={invFieldSx}
                >
                    <MenuItem value="">Todos los depósitos</MenuItem>
                    {activeDepots.map((d) => (
                        <MenuItem key={d.value} value={d.value}>
                            {d.label}
                        </MenuItem>
                    ))}
                </TextField>

                <TextField
                    select
                    size="small"
                    label="Seleccionar reporte"
                    value={selectedCheckId}
                    onChange={(e) => handleSelectCheck(e.target.value)}
                    sx={invFieldSx}
                >
                    <MenuItem value="">
                        <em>{loadingList ? 'Cargando reportes...' : '— Elegir un reporte de chequeo —'}</em>
                    </MenuItem>
                    {checks.map((c: any) => {
                        const dateStr = new Date(c.completedAt || c.startedAt).toLocaleDateString('es-AR', {
                            day: '2-digit',
                            month: '2-digit',
                            year: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                        });
                        const labelTitle = c.titulo || c.depot?.nombre || 'Chequeo';
                        const statusTag = c.status === 'COMPLETADO' ? 'Finalizado' : 'En progreso';
                        return (
                            <MenuItem key={c.id} value={c.id}>
                                {labelTitle} — {c.depot?.nombre || 'Depósito'} ({dateStr}) [{statusTag}]
                            </MenuItem>
                        );
                    })}
                </TextField>
            </Paper>

            {/* Contenido del reporte */}
            {loadingReport && !report ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
                    <CircularProgress sx={{ color: invTokens.accent }} />
                </Box>
            ) : report ? (
                <CheckReportView
                    report={report}
                    depotPositions={depotPositions}
                    isMobile={isMobile}
                    applyingChanges={applyingChanges}
                    onApplyChanges={handleApplyChanges}
                    onContinueCheck={() => navigate(`/chequeo-inventario?resume=${report.id}`)}
                />
            ) : (
                <Paper
                    sx={{
                        p: 5,
                        textAlign: 'center',
                        bgcolor: invTokens.bgSurface,
                        border: `1px solid ${invTokens.border}`,
                        borderRadius: 2.5,
                    }}
                >
                    <AssessmentOutlinedIcon sx={{ fontSize: 44, color: invTokens.textMuted, mb: 1 }} />
                    <Typography variant="h6" sx={{ fontWeight: 700, color: invTokens.text }}>
                        No hay reportes para mostrar
                    </Typography>
                    <Typography variant="body2" sx={{ color: invTokens.textMuted, mt: 0.5 }}>
                        Iniciá un chequeo desde &quot;Chequeo de inventario&quot; o seleccioná otro depósito arriba.
                    </Typography>
                </Paper>
            )}
        </Box>
    );
}
