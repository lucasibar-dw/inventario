import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Box,
    Button,
    Chip,
    CircularProgress,
    Paper,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Typography,
} from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import AddIcon from '@mui/icons-material/Add';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import TimerOutlinedIcon from '@mui/icons-material/TimerOutlined';
import VerifiedOutlinedIcon from '@mui/icons-material/VerifiedOutlined';
import TrackChangesOutlinedIcon from '@mui/icons-material/TrackChangesOutlined';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import { useGetInventoryCheckAnalyticsQuery } from '../../features/warehouse/inventoryCheck/api/inventory-check.api';
import { invTokens } from '../../features/warehouse/inventoryCheck/ui/inventoryCheckTheme';
import { PaginationControls, useClientPagination } from '../../shared/pagination';
import { useIsMobile } from '../../shared/ui';

export default function InformesInventariadoPage() {
    const isMobile = useIsMobile();
    const navigate = useNavigate();
    const [statusFilter, setStatusFilter] = useState<'ALL' | 'COMPLETADO' | 'EN_PROGRESO'>('ALL');

    const { data: analytics, isLoading, isFetching, refetch } = useGetInventoryCheckAnalyticsQuery();

    const metrics = analytics?.summaryMetrics || {};
    const history: any[] = analytics?.history || [];
    const issueBreakdown: Record<string, number> = analytics?.issueBreakdown || {};

    const topIssues = useMemo(
        () =>
            Object.entries(issueBreakdown)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 8),
        [issueBreakdown],
    );

    const filteredHistory = useMemo(() => {
        if (statusFilter === 'ALL') return history;
        return history.filter((item) => item.status === statusFilter);
    }, [history, statusFilter]);

    const pagination = useClientPagination(filteredHistory, 20);

    if (isLoading) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 10 }}>
                <CircularProgress sx={{ color: invTokens.accent }} />
            </Box>
        );
    }

    const executiveKpis = [
        {
            title: 'Último inventariado',
            value: metrics.lastCheckAt
                ? new Date(metrics.lastCheckAt).toLocaleDateString('es-AR', {
                      day: '2-digit',
                      month: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                  })
                : 'Sin registros',
            subtitle: `${metrics.completedChecks || 0} finalizados de ${metrics.totalChecks || 0}`,
            color: invTokens.accent,
            bg: invTokens.accentSoft,
            border: invTokens.accentBorder,
            icon: <EventAvailableOutlinedIcon sx={{ fontSize: 20, color: invTokens.accent }} />,
        },
        {
            title: 'Tiempo promedio',
            value: metrics.avgDurationMinutes ? `${metrics.avgDurationMinutes} min` : 'N/A',
            subtitle: 'Desde inicio a cierre',
            color: invTokens.info,
            bg: invTokens.infoSoft,
            border: invTokens.infoBorder,
            icon: <TimerOutlinedIcon sx={{ fontSize: 20, color: invTokens.info }} />,
        },
        {
            title: 'Precisión global',
            value: `${metrics.globalAccuracyPct || 0}%`,
            subtitle: 'Posiciones correctas sobre revisadas',
            color: invTokens.success,
            bg: invTokens.successSoft,
            border: invTokens.successBorder,
            icon: <VerifiedOutlinedIcon sx={{ fontSize: 20, color: invTokens.success }} />,
        },
        {
            title: 'Cobertura promedio',
            value: `${metrics.globalCompletionPct || 0}%`,
            subtitle: 'Porcentaje del alcance completado',
            color: invTokens.violet,
            bg: invTokens.violetSoft,
            border: invTokens.violetBorder,
            icon: <TrackChangesOutlinedIcon sx={{ fontSize: 20, color: invTokens.violet }} />,
        },
    ];

    return (
        <Box
            sx={{
                p: isMobile ? 1.5 : 3,
                maxWidth: '1280px',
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
                        Informe de Inventariado
                    </Typography>
                    <Typography variant="caption" sx={{ color: invTokens.textMuted }}>
                        Historial de reportes guardados, precisión de stock y principales anomalías detectadas
                    </Typography>
                </Box>

                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                    <Button
                        variant="outlined"
                        size="small"
                        startIcon={<RefreshIcon />}
                        disabled={isFetching}
                        onClick={() => refetch()}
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

            {/* KPI Grid */}
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)',
                    gap: 1.5,
                }}
            >
                {executiveKpis.map((kpi) => (
                    <Paper
                        key={kpi.title}
                        sx={{
                            p: 2,
                            bgcolor: invTokens.bgSurface,
                            border: `1px solid ${invTokens.border}`,
                            borderRadius: 2.5,
                        }}
                    >
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
                            <Typography variant="caption" sx={{ color: invTokens.textMuted, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                                {kpi.title}
                            </Typography>
                            <Box sx={{ p: 0.65, borderRadius: 1.5, bgcolor: kpi.bg, display: 'flex' }}>{kpi.icon}</Box>
                        </Box>
                        <Typography variant="h5" sx={{ fontWeight: 900, color: kpi.color, lineHeight: 1.15 }}>
                            {kpi.value}
                        </Typography>
                        <Typography variant="caption" sx={{ color: invTokens.textMuted, display: 'block', mt: 0.5 }}>
                            {kpi.subtitle}
                        </Typography>
                    </Paper>
                ))}
            </Box>

            {/* Contenido principal: Anomalías + Historial */}
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: isMobile ? '1fr' : '320px 1fr',
                    gap: 2,
                    alignItems: 'start',
                }}
            >
                {/* Principales Anomalías */}
                <Paper
                    sx={{
                        p: 2,
                        bgcolor: invTokens.bgSurface,
                        border: `1px solid ${invTokens.border}`,
                        borderRadius: 2.5,
                    }}
                >
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
                        <WarningAmberIcon sx={{ color: invTokens.accent, fontSize: 20 }} />
                        <Typography variant="subtitle1" sx={{ fontWeight: 800, color: invTokens.text }}>
                            Principales anomalías
                        </Typography>
                    </Box>

                    {topIssues.length > 0 ? (
                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                            {topIssues.map(([issue, count]) => (
                                <Box
                                    key={issue}
                                    sx={{
                                        p: 1.25,
                                        borderRadius: 2,
                                        bgcolor: invTokens.bgDarkInset,
                                        border: `1px solid ${invTokens.border}`,
                                        display: 'flex',
                                        justifyContent: 'space-between',
                                        alignItems: 'center',
                                        gap: 1,
                                    }}
                                >
                                    <Typography variant="caption" sx={{ color: invTokens.textSecondary, fontWeight: 600 }}>
                                        {issue}
                                    </Typography>
                                    <Chip
                                        size="small"
                                        label={count}
                                        sx={{
                                            height: 22,
                                            fontWeight: 800,
                                            fontSize: '0.72rem',
                                            bgcolor: invTokens.dangerSoft,
                                            color: invTokens.danger,
                                            border: `1px solid ${invTokens.dangerBorder}`,
                                        }}
                                    />
                                </Box>
                            ))}
                        </Box>
                    ) : (
                        <Typography variant="body2" sx={{ color: invTokens.textMuted, textAlign: 'center', py: 3 }}>
                            Sin anomalías recurrentes registradas.
                        </Typography>
                    )}
                </Paper>

                {/* Historial de Reportes */}
                <Paper
                    sx={{
                        bgcolor: invTokens.bgSurface,
                        border: `1px solid ${invTokens.border}`,
                        borderRadius: 2.5,
                        overflow: 'hidden',
                    }}
                >
                    <Box
                        sx={{
                            p: 2,
                            borderBottom: `1px solid ${invTokens.border}`,
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: 1,
                            bgcolor: 'rgba(255,255,255,0.02)',
                        }}
                    >
                        <Box>
                            <Typography variant="subtitle1" sx={{ fontWeight: 800, color: invTokens.text }}>
                                Historial de reportes ({filteredHistory.length})
                            </Typography>
                            <Typography variant="caption" sx={{ color: invTokens.textMuted }}>
                                Hacé clic en cualquier reporte para ver sus posiciones con problema y cambios
                            </Typography>
                        </Box>

                        <Box sx={{ display: 'flex', gap: 0.75 }}>
                            {(['ALL', 'COMPLETADO', 'EN_PROGRESO'] as const).map((st) => {
                                const active = statusFilter === st;
                                return (
                                    <Chip
                                        key={st}
                                        size="small"
                                        label={st === 'ALL' ? 'Todos' : st === 'COMPLETADO' ? 'Finalizados' : 'En progreso'}
                                        onClick={() => {
                                            setStatusFilter(st);
                                            pagination.setPage(0);
                                        }}
                                        sx={{
                                            cursor: 'pointer',
                                            fontWeight: 700,
                                            fontSize: '0.73rem',
                                            bgcolor: active ? invTokens.accentSoft : 'rgba(255,255,255,0.04)',
                                            color: active ? invTokens.accent : invTokens.textMuted,
                                            border: `1px solid ${active ? invTokens.accentBorder : invTokens.border}`,
                                        }}
                                    />
                                );
                            })}
                        </Box>
                    </Box>

                    <TableContainer>
                        <Table size="small">
                            <TableHead>
                                <TableRow sx={{ bgcolor: invTokens.bgDarkInset }}>
                                    <TableCell sx={{ color: invTokens.textMuted, fontWeight: 700, borderColor: invTokens.border }}>
                                        Título / Alcance
                                    </TableCell>
                                    <TableCell sx={{ color: invTokens.textMuted, fontWeight: 700, borderColor: invTokens.border }}>
                                        Fecha
                                    </TableCell>
                                    <TableCell sx={{ color: invTokens.textMuted, fontWeight: 700, borderColor: invTokens.border }}>
                                        Completado
                                    </TableCell>
                                    <TableCell sx={{ color: invTokens.textMuted, fontWeight: 700, borderColor: invTokens.border }}>
                                        Resultados
                                    </TableCell>
                                    <TableCell sx={{ color: invTokens.textMuted, fontWeight: 700, borderColor: invTokens.border }}>
                                        Estado
                                    </TableCell>
                                    <TableCell align="right" sx={{ color: invTokens.textMuted, fontWeight: 700, borderColor: invTokens.border }}>
                                        Acción
                                    </TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {pagination.pageItems.length > 0 ? (
                                    pagination.pageItems.map((item: any) => (
                                        <TableRow
                                            key={item.id}
                                            hover
                                            sx={{
                                                '&:hover': { bgcolor: 'rgba(255,255,255,0.03)' },
                                                '& td': { borderColor: invTokens.border },
                                            }}
                                        >
                                            <TableCell>
                                                <Typography variant="body2" sx={{ fontWeight: 800, color: invTokens.text }}>
                                                    {item.titulo || item.depositoNombre}
                                                </Typography>
                                                <Typography variant="caption" sx={{ color: invTokens.textMuted }}>
                                                    {item.depositoNombre}
                                                    {item.durationMinutes ? ` · ${item.durationMinutes} min` : ''}
                                                </Typography>
                                            </TableCell>

                                            <TableCell sx={{ color: invTokens.textSecondary, fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                                                {new Date(item.startedAt).toLocaleDateString('es-AR', {
                                                    day: '2-digit',
                                                    month: '2-digit',
                                                    year: '2-digit',
                                                    hour: '2-digit',
                                                    minute: '2-digit',
                                                })}
                                            </TableCell>

                                            <TableCell sx={{ whiteSpace: 'nowrap' }}>
                                                <Typography variant="body2" sx={{ fontWeight: 800, color: invTokens.accent }}>
                                                    {item.stats.completionPct}%
                                                </Typography>
                                                <Typography variant="caption" sx={{ color: invTokens.textMuted }}>
                                                    {item.stats.reviewed}/{item.stats.total} pos.
                                                </Typography>
                                            </TableCell>

                                            <TableCell sx={{ whiteSpace: 'nowrap' }}>
                                                <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                                                    <Chip
                                                        size="small"
                                                        label={`OK ${item.stats.correcto}`}
                                                        sx={{ height: 21, fontSize: '0.7rem', fontWeight: 700, bgcolor: invTokens.successSoft, color: invTokens.success }}
                                                    />
                                                    {item.stats.aChequear > 0 && (
                                                        <Chip
                                                            size="small"
                                                            label={`Chq ${item.stats.aChequear}`}
                                                            sx={{ height: 21, fontSize: '0.7rem', fontWeight: 700, bgcolor: invTokens.warningSoft, color: invTokens.warning }}
                                                        />
                                                    )}
                                                    {item.stats.incorrecta > 0 && (
                                                        <Chip
                                                            size="small"
                                                            label={`Inc ${item.stats.incorrecta}`}
                                                            sx={{ height: 21, fontSize: '0.7rem', fontWeight: 700, bgcolor: invTokens.dangerSoft, color: invTokens.danger }}
                                                        />
                                                    )}
                                                </Box>
                                            </TableCell>

                                            <TableCell>
                                                <Chip
                                                    size="small"
                                                    label={item.status === 'COMPLETADO' ? 'Finalizado' : 'En progreso'}
                                                    sx={{
                                                        height: 22,
                                                        fontSize: '0.7rem',
                                                        fontWeight: 700,
                                                        bgcolor: item.status === 'COMPLETADO' ? invTokens.successSoft : invTokens.warningSoft,
                                                        color: item.status === 'COMPLETADO' ? invTokens.success : invTokens.warning,
                                                        border: `1px solid ${item.status === 'COMPLETADO' ? invTokens.successBorder : invTokens.warningBorder}`,
                                                    }}
                                                />
                                            </TableCell>

                                            <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                                                <Box sx={{ display: 'flex', gap: 0.75, justifyContent: 'flex-end' }}>
                                                    {item.status === 'EN_PROGRESO' && (
                                                        <Button
                                                            size="small"
                                                            variant="contained"
                                                            disableElevation
                                                            startIcon={<PlayArrowIcon sx={{ fontSize: 16 }} />}
                                                            onClick={() => navigate(`/chequeo-inventario?resume=${item.id}`)}
                                                            sx={{
                                                                bgcolor: invTokens.accent,
                                                                color: invTokens.accentTextOnFill,
                                                                fontWeight: 800,
                                                                fontSize: '0.73rem',
                                                                borderRadius: 1.5,
                                                                textTransform: 'none',
                                                                py: 0.4,
                                                                '&:hover': { bgcolor: invTokens.accentHover },
                                                            }}
                                                        >
                                                            Retomar
                                                        </Button>
                                                    )}
                                                    <Button
                                                        size="small"
                                                        variant="outlined"
                                                        startIcon={<VisibilityOutlinedIcon sx={{ fontSize: 16 }} />}
                                                        onClick={() => navigate(`/reporte-chequeo?id=${item.id}`)}
                                                        sx={{
                                                            borderColor: invTokens.borderStrong,
                                                            color: invTokens.text,
                                                            fontWeight: 700,
                                                            fontSize: '0.73rem',
                                                            borderRadius: 1.5,
                                                            textTransform: 'none',
                                                            py: 0.4,
                                                            '&:hover': { borderColor: invTokens.accent, bgcolor: invTokens.accentSoft },
                                                        }}
                                                    >
                                                        Ver reporte
                                                    </Button>
                                                </Box>
                                            </TableCell>
                                        </TableRow>
                                    ))
                                ) : (
                                    <TableRow>
                                        <TableCell colSpan={6} align="center" sx={{ py: 5, color: invTokens.textMuted }}>
                                            No hay registros históricos de inventariado.
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </TableContainer>

                    <PaginationControls
                        count={filteredHistory.length}
                        page={pagination.page}
                        pageSize={pagination.pageSize}
                        onPageChange={pagination.setPage}
                        onPageSizeChange={(value) => {
                            pagination.setPageSize(value);
                            pagination.setPage(0);
                        }}
                    />
                </Paper>
            </Box>
        </Box>
    );
}
