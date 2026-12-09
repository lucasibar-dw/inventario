import React, { useState, useMemo, useEffect } from 'react';
import * as XLSX from 'xlsx';
import {
    Box,
    Typography,
    IconButton,
    TextField,
    Button,
    Drawer,
    Dialog,
    MenuItem,
    CircularProgress,
    Autocomplete,
    Paper,
    Modal,
    Tooltip,
    TableContainer,
    Table as MuiTable,
    TableHead,
    TableRow,
    TableCell,
    TableBody,
    Snackbar,
    Alert,
    Chip,
    Fab,
    Checkbox,
    DialogTitle,
    DialogContent,
    DialogActions,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import AddIcon from '@mui/icons-material/Add';
import CloseIcon from '@mui/icons-material/Close';
import SaveIcon from '@mui/icons-material/Save';
import GridViewIcon from '@mui/icons-material/GridView';
import ViewListIcon from '@mui/icons-material/ViewList';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import FlashOnIcon from '@mui/icons-material/FlashOn';
import WarningAmberIcon from '@mui/icons-material/WarningAmber';
import LocalShippingIcon from '@mui/icons-material/LocalShipping';
import KeyboardArrowDownIcon from '@mui/icons-material/KeyboardArrowDown';
import KeyboardArrowUpIcon from '@mui/icons-material/KeyboardArrowUp';
import EditIcon from '@mui/icons-material/Edit';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import CommentOutlinedIcon from '@mui/icons-material/CommentOutlined';
import LabelOutlinedIcon from '@mui/icons-material/LabelOutlined';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';

import {
    useGetStockQuery,
    useLazyGetStockQuery,
    useQuickAddStockMutation,
    useDeleteStockMutation,
    useAdjustStockMutation,
    useReassignBatchMutation,
    useLazyCheckBatchQuery,
    useUpdateBatchObservationsMutation,
    useMoveStockMutation,
    useBulkMoveStockMutation,
} from '../../features/warehouse/stock/api/stock.api';
import { useDespachoDirectoMutation } from '../../features/warehouse/remitosSalida/api/remitos-salida.api';
import { useSearchParams } from 'react-router-dom';
import { useGetDepotsQuery } from '../../features/warehouse/deposito/api/deposito.api';
import { useGetItemsQuery, useGetItemCategoriesQuery } from '../../features/warehouse/materiales/api/items.api';
import { useGetPartnersQuery } from '../../features/config/partners/api/partners.api';
import { CreateItemDialog } from '../../features/warehouse/materiales/components/CreateItemDialog';
import { CreatePartnerDialog } from '../../features/config/CreatePartnerDialog';
import { PositionActionSheet } from '../../features/warehouse/stock/ui/PositionActionSheet';
import { AdjustStockDialog } from '../../features/warehouse/stock/ui/AdjustStockDialog';
import { EditLotDialog } from '../../features/warehouse/stock/ui/EditLotDialog';
import { useSelector } from 'react-redux';
import { selectCurrentUser, selectAllowedDepots } from '../../entities/auth/model/authSlice';
import { useIsMobile } from '../../shared/ui';
import { PaginationControls, useClientPagination } from '../../shared/pagination';
import { createSmartFilterOptions, getItemSearchFields } from '../../shared/utils/search';

// Paleta original de Centro de Comando (Amber + Dark Glass)
const themeTokens = {
    accent: '#f59e0b',
    accentHover: '#d97706',
    accentTextOnFill: '#000000',
    accentSoft: 'rgba(245, 158, 11, 0.12)',
    accentBorder: 'rgba(245, 158, 11, 0.3)',
    bgPrimary: 'var(--bg-primary, #0f1117)',
    bgSecondary: 'var(--bg-hover-row, rgba(255,255,255,0.03))',
    bgModal: 'var(--bg-primary, #0f1117)',
    bgTertiary: 'rgba(0, 0, 0, 0.25)',
    bgHover: 'var(--bg-hover-row, rgba(255,255,255,0.04))',
    inputBg: 'var(--bg-action-btn, rgba(255,255,255,0.05))',
    border: 'rgba(255, 255, 255, 0.08)',
    borderStrong: 'rgba(255, 255, 255, 0.16)',
    text: 'var(--text-primary, #f3f4f6)',
    textSecondary: 'var(--text-secondary, #d1d5db)',
    textMuted: 'var(--text-muted, #9ca3af)',
    textAccent: '#f59e0b',
    picking: '#10b981',
    pickingSoft: 'rgba(16, 185, 129, 0.15)',
    pickingBorder: 'rgba(16, 185, 129, 0.35)',
    fifo: '#f59e0b',
    fifoSoft: 'rgba(245, 158, 11, 0.16)',
    fifoBorder: 'rgba(245, 158, 11, 0.35)',
    move: '#38bdf8',
    moveHover: '#0284c7',
    moveSoft: 'rgba(56, 189, 248, 0.14)',
    moveBorder: 'rgba(56, 189, 248, 0.32)',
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
    '& .MuiFormHelperText-root': { color: themeTokens.textMuted, fontSize: '0.7rem' },
};

const normalizeText = (text: string) =>
    (text || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();

const getLocalDateString = () => {
    const now = new Date();
    const offset = now.getTimezoneOffset() * 60000;
    const local = new Date(now.getTime() - offset);
    return local.toISOString().split('T')[0];
};

const isPickingPosition = (entry: any): boolean =>
    String(entry?.posicion?.categoria || '').trim().toUpperCase() === 'PICKING';

const NON_STORAGE_CATEGORIES = new Set([
    'INPUT',
    'ENTRADA',
    'PASILLO',
    'CUARENTENA',
    'DEVOLUCION_LINEA',
    'ANULADA',
    'ANULADO',
    'DESHABILITADA',
    'DESHABILITADO',
    'INHABILITADA',
    'INHABILITADO',
    'INACTIVA',
    'INACTIVO',
    'BLOQUEADA',
    'BLOQUEADO',
    'SIN_USO',
    'BAJA',
]);

const DISABLED_POSITION_PATTERN =
    /(ANULAD[AO]S?|DESHABILITAD[AO]S?|INHABILITAD[AO]S?|INACTIV[AO]S?|BLOQUEAD[AO]S?|NO\s*USAR|SIN\s*USO|DESUSO|FUERA\s*DE\s*SERVICIO)/i;

const isUsableEmptyPosition = (p: any): boolean => {
    if (!p || p.activo !== true) return false;
    if (
        p.meta?.system ||
        p.meta?.disabled ||
        p.meta?.anulada ||
        p.meta?.deshabilitada ||
        p.meta?.bloqueada
    ) {
        return false;
    }
    const code = String(p.codigo || '').trim();
    if (!code || code === '--' || code.toUpperCase() === 'ENTRADA') return false;
    const cat = String(p.categoria || '').trim().toUpperCase();
    if (NON_STORAGE_CATEGORIES.has(cat)) return false;

    const textToInspect = [
        code,
        cat,
        p.categoriaPrincipal,
        p.categoriaSecundaria,
        p.meta?.notas,
        p.meta?.description,
    ]
        .filter(Boolean)
        .join(' ');
    if (DISABLED_POSITION_PATTERN.test(textToInspect)) return false;

    return true;
};

const getBatchSortDate = (entry: any): string =>
    entry?.batch?.createdAt || entry?.batch?.productionDate || '9999-12-31';

const formatUnitLabel = (unit?: string | null, fallback = 'un') => {
    const clean = (unit || '').trim();
    return clean || fallback;
};

interface DebouncedSearchInputProps {
    value: string;
    onChange: (val: string) => void;
    delay?: number;
    label?: string;
    placeholder?: string;
    size?: 'small' | 'medium';
    sx?: any;
    InputProps?: any;
}

function DebouncedSearchInput({ value, onChange, delay = 250, ...props }: DebouncedSearchInputProps) {
    const [localVal, setLocalVal] = useState(value);

    useEffect(() => {
        setLocalVal(value);
    }, [value]);

    useEffect(() => {
        const timer = setTimeout(() => {
            onChange(localVal);
        }, delay);
        return () => clearTimeout(timer);
    }, [localVal, delay, onChange]);

    return (
        <TextField
            {...props}
            value={localVal}
            onChange={(e) => setLocalVal(e.target.value)}
        />
    );
}

type SortOption = 'stock_desc' | 'stock_asc' | 'desc_asc' | 'code_asc';

export default function DashboardDepositoPage() {
    const user = useSelector(selectCurrentUser);
    const allowedDepots = useSelector(selectAllowedDepots);
    const isAdmin = user?.role?.toUpperCase() === 'ADMIN';
    const isMobile = useIsMobile();

    // Vista Grilla vs Lista (Por defecto 'list')
    const [viewMode, setViewMode] = useState<'grid' | 'list'>(() => {
        return (sessionStorage.getItem('stockViewMode') as 'grid' | 'list') || 'list';
    });

    useEffect(() => {
        sessionStorage.setItem('stockViewMode', viewMode);
    }, [viewMode]);

    const [depotId, setDepotId] = useState<string>(() => sessionStorage.getItem('selectedDepotId') || '');
    const [searchTerm, setSearchTerm] = useState<string>('');
    const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
    const [onlyPicking, setOnlyPicking] = useState<boolean>(false);
    const [onlyLowStock, setOnlyLowStock] = useState<boolean>(false);
    const [sortBy, setSortBy] = useState<SortOption>('stock_desc');

    const [deletingKeys, setDeletingKeys] = useState<string[]>([]);
    const [detailGroupId, setDetailGroupId] = useState<string | null>(null);
    const [expandedItemIds, setExpandedItemIds] = useState<Record<string, boolean>>({});
    const [emptyPositionsModal, setEmptyPositionsModal] = useState<boolean>(false);
    const [editItemTarget, setEditItemTarget] = useState<any | null>(null);

    const [searchParams, setSearchParams] = useSearchParams();

    useEffect(() => {
        if (depotId) sessionStorage.setItem('selectedDepotId', depotId);
        setSelectedCategory('ALL');
        setExpandedItemIds({});
    }, [depotId]);

    useEffect(() => {
        const q = searchParams.get('q');
        if (q) setSearchTerm(q);
    }, [searchParams]);

    useEffect(() => {
        if (searchParams.get('qa') === '1') {
            setQuickAddModal(true);
            const newParams = new URLSearchParams(searchParams);
            newParams.delete('qa');
            setSearchParams(newParams, { replace: true });
        }
    }, [searchParams]);

    const { data: rawDepots = [] } = useGetDepotsQuery();
    const depots = useMemo(() => {
        const active = rawDepots.filter((d: any) => d.activo !== false);
        if (!allowedDepots) return active;
        return active.filter((d: any) => allowedDepots.includes(d.id));
    }, [rawDepots, allowedDepots]);

    useEffect(() => {
        if (!depotId && depots.length === 1) {
            setDepotId(depots[0].id);
        }
    }, [depots, depotId]);

    const { data: rawItems = [] } = useGetItemsQuery({});
    const items = useMemo(() => rawItems.filter((it: any) => it.activo !== false), [rawItems]);
    const itemsById = useMemo(() => {
        const map = new Map<string, any>();
        items.forEach((it: any) => map.set(it.id, it));
        return map;
    }, [items]);

    const openEditMaterial = (itemFromStock: any) => {
        if (!itemFromStock) return;
        const fullItem = itemsById.get(itemFromStock.id) || itemFromStock;
        setEditItemTarget(fullItem);
    };

    const { data: rawPartners = [] } = useGetPartnersQuery({});
    const partners = useMemo(() => rawPartners.filter((p: any) => p.activo !== false), [rawPartners]);
    useGetItemCategoriesQuery(depotId || '', { skip: !depotId });

    // Modales de adición rápida
    const [quickAddStock, { isLoading: isQuickAdding }] = useQuickAddStockMutation();
    const [deleteStock] = useDeleteStockMutation();
    const [quickAddModal, setQuickAddModal] = useState(false);
    const [qaDepot, setQaDepot] = useState('');
    const [qaPosition, setQaPosition] = useState('');
    const [qaItem, setQaItem] = useState('');
    const [qaSupplier, setQaSupplier] = useState('');
    const [qaLot, setQaLot] = useState('');
    const [qaPrincipal, setQaPrincipal] = useState('');
    const [qaSecundaria, setQaSecundaria] = useState('');

    useEffect(() => {
        if (quickAddModal && depotId && !qaDepot) {
            setQaDepot(depotId);
        }
    }, [quickAddModal, depotId, qaDepot]);

    const [createItemModal, setCreateItemModal] = useState(false);
    const [createPartnerModal, setCreatePartnerModal] = useState(false);

    // Mutaciones Stock
    const [adjustStock] = useAdjustStockMutation();
    const [reassignBatch] = useReassignBatchMutation();
    const [checkBatch] = useLazyCheckBatchQuery();
    const [updateBatchObservations] = useUpdateBatchObservationsMutation();
    const [despachoDirecto] = useDespachoDirectoMutation();

    // Modales unificados
    const [actionSheetEntry, setActionSheetEntry] = useState<any | null>(null);
    const [adjustStockEntry, setAdjustStockEntry] = useState<any | null>(null);
    const [editLotEntry, setEditLotEntry] = useState<any | null>(null);
    const [obsModal, setObsModal] = useState({ open: false, batchId: '', text: '' });
    const [obsSaving, setObsSaving] = useState(false);

    // Movimiento Rápido / Pallet Completo state
    const [moveStockMutation] = useMoveStockMutation();
    const [bulkMoveStockMutation, { isLoading: isMovingStock }] = useBulkMoveStockMutation();
    const [moveModal, setMoveModal] = useState(false);
    const [moveEntry, setMoveEntry] = useState<any>(null);
    const [moveDestDepot, setMoveDestDepot] = useState<string>('');
    const [moveDestPos, setMoveDestPos] = useState<string>('');
    const [moveObs, setMoveObs] = useState<string>('');
    const [moveError, setMoveError] = useState<string>('');
    const [moveItemsState, setMoveItemsState] = useState<
        Record<string, { selected: boolean; kilos: string; cajas: string; isManualKilos: boolean }>
    >({});
    const [feedbackToast, setFeedbackToast] = useState<{ msg: string; severity: 'success' | 'info' | 'error' } | null>(null);

    // Edición inline de posición (movimiento rápido de pallet entero)
    const [inlineEditPosEntryId, setInlineEditPosEntryId] = useState<string | null>(null);
    const [inlineEditPosValue, setInlineEditPosValue] = useState<string>('');
    const [inlineMovingEntryId, setInlineMovingEntryId] = useState<string | null>(null);
    const [posNotFoundDialog, setPosNotFoundDialog] = useState<{ open: boolean; code: string }>({
        open: false,
        code: '',
    });
    const [crossDepotConfirm, setCrossDepotConfirm] = useState<{
        open: boolean;
        entry: any;
        matches: { depot: any; position: any }[];
        selectedDepotId: string;
    } | null>(null);

    // Consulta de stock del depósito seleccionado
    const { data: rawStock = [], isLoading } = useGetStockQuery(
        { depotId: depotId || undefined },
        { skip: !depotId },
    );

    // Consulta de stock global SOLO cuando se abre el modal de Mover (ahorra tráfico en carga inicial)
    const { data: globalStock = [], isFetching: isFetchingGlobalStock } = useGetStockQuery({}, { skip: !moveModal });

    const getConversionRatio = (entry: any) => {
        if (!entry) return null;
        const itemKpc = entry.batch?.item?.kilosPorCaja;
        if (itemKpc != null && Number(itemKpc) > 0) return Number(itemKpc);
        const sec = Number(entry.qtySecundaria);
        const princ = Number(entry.qtyPrincipal);
        if (sec > 0 && princ > 0) return princ / sec;
        return null;
    };

    const handleLineCajasChange = (entry: any, valStr: string) => {
        const cajasNum = parseFloat(valStr.replace(',', '.'));
        const maxSec = Number(entry.qtySecundaria || 0);
        const maxPrinc = Number(entry.qtyPrincipal || 0);
        const ratio = getConversionRatio(entry);

        let calculatedPrinc = moveItemsState[entry.id]?.kilos || '';

        if (!isNaN(cajasNum) && cajasNum > 0) {
            if (maxSec > 0 && Math.abs(cajasNum - maxSec) < 0.001) {
                calculatedPrinc = String(maxPrinc);
            } else if (ratio != null) {
                const calculated = Math.round(cajasNum * ratio * 100) / 100;
                const capped = maxPrinc > 0 ? Math.min(calculated, maxPrinc) : calculated;
                calculatedPrinc = String(capped);
            }
        } else if (!valStr.trim() && !moveItemsState[entry.id]?.isManualKilos) {
            calculatedPrinc = '';
        }

        setMoveItemsState((prev) => ({
            ...prev,
            [entry.id]: {
                ...prev[entry.id],
                cajas: valStr,
                kilos: calculatedPrinc,
                isManualKilos: false,
            },
        }));
    };

    const handleLineKilosChange = (entryId: string, valStr: string) => {
        setMoveItemsState((prev) => ({
            ...prev,
            [entryId]: {
                ...prev[entryId],
                kilos: valStr,
                isManualKilos: true,
            },
        }));
    };

    const handleLineToggle = (entryId: string) => {
        setMoveItemsState((prev) => {
            const current = prev[entryId];
            const willBeSelected = !current?.selected;
            const originItem = originStockItems.find((s: any) => s.id === entryId);
            const defaultPrinc = originItem ? String(originItem.qtyPrincipal || 0) : '0';
            const defaultSec = originItem && originItem.qtySecundaria ? String(originItem.qtySecundaria) : '';

            return {
                ...prev,
                [entryId]: {
                    ...current,
                    selected: willBeSelected,
                    kilos: willBeSelected && (!current?.kilos || current.kilos === '0') ? defaultPrinc : current?.kilos || defaultPrinc,
                    cajas: willBeSelected && !current?.cajas ? defaultSec : current?.cajas || defaultSec,
                },
            };
        });
    };

    const handleSelectAllLines = (selectAll: boolean = true) => {
        const next: Record<string, any> = {};
        originStockItems.forEach((item: any) => {
            next[item.id] = {
                selected: selectAll,
                kilos: selectAll ? String(item.qtyPrincipal || 0) : '0',
                cajas: selectAll ? (item.qtySecundaria ? String(item.qtySecundaria) : '') : '',
                isManualKilos: false,
            };
        });
        setMoveItemsState(next);
    };

    const openQuickMove = (entry: any) => {
        setMoveEntry(entry);
        const entryDepot = entry.depositoId || depotId;
        setMoveDestDepot(entryDepot);
        setMoveDestPos('');
        setMoveObs('');
        setMoveError('');

        const pool = globalStock.length > 0 ? globalStock : rawStock;
        const positionItems = entry.posicionId
            ? pool.filter((s: any) => s.posicionId === entry.posicionId && Number(s.qtyPrincipal) > 0)
            : [entry];
        const itemsToInit = positionItems.length > 0 ? positionItems : [entry];

        const initialMap: Record<string, { selected: boolean; kilos: string; cajas: string; isManualKilos: boolean }> = {};
        itemsToInit.forEach((item: any) => {
            const isTarget = item.id === entry.id;
            const totalPrinc = Number(item.qtyPrincipal || 0);
            const defaultSec = item.qtySecundaria ? String(item.qtySecundaria) : '';

            // Por defecto precargamos el total de la línea para mover completo sin riesgo de dejar saldos atrás
            initialMap[item.id] = {
                selected: isTarget,
                kilos: String(totalPrinc),
                cajas: defaultSec,
                isManualKilos: false,
            };
        });
        setMoveItemsState(initialMap);
        setMoveModal(true);
    };

    // Despacho Directo state
    const [despachoModal, setDespachoModal] = useState(false);
    const [despachoEntry, setDespachoEntry] = useState<any>(null);
    const [despachoQty, setDespachoQty] = useState('');
    const [despachoQtySec, setDespachoQtySec] = useState('');
    const [despachoClient, setDespachoClient] = useState('');
    const [despachoClientName, setDespachoClientName] = useState('');
    const [despachoNewClient, setDespachoNewClient] = useState(false);
    const [despachoFecha, setDespachoFecha] = useState(getLocalDateString());
    const [despachoSaving, setDespachoSaving] = useState(false);

    const clientOptions = useMemo(
        () => [
            ...(isAdmin ? [{ value: '__new__', label: '+ Nuevo cliente', taxId: '' }] : []),
            ...partners
                .filter((p: any) => p.type === 'CLIENT' || p.type === 'BOTH')
                .map((p: any) => ({ value: p.id, label: p.name, taxId: p.taxId || '' })),
        ],
        [partners, isAdmin],
    );

    const openDespacho = (entry: any) => {
        setDespachoEntry(entry);
        setDespachoQty('');
        setDespachoQtySec('');
        setDespachoClient('');
        setDespachoClientName('');
        setDespachoNewClient(false);
        setDespachoFecha(getLocalDateString());
        setDespachoModal(true);
    };

    const handleDespachoQtySecChange = (valStr: string) => {
        setDespachoQtySec(valStr);
        if (!despachoEntry) return;

        const secNum = parseFloat(valStr.replace(',', '.'));
        const maxSec = Number(despachoEntry.qtySecundaria || 0);
        const maxPrinc = Number(despachoEntry.qtyPrincipal || 0);
        const ratio = getConversionRatio(despachoEntry);

        if (!isNaN(secNum) && secNum > 0) {
            if (maxSec > 0 && Math.abs(secNum - maxSec) < 0.001 && maxPrinc > 0) {
                setDespachoQty(String(maxPrinc));
            } else if (ratio != null) {
                const calculated = Math.round(secNum * ratio * 100) / 100;
                setDespachoQty(String(calculated));
            }
        } else if (!valStr.trim()) {
            setDespachoQty('');
        }
    };

    const handleDespachoSubmit = async () => {
        if (!despachoEntry || !despachoQty) return;
        if (!despachoClient && !despachoClientName) {
            alert('Seleccioná un cliente');
            return;
        }
        setDespachoSaving(true);
        try {
            const result = await despachoDirecto({
                fecha: despachoFecha,
                clientId: despachoNewClient ? undefined : despachoClient,
                clientName: despachoNewClient ? despachoClientName : undefined,
                depositoId: despachoEntry.depositoId || depotId,
                posicionId: despachoEntry.posicionId,
                itemId: despachoEntry.batch.item.id,
                lotId: despachoEntry.lotId,
                qtyPrincipal: Number(despachoQty),
                qtySecundaria: despachoQtySec ? Number(despachoQtySec) : undefined,
            }).unwrap();
            setFeedbackToast({ msg: `Despachado con éxito. Remito: ${result.numero}`, severity: 'success' });
            setDespachoModal(false);
        } catch (e: any) {
            alert(e?.data?.message || 'Error al despachar');
        } finally {
            setDespachoSaving(false);
        }
    };

    const handleConfirmAdjustQty = async (entry: any, newPrincipal: number, newSecundaria: number | null) => {
        const currentP = Number(entry.qtyPrincipal || 0);
        const currentS = Number(entry.qtySecundaria || 0);
        const diffP = newPrincipal - currentP;
        const diffS = newSecundaria !== null ? newSecundaria - currentS : null;

        if (diffP === 0 && (diffS === null || diffS === 0)) return;

        try {
            await adjustStock({
                depositoId: entry.depositoId || depotId,
                posicionId: entry.posicionId,
                itemId: entry.batch.item.id,
                lotId: entry.lotId,
                qtyPrincipal: diffP,
                qtySecundaria: diffS,
                fecha: new Date().toISOString(),
                observaciones: `Ajuste manual: ${currentP} → ${newPrincipal} ${formatUnitLabel(entry.batch.item.unidadPrincipal, 'kg')}`,
            }).unwrap();
            setFeedbackToast({ msg: 'Stock ajustado correctamente', severity: 'success' });
        } catch (e: any) {
            alert(e?.data?.message || 'Error al ajustar stock');
            throw e;
        }
    };

    const handleConfirmReassignBatch = async (entry: any, newLotNumber: string) => {
        const entryDepotId = entry.depositoId || depotId;
        try {
            const result = await checkBatch({
                itemId: entry.batch.item.id,
                lotNumber: newLotNumber,
                supplierId: entry.batch.supplier?.id,
            }).unwrap();
            if (result.exists) {
                if (!window.confirm(`La partida "${newLotNumber}" ya existe. ¿Querés fusionar el stock con esa partida?`)) return;
            } else {
                if (!window.confirm(`La partida "${newLotNumber}" no existe aún. Se creará una nueva partida. ¿Continuar?`)) return;
            }
            await reassignBatch({
                depositoId: entryDepotId,
                posicionId: entry.posicionId,
                itemId: entry.batch.item.id,
                currentLotId: entry.lotId,
                newLotNumber: newLotNumber.trim(),
                fecha: new Date().toISOString(),
            }).unwrap();
            setFeedbackToast({ msg: `Partida reasignada a "${newLotNumber}"`, severity: 'success' });
        } catch (e: any) {
            alert(e?.data?.message || 'Error al reasignar partida');
            throw e;
        }
    };

    const handleUpdateObs = async () => {
        setObsSaving(true);
        try {
            await updateBatchObservations({ id: obsModal.batchId, observaciones: obsModal.text }).unwrap();
            setFeedbackToast({ msg: 'Observación guardada', severity: 'success' });
            setObsModal({ open: false, batchId: '', text: '' });
        } catch (e: any) {
            alert(e?.data?.message || 'Error al guardar observación');
        } finally {
            setObsSaving(false);
        }
    };

    const qaFilteredItems = useMemo(() => {
        if (!qaSupplier) return items;
        return items.filter((i: any) => i.supplierId === qaSupplier);
    }, [items, qaSupplier]);

    const qaPositions = useMemo(() => {
        if (!qaDepot) return [];
        return (depots.find((d: any) => d.id === qaDepot)?.positions || []).filter((p: any) => p.activo !== false);
    }, [depots, qaDepot]);

    const qaSelectedItem = useMemo(() => items.find((i: any) => i.id === qaItem), [items, qaItem]);

    const handleQaSecundariaChange = (val: string) => {
        setQaSecundaria(val);
        const kpc = qaSelectedItem?.kilosPorCaja;
        if (kpc != null && Number(kpc) > 0) {
            const num = parseFloat(val.replace(',', '.'));
            if (!isNaN(num) && num > 0) {
                setQaPrincipal(String(Math.round(num * Number(kpc) * 100) / 100));
            }
        }
    };

    const handleQuickAddSubmit = async () => {
        if (isQuickAdding) return;
        if (!qaDepot || !qaPosition || !qaItem || !qaSupplier || !qaLot || !qaPrincipal) {
            alert('Completá todos los campos obligatorios.');
            return;
        }
        try {
            await quickAddStock({
                depositoId: qaDepot,
                posicionId: qaPosition,
                itemId: qaItem,
                supplierId: qaSupplier,
                lotNumber: qaLot,
                qtyPrincipal: Number(qaPrincipal),
                qtySecundaria: qaSecundaria ? Number(qaSecundaria) : undefined,
                fecha: new Date().toISOString(),
            }).unwrap();
            setFeedbackToast({ msg: 'Stock cargado correctamente', severity: 'success' });
            setQuickAddModal(false);
            setQaItem('');
            setQaLot('');
            setQaPrincipal('');
            setQaSecundaria('');
        } catch (e: any) {
            alert(e?.data?.message || 'Error en adición rápida');
        }
    };

    const getEntryKey = (entry: any) => `${entry.depositoId || depotId}-${entry.posicionId}-${entry.batch.item.id}-${entry.lotId}`;

    const handleDeleteLine = async (entry: any) => {
        if (
            !window.confirm(
                `¿Eliminar esta línea de stock (${entry.qtyPrincipal} ${formatUnitLabel(entry.batch.item.unidadPrincipal, 'kg')})?`,
            )
        )
            return;
        const key = getEntryKey(entry);
        setDeletingKeys((prev) => [...prev, key]);
        try {
            await deleteStock({
                depositoId: entry.depositoId || depotId,
                posicionId: entry.posicionId,
                itemId: entry.batch.item.id,
                lotId: entry.lotId,
                fecha: new Date().toISOString(),
            }).unwrap();
            setFeedbackToast({ msg: 'Registro de stock eliminado', severity: 'info' });
        } catch (e: any) {
            alert(e?.data?.message || 'Error al eliminar línea de stock');
            setDeletingKeys((prev) => prev.filter((k) => k !== key));
        }
    };

    const destPositions = useMemo(() => {
        if (!moveDestDepot) return [];
        const targetDepot = depots.find((d: any) => d.id === moveDestDepot);
        if (!targetDepot || !targetDepot.positions) return [];

        const pool = globalStock.length > 0 ? globalStock : rawStock;
        const stockByPos: Record<string, any[]> = {};
        pool.forEach((s: any) => {
            if (s.posicionId && Number(s.qtyPrincipal) > 0) {
                if (!stockByPos[s.posicionId]) stockByPos[s.posicionId] = [];
                stockByPos[s.posicionId].push(s);
            }
        });

        return targetDepot.positions
            .filter((p: any) => p.activo && p.id !== moveEntry?.posicionId)
            .map((p: any) => {
                const currentStock = stockByPos[p.id] || [];
                const isOccupied = currentStock.length > 0;
                const isPicking = String(p.categoria || '').trim().toUpperCase() === 'PICKING';

                let contentsSummary = '';
                if (isOccupied) {
                    contentsSummary = currentStock
                        .map((s: any) => {
                            const itemCode = s.batch?.item?.codigoInterno || '';
                            const itemDesc = s.batch?.item?.descripcion || '';
                            const lote = s.batch?.lotNumber ? `(L:${s.batch.lotNumber})` : '';
                            const princ = `${Number(s.qtyPrincipal).toFixed(1)} ${formatUnitLabel(s.batch?.item?.unidadPrincipal, 'kg')}`;
                            const sec = s.qtySecundaria
                                ? ` / ${s.qtySecundaria} ${formatUnitLabel(s.batch?.item?.unidadSecundaria, 'un')}`
                                : '';
                            return `${itemCode ? `[${itemCode}] ` : ''}${itemDesc} ${lote} - ${princ}${sec}`;
                        })
                        .join(' | ');
                }

                return {
                    ...p,
                    isOccupied,
                    isPicking,
                    currentStock,
                    contentsSummary,
                    label: `${p.codigo} ${isOccupied ? `— [Ocupada: ${contentsSummary}]` : '— [Vacía]'}`,
                };
            });
    }, [depots, moveDestDepot, moveEntry, globalStock, rawStock]);

    const selectedDestPosData = useMemo(() => {
        if (!moveDestPos) return null;
        return destPositions.find((p: any) => p.id === moveDestPos) || null;
    }, [destPositions, moveDestPos]);

    const pickingPositionsSuggested = useMemo(() => {
        if (!moveEntry || !destPositions.length || isPickingPosition(moveEntry)) return [];
        const itemId = moveEntry.batch?.item?.id || moveEntry.itemId;
        const candidates = destPositions.filter((p: any) => p.isPicking && isUsableEmptyPosition(p));
        // Priorizar picking que ya tiene el mismo material, luego picking vacías, ordenado por código
        return candidates
            .filter(
                (p: any) =>
                    !p.isOccupied ||
                    p.currentStock?.some((s: any) => (s.batch?.item?.id || s.itemId) === itemId),
            )
            .sort((a: any, b: any) => {
                const aSame = a.currentStock?.some((s: any) => (s.batch?.item?.id || s.itemId) === itemId) ? 0 : 1;
                const bSame = b.currentStock?.some((s: any) => (s.batch?.item?.id || s.itemId) === itemId) ? 0 : 1;
                if (aSame !== bSame) return aSame - bSame;
                return String(a.codigo || '').localeCompare(String(b.codigo || ''), 'es', { numeric: true });
            })
            .slice(0, 4);
    }, [moveEntry, destPositions]);

    const sameItemPositions = useMemo(() => {
        if (!moveEntry || !destPositions.length) return [];
        const itemId = moveEntry.batch?.item?.id || moveEntry.itemId;
        return destPositions
            .filter(
                (p: any) =>
                    p.id !== moveEntry.posicionId &&
                    !p.isPicking &&
                    p.currentStock?.some((s: any) => (s.batch?.item?.id || s.itemId) === itemId),
            )
            .sort((a: any, b: any) => String(a.codigo || '').localeCompare(String(b.codigo || ''), 'es', { numeric: true }))
            .slice(0, 4);
    }, [moveEntry, destPositions]);

    const emptyPositionsSuggested = useMemo(() => {
        if (!destPositions.length) return [];
        return destPositions
            .filter((p: any) => !p.isOccupied && !p.isPicking && isUsableEmptyPosition(p))
            .sort((a: any, b: any) => String(a.codigo || '').localeCompare(String(b.codigo || ''), 'es', { numeric: true }))
            .slice(0, 4);
    }, [destPositions]);

    const originStockItems = useMemo(() => {
        if (!moveEntry) return [];
        if (!moveEntry.posicionId) return [moveEntry];
        const pool = globalStock.length > 0 ? globalStock : rawStock;
        const found = pool.filter((s: any) => s.posicionId === moveEntry.posicionId && Number(s.qtyPrincipal) > 0);
        return found.length > 0 ? found : [moveEntry];
    }, [globalStock, rawStock, moveEntry]);

    const selectedDestStock = useMemo(() => {
        if (!moveDestPos) return [];
        const pool = globalStock.length > 0 ? globalStock : rawStock;
        return pool.filter((s: any) => s.posicionId === moveDestPos && Number(s.qtyPrincipal) > 0);
    }, [globalStock, rawStock, moveDestPos]);

    const selectedLinesToMove = useMemo(() => {
        return originStockItems
            .filter((entry: any) => {
                const state = moveItemsState[entry.id];
                if (!state?.selected) return false;
                const qty = parseFloat(String(state.kilos).replace(',', '.'));
                return !isNaN(qty) && qty > 0;
            })
            .map((entry: any) => {
                const state = moveItemsState[entry.id];
                const kilos = parseFloat(String(state.kilos).replace(',', '.'));
                const cajas = state.cajas ? parseFloat(String(state.cajas).replace(',', '.')) : null;
                return {
                    entry,
                    kilos,
                    cajas: cajas !== null && !isNaN(cajas) ? cajas : null,
                };
            });
    }, [originStockItems, moveItemsState]);

    const totalKilosToMove = useMemo(
        () => selectedLinesToMove.reduce((acc, curr) => acc + curr.kilos, 0),
        [selectedLinesToMove],
    );

    const moveSummaryLabel = useMemo(() => {
        if (selectedLinesToMove.length === 0) return 'Nada seleccionado';
        const byPrinc = new Map<string, number>();
        const bySec = new Map<string, number>();
        selectedLinesToMove.forEach((line) => {
            const uP = formatUnitLabel(line.entry.batch?.item?.unidadPrincipal, 'kg');
            byPrinc.set(uP, (byPrinc.get(uP) || 0) + line.kilos);
            if (line.cajas && line.cajas > 0) {
                const uS = formatUnitLabel(line.entry.batch?.item?.unidadSecundaria, 'bultos');
                bySec.set(uS, (bySec.get(uS) || 0) + line.cajas);
            }
        });
        const princStr = Array.from(byPrinc.entries())
            .map(([u, total]) => `${total.toFixed(1)} ${u}`)
            .join(' + ');
        const secStr = Array.from(bySec.entries())
            .map(([u, total]) => `${total} ${u}`)
            .join(' + ');
        return `${princStr}${secStr ? ` · ${secStr}` : ''} (${selectedLinesToMove.length} ${selectedLinesToMove.length === 1 ? 'lote' : 'lotes'})`;
    }, [selectedLinesToMove]);

    const allLinesSelected = useMemo(
        () => originStockItems.length > 0 && originStockItems.every((item: any) => !!moveItemsState[item.id]?.selected),
        [originStockItems, moveItemsState],
    );

    const handleToggleAllLinesOrTarget = () => {
        setMoveError('');
        if (allLinesSelected) {
            const next: Record<string, any> = {};
            originStockItems.forEach((item: any) => {
                const isTarget = item.id === moveEntry?.id;
                next[item.id] = {
                    selected: isTarget,
                    kilos: String(item.qtyPrincipal || 0),
                    cajas: item.qtySecundaria ? String(item.qtySecundaria) : '',
                    isManualKilos: false,
                };
            });
            setMoveItemsState(next);
        } else {
            handleSelectAllLines(true);
        }
    };

    const handleConfirmMove = async () => {
        setMoveError('');
        if (!moveEntry || !moveDestDepot || !moveDestPos) {
            setMoveError('Seleccioná una posición de destino.');
            return;
        }
        if (selectedLinesToMove.length === 0) {
            setMoveError('Seleccioná al menos un ítem con cantidad válida para mover.');
            return;
        }

        for (const line of selectedLinesToMove) {
            const uP = formatUnitLabel(line.entry.batch?.item?.unidadPrincipal, 'kg');
            const uS = formatUnitLabel(line.entry.batch?.item?.unidadSecundaria, 'bultos');
            const maxPrinc = Number(line.entry.qtyPrincipal || 0);
            if (line.kilos > maxPrinc + 0.001) {
                setMoveError(`Para ${line.entry.batch?.item?.codigoInterno} no podés mover más de ${maxPrinc} ${uP} disponibles.`);
                return;
            }
            const maxSec = Number(line.entry.qtySecundaria || 0);
            if (line.cajas !== null && maxSec > 0 && line.cajas > maxSec) {
                setMoveError(`Para ${line.entry.batch?.item?.codigoInterno} no podés mover más de ${maxSec} ${uS} disponibles.`);
                return;
            }
        }

        try {
            const destPosName = destPositions.find((p: any) => p.id === moveDestPos)?.codigo || 'la nueva posición';
            const originPosName = moveEntry.posicion?.codigo || 'S/P';
            const customObs = moveObs.trim() || `Transferencia de ${originPosName} a ${destPosName}`;

            if (selectedLinesToMove.length === 1) {
                const single = selectedLinesToMove[0];
                await moveStockMutation({
                    depositoId: moveDestDepot,
                    posicionIdOrigen: single.entry.posicionId,
                    posicionIdDestino: moveDestPos,
                    itemId: single.entry.batch?.item?.id || single.entry.itemId,
                    lotId: single.entry.lotId || single.entry.batch?.id,
                    qtyPrincipal: single.kilos,
                    qtySecundaria: single.cajas,
                    fecha: new Date().toISOString(),
                    observaciones: customObs,
                }).unwrap();
            } else {
                await bulkMoveStockMutation({
                    items: selectedLinesToMove.map((line) => ({
                        depositoId: moveDestDepot,
                        posicionIdOrigen: line.entry.posicionId,
                        posicionIdDestino: moveDestPos,
                        itemId: line.entry.batch?.item?.id || line.entry.itemId,
                        lotId: line.entry.lotId || line.entry.batch?.id,
                        qtyPrincipal: line.kilos,
                        qtySecundaria: line.cajas,
                    })),
                    fecha: new Date().toISOString(),
                    observaciones: customObs,
                }).unwrap();
            }

            setFeedbackToast({
                msg: `Movimiento completado: ${moveSummaryLabel} → ${destPosName}`,
                severity: 'success',
            });
            setMoveModal(false);
            setMoveEntry(null);
            setMoveObs('');
            setMoveError('');
        } catch (err: any) {
            setMoveError(err?.data?.message || err?.message || 'Error al realizar el movimiento');
        }
    };

    const startInlinePosEdit = (entry: any) => {
        if (inlineMovingEntryId) return;
        setInlineEditPosEntryId(entry.id);
        setInlineEditPosValue(entry.posicion?.codigo || '');
    };

    const cancelInlinePosEdit = () => {
        setInlineEditPosEntryId(null);
        setInlineEditPosValue('');
    };

    const executeInlinePositionMove = async (
        entry: any,
        destDepotId: string,
        destPosition: any,
        destDepot?: any,
    ) => {
        if (!entry?.posicionId) {
            setFeedbackToast({ msg: 'La línea de stock no tiene una posición de origen válida.', severity: 'error' });
            return;
        }
        const qtyP = Number(entry.qtyPrincipal || 0);
        const qtyS =
            entry.qtySecundaria != null && Number(entry.qtySecundaria) > 0 ? Number(entry.qtySecundaria) : null;
        if (qtyP <= 0 && (qtyS === null || qtyS <= 0)) {
            setFeedbackToast({ msg: 'No hay cantidad disponible para mover.', severity: 'error' });
            return;
        }

        const originDepotId = entry.depositoId || depotId;
        const isCrossDepot = destDepotId !== originDepotId;
        const originPosName = entry.posicion?.codigo || 'S/P';
        const destPosName = destPosition.codigo;
        const destDepotName = destDepot?.nombre || destDepot?.codigo || '';

        setInlineMovingEntryId(entry.id);
        try {
            await bulkMoveStockMutation({
                items: [
                    {
                        depositoId: destDepotId,
                        posicionIdOrigen: entry.posicionId,
                        posicionIdDestino: destPosition.id,
                        itemId: entry.batch?.item?.id || entry.itemId,
                        lotId: entry.lotId || entry.batch?.id,
                        qtyPrincipal: qtyP,
                        qtySecundaria: qtyS,
                    },
                ],
                fecha: new Date().toISOString(),
                observaciones: isCrossDepot
                    ? `Movimiento interno de ${originPosName} a ${destPosName} (${destDepotName})`
                    : `Movimiento interno de ${originPosName} a ${destPosName}`,
            }).unwrap();

            setFeedbackToast({
                msg: isCrossDepot
                    ? `Movimiento completado: ${originPosName} → ${destPosName} (${destDepotName})`
                    : `Movimiento interno completado: ${originPosName} → ${destPosName}`,
                severity: 'success',
            });
        } catch (err: any) {
            setFeedbackToast({
                msg: err?.data?.message || err?.message || 'Error al realizar el movimiento',
                severity: 'error',
            });
        } finally {
            setInlineMovingEntryId(null);
        }
    };

    const handleInlinePosSubmit = (entry: any, rawValue: string) => {
        const typed = rawValue.trim();
        const currentCode = String(entry.posicion?.codigo || '').trim();

        if (!typed || typed.toUpperCase() === currentCode.toUpperCase()) {
            cancelInlinePosEdit();
            return;
        }

        const normalizedTarget = typed.toUpperCase();
        const originDepotId = entry.depositoId || depotId;
        const originDepot = depots.find((d: any) => d.id === originDepotId);
        const sameDepotMatch = (originDepot?.positions || []).find(
            (p: any) => p.activo !== false && String(p.codigo || '').trim().toUpperCase() === normalizedTarget,
        );

        cancelInlinePosEdit();

        if (sameDepotMatch) {
            if (sameDepotMatch.id === entry.posicionId) return;
            void executeInlinePositionMove(entry, originDepotId, sameDepotMatch, originDepot);
            return;
        }

        const otherMatches: { depot: any; position: any }[] = [];
        for (const d of depots) {
            if (d.id === originDepotId) continue;
            const found = (d.positions || []).find(
                (p: any) => p.activo !== false && String(p.codigo || '').trim().toUpperCase() === normalizedTarget,
            );
            if (found) {
                otherMatches.push({ depot: d, position: found });
            }
        }

        if (otherMatches.length > 0) {
            setCrossDepotConfirm({
                open: true,
                entry,
                matches: otherMatches,
                selectedDepotId: otherMatches[0].depot.id,
            });
            return;
        }

        setPosNotFoundDialog({ open: true, code: typed });
    };

    const handleConfirmCrossDepotMove = async () => {
        if (!crossDepotConfirm) return;
        const chosen =
            crossDepotConfirm.matches.find((m) => m.depot.id === crossDepotConfirm.selectedDepotId) ||
            crossDepotConfirm.matches[0];
        if (!chosen) return;
        const { entry } = crossDepotConfirm;
        setCrossDepotConfirm(null);
        await executeInlinePositionMove(entry, chosen.depot.id, chosen.position, chosen.depot);
    };

    const renderEditablePositionBadge = (entry: any, isPick: boolean, compact = false) => {
        const isEditing = inlineEditPosEntryId === entry.id;
        const isMoving = inlineMovingEntryId === entry.id;

        if (isEditing) {
            return (
                <Box
                    onClick={(e) => e.stopPropagation()}
                    sx={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: compact ? 0.5 : 0.6,
                        px: compact ? 0.9 : 1,
                        py: compact ? 0.25 : 0.3,
                        borderRadius: 1.5,
                        bgcolor: themeTokens.bgPrimary,
                        border: `1.5px solid ${themeTokens.accent}`,
                        boxShadow: `0 0 0 2px ${themeTokens.accentSoft}`,
                    }}
                >
                    <PlaceOutlinedIcon sx={{ fontSize: compact ? 14 : 15, color: themeTokens.accent }} />
                    <input
                        autoFocus
                        value={inlineEditPosValue}
                        onFocus={(e) => {
                            const len = e.target.value.length;
                            e.target.setSelectionRange(len, len);
                        }}
                        onChange={(e) => setInlineEditPosValue(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                e.stopPropagation();
                                handleInlinePosSubmit(entry, inlineEditPosValue);
                            } else if (e.key === 'Escape') {
                                e.preventDefault();
                                e.stopPropagation();
                                cancelInlinePosEdit();
                            }
                        }}
                        onBlur={() => cancelInlinePosEdit()}
                        placeholder="Posición..."
                        style={{
                            background: 'transparent',
                            border: 'none',
                            outline: 'none',
                            color: 'inherit',
                            fontWeight: 800,
                            fontSize: compact ? '0.78rem' : '0.8rem',
                            fontFamily: 'inherit',
                            width: `${Math.min(Math.max(inlineEditPosValue.length + 2, 7), 16)}ch`,
                            padding: 0,
                            margin: 0,
                            caretColor: themeTokens.accent,
                        }}
                    />
                </Box>
            );
        }

        return (
            <Tooltip title="Clic para escribir nueva posición y mover con Enter" arrow>
                <Box
                    onClick={(e) => {
                        e.stopPropagation();
                        startInlinePosEdit(entry);
                    }}
                    sx={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: compact ? 0.5 : 0.6,
                        px: compact ? 1 : 1.1,
                        py: compact ? 0.35 : 0.4,
                        borderRadius: 1.5,
                        bgcolor: isPick ? themeTokens.pickingSoft : themeTokens.bgPrimary,
                        border: `1px solid ${isPick ? themeTokens.pickingBorder : themeTokens.border}`,
                        cursor: isMoving ? 'wait' : 'text',
                        transition: 'border-color 0.15s ease, background-color 0.15s ease',
                        '&:hover': {
                            borderColor: themeTokens.accent,
                            bgcolor: themeTokens.accentSoft,
                        },
                    }}
                >
                    {isMoving ? (
                        <CircularProgress size={13} sx={{ color: themeTokens.accent }} />
                    ) : (
                        <PlaceOutlinedIcon
                            sx={{
                                fontSize: compact ? 14 : 15,
                                color: isPick ? themeTokens.picking : themeTokens.textMuted,
                            }}
                        />
                    )}
                    <Typography
                        variant="body2"
                        sx={{
                            fontWeight: 800,
                            fontSize: compact ? '0.78rem' : '0.8rem',
                            color: isPick ? themeTokens.picking : themeTokens.text,
                        }}
                    >
                        {entry.posicion?.codigo || 'S/P'}
                    </Typography>
                </Box>
            </Tooltip>
        );
    };

    // Posiciones vacías del depósito actual (solo activas y operables para guardado)
    const emptyPositions = useMemo(() => {
        if (!depotId) return [];
        const allDepotPositions = (depots.find((d: any) => d.id === depotId)?.positions || []).filter(isUsableEmptyPosition);
        const occupiedPositionIds = new Set(
            rawStock
                .filter((e: any) => Number(e.qtyPrincipal) > 0)
                .map((e: any) => e.posicionId)
                .filter(Boolean),
        );
        return allDepotPositions
            .filter((p: any) => !occupiedPositionIds.has(p.id))
            .sort((a: any, b: any) =>
                String(a.codigo || '').localeCompare(String(b.codigo || ''), 'es', { numeric: true }),
            );
    }, [depotId, depots, rawStock]);

    useEffect(() => {
        if (deletingKeys.length > 0) {
            setDeletingKeys([]);
        }
    }, [rawStock]);

    // Índice de búsqueda en memoria
    const indexedStock = useMemo(() => {
        return rawStock.map((entry: any) => ({
            entry,
            searchStr: normalizeText(
                `${entry.batch?.item?.codigoInterno} ${entry.batch?.item?.descripcion} ${entry.batch?.lotNumber} ${entry.containerNumber || ''} ${entry.remitoNumero || ''} ${entry.batch?.supplier?.name} ${entry.posicion?.codigo} ${entry.posicion?.categoria || ''} ${entry.batch?.item?.category?.nombre || entry.batch?.item?.categoria || ''} ${entry.batch?.observaciones || ''}`,
            ),
        }));
    }, [rawStock]);

    // Agrupación + lógica exacta PICKING & FIFO + filtros y ordenamiento
    const { groupedData, availableCategories, lowStockCount, pickingItemsCount } = useMemo(() => {
        if (!depotId) {
            return { groupedData: [], availableCategories: [], lowStockCount: 0, pickingItemsCount: 0 };
        }

        const groups: Record<string, any> = {};
        const searchWords = normalizeText(searchTerm).split(' ').filter((w) => w.length > 0);
        const categoriesSet = new Set<string>();

        indexedStock.forEach(({ entry, searchStr }) => {
            const itemId = entry.batch?.item?.id;
            if (!itemId) return;

            const catName = entry.batch?.item?.category?.nombre || entry.batch?.item?.categoria || 'General';
            categoriesSet.add(catName);

            if (searchWords.length > 0) {
                const matches = searchWords.every((word) => searchStr.includes(word));
                if (!matches) return;
            }

            if (!groups[itemId]) {
                const fullItem = itemsById.get(itemId) || entry.batch.item;
                groups[itemId] = {
                    item: { ...entry.batch.item, ...fullItem, category: entry.batch.item.category || fullItem.category },
                    categoryName: catName,
                    supplier: entry.batch.supplier || fullItem.supplier,
                    entries: [],
                    metrics: { kilos: 0, units: 0 },
                    uniquePositions: new Set<string>(),
                    hasPicking: false,
                    pickingCount: 0,
                    fifoNextEntryId: null as string | null,
                    fifoNextLot: null as string | null,
                    fifoNextPosition: null as string | null,
                    isLowStock: false,
                    containersMap: new Map<string, string>(),
                    containers: [] as string[],
                };
            }

            const qtyP = Number(entry.qtyPrincipal || 0);
            groups[itemId].entries.push(entry);
            groups[itemId].metrics.kilos += qtyP;
            if (entry.qtySecundaria) groups[itemId].metrics.units += Number(entry.qtySecundaria);
            if (entry.posicion?.codigo) groups[itemId].uniquePositions.add(entry.posicion.codigo);
            if (entry.containerNumber) {
                const fKey = entry.remitoFecha || '9999-12-31';
                const prev = groups[itemId].containersMap.get(entry.containerNumber);
                if (!prev || fKey < prev) {
                    groups[itemId].containersMap.set(entry.containerNumber, fKey);
                }
            }
            if (qtyP > 0 && isPickingPosition(entry)) {
                groups[itemId].hasPicking = true;
                groups[itemId].pickingCount += 1;
            }
        });

        // Calcular FIFO exacto (una sola posición de reserva, la más chica de la partida más antigua) y ordenar entradas
        const allGroups = Object.values(groups).map((g: any) => {
            g.containers = Array.from(g.containersMap.entries() as Iterable<[string, string]>)
                .sort((a, b) => (a[1] !== b[1] ? a[1].localeCompare(b[1]) : a[0].localeCompare(b[0])))
                .map(([code]) => code);

            const compareConsumptionPriority = (a: any, b: any) => {
                const remA = a.remitoFecha || getBatchSortDate(a);
                const remB = b.remitoFecha || getBatchSortDate(b);
                if (remA !== remB) return remA.localeCompare(remB);

                const ordA = a.batch?.consumptionOrder ?? Number.MAX_SAFE_INTEGER;
                const ordB = b.batch?.consumptionOrder ?? Number.MAX_SAFE_INTEGER;
                if (ordA !== ordB) return ordA - ordB;

                const qtyA = Number(a.qtyPrincipal || 0);
                const qtyB = Number(b.qtyPrincipal || 0);
                if (qtyA !== qtyB) return qtyA - qtyB;

                return String(a.posicion?.codigo || '').localeCompare(String(b.posicion?.codigo || ''), undefined, {
                    numeric: true,
                });
            };

            const reserveEntries = g.entries.filter((e: any) => Number(e.qtyPrincipal || 0) > 0 && !isPickingPosition(e));

            if (reserveEntries.length > 0) {
                const sortedCandidates = [...reserveEntries].sort(compareConsumptionPriority);

                const winner = sortedCandidates[0];
                g.fifoNextEntryId = winner.id;
                g.fifoNextLot = winner.batch?.lotNumber || null;
                g.fifoNextPosition = winner.posicion?.codigo || 'S/P';
            }

            // Ordenar las entradas dentro del grupo:
            // 1° PICKING (en consumo), 2° FIFO Próximo a salir, 3° resto por contenedor FIFO + orden de Calidad + cantidad ASC
            g.entries.sort((a: any, b: any) => {
                const aPick = isPickingPosition(a) ? 0 : 1;
                const bPick = isPickingPosition(b) ? 0 : 1;
                if (aPick !== bPick) return aPick - bPick;

                const aFifo = a.id === g.fifoNextEntryId ? 0 : 1;
                const bFifo = b.id === g.fifoNextEntryId ? 0 : 1;
                if (aFifo !== bFifo) return aFifo - bFifo;

                return compareConsumptionPriority(a, b);
            });

            const minStock = Number(g.item?.stockMinimo || 0);
            g.isLowStock = minStock > 0 && g.metrics.kilos < minStock;
            return g;
        });

        const lowCount = allGroups.filter((g: any) => g.isLowStock).length;
        const pickCount = allGroups.filter((g: any) => g.hasPicking).length;

        const filtered = allGroups.filter((g: any) => {
            if (selectedCategory !== 'ALL' && g.categoryName !== selectedCategory) return false;
            if (onlyPicking && !g.hasPicking) return false;
            if (onlyLowStock && !g.isLowStock) return false;
            return true;
        });

        filtered.sort((a: any, b: any) => {
            if (sortBy === 'stock_desc') {
                if (b.metrics.kilos !== a.metrics.kilos) return b.metrics.kilos - a.metrics.kilos;
                return (a.item.descripcion || '').localeCompare(b.item.descripcion || '');
            }
            if (sortBy === 'stock_asc') {
                if (a.metrics.kilos !== b.metrics.kilos) return a.metrics.kilos - b.metrics.kilos;
                return (a.item.descripcion || '').localeCompare(b.item.descripcion || '');
            }
            if (sortBy === 'code_asc') {
                return (a.item.codigoInterno || '').localeCompare(b.item.codigoInterno || '', undefined, { numeric: true });
            }
            return (a.item.descripcion || '').localeCompare(b.item.descripcion || '');
        });

        return {
            groupedData: filtered,
            availableCategories: Array.from(categoriesSet).sort((a, b) => a.localeCompare(b)),
            lowStockCount: lowCount,
            pickingItemsCount: pickCount,
        };
    }, [indexedStock, searchTerm, depotId, itemsById, selectedCategory, onlyPicking, onlyLowStock, sortBy]);

    const pagination = useClientPagination(groupedData, viewMode === 'grid' ? 24 : 25);

    useEffect(() => {
        pagination.setPage(0);
    }, [searchTerm, depotId, selectedCategory, onlyPicking, onlyLowStock, sortBy]);

    const detailGroup = useMemo(
        () => groupedData.find((g: any) => g.item.id === detailGroupId),
        [groupedData, detailGroupId],
    );

    // Exportación Excel
    const [exportExcelModal, setExportExcelModal] = useState(false);
    const [exportDepotId, setExportDepotId] = useState<string>('ALL');
    const [fetchStockForExport, { isFetching: isExportingExcel }] = useLazyGetStockQuery();

    const openExportModal = () => {
        setExportDepotId(depotId || (depots.length === 1 ? depots[0].id : 'ALL'));
        setExportExcelModal(true);
    };

    const handleDownloadStockExcel = async () => {
        let pool: any[] = [];
        try {
            pool = await fetchStockForExport(
                {
                    depotId: exportDepotId === 'ALL' ? undefined : exportDepotId,
                    includeRemitoInfo: true,
                },
                false,
            ).unwrap();
        } catch (e: any) {
            setFeedbackToast({
                msg: e?.data?.message || 'Error al obtener los datos de stock para exportar.',
                severity: 'error',
            });
            return;
        }

        const allowedDepotIdsSet = new Set(depots.map((d: any) => d.id));
        const filteredForExport = pool.filter((entry: any) => {
            const qtyP = Number(entry.qtyPrincipal || 0);
            if (qtyP <= 0) return false;
            const entryDepotId = entry.depositoId || entry.posicion?.depotId || entry.posicion?.depot?.id || '';
            if (exportDepotId === 'ALL') {
                return !entryDepotId || allowedDepotIdsSet.has(entryDepotId);
            }
            return entryDepotId === exportDepotId;
        });

        if (filteredForExport.length === 0) {
            setFeedbackToast({ msg: 'No hay stock disponible en el depósito seleccionado para exportar.', severity: 'info' });
            return;
        }

        const sorted = [...filteredForExport].sort((a: any, b: any) => {
            const depA = a.deposito?.nombre || a.posicion?.depot?.nombre || '';
            const depB = b.deposito?.nombre || b.posicion?.depot?.nombre || '';
            if (depA !== depB) return depA.localeCompare(depB);
            const posA = a.posicion?.codigo || '';
            const posB = b.posicion?.codigo || '';
            if (posA !== posB) return posA.localeCompare(posB, undefined, { numeric: true });
            const matA = a.batch?.item?.descripcion || '';
            const matB = b.batch?.item?.descripcion || '';
            if (matA !== matB) return matA.localeCompare(matB);
            return (a.batch?.lotNumber || '').localeCompare(b.batch?.lotNumber || '', undefined, { numeric: true });
        });

        const rows = sorted.map((entry: any) => {
            const depotObj = depots.find((d: any) => d.id === (entry.depositoId || entry.posicion?.depotId));
            const depotName = entry.deposito?.nombre || entry.posicion?.depot?.nombre || depotObj?.nombre || '—';
            const posCode = entry.posicion?.codigo || 'S/P';
            const item = entry.batch?.item || {};
            const categoryName = item.category?.nombre || item.categoria || 'General';
            const lotNum = entry.batch?.lotNumber || 'S/L';
            const supplierName = entry.batch?.supplier?.name || item.supplier?.name || '—';
            const qtyP = Number(entry.qtyPrincipal || 0);
            const qtyS = entry.qtySecundaria != null ? Number(entry.qtySecundaria) : '';

            return {
                'Depósito': depotName,
                'Posición': posCode,
                'Zona': isPickingPosition(entry) ? 'PICKING' : entry.posicion?.categoria || 'RESERVA',
                'Código': item.codigoInterno || '—',
                'Material': item.descripcion || '—',
                'Categoría': categoryName,
                'Partida / Lote': lotNum,
                'Nro. Remito': entry.remitoNumero || '—',
                'Visible en Importaciones': entry.visibleEnImportaciones ? 'Sí' : 'No',
                'Proveedor': supplierName,
                'Cantidad Principal': Number(qtyP.toFixed(2)),
                'Unidad Principal': item.unidadPrincipal || 'kg',
                'Cantidad Secundaria': qtyS !== '' ? Number(Number(qtyS).toFixed(2)) : '',
                'Unidad Secundaria': item.unidadSecundaria || '',
                'Observaciones': entry.batch?.observaciones || '',
            };
        });

        const worksheet = XLSX.utils.json_to_sheet(rows);
        const colKeys = Object.keys(rows[0] || {});
        worksheet['!cols'] = colKeys.map((key) => {
            const maxLen = Math.max(key.length, ...rows.map((r: any) => String(r[key] ?? '').length));
            return { wch: Math.min(Math.max(maxLen + 3, 12), 45) };
        });

        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Stock por Posicion');

        const selectedDepotName =
            exportDepotId === 'ALL'
                ? 'Todos_los_Depositos'
                : (depots.find((d: any) => d.id === exportDepotId)?.nombre || 'Deposito').replace(/\s+/g, '_');

        XLSX.writeFile(workbook, `Stock_${selectedDepotName}_${getLocalDateString()}.xlsx`);
        setExportExcelModal(false);
        setFeedbackToast({ msg: `Excel descargado (${rows.length} registros de stock)`, severity: 'success' });
    };

    const renderStatusBadge = (entry: any, isFifoNext: boolean) => {
        const isPick = isPickingPosition(entry);
        if (isPick) {
            return (
                <Tooltip title="Esta posición pertenece a zona de Picking (en consumo activo)">
                    <Chip
                        label="PICKING"
                        size="small"
                        sx={{
                            height: 20,
                            fontSize: '0.64rem',
                            fontWeight: 900,
                            letterSpacing: '0.04em',
                            bgcolor: themeTokens.pickingSoft,
                            color: themeTokens.picking,
                            border: `1px solid ${themeTokens.pickingBorder}`,
                        }}
                    />
                </Tooltip>
            );
        }
        if (isFifoNext) {
            return (
                <Tooltip title="Siguiente posición a consumir por orden FIFO (partida más antigua, posición más chica en reserva)">
                    <Chip
                        label="FIFO"
                        size="small"
                        sx={{
                            height: 20,
                            fontSize: '0.64rem',
                            fontWeight: 900,
                            bgcolor: themeTokens.fifoSoft,
                            color: themeTokens.fifo,
                            border: `1px solid ${themeTokens.fifoBorder}`,
                        }}
                    />
                </Tooltip>
            );
        }
        return null;
    };

    return (
        <Box
            sx={{
                p: isMobile ? 1.5 : 3,
                maxWidth: '1440px',
                margin: '0 auto',
                color: themeTokens.text,
                minHeight: '100vh',
                display: 'flex',
                flexDirection: 'column',
                gap: 2,
            }}
        >
            {/* Header */}
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1.5 }}>
                <Box>
                    <Typography variant="h5" sx={{ fontWeight: 800, color: themeTokens.text, letterSpacing: '-0.4px' }}>
                        Centro de Comando de Depósito
                    </Typography>
                    <Typography variant="caption" sx={{ color: themeTokens.textMuted }}>
                        Stock en tiempo real por posición, control de Picking/FIFO y reubicación rápida
                    </Typography>
                </Box>

                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                    {depotId && (
                        <Button
                            variant="outlined"
                            size="small"
                            startIcon={<PlaceOutlinedIcon sx={{ fontSize: 17 }} />}
                            onClick={() => setEmptyPositionsModal(true)}
                            sx={{
                                borderColor: themeTokens.border,
                                color: themeTokens.text,
                                fontWeight: 700,
                                borderRadius: 2,
                                px: 1.6,
                                py: 0.75,
                                textTransform: 'none',
                                bgcolor: themeTokens.bgSecondary,
                                '&:hover': { borderColor: themeTokens.picking, bgcolor: themeTokens.pickingSoft },
                            }}
                        >
                            Posiciones libres ({emptyPositions.length})
                        </Button>
                    )}

                    <Button
                        variant="outlined"
                        size="small"
                        startIcon={<FileDownloadOutlinedIcon sx={{ fontSize: 17 }} />}
                        onClick={openExportModal}
                        sx={{
                            borderColor: themeTokens.border,
                            color: themeTokens.text,
                            fontWeight: 700,
                            borderRadius: 2,
                            px: 1.6,
                            py: 0.75,
                            textTransform: 'none',
                            bgcolor: themeTokens.bgSecondary,
                            '&:hover': { borderColor: themeTokens.accent, bgcolor: themeTokens.accentSoft },
                        }}
                    >
                        Exportar Excel
                    </Button>

                    <Button
                        variant="contained"
                        size="small"
                        disableElevation
                        startIcon={<AddIcon />}
                        onClick={() => setQuickAddModal(true)}
                        sx={{
                            bgcolor: themeTokens.accent,
                            color: '#000',
                            fontWeight: 800,
                            borderRadius: 2,
                            px: 2,
                            py: 0.8,
                            textTransform: 'none',
                            '&:hover': { bgcolor: themeTokens.accentHover },
                        }}
                    >
                        Carga Rápida
                    </Button>
                </Box>
            </Box>

            {/* Barra de Filtros */}
            <Paper
                sx={{
                    p: 1.5,
                    bgcolor: themeTokens.bgSecondary,
                    border: `1px solid ${themeTokens.border}`,
                    borderRadius: 2.5,
                    position: isMobile ? 'sticky' : 'relative',
                    top: isMobile ? 8 : 'auto',
                    zIndex: isMobile ? 10 : 1,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 1.25,
                }}
            >
                <Box sx={{ display: 'flex', gap: 1.2, flexWrap: 'wrap', alignItems: 'center' }}>
                    <TextField
                        select
                        label="Depósito"
                        value={depotId}
                        onChange={(e) => setDepotId(e.target.value)}
                        disabled={!isAdmin && depots.length === 1}
                        size="small"
                        sx={{ width: { xs: '100%', sm: '210px' }, ...fieldSx }}
                    >
                        <MenuItem value="">
                            <em>Seleccionar depósito...</em>
                        </MenuItem>
                        {depots.map((d: any) => (
                            <MenuItem key={d.id} value={d.id}>
                                {d.nombre}
                            </MenuItem>
                        ))}
                    </TextField>

                    <DebouncedSearchInput
                        label="Buscar material, código, lote o posición..."
                        placeholder="Ej: algodon 24/1, L-2026, A-01..."
                        value={searchTerm}
                        onChange={setSearchTerm}
                        size="small"
                        InputProps={{
                            startAdornment: <SearchIcon sx={{ color: themeTokens.textMuted, mr: 1, fontSize: '1.1rem' }} />,
                        }}
                        sx={{ flex: '1 1 260px', ...fieldSx }}
                    />

                    {availableCategories.length > 0 && (
                        <TextField
                            select
                            label="Categoría"
                            value={selectedCategory}
                            onChange={(e) => setSelectedCategory(e.target.value)}
                            size="small"
                            sx={{ width: { xs: '100%', sm: '185px' }, ...fieldSx }}
                        >
                            <MenuItem value="ALL">Todas ({availableCategories.length})</MenuItem>
                            {availableCategories.map((cat) => (
                                <MenuItem key={cat} value={cat}>
                                    {cat}
                                </MenuItem>
                            ))}
                        </TextField>
                    )}

                    <TextField
                        select
                        label="Ordenar por"
                        value={sortBy}
                        onChange={(e) => setSortBy(e.target.value as SortOption)}
                        size="small"
                        sx={{ width: { xs: '100%', sm: '165px' }, ...fieldSx }}
                    >
                        <MenuItem value="stock_desc">Mayor stock</MenuItem>
                        <MenuItem value="stock_asc">Menor stock</MenuItem>
                        <MenuItem value="desc_asc">Descripción A-Z</MenuItem>
                        <MenuItem value="code_asc">Código A-Z</MenuItem>
                    </TextField>

                    {/* Selector Grilla / Lista */}
                    <Box
                        sx={{
                            display: 'flex',
                            bgcolor: themeTokens.inputBg,
                            borderRadius: 2,
                            p: 0.35,
                            border: `1px solid ${themeTokens.border}`,
                        }}
                    >
                        <Tooltip title="Vista Lista">
                            <IconButton
                                onClick={() => setViewMode('list')}
                                size="small"
                                sx={{
                                    color: viewMode === 'list' ? '#000' : themeTokens.textMuted,
                                    bgcolor: viewMode === 'list' ? themeTokens.accent : 'transparent',
                                    borderRadius: 1.5,
                                    '&:hover': { bgcolor: viewMode === 'list' ? themeTokens.accentHover : themeTokens.bgHover },
                                }}
                            >
                                <ViewListIcon fontSize="small" />
                            </IconButton>
                        </Tooltip>
                        <Tooltip title="Vista Tarjetas">
                            <IconButton
                                onClick={() => setViewMode('grid')}
                                size="small"
                                sx={{
                                    color: viewMode === 'grid' ? '#000' : themeTokens.textMuted,
                                    bgcolor: viewMode === 'grid' ? themeTokens.accent : 'transparent',
                                    borderRadius: 1.5,
                                    '&:hover': { bgcolor: viewMode === 'grid' ? themeTokens.accentHover : themeTokens.bgHover },
                                }}
                            >
                                <GridViewIcon fontSize="small" />
                            </IconButton>
                        </Tooltip>
                    </Box>
                </Box>

                {/* Fila secundaria de filtros rápidos y conteo */}
                {depotId && (
                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Box sx={{ display: 'flex', gap: 0.8, flexWrap: 'wrap', alignItems: 'center' }}>
                            <Chip
                                size="small"
                                icon={<Inventory2OutlinedIcon sx={{ fontSize: 14 }} />}
                                label={`${groupedData.length} ${groupedData.length === 1 ? 'material' : 'materiales'}`}
                                sx={{
                                    fontWeight: 700,
                                    fontSize: '0.73rem',
                                    bgcolor: themeTokens.bgPrimary,
                                    color: themeTokens.textSecondary,
                                    border: `1px solid ${themeTokens.border}`,
                                }}
                            />

                            {pickingItemsCount > 0 && (
                                <Chip
                                    size="small"
                                    clickable
                                    onClick={() => setOnlyPicking((v) => !v)}
                                    label={`En Picking (${pickingItemsCount})`}
                                    sx={{
                                        fontWeight: 800,
                                        fontSize: '0.72rem',
                                        bgcolor: onlyPicking ? themeTokens.picking : themeTokens.pickingSoft,
                                        color: onlyPicking ? '#fff' : themeTokens.picking,
                                        border: `1px solid ${themeTokens.pickingBorder}`,
                                    }}
                                />
                            )}

                            {lowStockCount > 0 && (
                                <Chip
                                    size="small"
                                    clickable
                                    onClick={() => setOnlyLowStock((v) => !v)}
                                    icon={<WarningAmberIcon sx={{ fontSize: 14, color: onlyLowStock ? '#fff !important' : `${themeTokens.danger} !important` }} />}
                                    label={`Bajo mínimo (${lowStockCount})`}
                                    sx={{
                                        fontWeight: 800,
                                        fontSize: '0.72rem',
                                        bgcolor: onlyLowStock ? themeTokens.danger : themeTokens.dangerSoft,
                                        color: onlyLowStock ? '#fff' : themeTokens.danger,
                                        border: `1px solid ${themeTokens.dangerBorder}`,
                                    }}
                                />
                            )}

                            {(selectedCategory !== 'ALL' || onlyPicking || onlyLowStock || searchTerm) && (
                                <Button
                                    size="small"
                                    onClick={() => {
                                        setSelectedCategory('ALL');
                                        setOnlyPicking(false);
                                        setOnlyLowStock(false);
                                        setSearchTerm('');
                                    }}
                                    sx={{
                                        fontSize: '0.72rem',
                                        color: themeTokens.textMuted,
                                        textTransform: 'none',
                                        fontWeight: 700,
                                        minWidth: 'auto',
                                        px: 1,
                                    }}
                                >
                                    Limpiar filtros
                                </Button>
                            )}
                        </Box>
                    </Box>
                )}
            </Paper>

            {/* Contenido Principal */}
            {isLoading ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', p: 8 }}>
                    <CircularProgress sx={{ color: themeTokens.accent }} />
                </Box>
            ) : !depotId ? (
                <Paper sx={{ p: 6, textAlign: 'center', bgcolor: themeTokens.bgSecondary, border: `1px solid ${themeTokens.border}`, borderRadius: 3 }}>
                    <Typography sx={{ color: themeTokens.textMuted, fontWeight: 700 }}>
                        Seleccioná un depósito para ver el stock
                    </Typography>
                </Paper>
            ) : groupedData.length === 0 ? (
                <Paper sx={{ p: 6, textAlign: 'center', bgcolor: themeTokens.bgSecondary, border: `1px solid ${themeTokens.border}`, borderRadius: 3 }}>
                    <Typography sx={{ color: themeTokens.textMuted }}>
                        No se encontraron materiales que coincidan con los filtros actuales
                    </Typography>
                </Paper>
            ) : viewMode === 'grid' ? (
                /* ================= VISTA TARJETAS (Limpia, sin chips de posiciones) ================= */
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <Box
                        sx={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))',
                            gap: 1.75,
                        }}
                    >
                        {pagination.pageItems.map((group: any) => {
                            const uPrinc = formatUnitLabel(group.item.unidadPrincipal, 'kg');
                            const uSec = formatUnitLabel(group.item.unidadSecundaria, 'un');

                            return (
                                <Paper
                                    key={group.item.id}
                                    className="material-card-hover"
                                    onClick={() => setDetailGroupId(group.item.id)}
                                    sx={{
                                        bgcolor: themeTokens.bgSecondary,
                                        border: `1px solid ${group.isLowStock ? themeTokens.dangerBorder : themeTokens.border}`,
                                        borderRadius: 3,
                                        p: 2,
                                        display: 'flex',
                                        flexDirection: 'column',
                                        justifyContent: 'space-between',
                                        gap: 1.5,
                                        cursor: 'pointer',
                                        transition: 'all 0.15s ease-in-out',
                                    }}
                                >
                                    <Box>
                                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 1, mb: 0.6 }}>
                                            <Tooltip title="Editar ficha del material">
                                                <Typography
                                                    component="span"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        openEditMaterial(group.item);
                                                    }}
                                                    sx={{
                                                        color: themeTokens.accent,
                                                        fontWeight: 800,
                                                        fontSize: '0.76rem',
                                                        letterSpacing: '0.03em',
                                                        cursor: 'pointer',
                                                        '&:hover': { textDecoration: 'underline' },
                                                    }}
                                                >
                                                    {group.item.codigoInterno} ✎
                                                </Typography>
                                            </Tooltip>

                                            <Typography
                                                variant="caption"
                                                sx={{
                                                    color: themeTokens.textMuted,
                                                    fontSize: '0.68rem',
                                                    fontWeight: 700,
                                                    textTransform: 'uppercase',
                                                }}
                                            >
                                                {group.categoryName}
                                            </Typography>
                                        </Box>

                                        <Typography
                                            variant="body1"
                                            sx={{ fontWeight: 800, color: themeTokens.text, lineHeight: 1.3, mb: 0.6 }}
                                        >
                                            {group.item.descripcion}
                                        </Typography>

                                        {group.supplier?.name && (
                                            <Typography variant="caption" sx={{ color: themeTokens.textMuted, fontSize: '0.73rem', display: 'block' }}>
                                                Prov: <strong style={{ color: themeTokens.textSecondary }}>{group.supplier.name}</strong>
                                            </Typography>
                                        )}

                                        {/* Badges de estado compactos (sin lista de posiciones ni cartel PICKING a nivel material) */}
                                        <Box sx={{ display: 'flex', gap: 0.6, flexWrap: 'wrap', mt: 1 }}>
                                            {group.isLowStock && (
                                                <Chip
                                                    size="small"
                                                    label={`Bajo mín. (${group.item.stockMinimo})`}
                                                    sx={{
                                                        height: 20,
                                                        fontSize: '0.63rem',
                                                        fontWeight: 800,
                                                        bgcolor: themeTokens.dangerSoft,
                                                        color: themeTokens.danger,
                                                        border: `1px solid ${themeTokens.dangerBorder}`,
                                                    }}
                                                />
                                            )}
                                            <Chip
                                                size="small"
                                                label={`${group.entries.length} ${group.entries.length === 1 ? 'posición' : 'posiciones'}`}
                                                sx={{
                                                    height: 20,
                                                    fontSize: '0.65rem',
                                                    fontWeight: 700,
                                                    bgcolor: themeTokens.inputBg,
                                                    color: themeTokens.textMuted,
                                                    border: `1px solid ${themeTokens.border}`,
                                                }}
                                            />
                                            {group.containers?.length > 0 && (
                                                <Tooltip title="Contenedor(es) en orden FIFO (últimos 5 caracteres del remito)">
                                                    <Chip
                                                        size="small"
                                                        label={`Cont: ${group.containers.join(', ')}`}
                                                        sx={{
                                                            height: 20,
                                                            fontSize: '0.64rem',
                                                            fontWeight: 800,
                                                            bgcolor: 'rgba(56, 189, 248, 0.14)',
                                                            color: '#38bdf8',
                                                            border: '1px solid rgba(56, 189, 248, 0.35)',
                                                        }}
                                                    />
                                                </Tooltip>
                                            )}
                                        </Box>
                                    </Box>

                                    {/* Totales */}
                                    <Box
                                        sx={{
                                            display: 'flex',
                                            justifyContent: 'space-between',
                                            alignItems: 'baseline',
                                            pt: 1.2,
                                            borderTop: `1px solid ${themeTokens.border}`,
                                        }}
                                    >
                                        <Box>
                                            <Typography
                                                variant="caption"
                                                sx={{ fontSize: '0.64rem', color: themeTokens.textMuted, fontWeight: 700, textTransform: 'uppercase' }}
                                            >
                                                Stock Total
                                            </Typography>
                                            <Typography variant="h6" sx={{ fontWeight: 900, color: themeTokens.text, lineHeight: 1.15 }}>
                                                {group.metrics.kilos.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}{' '}
                                                <small style={{ fontSize: '0.75rem', color: themeTokens.textMuted, fontWeight: 600 }}>{uPrinc}</small>
                                            </Typography>
                                        </Box>
                                        {group.metrics.units > 0 && (
                                            <Box sx={{ textAlign: 'right' }}>
                                                <Typography
                                                    variant="caption"
                                                    sx={{ fontSize: '0.64rem', color: themeTokens.textMuted, fontWeight: 700, textTransform: 'uppercase' }}
                                                >
                                                    {uSec}
                                                </Typography>
                                                <Typography variant="body1" sx={{ fontWeight: 800, color: themeTokens.picking, lineHeight: 1.15 }}>
                                                    {group.metrics.units.toLocaleString('es-AR')}
                                                </Typography>
                                            </Box>
                                        )}
                                    </Box>
                                </Paper>
                            );
                        })}
                    </Box>

                    <Box
                        sx={{
                            p: 1,
                            bgcolor: themeTokens.bgSecondary,
                            border: `1px solid ${themeTokens.border}`,
                            borderRadius: 2.5,
                            display: 'flex',
                            justifyContent: 'center',
                        }}
                    >
                        <PaginationControls
                            count={groupedData.length}
                            page={pagination.page}
                            pageSize={pagination.pageSize}
                            onPageChange={pagination.setPage}
                            onPageSizeChange={pagination.setPageSize}
                        />
                    </Box>
                </Box>
            ) : (
                /* ================= VISTA LISTA (Limpia, sin chips de posiciones) ================= */
                <Paper sx={{ bgcolor: themeTokens.bgSecondary, border: `1px solid ${themeTokens.border}`, borderRadius: 2.5, overflowX: 'auto' }}>
                    <MuiTable size="small">
                        <TableHead sx={{ bgcolor: themeTokens.bgTertiary }}>
                            <TableRow
                                sx={{
                                    '& th': {
                                        color: themeTokens.textMuted,
                                        fontWeight: 800,
                                        fontSize: '0.71rem',
                                        textTransform: 'uppercase',
                                        letterSpacing: '0.04em',
                                        py: 1.3,
                                        borderBottom: `1px solid ${themeTokens.border}`,
                                    },
                                }}
                            >
                                <TableCell sx={{ width: 38 }} />
                                <TableCell>Código</TableCell>
                                <TableCell>Material</TableCell>
                                <TableCell>Categoría</TableCell>
                                <TableCell align="right">Stock Total</TableCell>
                                <TableCell align="right">Bultos / Sec.</TableCell>
                                <TableCell align="center" sx={{ width: 150 }}>
                                    Detalle
                                </TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {pagination.pageItems.map((group: any) => {
                                const isExpanded = !!expandedItemIds[group.item.id];
                                const uPrinc = formatUnitLabel(group.item.unidadPrincipal, 'kg');
                                const uSec = formatUnitLabel(group.item.unidadSecundaria, 'un');

                                return (
                                    <React.Fragment key={group.item.id}>
                                        <TableRow
                                            onClick={() =>
                                                setExpandedItemIds((prev) => ({ ...prev, [group.item.id]: !prev[group.item.id] }))
                                            }
                                            className="hoverable-row"
                                            sx={{
                                                cursor: 'pointer',
                                                bgcolor: isExpanded ? themeTokens.accentSoft : 'transparent',
                                                borderBottom: isExpanded ? 'none' : `1px solid ${themeTokens.border}`,
                                                '& td': { py: 1.15, borderBottomColor: themeTokens.border },
                                            }}
                                        >
                                            <TableCell align="center">
                                                <IconButton
                                                    size="small"
                                                    sx={{ p: 0.25, color: isExpanded ? themeTokens.accent : themeTokens.textMuted }}
                                                >
                                                    {isExpanded ? (
                                                        <KeyboardArrowUpIcon sx={{ fontSize: 20 }} />
                                                    ) : (
                                                        <KeyboardArrowDownIcon sx={{ fontSize: 20 }} />
                                                    )}
                                                </IconButton>
                                            </TableCell>

                                            <TableCell>
                                                <Tooltip title="Editar ficha técnica y equivalencias del material">
                                                    <Typography
                                                        component="span"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            openEditMaterial(group.item);
                                                        }}
                                                        sx={{
                                                            color: themeTokens.accent,
                                                            fontWeight: 800,
                                                            fontSize: '0.8rem',
                                                            display: 'inline-flex',
                                                            alignItems: 'center',
                                                            gap: 0.4,
                                                            cursor: 'pointer',
                                                            '&:hover': { textDecoration: 'underline' },
                                                        }}
                                                    >
                                                        {group.item.codigoInterno}
                                                        <EditIcon sx={{ fontSize: 12, opacity: 0.7 }} />
                                                    </Typography>
                                                </Tooltip>
                                            </TableCell>

                                            <TableCell>
                                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8, flexWrap: 'wrap' }}>
                                                    <Typography sx={{ fontWeight: 700, color: themeTokens.text, fontSize: '0.84rem' }}>
                                                        {group.item.descripcion}
                                                    </Typography>
                                                    {group.isLowStock && (
                                                        <Tooltip title={`Stock por debajo del mínimo (${group.item.stockMinimo} ${uPrinc})`}>
                                                            <Chip
                                                                size="small"
                                                                label="Bajo mín."
                                                                sx={{
                                                                    height: 18,
                                                                    fontSize: '0.6rem',
                                                                    fontWeight: 800,
                                                                    bgcolor: themeTokens.dangerSoft,
                                                                    color: themeTokens.danger,
                                                                    border: `1px solid ${themeTokens.dangerBorder}`,
                                                                }}
                                                            />
                                                        </Tooltip>
                                                    )}
                                                </Box>
                                            </TableCell>

                                            <TableCell sx={{ color: themeTokens.textMuted, fontSize: '0.76rem', fontWeight: 600 }}>
                                                {group.categoryName}
                                            </TableCell>

                                            <TableCell align="right" sx={{ fontWeight: 900, color: themeTokens.text, fontSize: '0.86rem' }}>
                                                {group.metrics.kilos.toLocaleString('es-AR', {
                                                    minimumFractionDigits: 1,
                                                    maximumFractionDigits: 1,
                                                })}{' '}
                                                <small style={{ color: themeTokens.textMuted, fontWeight: 600 }}>{uPrinc}</small>
                                            </TableCell>

                                            <TableCell align="right" sx={{ fontWeight: 700, color: themeTokens.picking, fontSize: '0.8rem' }}>
                                                {group.metrics.units > 0
                                                    ? `${group.metrics.units.toLocaleString('es-AR')} ${uSec}`
                                                    : '—'}
                                            </TableCell>

                                            <TableCell align="center">
                                                <Button
                                                    size="small"
                                                    variant={isExpanded ? 'contained' : 'outlined'}
                                                    disableElevation
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setExpandedItemIds((prev) => ({
                                                            ...prev,
                                                            [group.item.id]: !prev[group.item.id],
                                                        }));
                                                    }}
                                                    sx={{
                                                        fontSize: '0.72rem',
                                                        py: 0.3,
                                                        px: 1.3,
                                                        bgcolor: isExpanded ? themeTokens.accent : 'transparent',
                                                        color: isExpanded ? '#000' : themeTokens.accent,
                                                        borderColor: themeTokens.accentBorder,
                                                        borderRadius: 1.8,
                                                        fontWeight: 800,
                                                        textTransform: 'none',
                                                        '&:hover': {
                                                            bgcolor: isExpanded ? themeTokens.accentHover : themeTokens.accentSoft,
                                                            borderColor: themeTokens.accent,
                                                        },
                                                    }}
                                                >
                                                    {isExpanded
                                                        ? 'Ocultar'
                                                        : `${group.entries.length} ${group.entries.length === 1 ? 'posición' : 'posiciones'}`}
                                                </Button>
                                            </TableCell>
                                        </TableRow>

                                        {/* Fila Desplegada con Partidas, PICKING/FIFO y Acciones Unificadas */}
                                        {isExpanded && (
                                            <TableRow sx={{ bgcolor: themeTokens.bgTertiary }}>
                                                <TableCell colSpan={7} sx={{ p: 0, borderBottom: `1px solid ${themeTokens.border}` }}>
                                                    <Box sx={{ p: 1.5, pl: { xs: 2, sm: 5 }, display: 'flex', flexDirection: 'column', gap: 1 }}>
                                                        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                                                            <Typography
                                                                variant="caption"
                                                                sx={{
                                                                    color: themeTokens.textMuted,
                                                                    fontWeight: 800,
                                                                    textTransform: 'uppercase',
                                                                    fontSize: '0.67rem',
                                                                    letterSpacing: '0.05em',
                                                                }}
                                                            >
                                                                Posiciones y Partidas de {group.item.codigoInterno}
                                                            </Typography>
                                                            {group.item.meta?.observaciones && (
                                                                <Typography variant="caption" sx={{ color: themeTokens.textMuted, fontStyle: 'italic' }}>
                                                                    Nota del material: {group.item.meta.observaciones}
                                                                </Typography>
                                                            )}
                                                        </Box>

                                                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.8 }}>
                                                            {group.entries.map((entry: any) => {
                                                                const isPick = isPickingPosition(entry);
                                                                const isFifoNext = entry.id === group.fifoNextEntryId;
                                                                const isDeleting = deletingKeys.includes(getEntryKey(entry));
                                                                const maxSec = Number(entry.qtySecundaria || 0);
                                                                const maxPrinc = Number(entry.qtyPrincipal || 0);
                                                                const hasObs = Boolean(entry.batch?.observaciones?.trim());

                                                                return (
                                                                    <Paper
                                                                        key={entry.id}
                                                                        sx={{
                                                                            p: 1.2,
                                                                            px: 1.6,
                                                                            bgcolor: themeTokens.bgSecondary,
                                                                            border: `1px solid ${
                                                                                isPick
                                                                                    ? themeTokens.pickingBorder
                                                                                    : isFifoNext
                                                                                    ? themeTokens.fifoBorder
                                                                                    : themeTokens.border
                                                                            }`,
                                                                            borderRadius: 2,
                                                                            display: 'flex',
                                                                            justifyContent: 'space-between',
                                                                            alignItems: 'center',
                                                                            flexWrap: 'wrap',
                                                                            gap: 1.2,
                                                                            opacity: isDeleting ? 0.45 : 1,
                                                                        }}
                                                                    >
                                                                        {/* Info Posición + Lote + Estado (posición editable inline) */}
                                                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2, flexWrap: 'wrap' }}>
                                                                            {renderEditablePositionBadge(entry, isPick, false)}

                                                                            {renderStatusBadge(entry, isFifoNext)}

                                                                            <Typography
                                                                                variant="body2"
                                                                                sx={{ fontWeight: 700, color: themeTokens.text, fontSize: '0.82rem' }}
                                                                            >
                                                                                Lote:{' '}
                                                                                <span style={{ color: themeTokens.textAccent }}>
                                                                                    {entry.batch?.lotNumber || '—'}
                                                                                </span>
                                                                            </Typography>

                                                                            {entry.containerNumber && (
                                                                                <Chip
                                                                                    size="small"
                                                                                    label={`Cont: ${entry.containerNumber}`}
                                                                                    sx={{
                                                                                        height: 20,
                                                                                        fontSize: '0.66rem',
                                                                                        fontWeight: 800,
                                                                                        bgcolor: 'rgba(56, 189, 248, 0.14)',
                                                                                        color: '#38bdf8',
                                                                                        border: '1px solid rgba(56, 189, 248, 0.35)',
                                                                                    }}
                                                                                />
                                                                            )}

                                                                            {entry.batch?.consumptionOrder != null && (
                                                                                <Tooltip title={`Orden de consumo definido por Calidad: ${entry.batch.consumptionOrder}°`}>
                                                                                    <Chip
                                                                                        size="small"
                                                                                        label={`Orden #${entry.batch.consumptionOrder}`}
                                                                                        sx={{
                                                                                            height: 20,
                                                                                            fontSize: '0.66rem',
                                                                                            fontWeight: 800,
                                                                                            bgcolor: 'rgba(16, 185, 129, 0.15)',
                                                                                            color: '#34d399',
                                                                                            border: '1px solid rgba(16, 185, 129, 0.4)',
                                                                                        }}
                                                                                    />
                                                                                </Tooltip>
                                                                            )}

                                                                            {entry.batch?.supplier?.name && (
                                                                                <Typography variant="caption" sx={{ color: themeTokens.textMuted }}>
                                                                                    Prov: {entry.batch.supplier.name}
                                                                                </Typography>
                                                                            )}
                                                                        </Box>

                                                                        {/* Cantidades + Botonera Operativa */}
                                                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
                                                                            <Box sx={{ textAlign: 'right', minWidth: 86 }}>
                                                                                <Typography
                                                                                    variant="body2"
                                                                                    sx={{ fontWeight: 900, color: themeTokens.text, lineHeight: 1.2 }}
                                                                                >
                                                                                    {maxPrinc.toFixed(1)}{' '}
                                                                                    <small style={{ color: themeTokens.textMuted, fontWeight: 600 }}>
                                                                                        {uPrinc}
                                                                                    </small>
                                                                                </Typography>
                                                                                {maxSec > 0 && (
                                                                                    <Typography
                                                                                        variant="caption"
                                                                                        sx={{ color: themeTokens.picking, fontWeight: 700, display: 'block' }}
                                                                                    >
                                                                                        {maxSec} {uSec}
                                                                                    </Typography>
                                                                                )}
                                                                            </Box>

                                                                            <Box sx={{ display: 'flex', gap: 0.7, alignItems: 'center' }}>
                                                                                <Button
                                                                                    size="small"
                                                                                    variant="contained"
                                                                                    disableElevation
                                                                                    startIcon={<SwapHorizIcon sx={{ fontSize: 15 }} />}
                                                                                    onClick={() => openQuickMove(entry)}
                                                                                    sx={{
                                                                                        bgcolor: themeTokens.move,
                                                                                        color: '#000',
                                                                                        fontWeight: 800,
                                                                                        fontSize: '0.73rem',
                                                                                        textTransform: 'none',
                                                                                        py: 0.35,
                                                                                        px: 1.2,
                                                                                        borderRadius: 1.6,
                                                                                        '&:hover': { bgcolor: themeTokens.moveHover, color: '#fff' },
                                                                                    }}
                                                                                >
                                                                                    Mover
                                                                                </Button>

                                                                                <Button
                                                                                    size="small"
                                                                                    variant="outlined"
                                                                                    startIcon={<LocalShippingIcon sx={{ fontSize: 15 }} />}
                                                                                    onClick={() => openDespacho(entry)}
                                                                                    sx={{
                                                                                        color: themeTokens.accent,
                                                                                        borderColor: themeTokens.accentBorder,
                                                                                        fontWeight: 700,
                                                                                        fontSize: '0.73rem',
                                                                                        textTransform: 'none',
                                                                                        py: 0.35,
                                                                                        px: 1.2,
                                                                                        borderRadius: 1.6,
                                                                                        '&:hover': {
                                                                                            bgcolor: themeTokens.accentSoft,
                                                                                            borderColor: themeTokens.accent,
                                                                                        },
                                                                                    }}
                                                                                >
                                                                                    Despachar
                                                                                </Button>

                                                                                <Tooltip title="Ajustar stock">
                                                                                    <IconButton
                                                                                        size="small"
                                                                                        onClick={() => setAdjustStockEntry(entry)}
                                                                                        sx={{
                                                                                            p: 0.55,
                                                                                            color: themeTokens.textMuted,
                                                                                            border: `1px solid ${themeTokens.border}`,
                                                                                            borderRadius: 1.5,
                                                                                            '&:hover': {
                                                                                                color: themeTokens.text,
                                                                                                bgcolor: themeTokens.bgHover,
                                                                                            },
                                                                                        }}
                                                                                    >
                                                                                        <EditIcon sx={{ fontSize: 15 }} />
                                                                                    </IconButton>
                                                                                </Tooltip>

                                                                                <Tooltip title="Reasignar partida / lote">
                                                                                    <IconButton
                                                                                        size="small"
                                                                                        onClick={() => setEditLotEntry(entry)}
                                                                                        sx={{
                                                                                            p: 0.55,
                                                                                            color: themeTokens.textMuted,
                                                                                            border: `1px solid ${themeTokens.border}`,
                                                                                            borderRadius: 1.5,
                                                                                            '&:hover': {
                                                                                                color: themeTokens.accent,
                                                                                                bgcolor: themeTokens.accentSoft,
                                                                                            },
                                                                                        }}
                                                                                    >
                                                                                        <LabelOutlinedIcon sx={{ fontSize: 15 }} />
                                                                                    </IconButton>
                                                                                </Tooltip>

                                                                                <Tooltip
                                                                                    title={
                                                                                        hasObs
                                                                                            ? `Observación: ${entry.batch.observaciones}`
                                                                                            : 'Agregar observación a la partida'
                                                                                    }
                                                                                >
                                                                                    <IconButton
                                                                                        size="small"
                                                                                        onClick={() =>
                                                                                            setObsModal({
                                                                                                open: true,
                                                                                                batchId: entry.batch?.id,
                                                                                                text: entry.batch?.observaciones || '',
                                                                                            })
                                                                                        }
                                                                                        sx={{
                                                                                            p: 0.55,
                                                                                            color: hasObs
                                                                                                ? themeTokens.fifo
                                                                                                : themeTokens.textMuted,
                                                                                            bgcolor: hasObs
                                                                                                ? themeTokens.fifoSoft
                                                                                                : 'transparent',
                                                                                            border: `1px solid ${
                                                                                                hasObs
                                                                                                    ? themeTokens.fifoBorder
                                                                                                    : themeTokens.border
                                                                                            }`,
                                                                                            borderRadius: 1.5,
                                                                                        }}
                                                                                    >
                                                                                        <CommentOutlinedIcon sx={{ fontSize: 15 }} />
                                                                                    </IconButton>
                                                                                </Tooltip>

                                                                                {isAdmin && (
                                                                                    <Tooltip title="Eliminar línea de stock">
                                                                                        <IconButton
                                                                                            size="small"
                                                                                            onClick={() => handleDeleteLine(entry)}
                                                                                            sx={{
                                                                                                p: 0.55,
                                                                                                color: themeTokens.textMuted,
                                                                                                border: `1px solid ${themeTokens.border}`,
                                                                                                borderRadius: 1.5,
                                                                                                '&:hover': {
                                                                                                    color: themeTokens.danger,
                                                                                                    borderColor: themeTokens.dangerBorder,
                                                                                                    bgcolor: themeTokens.dangerSoft,
                                                                                                },
                                                                                            }}
                                                                                        >
                                                                                            <DeleteOutlineIcon sx={{ fontSize: 15 }} />
                                                                                        </IconButton>
                                                                                    </Tooltip>
                                                                                )}
                                                                            </Box>
                                                                        </Box>
                                                                    </Paper>
                                                                );
                                                            })}
                                                        </Box>
                                                    </Box>
                                                </TableCell>
                                            </TableRow>
                                        )}
                                    </React.Fragment>
                                );
                            })}
                        </TableBody>
                    </MuiTable>

                    <Box sx={{ p: 1, display: 'flex', justifyContent: 'flex-end', borderTop: `1px solid ${themeTokens.border}` }}>
                        <PaginationControls
                            count={groupedData.length}
                            page={pagination.page}
                            pageSize={pagination.pageSize}
                            onPageChange={pagination.setPage}
                            onPageSizeChange={pagination.setPageSize}
                        />
                    </Box>
                </Paper>
            )}

            {/* FAB Mobile */}
            {isMobile && (
                <Fab
                    onClick={() => setQuickAddModal(true)}
                    sx={{
                        position: 'fixed',
                        bottom: 20,
                        right: 20,
                        bgcolor: themeTokens.accent,
                        color: '#000',
                        zIndex: 100,
                        '&:hover': { bgcolor: themeTokens.accentHover },
                    }}
                >
                    <AddIcon />
                </Fab>
            )}

            {/* Drawer Detalle de Material (desde Vista Tarjetas) */}
            {detailGroup && (
                <Drawer
                    anchor="bottom"
                    open={!!detailGroupId}
                    onClose={() => setDetailGroupId(null)}
                    PaperProps={{
                        sx: {
                            bgcolor: themeTokens.bgModal,
                            color: themeTokens.text,
                            borderTop: { xs: 'none', sm: `2px solid ${themeTokens.accent}` },
                            borderRadius: { xs: 0, sm: '20px 20px 0 0' },
                            p: { xs: 1.5, sm: 3 },
                            pb: { xs: 2, sm: 3.5 },
                            height: { xs: '100vh', sm: 'auto' },
                            maxHeight: { xs: '100vh', sm: '88vh' },
                            maxWidth: { xs: '100%', sm: 1080 },
                            margin: '0 auto',
                            width: '100%',
                            boxShadow: '0 -12px 44px rgba(0,0,0,0.45)',
                            outline: 'none',
                            display: 'flex',
                            flexDirection: 'column',
                        },
                    }}
                >
                    <Box
                        sx={{
                            display: { xs: 'none', sm: 'block' },
                            width: 44,
                            height: 4,
                            bgcolor: themeTokens.borderStrong,
                            borderRadius: 2,
                            mx: 'auto',
                            mb: 2,
                        }}
                    />

                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', mb: 2, flexShrink: 0 }}>
                        <Box sx={{ flex: 1, pr: 1 }}>
                            <Typography
                                variant="caption"
                                onClick={() => openEditMaterial(detailGroup.item)}
                                sx={{
                                    color: themeTokens.accent,
                                    fontWeight: 800,
                                    cursor: 'pointer',
                                    '&:hover': { textDecoration: 'underline' },
                                }}
                            >
                                {detailGroup.item.codigoInterno} ✎
                            </Typography>
                            <Typography variant="h6" sx={{ fontWeight: 900, color: themeTokens.text, lineHeight: 1.2 }}>
                                {detailGroup.item.descripcion}
                            </Typography>
                            <Typography variant="caption" sx={{ color: themeTokens.textMuted, display: 'block', mt: 0.3 }}>
                                Prov: <strong style={{ color: themeTokens.textSecondary }}>{detailGroup.supplier?.name || '—'}</strong> • Cat:{' '}
                                <strong style={{ color: themeTokens.textSecondary }}>{detailGroup.categoryName}</strong>
                            </Typography>
                        </Box>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                            <Chip
                                label={`Total: ${detailGroup.metrics.kilos.toLocaleString('es-AR', { minimumFractionDigits: 1 })} ${formatUnitLabel(detailGroup.item.unidadPrincipal, 'kg')}`}
                                sx={{
                                    bgcolor: themeTokens.accentSoft,
                                    color: themeTokens.textAccent,
                                    border: `1px solid ${themeTokens.accentBorder}`,
                                    fontWeight: 800,
                                    fontSize: '0.76rem',
                                }}
                            />
                            <IconButton onClick={() => setDetailGroupId(null)} sx={{ color: themeTokens.textMuted }}>
                                <CloseIcon />
                            </IconButton>
                        </Box>
                    </Box>

                    <TableContainer
                        sx={{
                            flex: 1,
                            maxHeight: { xs: 'calc(100vh - 140px)', sm: 480 },
                            overflowY: 'auto',
                            border: `1px solid ${themeTokens.border}`,
                            borderRadius: 2,
                        }}
                    >
                        <MuiTable size="small" stickyHeader>
                            <TableHead>
                                <TableRow
                                    sx={{
                                        '& th': {
                                            bgcolor: themeTokens.bgTertiary,
                                            color: themeTokens.textMuted,
                                            fontWeight: 800,
                                            fontSize: '0.71rem',
                                            textTransform: 'uppercase',
                                        },
                                    }}
                                >
                                    <TableCell>Ubicación</TableCell>
                                    <TableCell>Lote / Partida</TableCell>
                                    <TableCell align="right">{formatUnitLabel(detailGroup.item.unidadPrincipal, 'Cantidad')}</TableCell>
                                    <TableCell align="right">{formatUnitLabel(detailGroup.item.unidadSecundaria, 'Bultos')}</TableCell>
                                    <TableCell align="right">Acciones</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {detailGroup.entries.map((entry: any) => {
                                    const isPick = isPickingPosition(entry);
                                    const isFifoNext = entry.id === detailGroup.fifoNextEntryId;
                                    const isDeleting = deletingKeys.includes(getEntryKey(entry));
                                    const uPrinc = formatUnitLabel(detailGroup.item.unidadPrincipal, 'kg');
                                    const uSec = formatUnitLabel(detailGroup.item.unidadSecundaria, 'un');
                                    const hasObs = Boolean(entry.batch?.observaciones?.trim());

                                    return (
                                        <TableRow
                                            key={entry.id}
                                            sx={{
                                                opacity: isDeleting ? 0.5 : 1,
                                                '& td': { color: themeTokens.text, py: 1.15, borderBottomColor: themeTokens.border },
                                            }}
                                        >
                                            <TableCell>
                                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8, flexWrap: 'wrap' }}>
                                                    {renderEditablePositionBadge(entry, isPick, true)}
                                                    {renderStatusBadge(entry, isFifoNext)}
                                                </Box>
                                            </TableCell>

                                            <TableCell>
                                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.7, flexWrap: 'wrap' }}>
                                                    {entry.batch?.consumptionOrder != null && (
                                                        <Tooltip title={`Orden de consumo definido por Calidad: ${entry.batch.consumptionOrder}°`}>
                                                            <Chip
                                                                size="small"
                                                                label={`#${entry.batch.consumptionOrder}`}
                                                                sx={{
                                                                    height: 19,
                                                                    fontSize: '0.65rem',
                                                                    fontWeight: 800,
                                                                    bgcolor: 'rgba(16, 185, 129, 0.15)',
                                                                    color: '#34d399',
                                                                    border: '1px solid rgba(16, 185, 129, 0.4)',
                                                                }}
                                                            />
                                                        </Tooltip>
                                                    )}
                                                    <Typography
                                                        variant="body2"
                                                        onClick={() => setEditLotEntry(entry)}
                                                        sx={{
                                                            cursor: 'pointer',
                                                            fontWeight: 700,
                                                            color: themeTokens.textAccent,
                                                            '&:hover': { textDecoration: 'underline' },
                                                        }}
                                                    >
                                                        {entry.batch?.lotNumber || '—'} ✎
                                                    </Typography>
                                                    {entry.containerNumber && (
                                                        <Chip
                                                            size="small"
                                                            label={`Cont: ${entry.containerNumber}`}
                                                            sx={{
                                                                height: 19,
                                                                fontSize: '0.64rem',
                                                                fontWeight: 800,
                                                                bgcolor: 'rgba(56, 189, 248, 0.14)',
                                                                color: '#38bdf8',
                                                                border: '1px solid rgba(56, 189, 248, 0.35)',
                                                            }}
                                                        />
                                                    )}
                                                </Box>
                                            </TableCell>

                                            <TableCell align="right">
                                                <Typography variant="body2" sx={{ fontWeight: 800, color: themeTokens.text }}>
                                                    {Number(entry.qtyPrincipal).toFixed(1)}{' '}
                                                    <small style={{ color: themeTokens.textMuted }}>{uPrinc}</small>
                                                </Typography>
                                            </TableCell>

                                            <TableCell align="right">
                                                <Typography variant="body2" sx={{ fontWeight: 700, color: themeTokens.picking }}>
                                                    {entry.qtySecundaria ? `${entry.qtySecundaria} ${uSec}` : '—'}
                                                </Typography>
                                            </TableCell>

                                            <TableCell align="right">
                                                <Box sx={{ display: 'inline-flex', gap: 0.6, alignItems: 'center' }}>
                                                    <Button
                                                        size="small"
                                                        variant="contained"
                                                        disableElevation
                                                        startIcon={<SwapHorizIcon sx={{ fontSize: 14 }} />}
                                                        onClick={() => openQuickMove(entry)}
                                                        sx={{
                                                            bgcolor: themeTokens.move,
                                                            color: '#000',
                                                            fontWeight: 800,
                                                            fontSize: '0.72rem',
                                                            textTransform: 'none',
                                                            py: 0.25,
                                                            px: 1,
                                                            borderRadius: 1.5,
                                                            '&:hover': { bgcolor: themeTokens.moveHover, color: '#fff' },
                                                        }}
                                                    >
                                                        Mover
                                                    </Button>
                                                    <Tooltip title="Despachar">
                                                        <IconButton
                                                            size="small"
                                                            onClick={() => openDespacho(entry)}
                                                            sx={{
                                                                color: themeTokens.accent,
                                                                border: `1px solid ${themeTokens.accentBorder}`,
                                                                borderRadius: 1.5,
                                                            }}
                                                        >
                                                            <LocalShippingIcon sx={{ fontSize: 16 }} />
                                                        </IconButton>
                                                    </Tooltip>
                                                    <Tooltip title="Ajustar stock">
                                                        <IconButton
                                                            size="small"
                                                            onClick={() => setAdjustStockEntry(entry)}
                                                            sx={{
                                                                color: themeTokens.textMuted,
                                                                border: `1px solid ${themeTokens.border}`,
                                                                borderRadius: 1.5,
                                                            }}
                                                        >
                                                            <EditIcon sx={{ fontSize: 15 }} />
                                                        </IconButton>
                                                    </Tooltip>
                                                    <Tooltip title={hasObs ? `Nota: ${entry.batch.observaciones}` : 'Observación'}>
                                                        <IconButton
                                                            size="small"
                                                            onClick={() =>
                                                                setObsModal({
                                                                    open: true,
                                                                    batchId: entry.batch?.id,
                                                                    text: entry.batch?.observaciones || '',
                                                                })
                                                            }
                                                            sx={{
                                                                color: hasObs ? themeTokens.fifo : themeTokens.textMuted,
                                                                border: `1px solid ${hasObs ? themeTokens.fifoBorder : themeTokens.border}`,
                                                                borderRadius: 1.5,
                                                            }}
                                                        >
                                                            <CommentOutlinedIcon sx={{ fontSize: 15 }} />
                                                        </IconButton>
                                                    </Tooltip>
                                                    {isAdmin && (
                                                        <Tooltip title="Eliminar línea">
                                                            <IconButton
                                                                size="small"
                                                                onClick={() => handleDeleteLine(entry)}
                                                                sx={{
                                                                    color: themeTokens.textMuted,
                                                                    border: `1px solid ${themeTokens.border}`,
                                                                    borderRadius: 1.5,
                                                                    '&:hover': { color: themeTokens.danger },
                                                                }}
                                                            >
                                                                <DeleteOutlineIcon sx={{ fontSize: 15 }} />
                                                            </IconButton>
                                                        </Tooltip>
                                                    )}
                                                </Box>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </MuiTable>
                    </TableContainer>
                </Drawer>
            )}

            {/* Modales Unificados */}
            <PositionActionSheet
                open={!!actionSheetEntry}
                onClose={() => setActionSheetEntry(null)}
                entry={actionSheetEntry}
                isAdmin={isAdmin}
                onMove={(e) => openQuickMove(e)}
                onDespacho={(e) => openDespacho(e)}
                onAdjustQty={(e) => setAdjustStockEntry(e)}
                onEditLot={(e) => setEditLotEntry(e)}
                onObservations={(e) => setObsModal({ open: true, batchId: e.batch?.id, text: e.batch?.observaciones || '' })}
                onDelete={(e) => handleDeleteLine(e)}
            />

            <AdjustStockDialog
                open={!!adjustStockEntry}
                onClose={() => setAdjustStockEntry(null)}
                entry={adjustStockEntry}
                onConfirm={handleConfirmAdjustQty}
            />

            <EditLotDialog
                open={!!editLotEntry}
                onClose={() => setEditLotEntry(null)}
                entry={editLotEntry}
                onConfirm={handleConfirmReassignBatch}
            />

            {editItemTarget && (
                <CreateItemDialog
                    open={!!editItemTarget}
                    onClose={() => setEditItemTarget(null)}
                    editTarget={editItemTarget}
                    depositoId={depotId}
                    onSuccess={() => {
                        setFeedbackToast({ msg: 'Ficha del material actualizada', severity: 'success' });
                        setEditItemTarget(null);
                    }}
                />
            )}

            {/* Modal Mover Mercadería / Pallet Completo */}
            {moveModal && moveEntry && (
                <Dialog
                    open={moveModal}
                    onClose={() => {
                        if (!isMovingStock) {
                            setMoveModal(false);
                            setMoveEntry(null);
                        }
                    }}
                    fullScreen={isMobile}
                    maxWidth="md"
                    fullWidth
                    PaperProps={{
                        sx: {
                            bgcolor: themeTokens.bgModal,
                            color: themeTokens.text,
                            border: { xs: 'none', sm: `1px solid ${themeTokens.move}` },
                            borderRadius: { xs: 0, sm: 3.5 },
                            boxShadow: '0 16px 48px rgba(0,0,0,0.8)',
                            maxHeight: { xs: '100vh', sm: '92vh' },
                            display: 'flex',
                            flexDirection: 'column',
                        },
                    }}
                >
                    <DialogTitle
                        sx={{
                            p: { xs: 2, sm: 2.5 },
                            pb: 1.5,
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            borderBottom: `1px solid ${themeTokens.border}`,
                        }}
                    >
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2 }}>
                            <SwapHorizIcon sx={{ color: themeTokens.move, fontSize: '1.6rem' }} />
                            <Box>
                                <Typography variant="h6" sx={{ fontWeight: 800, color: themeTokens.text, lineHeight: 1.15, fontSize: '1.05rem' }}>
                                    Mover Mercadería / Pallet
                                </Typography>
                                <Typography variant="caption" sx={{ color: themeTokens.textMuted }}>
                                    Transferencia de ubicación entre posiciones o depósitos
                                </Typography>
                            </Box>
                        </Box>
                        <IconButton onClick={() => { setMoveModal(false); setMoveEntry(null); }} sx={{ color: themeTokens.textMuted }}>
                            <CloseIcon />
                        </IconButton>
                    </DialogTitle>

                    <DialogContent sx={{ p: { xs: 2, sm: 2.5 }, display: 'flex', flexDirection: 'column', gap: 2 }}>
                        {moveError && (
                            <Alert
                                severity="error"
                                onClose={() => setMoveError('')}
                                sx={{
                                    bgcolor: themeTokens.dangerSoft,
                                    color: '#fca5a5',
                                    border: `1px solid ${themeTokens.dangerBorder}`,
                                    borderRadius: 2,
                                    fontSize: '0.8rem',
                                    fontWeight: 700,
                                }}
                            >
                                {moveError}
                            </Alert>
                        )}

                        {/* 1. ORIGEN (Compacto si hay 1 solo lote, lista con checkboxes si hay varios) */}
                        <Box sx={{ p: 1.8, bgcolor: themeTokens.bgTertiary, borderRadius: 2.5, border: `1px solid ${themeTokens.border}` }}>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1, mb: 1.2 }}>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                                    <Typography
                                        variant="subtitle2"
                                        sx={{ color: themeTokens.move, fontWeight: 800, textTransform: 'uppercase', fontSize: '0.73rem' }}
                                    >
                                        1. Origen: Posición {moveEntry.posicion?.codigo || 'S/P'}
                                    </Typography>
                                    {originStockItems.length > 1 && (
                                        <Chip
                                            size="small"
                                            label={`${originStockItems.length} lotes en pallet`}
                                            sx={{ height: 20, fontSize: '0.67rem', fontWeight: 800, bgcolor: themeTokens.moveSoft, color: themeTokens.move }}
                                        />
                                    )}
                                </Box>
                                {originStockItems.length > 1 && (
                                    <Button
                                        size="small"
                                        variant="outlined"
                                        startIcon={<FlashOnIcon sx={{ fontSize: 14 }} />}
                                        onClick={handleToggleAllLinesOrTarget}
                                        sx={{
                                            color: allLinesSelected ? themeTokens.move : themeTokens.accent,
                                            borderColor: allLinesSelected ? themeTokens.moveBorder : themeTokens.accentBorder,
                                            fontWeight: 700,
                                            fontSize: '0.72rem',
                                            textTransform: 'none',
                                            borderRadius: 1.8,
                                        }}
                                    >
                                        {allLinesSelected ? 'Solo ítem seleccionado' : 'Mover Todo el Pallet'}
                                    </Button>
                                )}
                            </Box>

                            <Box
                                sx={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 1.1,
                                    ...(originStockItems.length > 1
                                        ? { maxHeight: { xs: 240, sm: 280 }, overflowY: 'auto', pr: 0.5 }
                                        : {}),
                                }}
                            >
                                {originStockItems.map((entry: any) => {
                                    const isSingleLot = originStockItems.length === 1;
                                    const lineState = moveItemsState[entry.id] || {
                                        selected: isSingleLot,
                                        kilos: String(entry.qtyPrincipal || 0),
                                        cajas: entry.qtySecundaria ? String(entry.qtySecundaria) : '',
                                        isManualKilos: false,
                                    };
                                    const isSelected = isSingleLot || !!lineState.selected;
                                    const maxPrinc = Number(entry.qtyPrincipal || 0);
                                    const maxSec = Number(entry.qtySecundaria || 0);
                                    const uPrinc = formatUnitLabel(entry.batch?.item?.unidadPrincipal, 'kg');
                                    const uSec = formatUnitLabel(entry.batch?.item?.unidadSecundaria, 'bultos');

                                    return (
                                        <Box
                                            key={entry.id}
                                            sx={{
                                                p: 1.4,
                                                borderRadius: 2,
                                                border: `1px solid ${isSelected ? themeTokens.moveBorder : themeTokens.border}`,
                                                bgcolor: isSelected ? themeTokens.moveSoft : themeTokens.bgSecondary,
                                            }}
                                        >
                                            <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
                                                {!isSingleLot && (
                                                    <Checkbox
                                                        size="small"
                                                        checked={isSelected}
                                                        onChange={() => {
                                                            setMoveError('');
                                                            handleLineToggle(entry.id);
                                                        }}
                                                        sx={{ p: 0.2, mt: 0.2, color: themeTokens.textMuted, '&.Mui-checked': { color: themeTokens.move } }}
                                                    />
                                                )}
                                                <Box sx={{ flex: 1 }}>
                                                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1, flexWrap: 'wrap' }}>
                                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8, flexWrap: 'wrap' }}>
                                                            <Typography variant="caption" sx={{ color: themeTokens.accent, fontWeight: 800 }}>
                                                                {entry.batch?.item?.codigoInterno}
                                                            </Typography>
                                                            <Chip
                                                                size="small"
                                                                label={`Lote: ${entry.batch?.lotNumber || '—'}`}
                                                                sx={{ height: 18, fontSize: '0.65rem', fontWeight: 700, bgcolor: themeTokens.bgPrimary, color: themeTokens.text }}
                                                            />
                                                        </Box>
                                                        <Typography variant="caption" sx={{ color: themeTokens.textMuted, fontSize: '0.72rem' }}>
                                                            Disp:{' '}
                                                            <strong style={{ color: themeTokens.picking }}>
                                                                {maxPrinc.toFixed(1)} {uPrinc}
                                                            </strong>
                                                            {maxSec > 0 && ` · ${maxSec} ${uSec}`}
                                                        </Typography>
                                                    </Box>
                                                    <Typography variant="body2" sx={{ fontWeight: 800, color: themeTokens.text, mt: 0.2 }}>
                                                        {entry.batch?.item?.descripcion}
                                                    </Typography>
                                                </Box>
                                            </Box>

                                            {isSelected && (
                                                <Box sx={{ mt: 1.1, pt: 1.1, borderTop: `1px dashed ${themeTokens.border}`, display: 'flex', flexDirection: 'column', gap: 1.1 }}>
                                                    {maxSec > 0 && (
                                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6, flexWrap: 'wrap' }}>
                                                            <Typography variant="caption" sx={{ color: themeTokens.textMuted, fontSize: '0.7rem', fontWeight: 700 }}>
                                                                Cantidad rápida:
                                                            </Typography>
                                                            {maxSec > 1 && (
                                                                <Button
                                                                    size="small"
                                                                    variant={String(lineState.cajas) === String(maxSec) ? 'contained' : 'outlined'}
                                                                    disableElevation
                                                                    onClick={() => {
                                                                        setMoveError('');
                                                                        handleLineCajasChange(entry, String(maxSec));
                                                                    }}
                                                                    sx={{
                                                                        height: 24,
                                                                        fontSize: '0.7rem',
                                                                        fontWeight: 800,
                                                                        p: '0 9px',
                                                                        borderRadius: 1.5,
                                                                        textTransform: 'none',
                                                                        bgcolor:
                                                                            String(lineState.cajas) === String(maxSec)
                                                                                ? themeTokens.accent
                                                                                : 'transparent',
                                                                        color:
                                                                            String(lineState.cajas) === String(maxSec)
                                                                                ? '#000'
                                                                                : themeTokens.accent,
                                                                        borderColor: themeTokens.accentBorder,
                                                                    }}
                                                                >
                                                                    Todo ({maxSec})
                                                                </Button>
                                                            )}
                                                            {[1, 2, 3, 5, 10]
                                                                .filter((n) => n < maxSec)
                                                                .map((num) => (
                                                                    <Button
                                                                        key={num}
                                                                        size="small"
                                                                        variant={String(lineState.cajas) === String(num) ? 'contained' : 'outlined'}
                                                                        disableElevation
                                                                        onClick={() => {
                                                                            setMoveError('');
                                                                            handleLineCajasChange(entry, String(num));
                                                                        }}
                                                                        sx={{
                                                                            minWidth: 32,
                                                                            height: 24,
                                                                            fontSize: '0.7rem',
                                                                            fontWeight: 700,
                                                                            p: '0 8px',
                                                                            borderRadius: 1.5,
                                                                            textTransform: 'none',
                                                                            bgcolor:
                                                                                String(lineState.cajas) === String(num)
                                                                                    ? themeTokens.move
                                                                                    : 'transparent',
                                                                            color:
                                                                                String(lineState.cajas) === String(num)
                                                                                    ? '#000'
                                                                                    : themeTokens.textSecondary,
                                                                            borderColor:
                                                                                String(lineState.cajas) === String(num)
                                                                                    ? themeTokens.move
                                                                                    : themeTokens.borderStrong,
                                                                        }}
                                                                    >
                                                                        {num} {uSec}
                                                                    </Button>
                                                                ))}
                                                        </Box>
                                                    )}

                                                    <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
                                                        {(entry.batch?.item?.unidadSecundaria || maxSec > 0) && (
                                                            <TextField
                                                                label={`Cantidad (${uSec})`}
                                                                type="number"
                                                                size="small"
                                                                placeholder={maxSec > 0 ? `Máx: ${maxSec}` : '0'}
                                                                value={lineState.cajas}
                                                                onChange={(e) => {
                                                                    setMoveError('');
                                                                    handleLineCajasChange(entry, e.target.value);
                                                                }}
                                                                sx={{ flex: '1 1 130px', ...fieldSx }}
                                                            />
                                                        )}
                                                        <TextField
                                                            label={`Cantidad a mover * (${uPrinc})`}
                                                            type="number"
                                                            size="small"
                                                            placeholder={`Máx: ${maxPrinc}`}
                                                            value={lineState.kilos}
                                                            onChange={(e) => {
                                                                setMoveError('');
                                                                handleLineKilosChange(entry.id, e.target.value);
                                                            }}
                                                            sx={{ flex: '1 1 130px', ...fieldSx }}
                                                        />
                                                    </Box>
                                                </Box>
                                            )}
                                        </Box>
                                    );
                                })}
                            </Box>
                        </Box>

                        {/* 2. DESTINO */}
                        <Box sx={{ p: 1.8, bgcolor: themeTokens.bgTertiary, borderRadius: 2.5, border: `1px solid ${themeTokens.border}` }}>
                            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.2 }}>
                                <Typography
                                    variant="subtitle2"
                                    sx={{ color: themeTokens.textMuted, fontWeight: 800, textTransform: 'uppercase', fontSize: '0.73rem' }}
                                >
                                    2. Posición de Destino
                                </Typography>
                                {isFetchingGlobalStock && (
                                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6 }}>
                                        <CircularProgress size={12} sx={{ color: themeTokens.move }} />
                                        <Typography variant="caption" sx={{ color: themeTokens.textMuted, fontSize: '0.68rem' }}>
                                            Actualizando ocupación...
                                        </Typography>
                                    </Box>
                                )}
                            </Box>

                            {(pickingPositionsSuggested.length > 0 || sameItemPositions.length > 0 || emptyPositionsSuggested.length > 0) && (
                                <Box sx={{ mb: 1.4, display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                                    {pickingPositionsSuggested.length > 0 && (
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.7, flexWrap: 'wrap' }}>
                                            <Typography variant="caption" sx={{ color: themeTokens.picking, fontSize: '0.7rem', fontWeight: 800 }}>
                                                Bajar a Picking:
                                            </Typography>
                                            {pickingPositionsSuggested.map((p: any) => (
                                                <Chip
                                                    key={p.id}
                                                    size="small"
                                                    label={`${p.codigo} · PICKING`}
                                                    onClick={() => {
                                                        setMoveError('');
                                                        setMoveDestPos(p.id);
                                                    }}
                                                    sx={{
                                                        height: 22,
                                                        fontSize: '0.71rem',
                                                        fontWeight: 800,
                                                        bgcolor: moveDestPos === p.id ? themeTokens.picking : themeTokens.pickingSoft,
                                                        color: moveDestPos === p.id ? '#000' : themeTokens.picking,
                                                        border: `1px solid ${themeTokens.pickingBorder}`,
                                                        cursor: 'pointer',
                                                    }}
                                                />
                                            ))}
                                        </Box>
                                    )}
                                    {sameItemPositions.length > 0 && (
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.7, flexWrap: 'wrap' }}>
                                            <Typography variant="caption" sx={{ color: themeTokens.accent, fontSize: '0.7rem', fontWeight: 800 }}>
                                                Consolidar con mismo material:
                                            </Typography>
                                            {sameItemPositions.map((p: any) => (
                                                <Chip
                                                    key={p.id}
                                                    size="small"
                                                    label={p.codigo}
                                                    onClick={() => {
                                                        setMoveError('');
                                                        setMoveDestPos(p.id);
                                                    }}
                                                    sx={{
                                                        height: 22,
                                                        fontSize: '0.71rem',
                                                        fontWeight: 800,
                                                        bgcolor: moveDestPos === p.id ? themeTokens.accent : themeTokens.accentSoft,
                                                        color: moveDestPos === p.id ? '#000' : themeTokens.textAccent,
                                                        border: `1px solid ${themeTokens.accentBorder}`,
                                                        cursor: 'pointer',
                                                    }}
                                                />
                                            ))}
                                        </Box>
                                    )}
                                    {emptyPositionsSuggested.length > 0 && (
                                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.7, flexWrap: 'wrap' }}>
                                            <Typography variant="caption" sx={{ color: themeTokens.move, fontSize: '0.7rem', fontWeight: 800 }}>
                                                Libres en reserva:
                                            </Typography>
                                            {emptyPositionsSuggested.map((p: any) => (
                                                <Chip
                                                    key={p.id}
                                                    size="small"
                                                    label={p.codigo}
                                                    onClick={() => {
                                                        setMoveError('');
                                                        setMoveDestPos(p.id);
                                                    }}
                                                    sx={{
                                                        height: 22,
                                                        fontSize: '0.71rem',
                                                        fontWeight: 800,
                                                        bgcolor: moveDestPos === p.id ? themeTokens.move : themeTokens.moveSoft,
                                                        color: moveDestPos === p.id ? '#000' : themeTokens.move,
                                                        border: `1px solid ${themeTokens.moveBorder}`,
                                                        cursor: 'pointer',
                                                    }}
                                                />
                                            ))}
                                        </Box>
                                    )}
                                </Box>
                            )}

                            <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap', mb: 1.5 }}>
                                {depots.length > 1 && (
                                    <TextField
                                        select
                                        label="Depósito Destino"
                                        size="small"
                                        value={moveDestDepot}
                                        onChange={(e) => {
                                            setMoveDestDepot(e.target.value);
                                            setMoveDestPos('');
                                            setMoveError('');
                                        }}
                                        sx={{ flex: '1 1 180px', ...fieldSx }}
                                    >
                                        {depots.map((d: any) => (
                                            <MenuItem key={d.id} value={d.id}>
                                                {d.nombre}
                                            </MenuItem>
                                        ))}
                                    </TextField>
                                )}

                                <Autocomplete
                                    options={destPositions}
                                    loading={isFetchingGlobalStock}
                                    getOptionLabel={(option: any) => option.codigo || ''}
                                    isOptionEqualToValue={(option: any, value: any) => option?.id === value?.id}
                                    filterOptions={createSmartFilterOptions((opt: any) => [opt.codigo, opt.contentsSummary, opt.categoria])}
                                    autoHighlight
                                    selectOnFocus
                                    renderOption={(props, option: any) => (
                                        <Box
                                            component="li"
                                            {...props}
                                            key={option.id}
                                            sx={{
                                                display: 'flex',
                                                flexDirection: 'column',
                                                alignItems: 'flex-start',
                                                py: 1,
                                                px: 1.5,
                                                borderBottom: `1px solid ${themeTokens.border}`,
                                                width: '100%',
                                            }}
                                        >
                                            <Box sx={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center', gap: 1 }}>
                                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8 }}>
                                                    <Typography variant="body2" sx={{ fontWeight: 800 }}>
                                                        {option.codigo}
                                                    </Typography>
                                                    {option.isPicking && (
                                                        <Chip
                                                            size="small"
                                                            label="PICKING"
                                                            sx={{
                                                                height: 18,
                                                                fontSize: '0.6rem',
                                                                fontWeight: 900,
                                                                bgcolor: themeTokens.pickingSoft,
                                                                color: themeTokens.picking,
                                                            }}
                                                        />
                                                    )}
                                                </Box>
                                                {option.isOccupied ? (
                                                    <Chip
                                                        size="small"
                                                        label={`${option.currentStock.length} lote(s)`}
                                                        sx={{ bgcolor: themeTokens.fifoSoft, color: themeTokens.fifo, fontSize: '0.68rem', fontWeight: 700, height: 20 }}
                                                    />
                                                ) : (
                                                    <Chip
                                                        size="small"
                                                        label="Vacía"
                                                        sx={{ bgcolor: themeTokens.pickingSoft, color: themeTokens.picking, fontSize: '0.68rem', fontWeight: 700, height: 20 }}
                                                    />
                                                )}
                                            </Box>
                                            {option.isOccupied && (
                                                <Typography variant="caption" sx={{ color: themeTokens.textMuted, fontSize: '0.72rem', mt: 0.4 }}>
                                                    {option.contentsSummary}
                                                </Typography>
                                            )}
                                        </Box>
                                    )}
                                    value={destPositions.find((p: any) => p.id === moveDestPos) || null}
                                    onChange={(_e, val: any) => {
                                        setMoveError('');
                                        setMoveDestPos(val?.id || '');
                                    }}
                                    size="small"
                                    sx={{ flex: '2 1 240px', ...fieldSx }}
                                    renderInput={(params) => (
                                        <TextField
                                            {...params}
                                            label="Posición Destino *"
                                            placeholder="Escribí posición y Enter..."
                                            autoFocus={!isMobile}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter' && moveDestPos && selectedLinesToMove.length > 0 && totalKilosToMove > 0 && !isMovingStock) {
                                                    e.preventDefault();
                                                    handleConfirmMove();
                                                }
                                            }}
                                        />
                                    )}
                                />
                            </Box>

                            {selectedDestPosData ? (
                                selectedDestStock.length === 0 ? (
                                    <Box
                                        sx={{
                                            p: 1.4,
                                            bgcolor: themeTokens.pickingSoft,
                                            border: `1px solid ${themeTokens.pickingBorder}`,
                                            borderRadius: 2,
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 1.2,
                                        }}
                                    >
                                        <Box sx={{ width: 9, height: 9, borderRadius: '50%', bgcolor: themeTokens.picking, flexShrink: 0 }} />
                                        <Box>
                                            <Typography variant="body2" sx={{ color: themeTokens.picking, fontWeight: 800 }}>
                                                Posición {selectedDestPosData.codigo} Vacía y Disponible
                                            </Typography>
                                            <Typography variant="caption" sx={{ color: themeTokens.textMuted }}>
                                                El stock se ubicará de forma exclusiva en esta posición.
                                            </Typography>
                                        </Box>
                                    </Box>
                                ) : (
                                    <Box
                                        sx={{
                                            p: 1.4,
                                            bgcolor: themeTokens.fifoSoft,
                                            border: `1px solid ${themeTokens.fifoBorder}`,
                                            borderRadius: 2,
                                        }}
                                    >
                                        <Typography variant="subtitle2" sx={{ color: themeTokens.fifo, fontWeight: 800, mb: 0.8 }}>
                                            Posición {selectedDestPosData.codigo} Ocupada ({selectedDestStock.length} lote/s existentes)
                                        </Typography>
                                        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.7, maxHeight: 150, overflowY: 'auto' }}>
                                            {selectedDestStock.map((s: any, idx: number) => (
                                                <Box
                                                    key={idx}
                                                    sx={{
                                                        p: 0.9,
                                                        bgcolor: themeTokens.bgSecondary,
                                                        borderRadius: 1.5,
                                                        border: `1px solid ${themeTokens.border}`,
                                                        display: 'flex',
                                                        justifyContent: 'space-between',
                                                        alignItems: 'center',
                                                        gap: 1,
                                                    }}
                                                >
                                                    <Box>
                                                        <Typography variant="caption" sx={{ fontWeight: 800, color: themeTokens.text, display: 'block' }}>
                                                            [{s.batch?.item?.codigoInterno}] {s.batch?.item?.descripcion}
                                                        </Typography>
                                                        <Typography variant="caption" sx={{ color: themeTokens.textMuted, fontSize: '0.7rem' }}>
                                                            Lote: <strong>{s.batch?.lotNumber || '—'}</strong>
                                                        </Typography>
                                                    </Box>
                                                    <Typography variant="body2" sx={{ fontWeight: 800, color: themeTokens.text }}>
                                                        {Number(s.qtyPrincipal).toFixed(1)}{' '}
                                                        <small style={{ color: themeTokens.textMuted }}>
                                                            {formatUnitLabel(s.batch?.item?.unidadPrincipal, 'kg')}
                                                        </small>
                                                    </Typography>
                                                </Box>
                                            ))}
                                        </Box>
                                    </Box>
                                )
                            ) : (
                                <Box sx={{ p: 1.1, border: `1px dashed ${themeTokens.border}`, borderRadius: 2, textAlign: 'center' }}>
                                    <Typography variant="caption" sx={{ color: themeTokens.textMuted }}>
                                        Seleccioná una posición de destino para ver su disponibilidad y contenido actual.
                                    </Typography>
                                </Box>
                            )}

                            {/* Observación opcional */}
                            <TextField
                                size="small"
                                label="Motivo / Observación (Opcional)"
                                placeholder="Ej: Reposición de picking, consolidación de rack..."
                                fullWidth
                                value={moveObs}
                                onChange={(e) => setMoveObs(e.target.value)}
                                sx={{ mt: 1.5, ...fieldSx }}
                            />
                        </Box>
                    </DialogContent>

                    <DialogActions
                        sx={{
                            p: { xs: 2, sm: 2.5 },
                            borderTop: `1px solid ${themeTokens.border}`,
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            gap: 1,
                        }}
                    >
                        <Chip
                            label={`A mover: ${moveSummaryLabel}`}
                            sx={{ bgcolor: themeTokens.moveSoft, color: themeTokens.move, fontWeight: 800, fontSize: '0.75rem' }}
                        />
                        <Box sx={{ display: 'flex', gap: 1.2 }}>
                            <Button
                                variant="text"
                                onClick={() => {
                                    setMoveModal(false);
                                    setMoveEntry(null);
                                }}
                                sx={{ color: themeTokens.textMuted, textTransform: 'none', fontWeight: 700 }}
                            >
                                Cancelar
                            </Button>
                            <Button
                                variant="contained"
                                disableElevation
                                disabled={isMovingStock || !moveDestPos || selectedLinesToMove.length === 0 || totalKilosToMove <= 0}
                                onClick={handleConfirmMove}
                                startIcon={isMovingStock ? <CircularProgress size={16} color="inherit" /> : <SwapHorizIcon />}
                                sx={{
                                    bgcolor: themeTokens.move,
                                    color: '#000',
                                    fontWeight: 800,
                                    borderRadius: 2,
                                    px: 2.5,
                                    textTransform: 'none',
                                    '&:hover': { bgcolor: themeTokens.moveHover, color: '#fff' },
                                }}
                            >
                                {isMovingStock ? 'Moviendo...' : 'Confirmar Movimiento'}
                            </Button>
                        </Box>
                    </DialogActions>
                </Dialog>
            )}

            {/* Toast feedback */}
            <Snackbar
                open={!!feedbackToast}
                autoHideDuration={4000}
                onClose={() => setFeedbackToast(null)}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            >
                <Alert
                    onClose={() => setFeedbackToast(null)}
                    severity={feedbackToast?.severity || 'success'}
                    variant="filled"
                    sx={{ fontWeight: 700, borderRadius: 2 }}
                >
                    {feedbackToast?.msg}
                </Alert>
            </Snackbar>

            {/* Modal Observaciones de Partida */}
            {obsModal.open && (
                <Modal
                    open={obsModal.open}
                    onClose={() => setObsModal({ open: false, batchId: '', text: '' })}
                    sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                >
                    <Paper
                        sx={{
                            width: '92%',
                            maxWidth: 450,
                            bgcolor: themeTokens.bgModal,
                            border: `1px solid ${themeTokens.accent}`,
                            borderRadius: 3,
                            p: 2.5,
                            outline: 'none',
                        }}
                    >
                        <Typography variant="h6" sx={{ fontWeight: 800, mb: 1.5, color: themeTokens.accent, fontSize: '1.05rem' }}>
                            Observación de Partida
                        </Typography>
                        <TextField
                            multiline
                            rows={3}
                            fullWidth
                            value={obsModal.text}
                            onChange={(e) => setObsModal((p) => ({ ...p, text: e.target.value }))}
                            placeholder="Escribí observaciones relativas a esta partida..."
                            sx={fieldSx}
                        />
                        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.2, mt: 2 }}>
                            <Button
                                variant="text"
                                onClick={() => setObsModal({ open: false, batchId: '', text: '' })}
                                sx={{ color: themeTokens.textMuted, textTransform: 'none' }}
                            >
                                Cancelar
                            </Button>
                            <Button
                                variant="contained"
                                disableElevation
                                disabled={obsSaving}
                                onClick={handleUpdateObs}
                                sx={{
                                    bgcolor: themeTokens.accent,
                                    color: '#000',
                                    fontWeight: 800,
                                    borderRadius: 2,
                                    textTransform: 'none',
                                    '&:hover': { bgcolor: themeTokens.accentHover },
                                }}
                            >
                                {obsSaving ? 'Guardando...' : 'Guardar'}
                            </Button>
                        </Box>
                    </Paper>
                </Modal>
            )}

            {/* Despacho Directo Modal */}
            {despachoModal &&
                despachoEntry &&
                (() => {
                    const item = despachoEntry.batch?.item;
                    const uSec = item?.unidadSecundaria;
                    const uPrinc = formatUnitLabel(item?.unidadPrincipal, 'kg');
                    const ratio = getConversionRatio(despachoEntry);

                    return (
                        <Modal
                            open={despachoModal}
                            onClose={() => setDespachoModal(false)}
                            sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                        >
                            <Paper
                                sx={{
                                    width: '92%',
                                    maxWidth: 480,
                                    bgcolor: themeTokens.bgModal,
                                    border: `1px solid ${themeTokens.accent}`,
                                    borderRadius: 3,
                                    p: 2.5,
                                    outline: 'none',
                                }}
                            >
                                <Typography variant="h6" sx={{ fontWeight: 900, mb: 1.5, color: themeTokens.accent, fontSize: '1.05rem' }}>
                                    Despacho Directo
                                </Typography>

                                <Box
                                    sx={{
                                        p: 1.5,
                                        bgcolor: themeTokens.bgTertiary,
                                        border: `1px solid ${themeTokens.border}`,
                                        borderRadius: 2,
                                        mb: 2,
                                    }}
                                >
                                    <Typography variant="body2" sx={{ color: themeTokens.text, fontWeight: 800 }}>
                                        {item?.descripcion || '—'}
                                    </Typography>
                                    <Typography variant="caption" sx={{ color: themeTokens.textMuted, mt: 0.4, display: 'block' }}>
                                        Posición: <strong style={{ color: themeTokens.text }}>{despachoEntry.posicion?.codigo || 'S/P'}</strong> • Lote:{' '}
                                        <strong style={{ color: themeTokens.textAccent }}>{despachoEntry.batch?.lotNumber || '—'}</strong> • Disp:{' '}
                                        <strong style={{ color: themeTokens.picking }}>
                                            {Number(despachoEntry.qtyPrincipal).toFixed(1)} {uPrinc}
                                        </strong>
                                        {uSec && Number(despachoEntry.qtySecundaria) > 0 ? ` (${despachoEntry.qtySecundaria} ${uSec})` : ''}
                                    </Typography>
                                </Box>

                                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.8 }}>
                                    <Autocomplete
                                        size="small"
                                        options={clientOptions}
                                        getOptionLabel={(option: any) => option.label || ''}
                                        isOptionEqualToValue={(option: any, value: any) => option?.value === value?.value}
                                        filterOptions={createSmartFilterOptions((o: any) => [o.label, o.taxId])}
                                        value={clientOptions.find((o) => o.value === (despachoNewClient ? '__new__' : despachoClient)) || null}
                                        onChange={(_e, val: any) => {
                                            if (val?.value === '__new__') {
                                                setDespachoNewClient(true);
                                                setDespachoClient('');
                                            } else {
                                                setDespachoNewClient(false);
                                                setDespachoClient(val?.value || '');
                                            }
                                        }}
                                        autoHighlight
                                        autoSelect
                                        openOnFocus
                                        selectOnFocus
                                        handleHomeEndKeys
                                        noOptionsText="Sin resultados"
                                        renderInput={(params) => (
                                            <TextField {...params} label="Cliente" placeholder="Buscar cliente..." sx={fieldSx} />
                                        )}
                                    />

                                    {despachoNewClient && isAdmin && (
                                        <TextField
                                            size="small"
                                            label="Nombre del nuevo cliente"
                                            fullWidth
                                            value={despachoClientName}
                                            onChange={(e) => setDespachoClientName(e.target.value)}
                                            sx={fieldSx}
                                        />
                                    )}

                                    <TextField
                                        size="small"
                                        label="Fecha"
                                        type="date"
                                        fullWidth
                                        value={despachoFecha}
                                        onChange={(e) => setDespachoFecha(e.target.value)}
                                        InputLabelProps={{ shrink: true }}
                                        sx={fieldSx}
                                    />

                                    <Box sx={{ display: 'flex', gap: 1.5 }}>
                                        {uSec && (
                                            <TextField
                                                size="small"
                                                label={uSec}
                                                type="number"
                                                fullWidth
                                                value={despachoQtySec}
                                                onChange={(e) => handleDespachoQtySecChange(e.target.value)}
                                                inputProps={{ step: 'any', min: 0 }}
                                                helperText={despachoEntry.qtySecundaria != null ? `Disp: ${despachoEntry.qtySecundaria} ${uSec}` : undefined}
                                                sx={fieldSx}
                                            />
                                        )}

                                        <TextField
                                            size="small"
                                            label={`Cantidad (${uPrinc})`}
                                            type="number"
                                            fullWidth
                                            value={despachoQty}
                                            onChange={(e) => setDespachoQty(e.target.value)}
                                            inputProps={{ step: 'any', min: 0 }}
                                            helperText={
                                                ratio && uSec && despachoQtySec
                                                    ? `Ref: ~${ratio.toFixed(2)} ${uPrinc}/${uSec}`
                                                    : `Disp: ${Number(despachoEntry.qtyPrincipal).toFixed(1)} ${uPrinc}`
                                            }
                                            sx={fieldSx}
                                        />
                                    </Box>
                                </Box>

                                <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1.2, mt: 2.5, borderTop: `1px solid ${themeTokens.border}`, pt: 1.5 }}>
                                    <Button variant="text" onClick={() => setDespachoModal(false)} sx={{ color: themeTokens.textMuted, textTransform: 'none' }}>
                                        Cancelar
                                    </Button>
                                    <Button
                                        variant="contained"
                                        disableElevation
                                        disabled={despachoSaving || !despachoQty}
                                        onClick={handleDespachoSubmit}
                                        sx={{
                                            bgcolor: themeTokens.accent,
                                            color: '#000',
                                            fontWeight: 800,
                                            borderRadius: 2,
                                            textTransform: 'none',
                                            '&:hover': { bgcolor: themeTokens.accentHover },
                                        }}
                                    >
                                        {despachoSaving ? 'Despachando...' : 'Confirmar Despacho'}
                                    </Button>
                                </Box>
                            </Paper>
                        </Modal>
                    );
                })()}

            {/* Drawer Posiciones Libres */}
            <Drawer
                anchor="bottom"
                open={emptyPositionsModal}
                onClose={() => setEmptyPositionsModal(false)}
                PaperProps={{
                    sx: {
                        bgcolor: themeTokens.bgModal,
                        color: themeTokens.text,
                        borderTop: `2px solid ${themeTokens.move}`,
                        borderTopLeftRadius: 20,
                        borderTopRightRadius: 20,
                        p: { xs: 2, sm: 3 },
                        pb: 4,
                        maxWidth: 720,
                        margin: '0 auto',
                        width: '100%',
                        boxShadow: '0 -8px 32px rgba(0,0,0,0.8)',
                    },
                }}
            >
                <Box sx={{ width: 44, height: 4, bgcolor: themeTokens.borderStrong, borderRadius: 2, mx: 'auto', mb: 2 }} />
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                    <Typography variant="h6" sx={{ fontWeight: 900, color: themeTokens.move, fontSize: '1.05rem' }}>
                        Posiciones Libres ({emptyPositions.length})
                    </Typography>
                    <IconButton onClick={() => setEmptyPositionsModal(false)} sx={{ color: themeTokens.textMuted }}>
                        <CloseIcon />
                    </IconButton>
                </Box>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, maxHeight: '380px', overflowY: 'auto', p: 1.5, bgcolor: themeTokens.bgTertiary, borderRadius: 2 }}>
                    {emptyPositions.length === 0 ? (
                        <Typography variant="body2" sx={{ color: themeTokens.textMuted, p: 1 }}>
                            No hay posiciones vacías en este depósito.
                        </Typography>
                    ) : (
                        emptyPositions.map((p: any) => {
                            const isPick = String(p.categoria || '').trim().toUpperCase() === 'PICKING';
                            return (
                                <Chip
                                    key={p.id}
                                    label={`${p.codigo}${isPick ? ' · PICKING' : ''}`}
                                    size="small"
                                    sx={{
                                        fontWeight: 700,
                                        bgcolor: isPick ? themeTokens.pickingSoft : themeTokens.bgSecondary,
                                        color: isPick ? themeTokens.picking : themeTokens.text,
                                        border: `1px solid ${isPick ? themeTokens.pickingBorder : themeTokens.border}`,
                                    }}
                                />
                            );
                        })
                    )}
                </Box>
            </Drawer>

            {/* Carga Rápida */}
            <Dialog
                open={quickAddModal}
                onClose={() => setQuickAddModal(false)}
                maxWidth="sm"
                fullWidth
                PaperProps={{
                    sx: {
                        bgcolor: themeTokens.bgModal,
                        color: themeTokens.text,
                        border: `1px solid ${themeTokens.border}`,
                        borderRadius: 3.5,
                        p: { xs: 2, sm: 3 },
                        boxShadow: '0 20px 60px rgba(0,0,0,0.85)',
                    },
                }}
            >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                    <Typography variant="h6" sx={{ fontWeight: 900, color: themeTokens.accent, fontSize: '1.05rem', letterSpacing: '-0.3px' }}>
                        ⚡ CARGA RÁPIDA DE STOCK
                    </Typography>
                    <IconButton onClick={() => setQuickAddModal(false)} sx={{ color: themeTokens.textMuted }}>
                        <CloseIcon />
                    </IconButton>
                </Box>

                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.8 }}>
                    <Box sx={{ display: 'flex', gap: 1.5 }}>
                        <TextField
                            select
                            label="Depósito"
                            fullWidth
                            size="small"
                            value={qaDepot}
                            onChange={(e) => {
                                setQaDepot(e.target.value);
                                setQaPosition('');
                            }}
                            sx={fieldSx}
                        >
                            <MenuItem value="">
                                <em>Seleccionar...</em>
                            </MenuItem>
                            {depots.map((d: any) => (
                                <MenuItem key={d.id} value={d.id}>
                                    {d.nombre}
                                </MenuItem>
                            ))}
                        </TextField>

                        <Autocomplete
                            options={qaPositions}
                            getOptionLabel={(option: any) => option.codigo || ''}
                            isOptionEqualToValue={(option: any, value: any) => option?.id === value?.id}
                            filterOptions={createSmartFilterOptions((p: any) => [p.codigo, p.descripcion, p.categoria])}
                            value={qaPositions.find((p: any) => p.id === qaPosition) || null}
                            disabled={!qaDepot}
                            fullWidth
                            size="small"
                            autoHighlight
                            selectOnFocus
                            openOnFocus
                            handleHomeEndKeys
                            noOptionsText="Sin posiciones"
                            onChange={(_e, val: any) => setQaPosition(val?.id || '')}
                            renderInput={(params) => <TextField {...params} label="Posición" placeholder="Buscar posición..." sx={fieldSx} />}
                        />
                    </Box>

                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                        <Autocomplete
                            options={partners.filter((p: any) => p.type === 'SUPPLIER' || p.type === 'BOTH')}
                            getOptionLabel={(option: any) => option.name || ''}
                            isOptionEqualToValue={(option: any, value: any) => option?.id === value?.id}
                            filterOptions={createSmartFilterOptions((p: any) => [p.name, p.taxId])}
                            value={partners.find((p: any) => p.id === qaSupplier) || null}
                            fullWidth
                            size="small"
                            autoHighlight
                            autoSelect
                            openOnFocus
                            selectOnFocus
                            handleHomeEndKeys
                            noOptionsText="Sin proveedores"
                            onChange={(_e, val: any) => {
                                setQaSupplier(val?.id || '');
                                setQaItem('');
                            }}
                            renderInput={(params) => <TextField {...params} label="Proveedor" sx={fieldSx} />}
                        />
                        <Button
                            variant="outlined"
                            sx={{ color: themeTokens.accent, borderColor: themeTokens.accentBorder, height: 38, minWidth: 38, p: 0, borderRadius: 2 }}
                            onClick={() => setCreatePartnerModal(true)}
                        >
                            +
                        </Button>
                    </Box>

                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                        <Autocomplete
                            options={qaFilteredItems}
                            getOptionLabel={(option: any) => `${option.codigoInterno} — ${option.descripcion}`}
                            isOptionEqualToValue={(option: any, value: any) => option?.id === value?.id}
                            filterOptions={createSmartFilterOptions(getItemSearchFields)}
                            value={qaFilteredItems.find((i: any) => i.id === qaItem) || null}
                            fullWidth
                            size="small"
                            autoHighlight
                            autoSelect
                            openOnFocus
                            selectOnFocus
                            handleHomeEndKeys
                            noOptionsText="Sin materiales"
                            onChange={(_e, val: any) => setQaItem(val?.id || '')}
                            renderInput={(params) => <TextField {...params} label="Material" sx={fieldSx} />}
                        />
                        <Button
                            variant="outlined"
                            sx={{ color: themeTokens.accent, borderColor: themeTokens.accentBorder, height: 38, minWidth: 38, p: 0, borderRadius: 2 }}
                            onClick={() => setCreateItemModal(true)}
                        >
                            +
                        </Button>
                    </Box>

                    <TextField
                        label="Número de Lote / Partida"
                        fullWidth
                        size="small"
                        value={qaLot}
                        onChange={(e) => setQaLot(e.target.value)}
                        sx={fieldSx}
                    />

                    <Box sx={{ display: 'flex', gap: 1.5 }}>
                        <TextField
                            label={`Secundaria (${formatUnitLabel(qaSelectedItem?.unidadSecundaria, 'bultos')})`}
                            type="number"
                            fullWidth
                            size="small"
                            value={qaSecundaria}
                            onChange={(e) => handleQaSecundariaChange(e.target.value)}
                            sx={fieldSx}
                        />
                        <TextField
                            label={`Cantidad (${formatUnitLabel(qaSelectedItem?.unidadPrincipal, 'kg')}) *`}
                            type="number"
                            fullWidth
                            size="small"
                            value={qaPrincipal}
                            onChange={(e) => setQaPrincipal(e.target.value)}
                            sx={fieldSx}
                        />
                    </Box>

                    <Button
                        fullWidth
                        variant="contained"
                        disableElevation
                        disabled={isQuickAdding}
                        startIcon={isQuickAdding ? <CircularProgress size={18} color="inherit" /> : <SaveIcon />}
                        sx={{
                            mt: 0.5,
                            bgcolor: themeTokens.accent,
                            color: '#000',
                            fontWeight: 900,
                            borderRadius: 2.5,
                            py: 1.1,
                            textTransform: 'none',
                            '&:hover': { bgcolor: themeTokens.accentHover },
                        }}
                        onClick={handleQuickAddSubmit}
                    >
                        {isQuickAdding ? 'Registrando...' : 'Registrar Stock'}
                    </Button>
                </Box>
            </Dialog>

            {/* Exportar Excel Modal */}
            <Dialog
                open={exportExcelModal}
                onClose={() => setExportExcelModal(false)}
                maxWidth="xs"
                fullWidth
                PaperProps={{
                    sx: {
                        bgcolor: themeTokens.bgModal,
                        color: themeTokens.text,
                        border: `1px solid ${themeTokens.border}`,
                        borderRadius: 3,
                        p: 2.5,
                        boxShadow: '0 20px 60px rgba(0,0,0,0.85)',
                    },
                }}
            >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.5 }}>
                    <Typography variant="h6" sx={{ fontWeight: 800, color: themeTokens.text, fontSize: '1.05rem' }}>
                        Exportar Stock a Excel
                    </Typography>
                    <IconButton size="small" onClick={() => setExportExcelModal(false)} sx={{ color: themeTokens.textMuted }}>
                        <CloseIcon fontSize="small" />
                    </IconButton>
                </Box>

                <Typography variant="body2" sx={{ color: themeTokens.textMuted, mb: 2, fontSize: '0.82rem' }}>
                    Seleccioná el depósito para descargar el stock desglosado por posición, zona (Picking/Reserva), partida y material:
                </Typography>

                <TextField
                    select
                    label="Depósito a exportar"
                    fullWidth
                    size="small"
                    value={exportDepotId}
                    onChange={(e) => setExportDepotId(e.target.value)}
                    sx={{ mb: 2.5, ...fieldSx }}
                >
                    {depots.length > 1 && <MenuItem value="ALL">Todos los depósitos habilitados ({depots.length})</MenuItem>}
                    {depots.map((d: any) => (
                        <MenuItem key={d.id} value={d.id}>
                            {d.nombre} {d.planta ? `(${d.planta})` : ''}
                        </MenuItem>
                    ))}
                </TextField>

                <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
                    <Button variant="text" onClick={() => setExportExcelModal(false)} sx={{ color: themeTokens.textMuted, textTransform: 'none' }}>
                        Cancelar
                    </Button>
                    <Button
                        variant="contained"
                        disableElevation
                        disabled={isExportingExcel}
                        startIcon={isExportingExcel ? <CircularProgress size={16} color="inherit" /> : <FileDownloadOutlinedIcon />}
                        onClick={handleDownloadStockExcel}
                        sx={{
                            bgcolor: themeTokens.accent,
                            color: '#000',
                            fontWeight: 800,
                            borderRadius: 2,
                            textTransform: 'none',
                            '&:hover': { bgcolor: themeTokens.accentHover },
                        }}
                    >
                        {isExportingExcel ? 'Descargando...' : 'Descargar Excel'}
                    </Button>
                </Box>
            </Dialog>

            {/* Cartel: Posición no existe */}
            <Dialog
                open={posNotFoundDialog.open}
                onClose={() => setPosNotFoundDialog({ open: false, code: '' })}
                maxWidth="xs"
                fullWidth
                PaperProps={{
                    sx: {
                        bgcolor: themeTokens.bgModal,
                        color: themeTokens.text,
                        border: `1px solid ${themeTokens.dangerBorder}`,
                        borderRadius: 3,
                        p: 2.5,
                        boxShadow: '0 20px 60px rgba(0,0,0,0.85)',
                    },
                }}
            >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2, mb: 1.5 }}>
                    <WarningAmberIcon sx={{ color: themeTokens.danger, fontSize: 26 }} />
                    <Typography variant="h6" sx={{ fontWeight: 800, color: themeTokens.text, fontSize: '1.05rem' }}>
                        Esta posición no existe
                    </Typography>
                </Box>
                <Typography variant="body2" sx={{ color: themeTokens.textSecondary, mb: 2.5, fontSize: '0.86rem' }}>
                    La posición <strong style={{ color: themeTokens.text }}>{posNotFoundDialog.code}</strong> no existe en este depósito ni en ningún otro depósito habilitado.
                </Typography>
                <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
                    <Button
                        variant="contained"
                        disableElevation
                        autoFocus
                        onClick={() => setPosNotFoundDialog({ open: false, code: '' })}
                        sx={{
                            bgcolor: themeTokens.accent,
                            color: '#000',
                            fontWeight: 800,
                            borderRadius: 2,
                            textTransform: 'none',
                            '&:hover': { bgcolor: themeTokens.accentHover },
                        }}
                    >
                        Aceptar
                    </Button>
                </Box>
            </Dialog>

            {/* Cartel: Confirmación de posición en otro depósito */}
            <Dialog
                open={!!crossDepotConfirm?.open}
                onClose={() => setCrossDepotConfirm(null)}
                maxWidth="xs"
                fullWidth
                PaperProps={{
                    sx: {
                        bgcolor: themeTokens.bgModal,
                        color: themeTokens.text,
                        border: `1px solid ${themeTokens.accentBorder}`,
                        borderRadius: 3,
                        p: 2.5,
                        boxShadow: '0 20px 60px rgba(0,0,0,0.85)',
                    },
                }}
            >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2, mb: 1.5 }}>
                    <WarningAmberIcon sx={{ color: themeTokens.accent, fontSize: 26 }} />
                    <Typography variant="h6" sx={{ fontWeight: 800, color: themeTokens.text, fontSize: '1.05rem' }}>
                        Posición de otro depósito
                    </Typography>
                </Box>
                <Typography variant="body2" sx={{ color: themeTokens.textSecondary, mb: 2, fontSize: '0.86rem' }}>
                    Está eligiendo una posición de otro depósito
                    {crossDepotConfirm && crossDepotConfirm.matches.length === 1 && (
                        <>
                            {' '}
                            (
                            <strong style={{ color: themeTokens.accent }}>
                                {crossDepotConfirm.matches[0].depot.nombre}
                            </strong>{' '}
                            —{' '}
                            <strong style={{ color: themeTokens.text }}>
                                {crossDepotConfirm.matches[0].position.codigo}
                            </strong>
                            )
                        </>
                    )}
                    . ¿Está bien?
                </Typography>

                {crossDepotConfirm && crossDepotConfirm.matches.length > 1 && (
                    <TextField
                        select
                        label="Seleccioná el depósito de destino"
                        fullWidth
                        size="small"
                        value={crossDepotConfirm.selectedDepotId}
                        onChange={(e) =>
                            setCrossDepotConfirm((prev) =>
                                prev ? { ...prev, selectedDepotId: e.target.value } : null,
                            )
                        }
                        sx={{ mb: 2.5, ...fieldSx }}
                    >
                        {crossDepotConfirm.matches.map((m) => (
                            <MenuItem key={m.depot.id} value={m.depot.id}>
                                {m.depot.nombre} — {m.position.codigo}
                            </MenuItem>
                        ))}
                    </TextField>
                )}

                <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
                    <Button
                        variant="text"
                        onClick={() => setCrossDepotConfirm(null)}
                        sx={{ color: themeTokens.textMuted, textTransform: 'none', fontWeight: 700 }}
                    >
                        Cancelar
                    </Button>
                    <Button
                        variant="contained"
                        disableElevation
                        autoFocus
                        onClick={handleConfirmCrossDepotMove}
                        sx={{
                            bgcolor: themeTokens.accent,
                            color: '#000',
                            fontWeight: 800,
                            borderRadius: 2,
                            textTransform: 'none',
                            '&:hover': { bgcolor: themeTokens.accentHover },
                        }}
                    >
                        Aceptar
                    </Button>
                </Box>
            </Dialog>

            {/* Subdialogs creación al vuelo */}
            <CreateItemDialog
                open={createItemModal}
                onClose={() => setCreateItemModal(false)}
                onSuccess={(item: any) => {
                    setQaItem(item.id);
                    setCreateItemModal(false);
                }}
                depositoId={qaDepot}
            />
            <CreatePartnerDialog
                open={createPartnerModal}
                onClose={() => setCreatePartnerModal(false)}
                onSuccess={(supplier: any) => {
                    setQaSupplier(supplier.id);
                    setCreatePartnerModal(false);
                }}
                defaultType="SUPPLIER"
            />

            <style>{`
                .hoverable-row:hover {
                    background-color: var(--bg-hover-row, rgba(255,255,255,0.03)) !important;
                }
                .material-card-hover:hover {
                    border-color: #f59e0b !important;
                    transform: translateY(-1px);
                }
            `}</style>
        </Box>
    );
}
