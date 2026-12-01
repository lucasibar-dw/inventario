import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Btn, Badge, Spinner, Modal, Input, useIsMobile } from '../../shared/ui';
import { matchesSearch } from '../../shared/utils/search';
import {
    useGetUltimaPlanillaProduccionQuery,
    useParseOrdenesProduccionMutation,
    useVincularCodigoSusanaMutation,
    useActualizarHoraCambioMutation,
    useGetCatalogoParaMatcheoQuery,
} from '../../features/quality/ordenes-produccion/api/ordenesProduccion.api';
import type {
    ProduccionParseResult,
    HiladoPlanillaItem,
    CambioPlanillaItem,
    PendientePlanillaItem,
    CambioArticuloRef,
    CambioArticuloHiladoItem,
} from '../../features/quality/ordenes-produccion/types/ordenesProduccion.types';
import {
    exportListadoHiladoDiaToExcel,
    exportListadoCambiosDiaToExcel,
} from '../../features/quality/ordenes-produccion/utils/excelExport';

function useIsTabletOrBelow() {
    const [isTablet, setIsTablet] = useState(
        typeof window !== 'undefined' ? window.innerWidth <= 1120 : false,
    );
    useEffect(() => {
        const handleResize = () => setIsTablet(window.innerWidth <= 1120);
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);
    return isTablet;
}

/**
 * Señal discreta (mini símbolo con cartelito flotante al pasar el mouse o tocar)
 */
const InfoSignal: React.FC<{ text: string; color?: string }> = ({ text, color = '#f59e0b' }) => {
    const [open, setOpen] = useState(false);

    return (
        <span
            style={{
                position: 'relative',
                display: 'inline-flex',
                alignItems: 'center',
                marginLeft: '5px',
                cursor: 'help',
            }}
            onMouseEnter={() => setOpen(true)}
            onMouseLeave={() => setOpen(false)}
            onClick={(e) => {
                e.stopPropagation();
                setOpen((prev) => !prev);
            }}
        >
            <span
                style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    width: '18px',
                    height: '18px',
                    borderRadius: '50%',
                    fontSize: '10px',
                    fontWeight: 800,
                    color,
                    background: `${color}1f`,
                    border: `1px solid ${color}55`,
                    lineHeight: 1,
                    userSelect: 'none',
                }}
            >
                !
            </span>
            {open && (
                <span
                    style={{
                        position: 'absolute',
                        bottom: 'calc(100% + 6px)',
                        left: '50%',
                        transform: 'translateX(-50%)',
                        zIndex: 60,
                        width: '250px',
                        padding: '8px 10px',
                        borderRadius: '8px',
                        background: '#111827',
                        border: `1px solid ${color}66`,
                        boxShadow: '0 8px 20px rgba(0, 0, 0, 0.45)',
                        color: '#f3f4f6',
                        fontSize: '11px',
                        fontWeight: 500,
                        lineHeight: 1.35,
                        textAlign: 'left',
                        pointerEvents: 'none',
                        whiteSpace: 'normal',
                    }}
                >
                    {text}
                </span>
            )}
        </span>
    );
};

const QUICK_HOURS = ['06:00', '07:00', '08:00', '10:00', '14:00', '18:00'];

const MATERIAL_CHIPS: { value: string; label: string }[] = [
    { value: 'TODOS', label: 'Todos' },
    { value: 'ALGODON', label: 'Algodón' },
    { value: 'NYLON', label: 'Nylon' },
    { value: 'LYCRA', label: 'Lycra' },
    { value: 'GOMA', label: 'Goma' },
];

export default function CargaProduccionDiaPage() {
    const isMobile = useIsMobile();
    const isTablet = useIsTabletOrBelow();
    const navigate = useNavigate();
    const folderInputRef = useRef<HTMLInputElement>(null);
    const filesInputRef = useRef<HTMLInputElement>(null);
    const hiladoSectionRef = useRef<HTMLDivElement>(null);
    const cambiosSectionRef = useRef<HTMLDivElement>(null);
    const movMaquinaSectionRef = useRef<HTMLDivElement>(null);

    // Filtros superiores predeterminados: Der Will + Tejeduría
    const [plantaSeleccionada, setPlantaSeleccionada] = useState<string>('Der Will');
    const [sectorSeleccionado, setSectorSeleccionado] = useState<string>('TEJEDURIA');

    const {
        data: ultimaPlanilla,
        isLoading: loadingPlanilla,
        isFetching: fetchingPlanilla,
        refetch: refetchPlanilla,
    } = useGetUltimaPlanillaProduccionQuery({
        plantaId: plantaSeleccionada,
        sector: sectorSeleccionado,
    });

    const [parseOrdenes, { isLoading: isUploading }] = useParseOrdenesProduccionMutation();
    const [vincularSusi, { isLoading: isLinking }] = useVincularCodigoSusanaMutation();
    const [actualizarHora, { isLoading: isSavingHora }] = useActualizarHoraCambioMutation();

    const [localPlanilla, setLocalPlanilla] = useState<ProduccionParseResult | null>(null);
    const activePlanilla = localPlanilla || ultimaPlanilla;

    // Paneles desplegables de carga y pendientes (para ahorrar espacio en tablet)
    const [showUploadPanel, setShowUploadPanel] = useState(false);
    const [showPendientesPanel, setShowPendientesPanel] = useState(false);

    // Selección de carpeta/archivos PDFs
    const [stagedFiles, setStagedFiles] = useState<File[]>([]);
    const [selectedDateFromFiles, setSelectedDateFromFiles] = useState<string>('');
    const [uploadError, setUploadError] = useState<string | null>(null);
    const [isDragging, setIsDragging] = useState(false);

    // Estado de minimizado, filtros y expandido para Listado 1 (Hilado) — cerrado por defecto
    const [isHiladoMinimized, setIsHiladoMinimized] = useState(true);
    const [searchHilado, setSearchHilado] = useState('');
    const [filterTipoHilado, setFilterTipoHilado] = useState<string>('TODOS');
    const [onlyMissingPicking, setOnlyMissingPicking] = useState(false);
    const [expandedHiladoId, setExpandedHiladoId] = useState<string | null>(null);

    // Estado de minimizado, filtros y expandido para Listado 2 (Cambios) — cerrado por defecto
    const [isCambiosMinimized, setIsCambiosMinimized] = useState(true);
    const [searchCambios, setSearchCambios] = useState('');
    const [filterAreaCambio, setFilterAreaCambio] = useState<string>(() => {
        try {
            return localStorage.getItem('carga_prod_area_filter') || 'TODAS';
        } catch {
            return 'TODAS';
        }
    });
    const [sortCambiosBy, setSortCambiosBy] = useState<'MAQUINA' | 'HORA'>('MAQUINA');
    const [expandedCambioId, setExpandedCambioId] = useState<string | null>(null);

    // Estado de minimizado y filtros para Listado 3 (Qué sacar y qué meter por máquina) — cerrado por defecto
    const [isMovMaquinaMinimized, setIsMovMaquinaMinimized] = useState(true);
    const [searchMov, setSearchMov] = useState('');
    const [filterAreaMov, setFilterAreaMov] = useState<string>(() => {
        try {
            return localStorage.getItem('carga_prod_area_filter') || 'TODAS';
        } catch {
            return 'TODAS';
        }
    });
    const [sortMovBy, setSortMovBy] = useState<'MAQUINA' | 'HORA'>('MAQUINA');
    const [onlyConMovimientoHilado, setOnlyConMovimientoHilado] = useState(true);

    // Checklist local de cambios realizados en el turno (por planilla)
    const checklistStorageKey = useMemo(() => {
        const keyPart = activePlanilla?.planillaId || activePlanilla?.fechas?.[0] || 'default';
        return `carga_prod_cambios_hechos_${keyPart}`;
    }, [activePlanilla]);

    const [cambiosHechos, setCambiosHechos] = useState<Record<string, boolean>>({});

    useEffect(() => {
        try {
            const raw = localStorage.getItem(checklistStorageKey);
            setCambiosHechos(raw ? JSON.parse(raw) : {});
        } catch {
            setCambiosHechos({});
        }
    }, [checklistStorageKey]);

    const toggleCambioHecho = (cambioId: string) => {
        setCambiosHechos((prev) => {
            const next = { ...prev, [cambioId]: !prev[cambioId] };
            try {
                localStorage.setItem(checklistStorageKey, JSON.stringify(next));
            } catch {
                // ignore storage errors
            }
            return next;
        });
    };

    const handleChangeAreaFilter = (area: string) => {
        setFilterAreaCambio(area);
        try {
            localStorage.setItem('carga_prod_area_filter', area);
        } catch {
            // ignore storage errors
        }
    };

    useEffect(() => {
        setFilterTipoHilado('TODOS');
        setOnlyMissingPicking(false);
        setSearchHilado('');
        setSearchCambios('');
        setExpandedHiladoId(null);
        setExpandedCambioId(null);
    }, [plantaSeleccionada, sectorSeleccionado]);

    // Edición inline de hora de cambio
    const [editingHoraId, setEditingHoraId] = useState<string | null>(null);
    const [editingHoraValue, setEditingHoraValue] = useState<string>('07:00');

    // Modal para matchear un artículo sin matchear o cambiar su vínculo
    const [modalPendiente, setModalPendiente] = useState<PendientePlanillaItem | null>(null);
    const [searchCatalogo, setSearchCatalogo] = useState('');
    const [selectedCatalogoArtId, setSelectedCatalogoArtId] = useState<string>('');

    const { data: catalogoOpciones = [], isFetching: loadingCatalogo } = useGetCatalogoParaMatcheoQuery(
        {
            search: searchCatalogo,
            etapa: 'TODOS',
        },
        { skip: !modalPendiente },
    );

    // Detectar fechas dentro de la carpeta seleccionada
    const datesInStagedFiles = useMemo(() => {
        const set = new Set<string>();
        stagedFiles.forEach((f) => {
            const m = f.name.match(/(\d{2}-\d{2})\s+\d+\s+[MN]\.pdf/i);
            if (m) set.add(m[1]);
        });
        return Array.from(set).sort();
    }, [stagedFiles]);

    const handleSelectFilesList = (fileList: FileList | File[]) => {
        const pdfs = Array.from(fileList).filter(
            (f) => f.name.toLowerCase().endsWith('.pdf') || f.type === 'application/pdf',
        );
        if (pdfs.length === 0) {
            setUploadError('No se encontraron archivos PDF en la carpeta o selección.');
            return;
        }
        setUploadError(null);
        setStagedFiles(pdfs);

        const detectedDates = new Set<string>();
        pdfs.forEach((f) => {
            const m = f.name.match(/(\d{2}-\d{2})\s+\d+\s+[MN]\.pdf/i);
            if (m) detectedDates.add(m[1]);
        });
        const sortedDates = Array.from(detectedDates).sort();
        const defaultDate = sortedDates.length > 0 ? sortedDates[sortedDates.length - 1] : '';
        setSelectedDateFromFiles(defaultDate);

        if (sortedDates.length <= 1) {
            void submitFilesToBackend(pdfs, defaultDate);
        } else {
            setShowUploadPanel(true);
        }
    };

    const submitFilesToBackend = async (filesToUpload: File[], dateFilter?: string) => {
        const filtered =
            dateFilter && datesInStagedFiles.length > 1
                ? filesToUpload.filter((f) => f.name.includes(dateFilter))
                : filesToUpload;

        if (filtered.length === 0) {
            setUploadError('No hay archivos PDF para la fecha seleccionada.');
            return;
        }

        const formData = new FormData();
        filtered.forEach((f) => formData.append('files', f));
        formData.append('plantaId', plantaSeleccionada);
        formData.append('sector', sectorSeleccionado);
        if (dateFilter) formData.append('fechaFiltro', dateFilter);

        try {
            setUploadError(null);
            const res = await parseOrdenes(formData).unwrap();
            setLocalPlanilla(res);
            setShowUploadPanel(false);
        } catch (err: any) {
            setUploadError(err?.data?.message || err?.message || 'Error al analizar los PDFs del día.');
        }
    };

    const fechaDiaFormateada = useMemo(() => {
        const currentYear = new Date().getFullYear();
        const rawDates = activePlanilla?.fechas || [];
        if (rawDates.length === 0) return `Año ${currentYear}`;
        return rawDates
            .map((d) => {
                const parts = d.split('-');
                if (parts.length === 2) return `${parts[0]}/${parts[1]}/${currentYear}`;
                return d;
            })
            .join(', ');
    }, [activePlanilla]);

    // Listado 1: Hilado
    const listadoHilado: HiladoPlanillaItem[] = useMemo(() => {
        if (activePlanilla?.listadoHilado) return activePlanilla.listadoHilado;
        return (activePlanilla?.materiales || []).map((m) => ({
            id: m.itemId,
            itemId: m.itemId,
            codigoHilado: m.codigoInterno,
            codigoComponenteBom: m.codigoComponenteBom || m.codigoInterno,
            descripcionHilado: m.descripcion,
            categoria: m.categoriaNombre || 'HILADO',
            tipoMaterialCono: 'ALGODON',
            kilosPedido: m.consumoTotalKg || 0,
            kilosManana: m.consumoMananaKg || 0,
            kilosNoche: m.consumoNocheKg || 0,
            pesoConoKg: m.pesoConoKg || 1,
            pesoConoEsEstimado: true,
            motivoPesoCono: 'Valor estimado por tipo de hilado.',
            conos: m.conosTotales || 0,
            stockTotalKg: m.stockActualTotalKg || 0,
            stockPickingKg: m.stockEnPickingKg || 0,
            stockReservaKg: m.stockEnReservaKg || 0,
            posicionesPicking: m.posicionesPickingSugeridas || [],
            sinEquivalenciaItem: false,
            esSustituto: Boolean(m.esSustituto),
            sustitutoMotivo: m.sustitutoMotivo || null,
            maquinasCount: m.maquinasCount,
            maquinas: m.maquinas || [],
            articulosDetalle: (m.articulosAsignados || []).map((a) => ({
                codigoArticulo: a.codigoArticulo,
                codigoSusana: a.codigoArticulo,
                descripcion: a.descripcionArticulo,
                maquinas: a.maquinas,
                horasTejido: 0,
                docenas: a.docenasTejidas || 0,
                kilos: a.consumoKg || 0,
                ritmoEsEstimado: true,
            })),
        }));
    }, [activePlanilla]);

    const faltantesPickingCount = useMemo(
        () => listadoHilado.filter((h) => h.stockPickingKg < h.kilosPedido).length,
        [listadoHilado],
    );

    const filteredHilado = useMemo(() => {
        return listadoHilado.filter((h) => {
            if (filterTipoHilado !== 'TODOS' && h.tipoMaterialCono !== filterTipoHilado) return false;
            if (onlyMissingPicking && h.stockPickingKg >= h.kilosPedido) return false;
            if (!searchHilado.trim()) return true;
            return matchesSearch(
                searchHilado,
                h.codigoHilado,
                h.codigoComponenteBom,
                h.descripcionHilado,
                h.categoria,
                ...(h.posicionesPicking || []),
                ...(h.maquinas || []).map((m) => `M${m}`),
                ...h.articulosDetalle.flatMap((a) => [a.codigoArticulo, a.codigoSusana, a.descripcion]),
            );
        });
    }, [listadoHilado, searchHilado, filterTipoHilado, onlyMissingPicking]);

    // Listado 2: Cambios de Máquina
    const listadoCambios: CambioPlanillaItem[] = useMemo(() => {
        return activePlanilla?.listadoCambios || [];
    }, [activePlanilla]);

    const areasDisponibles = useMemo(() => {
        const set = new Set<string>(activePlanilla?.areas || []);
        listadoCambios.forEach((c) => {
            if (c.area) set.add(String(c.area));
        });
        return Array.from(set).sort((a, b) => Number(a) - Number(b) || a.localeCompare(b));
    }, [activePlanilla, listadoCambios]);

    // Asegurar que el filtro de área guardado exista en las áreas actuales
    useEffect(() => {
        if (filterAreaCambio !== 'TODAS' && areasDisponibles.length > 0 && !areasDisponibles.includes(filterAreaCambio)) {
            setFilterAreaCambio('TODAS');
        }
    }, [areasDisponibles, filterAreaCambio]);

    const filteredCambios = useMemo(() => {
        const list = listadoCambios.filter((c) => {
            if (filterAreaCambio !== 'TODAS' && String(c.area) !== filterAreaCambio) return false;
            if (!searchCambios.trim()) return true;
            return matchesSearch(
                searchCambios,
                c.maquina,
                `M${c.maquina}`,
                c.area,
                c.tipoMaquina,
                c.tipoCambio,
                c.articuloSaliente.codigoSusana,
                c.articuloSaliente.codigoCatalogo,
                c.articuloSaliente.descripcion,
                c.articuloSaliente.color,
                c.articuloEntrante.codigoSusana,
                c.articuloEntrante.codigoCatalogo,
                c.articuloEntrante.descripcion,
                c.articuloEntrante.color,
            );
        });
        if (sortCambiosBy === 'HORA') {
            return [...list].sort((a, b) => a.hora.localeCompare(b.hora) || a.maquina - b.maquina);
        }
        return [...list].sort((a, b) => a.maquina - b.maquina || a.hora.localeCompare(b.hora));
    }, [listadoCambios, searchCambios, filterAreaCambio, sortCambiosBy]);

    const cambiosHechosCount = useMemo(
        () => listadoCambios.filter((c) => Boolean(cambiosHechos[c.id])).length,
        [listadoCambios, cambiosHechos],
    );

    // Listado 3: Qué sacar y qué meter por máquina (con conos estimados y posición de picking)
    const pesoConoByCodigo = useMemo(() => {
        const map = new Map<string, number>();
        listadoHilado.forEach((h) => {
            if (h.pesoConoKg > 0) {
                map.set(h.codigoHilado.toUpperCase(), h.pesoConoKg);
                if (h.codigoComponenteBom) map.set(h.codigoComponenteBom.toUpperCase(), h.pesoConoKg);
            }
        });
        return map;
    }, [listadoHilado]);

    const resolvePesoConoFallback = (h: CambioArticuloHiladoItem): number => {
        const fromMap =
            pesoConoByCodigo.get(h.codigoHilado.toUpperCase()) ||
            pesoConoByCodigo.get(h.codigoComponente.toUpperCase());
        if (fromMap && fromMap > 0) return fromMap;
        const text = `${h.categoria} ${h.descripcion} ${h.codigoHilado}`.toUpperCase();
        if (text.includes('LYCRA') || text.includes('ELASTANO')) return 3.5;
        if (text.includes('GOMA')) return 0.5;
        if (text.includes('NYLON') || text.includes('POLIAMIDA') || text.includes('POLIESTER')) return 0.7;
        return 1;
    };

    const movimientosPorMaquina = useMemo(() => {
        const ritmoDocHora = activePlanilla?.contextoPlanta?.ritmoDocenasPorHoraDefault || 0.8;

        return listadoCambios.map((c) => {
            const salienteHilados = c.articuloSaliente.hiladosPorDocena || [];
            const entranteHilados = c.articuloEntrante.hiladosPorDocena || [];
            const salienteSet = new Set(salienteHilados.map((h) => h.codigoHilado.toUpperCase()));
            const entranteSet = new Set(entranteHilados.map((h) => h.codigoHilado.toUpperCase()));

            const docenasEntranteDia = Math.max(0, (c.horasTejidoEntranteDia || 0) * ritmoDocHora);
            const docenasSalienteDia = Math.max(0, (c.horasTejidoSaliente || 0) * ritmoDocHora);

            const sacar = salienteHilados
                .filter((h) => !entranteSet.has(h.codigoHilado.toUpperCase()))
                .map((h) => {
                    const pesoCono = resolvePesoConoFallback(h);
                    const kgEst = Math.round(docenasSalienteDia * h.kgPorDocena * 100) / 100;
                    const conosEst = kgEst > 0 ? Math.max(1, Math.ceil(kgEst / pesoCono)) : 1;
                    return { ...h, pesoConoKg: pesoCono, kgDiaEstimado: kgEst, conosEstimados: conosEst };
                });

            const meter = entranteHilados
                .filter((h) => !salienteSet.has(h.codigoHilado.toUpperCase()))
                .map((h) => {
                    const pesoCono = resolvePesoConoFallback(h);
                    const kgEst = Math.round(docenasEntranteDia * h.kgPorDocena * 100) / 100;
                    const conosEst = kgEst > 0 ? Math.max(1, Math.ceil(kgEst / pesoCono)) : 1;
                    return { ...h, pesoConoKg: pesoCono, kgDiaEstimado: kgEst, conosEstimados: conosEst };
                });

            const mantener = entranteHilados.filter((h) => salienteSet.has(h.codigoHilado.toUpperCase()));
            const faltaEstructura = salienteHilados.length === 0 || entranteHilados.length === 0;

            return {
                cambio: c,
                sacar,
                meter,
                mantener,
                faltaEstructura,
                totalConosMeter: meter.reduce((acc, item) => acc + item.conosEstimados, 0),
                totalKgMeter: Math.round(meter.reduce((acc, item) => acc + item.kgDiaEstimado, 0) * 100) / 100,
            };
        });
    }, [listadoCambios, pesoConoByCodigo, activePlanilla]);

    const filteredMovimientos = useMemo(() => {
        const list = movimientosPorMaquina.filter((m) => {
            const c = m.cambio;
            if (filterAreaMov !== 'TODAS' && String(c.area) !== filterAreaMov) return false;
            if (onlyConMovimientoHilado && !m.faltaEstructura && m.sacar.length === 0 && m.meter.length === 0) {
                return false;
            }
            if (!searchMov.trim()) return true;
            return matchesSearch(
                searchMov,
                c.maquina,
                `M${c.maquina}`,
                c.area,
                c.articuloSaliente.codigoCatalogo,
                c.articuloSaliente.codigoSusana,
                c.articuloEntrante.codigoCatalogo,
                c.articuloEntrante.codigoSusana,
                ...m.sacar.flatMap((h) => [h.codigoHilado, h.descripcion]),
                ...m.meter.flatMap((h) => [h.codigoHilado, h.descripcion, ...(h.posicionesPicking || [])]),
            );
        });
        if (sortMovBy === 'HORA') {
            return [...list].sort(
                (a, b) => a.cambio.hora.localeCompare(b.cambio.hora) || a.cambio.maquina - b.cambio.maquina,
            );
        }
        return [...list].sort(
            (a, b) => a.cambio.maquina - b.cambio.maquina || a.cambio.hora.localeCompare(b.cambio.hora),
        );
    }, [movimientosPorMaquina, filterAreaMov, onlyConMovimientoHilado, searchMov, sortMovBy]);

    useEffect(() => {
        if (filterAreaMov !== 'TODAS' && areasDisponibles.length > 0 && !areasDisponibles.includes(filterAreaMov)) {
            setFilterAreaMov('TODAS');
        }
    }, [areasDisponibles, filterAreaMov]);

    const handlePrintMovimientosMaquina = () => {
        if (filteredMovimientos.length === 0) {
            alert('No hay máquinas en el listado para imprimir con los filtros actuales.');
            return;
        }

        const esc = (val: string | number | null | undefined) =>
            String(val ?? '')
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;');

        const areaLabel = filterAreaMov === 'TODAS' ? 'Todas las áreas' : `Área ${filterAreaMov}`;
        const sectorLabel = sectorSeleccionado === 'TEJEDURIA' ? 'Tejeduría' : sectorSeleccionado;
        const nowStr = new Date().toLocaleString('es-AR', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });

        const totalConosPrint = filteredMovimientos.reduce((acc, m) => acc + m.totalConosMeter, 0);

        const cardsHtml = filteredMovimientos
            .map((m) => {
                const c = m.cambio;
                const salCode = c.articuloSaliente.codigoCatalogo || c.articuloSaliente.codigoSusana;
                const entCode = c.articuloEntrante.codigoCatalogo || c.articuloEntrante.codigoSusana;

                const sacarRows =
                    m.sacar.length === 0
                        ? `<div class="empty">Sin hilados para retirar.</div>`
                        : m.sacar
                              .map(
                                  (h) => `
                                  <div class="yarn-row">
                                      <div class="yarn-main">
                                          <span class="chk">☐</span>
                                          <div>
                                              <div class="yarn-code">${esc(h.codigoHilado)}</div>
                                              <div class="yarn-desc">${esc(h.descripcion)}</div>
                                          </div>
                                      </div>
                                      <div class="yarn-qty">
                                          <div class="qty-strong">Retirar</div>
                                          <div class="qty-sub">${esc(h.gramosPorDocena.toLocaleString('es-AR', { maximumFractionDigits: 1 }))} g/doc.</div>
                                      </div>
                                  </div>`,
                              )
                              .join('');

                const meterRows =
                    m.meter.length === 0
                        ? `<div class="empty">Sin hilados nuevos para subir.</div>`
                        : m.meter
                              .map((h) => {
                                  const pickText =
                                      h.posicionesPicking && h.posicionesPicking.length > 0
                                          ? `<div class="picking">Picking: ${esc(h.posicionesPicking.slice(0, 3).join(', '))}</div>`
                                          : '';
                                  return `
                                  <div class="yarn-row">
                                      <div class="yarn-main">
                                          <span class="chk">☐</span>
                                          <div>
                                              <div class="yarn-code">${esc(h.codigoHilado)}</div>
                                              <div class="yarn-desc">${esc(h.descripcion)}</div>
                                              ${pickText}
                                          </div>
                                      </div>
                                      <div class="yarn-qty">
                                          <div class="qty-strong">${h.conosEstimados} cono${h.conosEstimados === 1 ? '' : 's'}</div>
                                          <div class="qty-sub">${esc(h.kgDiaEstimado.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 2 }))} kg · ${esc(h.gramosPorDocena.toLocaleString('es-AR', { maximumFractionDigits: 1 }))} g/doc.</div>
                                      </div>
                                  </div>`;
                              })
                              .join('');

                const bodyHtml = m.faltaEstructura
                    ? `<div class="warn-box">⚠ Falta matchear o cargar estructura en al menos una de las dos medias.</div>`
                    : `
                    <div class="cols">
                        <div class="col col-sacar">
                            <div class="col-title">SACAR DE MÁQUINA (${m.sacar.length})</div>
                            ${sacarRows}
                        </div>
                        <div class="col col-meter">
                            <div class="col-title">METER EN MÁQUINA (${m.meter.length}) · Est. ${esc(c.horasTejidoEntranteDia)}h</div>
                            ${meterRows}
                        </div>
                    </div>`;

                return `
                <div class="card">
                    <div class="card-head">
                        <div class="card-head-left">
                            <span class="chk-lg">☐</span>
                            <span class="maq">Máq #${esc(c.maquina)}</span>
                            <span class="meta">Área ${esc(c.area || '-')} · ${esc(c.hora)} hs · ${c.turno === 'N' ? 'Noche' : 'Mañana'}</span>
                            <span class="arts">${esc(salCode)} → ${esc(entCode)}</span>
                        </div>
                        <div class="card-head-right">
                            <span class="pill pill-sacar">Sacar: ${m.sacar.length}</span>
                            <span class="pill pill-meter">Meter: ${m.meter.length} (${m.totalConosMeter} conos)</span>
                            <span class="pill pill-quedan">Quedan: ${m.mantener.length}</span>
                        </div>
                    </div>
                    ${bodyHtml}
                </div>`;
            })
            .join('');

        const html = `<!doctype html>
<html lang="es">
<head>
    <meta charset="utf-8" />
    <title>Qué Sacar y Qué Meter por Máquina - ${esc(fechaDiaFormateada)}</title>
    <style>
        @page { size: A4 portrait; margin: 12mm; }
        * { box-sizing: border-box; }
        body {
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
            color: #111827;
            background: #ffffff;
            margin: 0;
            padding: 0;
            font-size: 11px;
            line-height: 1.35;
        }
        .header {
            border-bottom: 2px solid #111827;
            padding-bottom: 8px;
            margin-bottom: 10px;
            display: flex;
            justify-content: space-between;
            align-items: flex-end;
            gap: 12px;
        }
        .header h1 {
            margin: 0;
            font-size: 16px;
            font-weight: 800;
        }
        .header .sub {
            margin-top: 3px;
            font-size: 11px;
            color: #374151;
        }
        .header .right {
            text-align: right;
            font-size: 10px;
            color: #4b5563;
            white-space: nowrap;
        }
        .note {
            background: #f3f4f6;
            border: 1px solid #d1d5db;
            border-radius: 6px;
            padding: 6px 10px;
            font-size: 10px;
            color: #1f2937;
            margin-bottom: 10px;
        }
        .card {
            border: 1.5px solid #9ca3af;
            border-radius: 8px;
            margin-bottom: 10px;
            padding: 8px 10px;
            break-inside: avoid;
            page-break-inside: avoid;
        }
        .card-head {
            display: flex;
            justify-content: space-between;
            align-items: center;
            flex-wrap: wrap;
            gap: 6px;
            border-bottom: 1px solid #e5e7eb;
            padding-bottom: 6px;
            margin-bottom: 8px;
        }
        .card-head-left {
            display: flex;
            align-items: center;
            gap: 8px;
            flex-wrap: wrap;
        }
        .chk-lg { font-size: 15px; line-height: 1; }
        .chk { font-size: 13px; line-height: 1; margin-top: 1px; }
        .maq { font-size: 14px; font-weight: 900; }
        .meta { font-size: 11px; color: #4b5563; }
        .arts { font-size: 11px; font-weight: 700; color: #111827; }
        .card-head-right { display: flex; gap: 5px; flex-wrap: wrap; }
        .pill {
            font-size: 10px;
            font-weight: 700;
            padding: 2px 6px;
            border-radius: 4px;
            border: 1px solid #d1d5db;
        }
        .pill-sacar { background: #fef2f2; border-color: #fca5a5; color: #991b1b; }
        .pill-meter { background: #ecfdf5; border-color: #6ee7b7; color: #065f46; }
        .pill-quedan { background: #eff6ff; border-color: #93c5fd; color: #1e40af; }
        .cols {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 8px;
        }
        .col {
            border: 1px solid #d1d5db;
            border-radius: 6px;
            padding: 6px 8px;
        }
        .col-sacar { border-left: 3px solid #dc2626; }
        .col-meter { border-left: 3px solid #059669; }
        .col-title {
            font-size: 10px;
            font-weight: 800;
            text-transform: uppercase;
            margin-bottom: 5px;
            color: #111827;
        }
        .yarn-row {
            display: flex;
            justify-content: space-between;
            align-items: flex-start;
            gap: 8px;
            padding: 4px 0;
            border-top: 1px dashed #e5e7eb;
        }
        .yarn-row:first-of-type { border-top: none; }
        .yarn-main { display: flex; align-items: flex-start; gap: 5px; }
        .yarn-code { font-weight: 800; font-size: 11px; }
        .yarn-desc { font-size: 10px; color: #4b5563; }
        .picking { font-size: 10px; font-weight: 700; color: #1d4ed8; margin-top: 1px; }
        .yarn-qty { text-align: right; white-space: nowrap; }
        .qty-strong { font-weight: 800; font-size: 11px; }
        .qty-sub { font-size: 9.5px; color: #4b5563; }
        .empty { font-size: 10px; color: #6b7280; font-style: italic; }
        .warn-box {
            padding: 6px 8px;
            background: #fffbeb;
            border: 1px dashed #f59e0b;
            border-radius: 6px;
            font-size: 10.5px;
            color: #92400e;
        }
        @media print {
            body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
    </style>
</head>
<body>
    <div class="header">
        <div>
            <h1>Qué Sacar y Qué Meter por Máquina</h1>
            <div class="sub">
                Planta: <strong>${esc(plantaSeleccionada)}</strong> · Sector: <strong>${esc(sectorLabel)}</strong> · Fecha planilla: <strong>${esc(fechaDiaFormateada)}</strong> · Filtro: <strong>${esc(areaLabel)}</strong>
            </div>
        </div>
        <div class="right">
            <div><strong>${filteredMovimientos.length}</strong> máquina${filteredMovimientos.length === 1 ? '' : 's'} · <strong>${totalConosPrint}</strong> conos a meter</div>
            <div>Impreso: ${esc(nowStr)}</div>
        </div>
    </div>
    <div class="note">
        <strong>Aclaración:</strong> los conos y kilos a meter están estimados según las horas de tejido restantes del día; los valores en <strong>g/doc.</strong> corresponden a la composición por docena de medias.
    </div>
    ${cardsHtml}
    <script>
        window.onload = function () {
            window.focus();
            window.print();
        };
    </script>
</body>
</html>`;

        const printWin = window.open('', '_blank', 'width=980,height=760');
        if (!printWin) {
            alert('El navegador bloqueó la ventana emergente de impresión. Permití pop-ups para imprimir el informe.');
            return;
        }
        printWin.document.open();
        printWin.document.write(html);
        printWin.document.close();
    };

    const pendientes: PendientePlanillaItem[] = useMemo(() => {
        return activePlanilla?.pendientesCompletar || [];
    }, [activePlanilla]);

    const abrirAccionPendiente = (pend: PendientePlanillaItem) => {
        if (pend.estado === 'SIN_ESTRUCTURA' && pend.articuloMatcheado) {
            setModalPendiente(pend);
            setSearchCatalogo(pend.articuloMatcheado.codigo);
            setSelectedCatalogoArtId(pend.articuloMatcheado.id);
            return;
        }
        const initialQuery = pend.codigoSusana.split(/[\s-]+/)[0] || '';
        setModalPendiente(pend);
        setSearchCatalogo(initialQuery);
        setSelectedCatalogoArtId(pend.candidatosSugeridos?.[0]?.id || '');
    };

    const abrirAccionDesdeRefCambio = (ref: CambioArticuloRef, maquina: number, area: string) => {
        const found = pendientes.find(
            (p) =>
                p.codigoSusana.toUpperCase() === ref.codigoSusana.toUpperCase() ||
                (ref.codigoCatalogo && p.articuloMatcheado?.codigo.toUpperCase() === ref.codigoCatalogo.toUpperCase()),
        );
        if (found) {
            abrirAccionPendiente(found);
            return;
        }
        abrirAccionPendiente({
            key: ref.codigoSusana,
            codigoSusana: ref.codigoSusana,
            talle: ref.talle,
            color: ref.color,
            descripcionPdf: ref.descripcion,
            maquinas: [maquina],
            areas: [area],
            estado: ref.estadoMatch === 'OK' ? 'SIN_MATCH' : ref.estadoMatch,
            mensajeEstado: 'Seleccioná el artículo correspondiente en la base de datos.',
            articuloMatcheado: ref.articuloId
                ? {
                      id: ref.articuloId,
                      codigo: ref.codigoCatalogo || ref.codigoSusana,
                      descripcion: ref.descripcion,
                      etapa: 'TEJIDO',
                  }
                : null,
            componentesSinItem: [],
            candidatosSugeridos: [],
        });
    };

    const handleConfirmarMatcheo = async () => {
        if (!modalPendiente || !selectedCatalogoArtId) return;
        try {
            const updated = await vincularSusi({
                codigoSusana: modalPendiente.codigoSusana,
                articuloId: selectedCatalogoArtId,
                planillaId: activePlanilla?.planillaId,
                plantaId: plantaSeleccionada,
                sector: sectorSeleccionado,
            }).unwrap();
            setLocalPlanilla(updated);
            setModalPendiente(null);
        } catch (err: any) {
            alert(err?.data?.message || err?.message || 'No se pudo vincular el artículo.');
        }
    };

    const handleGuardarHoraCambio = async (cambio: CambioPlanillaItem, nuevaHora: string) => {
        setEditingHoraId(null);
        if (!nuevaHora || nuevaHora === cambio.hora) return;
        try {
            const updated = await actualizarHora({
                fecha: cambio.fecha,
                maquina: cambio.maquina,
                turno: cambio.turno,
                hora: nuevaHora,
                planillaId: activePlanilla?.planillaId,
                plantaId: plantaSeleccionada,
                sector: sectorSeleccionado,
            }).unwrap();
            setLocalPlanilla(updated);
        } catch (err: any) {
            alert(err?.data?.message || err?.message || 'No se pudo guardar el horario.');
        }
    };

    const handleIrACargarEstructura = (codigoArticulo: string, etapa = 'TEJIDO') => {
        navigate(
            `/desarrollo/estructuras?codigo=${encodeURIComponent(codigoArticulo)}&etapa=${encodeURIComponent(etapa)}&returnTo=${encodeURIComponent('/produccion/planificacion')}`,
        );
    };

    const plantasOpciones = useMemo(() => {
        const list = activePlanilla?.contextoPlanta?.plantasDisponibles || [];
        if (list.length === 0) return [{ id: 'Der Will', nombre: 'Der Will' }];
        return list;
    }, [activePlanilla]);

    const sectoresOpciones = useMemo(() => {
        const list = activePlanilla?.contextoPlanta?.sectoresDisponibles || ['TEJEDURIA'];
        return list.includes('TEJEDURIA') ? list : ['TEJEDURIA', ...list];
    }, [activePlanilla]);

    const totalKilosHilado = useMemo(
        () => Math.round(listadoHilado.reduce((acc, h) => acc + h.kilosPedido, 0) * 100) / 100,
        [listadoHilado],
    );
    const totalConos = useMemo(() => listadoHilado.reduce((acc, h) => acc + h.conos, 0), [listadoHilado]);

    // Helpers de estilo táctil
    const chipStyle = (active: boolean, activeColor = '#3b82f6'): React.CSSProperties => ({
        padding: isTablet ? '8px 14px' : '6px 12px',
        minHeight: isTablet ? '38px' : '32px',
        borderRadius: '999px',
        border: active ? `1px solid ${activeColor}` : '1px solid rgba(255,255,255,0.14)',
        background: active ? `${activeColor}28` : 'rgba(255,255,255,0.04)',
        color: active ? '#f9fafb' : '#cbd5e1',
        fontSize: isTablet ? '13px' : '12px',
        fontWeight: active ? 800 : 600,
        cursor: 'pointer',
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        whiteSpace: 'nowrap',
        transition: 'all 0.15s ease',
    });

    const getTipoCambioColor = (tipo: string) => {
        if (tipo.includes('ARTÍCULO')) return '#ef4444';
        if (tipo.includes('COLOR') && tipo.includes('TALLE')) return '#f59e0b';
        if (tipo.includes('TALLE')) return '#3b82f6';
        return '#10b981';
    };

    /**
     * Render del bloque expandible de un cambio:
     * - Aclaración explícita de composición por docena
     * - Resumen de acción en máquina (Sacar / Se mantienen / Subir nuevos con picking)
     * - Comparativa detallada por docena de la media saliente y la entrante
     */
    const renderExpandedCambioDetalle = (c: CambioPlanillaItem) => {
        const salienteHilados = c.articuloSaliente.hiladosPorDocena || [];
        const entranteHilados = c.articuloEntrante.hiladosPorDocena || [];

        const salienteByCode = new Map<string, CambioArticuloHiladoItem>();
        salienteHilados.forEach((h) => salienteByCode.set(h.codigoHilado.toUpperCase(), h));

        const entranteByCode = new Map<string, CambioArticuloHiladoItem>();
        entranteHilados.forEach((h) => entranteByCode.set(h.codigoHilado.toUpperCase(), h));

        const hiladosSacar = salienteHilados.filter((h) => !entranteByCode.has(h.codigoHilado.toUpperCase()));
        const hiladosMantener = entranteHilados.filter((h) => salienteByCode.has(h.codigoHilado.toUpperCase()));
        const hiladosSubir = entranteHilados.filter((h) => !salienteByCode.has(h.codigoHilado.toUpperCase()));

        const hasBothBoms = salienteHilados.length > 0 && entranteHilados.length > 0;

        const renderHiladoMediaPanel = (
            titulo: string,
            rol: 'SALIENTE' | 'ENTRANTE',
            ref: CambioArticuloRef,
            otherMap: Map<string, CambioArticuloHiladoItem>,
        ) => {
            const hilados = ref.hiladosPorDocena || [];
            const totalKgDoc =
                Math.round(hilados.reduce((acc, item) => acc + item.kgPorDocena, 0) * 10000) / 10000;
            const totalGrDoc = Math.round(totalKgDoc * 1000 * 10) / 10;
            const isSaliente = rol === 'SALIENTE';
            const accentColor = isSaliente ? '#f87171' : '#34d399';
            const borderColor = isSaliente ? 'rgba(248, 113, 113, 0.32)' : 'rgba(52, 211, 153, 0.32)';

            return (
                <div
                    style={{
                        borderRadius: '12px',
                        background: 'rgba(15, 23, 42, 0.85)',
                        border: `1px solid ${borderColor}`,
                        padding: isTablet ? '14px' : '12px 14px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px',
                    }}
                >
                    <div
                        style={{
                            display: 'flex',
                            alignItems: 'flex-start',
                            justifyContent: 'space-between',
                            gap: '8px',
                            flexWrap: 'wrap',
                        }}
                    >
                        <div>
                            <div
                                style={{
                                    fontSize: '11px',
                                    fontWeight: 800,
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.05em',
                                    color: accentColor,
                                }}
                            >
                                {titulo}
                            </div>
                            <div
                                style={{
                                    fontSize: '15px',
                                    fontWeight: 800,
                                    color: '#f9fafb',
                                    marginTop: '2px',
                                }}
                            >
                                {ref.codigoCatalogo || ref.codigoSusana}
                                {ref.talle ? ` · Talle ${ref.talle}` : ''}
                            </div>
                            <div style={{ fontSize: '12px', color: '#9ca3af' }}>
                                {ref.descripcion}
                                {ref.color ? ` · ${ref.color}` : ''}
                            </div>
                        </div>
                        <Badge color={isSaliente ? '#ef4444' : '#10b981'}>
                            {hilados.length} hilado{hilados.length === 1 ? '' : 's'}
                        </Badge>
                    </div>

                    {hilados.length === 0 ? (
                        <div
                            style={{
                                padding: '14px 12px',
                                borderRadius: '8px',
                                background: 'rgba(245, 158, 11, 0.08)',
                                border: '1px dashed rgba(245, 158, 11, 0.35)',
                                fontSize: '12px',
                                color: '#fde68a',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: '10px',
                                flexWrap: 'wrap',
                            }}
                        >
                            <span>
                                {ref.estadoMatch === 'SIN_MATCH'
                                    ? 'Artículo sin matchear en catálogo; no se puede mostrar su composición.'
                                    : 'Este artículo aún no tiene estructura de hilado cargada.'}
                            </span>
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    abrirAccionDesdeRefCambio(ref, c.maquina, c.area);
                                }}
                                style={{
                                    background: 'rgba(59, 130, 246, 0.25)',
                                    color: '#bfdbfe',
                                    border: '1px solid rgba(59, 130, 246, 0.45)',
                                    borderRadius: '8px',
                                    padding: '7px 12px',
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                }}
                            >
                                {ref.estadoMatch === 'SIN_MATCH' ? '🔗 Matchear' : '🧩 Cargar estructura'}
                            </button>
                        </div>
                    ) : (
                        <div style={{ overflowX: 'auto' }}>
                            <table
                                style={{
                                    width: '100%',
                                    borderCollapse: 'collapse',
                                    fontSize: isTablet ? '13px' : '12px',
                                }}
                            >
                                <thead>
                                    <tr
                                        style={{
                                            borderBottom: '1px solid rgba(255,255,255,0.1)',
                                            color: '#9ca3af',
                                            fontSize: '10px',
                                            textTransform: 'uppercase',
                                        }}
                                    >
                                        <th style={{ padding: '6px 8px', textAlign: 'left' }}>Hilado</th>
                                        <th style={{ padding: '6px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                            Kg / doc.
                                        </th>
                                        <th style={{ padding: '6px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                            g / doc.
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {hilados.map((hItem) => {
                                        const matchOther = otherMap.get(hItem.codigoHilado.toUpperCase());
                                        const isShared = Boolean(matchOther);
                                        const diffGr =
                                            !isSaliente && matchOther
                                                ? Math.round((hItem.gramosPorDocena - matchOther.gramosPorDocena) * 10) /
                                                  10
                                                : 0;

                                        return (
                                            <tr
                                                key={`${hItem.codigoComponente}-${hItem.codigoHilado}`}
                                                style={{
                                                    borderBottom: '1px solid rgba(255,255,255,0.05)',
                                                }}
                                            >
                                                <td style={{ padding: '8px' }}>
                                                    <div
                                                        style={{
                                                            display: 'flex',
                                                            alignItems: 'center',
                                                            gap: '6px',
                                                            flexWrap: 'wrap',
                                                        }}
                                                    >
                                                        <span style={{ fontWeight: 700, color: '#f3f4f6' }}>
                                                            {hItem.codigoHilado}
                                                        </span>
                                                        <span
                                                            style={{
                                                                fontSize: '10px',
                                                                fontWeight: 700,
                                                                padding: '2px 7px',
                                                                borderRadius: '999px',
                                                                background: isShared
                                                                    ? 'rgba(59, 130, 246, 0.16)'
                                                                    : isSaliente
                                                                      ? 'rgba(239, 68, 68, 0.16)'
                                                                      : 'rgba(16, 185, 129, 0.16)',
                                                                color: isShared
                                                                    ? '#93c5fd'
                                                                    : isSaliente
                                                                      ? '#fca5a5'
                                                                      : '#6ee7b7',
                                                            }}
                                                        >
                                                            {isShared
                                                                ? 'Se mantiene'
                                                                : isSaliente
                                                                  ? 'Sale'
                                                                  : 'Entra nuevo'}
                                                        </span>
                                                        {diffGr !== 0 && (
                                                            <span
                                                                style={{
                                                                    fontSize: '10px',
                                                                    fontWeight: 700,
                                                                    color: diffGr > 0 ? '#fbbf24' : '#a7f3d0',
                                                                }}
                                                            >
                                                                ({diffGr > 0 ? '+' : ''}
                                                                {diffGr} g/doc.)
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div style={{ fontSize: '11px', color: '#9ca3af', marginTop: '2px' }}>
                                                        {hItem.descripcion}
                                                        {hItem.categoria ? ` · ${hItem.categoria}` : ''}
                                                    </div>
                                                    {!isSaliente &&
                                                        !isShared &&
                                                        hItem.posicionesPicking &&
                                                        hItem.posicionesPicking.length > 0 && (
                                                            <div
                                                                style={{
                                                                    fontSize: '11px',
                                                                    color: '#60a5fa',
                                                                    marginTop: '2px',
                                                                    fontWeight: 600,
                                                                }}
                                                            >
                                                                📍 Picking: {hItem.posicionesPicking.slice(0, 3).join(', ')}
                                                                {typeof hItem.stockPickingKg === 'number'
                                                                    ? ` (${hItem.stockPickingKg.toLocaleString('es-AR')} kg)`
                                                                    : ''}
                                                            </div>
                                                        )}
                                                </td>
                                                <td
                                                    style={{
                                                        padding: '8px',
                                                        textAlign: 'right',
                                                        fontWeight: 700,
                                                        color: '#f9fafb',
                                                        whiteSpace: 'nowrap',
                                                    }}
                                                >
                                                    {hItem.kgPorDocena.toLocaleString('es-AR', {
                                                        minimumFractionDigits: 3,
                                                        maximumFractionDigits: 4,
                                                    })}{' '}
                                                    kg
                                                </td>
                                                <td
                                                    style={{
                                                        padding: '8px',
                                                        textAlign: 'right',
                                                        color: '#d1d5db',
                                                        whiteSpace: 'nowrap',
                                                    }}
                                                >
                                                    {hItem.gramosPorDocena.toLocaleString('es-AR', {
                                                        minimumFractionDigits: 0,
                                                        maximumFractionDigits: 1,
                                                    })}{' '}
                                                    g
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                                <tfoot>
                                    <tr
                                        style={{
                                            borderTop: '1px solid rgba(255,255,255,0.14)',
                                            background: 'rgba(255,255,255,0.03)',
                                        }}
                                    >
                                        <td style={{ padding: '8px', fontWeight: 800, color: '#e5e7eb' }}>
                                            Total por docena
                                        </td>
                                        <td
                                            style={{
                                                padding: '8px',
                                                textAlign: 'right',
                                                fontWeight: 800,
                                                color: accentColor,
                                                whiteSpace: 'nowrap',
                                            }}
                                        >
                                            {totalKgDoc.toLocaleString('es-AR', {
                                                minimumFractionDigits: 3,
                                                maximumFractionDigits: 4,
                                            })}{' '}
                                            kg
                                        </td>
                                        <td
                                            style={{
                                                padding: '8px',
                                                textAlign: 'right',
                                                fontWeight: 700,
                                                color: '#e5e7eb',
                                                whiteSpace: 'nowrap',
                                            }}
                                        >
                                            {totalGrDoc.toLocaleString('es-AR', {
                                                minimumFractionDigits: 0,
                                                maximumFractionDigits: 1,
                                            })}{' '}
                                            g
                                        </td>
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    )}
                </div>
            );
        };

        return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {/* Aclaración destacada: valores por docena */}
                <div
                    style={{
                        padding: '10px 14px',
                        borderRadius: '10px',
                        background: 'rgba(59, 130, 246, 0.14)',
                        border: '1px solid rgba(59, 130, 246, 0.35)',
                        color: '#dbeafe',
                        fontSize: isTablet ? '13px' : '12px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                        flexWrap: 'wrap',
                    }}
                >
                    <span>
                        ℹ️ <strong>Aclaración:</strong> todos los números de hilado corresponden a la composición{' '}
                        <strong>por docena</strong> de medias (kg/docena y gramos/docena).
                    </span>
                    <span style={{ fontSize: '12px', color: '#93c5fd', fontWeight: 700 }}>
                        Máq #{c.maquina} · {c.tipoMaquina}
                    </span>
                </div>

                {/* Resumen de acción rápida en máquina: Sacar / Se mantienen / Subir nuevos */}
                {hasBothBoms && (
                    <div
                        style={{
                            display: 'grid',
                            gridTemplateColumns: isMobile ? '1fr' : 'repeat(3, 1fr)',
                            gap: '10px',
                        }}
                    >
                        <div
                            style={{
                                padding: '10px 12px',
                                borderRadius: '10px',
                                background: 'rgba(239, 68, 68, 0.08)',
                                border: '1px solid rgba(239, 68, 68, 0.28)',
                            }}
                        >
                            <div
                                style={{
                                    fontSize: '11px',
                                    fontWeight: 800,
                                    color: '#fca5a5',
                                    textTransform: 'uppercase',
                                    marginBottom: '6px',
                                }}
                            >
                                🔴 Sacar de máquina ({hiladosSacar.length})
                            </div>
                            {hiladosSacar.length === 0 ? (
                                <div style={{ fontSize: '12px', color: '#9ca3af' }}>No se saca ningún hilado.</div>
                            ) : (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                                    {hiladosSacar.map((h) => (
                                        <span
                                            key={h.codigoHilado}
                                            style={{
                                                fontSize: '12px',
                                                fontWeight: 700,
                                                padding: '3px 8px',
                                                borderRadius: '6px',
                                                background: 'rgba(239, 68, 68, 0.16)',
                                                color: '#fecaca',
                                            }}
                                        >
                                            {h.codigoHilado}
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div
                            style={{
                                padding: '10px 12px',
                                borderRadius: '10px',
                                background: 'rgba(59, 130, 246, 0.08)',
                                border: '1px solid rgba(59, 130, 246, 0.28)',
                            }}
                        >
                            <div
                                style={{
                                    fontSize: '11px',
                                    fontWeight: 800,
                                    color: '#93c5fd',
                                    textTransform: 'uppercase',
                                    marginBottom: '6px',
                                }}
                            >
                                🔵 Se mantienen ({hiladosMantener.length})
                            </div>
                            {hiladosMantener.length === 0 ? (
                                <div style={{ fontSize: '12px', color: '#9ca3af' }}>
                                    Ningún hilado coincide (cambio completo).
                                </div>
                            ) : (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                                    {hiladosMantener.map((h) => (
                                        <span
                                            key={h.codigoHilado}
                                            style={{
                                                fontSize: '12px',
                                                fontWeight: 700,
                                                padding: '3px 8px',
                                                borderRadius: '6px',
                                                background: 'rgba(59, 130, 246, 0.16)',
                                                color: '#bfdbfe',
                                            }}
                                        >
                                            {h.codigoHilado}
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div
                            style={{
                                padding: '10px 12px',
                                borderRadius: '10px',
                                background: 'rgba(16, 185, 129, 0.08)',
                                border: '1px solid rgba(16, 185, 129, 0.28)',
                            }}
                        >
                            <div
                                style={{
                                    fontSize: '11px',
                                    fontWeight: 800,
                                    color: '#6ee7b7',
                                    textTransform: 'uppercase',
                                    marginBottom: '6px',
                                }}
                            >
                                🟢 Subir nuevos ({hiladosSubir.length})
                            </div>
                            {hiladosSubir.length === 0 ? (
                                <div style={{ fontSize: '12px', color: '#9ca3af' }}>No entran hilados nuevos.</div>
                            ) : (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                    {hiladosSubir.map((h) => (
                                        <div
                                            key={h.codigoHilado}
                                            style={{
                                                fontSize: '12px',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                gap: '6px',
                                                flexWrap: 'wrap',
                                                padding: '3px 8px',
                                                borderRadius: '6px',
                                                background: 'rgba(16, 185, 129, 0.16)',
                                                color: '#d1fae5',
                                            }}
                                        >
                                            <strong>{h.codigoHilado}</strong>
                                            {h.posicionesPicking && h.posicionesPicking.length > 0 ? (
                                                <span style={{ fontSize: '11px', color: '#93c5fd', fontWeight: 700 }}>
                                                    📍 {h.posicionesPicking.slice(0, 2).join(', ')}
                                                </span>
                                            ) : typeof h.stockTotalKg === 'number' ? (
                                                <span style={{ fontSize: '11px', color: '#fde68a' }}>
                                                    Dep: {h.stockTotalKg.toLocaleString('es-AR')} kg
                                                </span>
                                            ) : null}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* Comparativa detallada lado a lado: Saliente vs Entrante */}
                <div
                    style={{
                        display: 'grid',
                        gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
                        gap: '14px',
                    }}
                >
                    {renderHiladoMediaPanel(
                        'Media que estaba (Saliente)',
                        'SALIENTE',
                        c.articuloSaliente,
                        entranteByCode,
                    )}
                    {renderHiladoMediaPanel(
                        'Media que entra (Entrante)',
                        'ENTRANTE',
                        c.articuloEntrante,
                        salienteByCode,
                    )}
                </div>
            </div>
        );
    };

    /**
     * Render del editor táctil de hora con botones rápidos
     */
    const renderHoraControl = (c: CambioPlanillaItem) => {
        const isEditingHora = editingHoraId === c.id;
        if (isEditingHora) {
            return (
                <div
                    onClick={(e) => e.stopPropagation()}
                    style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '6px',
                        padding: '8px',
                        borderRadius: '10px',
                        background: '#0f172a',
                        border: '1px solid rgba(96, 165, 250, 0.5)',
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <input
                            type="time"
                            value={editingHoraValue}
                            onChange={(e) => setEditingHoraValue(e.target.value)}
                            style={{
                                background: '#111827',
                                color: '#f9fafb',
                                border: '1px solid #60a5fa',
                                borderRadius: '8px',
                                padding: '6px 8px',
                                fontSize: '13px',
                                minHeight: '36px',
                            }}
                        />
                        <button
                            type="button"
                            disabled={isSavingHora}
                            onClick={() => void handleGuardarHoraCambio(c, editingHoraValue)}
                            style={{
                                background: '#2563eb',
                                color: '#fff',
                                border: 'none',
                                borderRadius: '8px',
                                padding: '6px 12px',
                                fontSize: '12px',
                                fontWeight: 700,
                                minHeight: '36px',
                                cursor: 'pointer',
                            }}
                        >
                            Guardar
                        </button>
                        <button
                            type="button"
                            onClick={() => setEditingHoraId(null)}
                            style={{
                                background: 'rgba(255,255,255,0.06)',
                                color: '#9ca3af',
                                border: 'none',
                                borderRadius: '8px',
                                padding: '6px 10px',
                                fontSize: '12px',
                                minHeight: '36px',
                                cursor: 'pointer',
                            }}
                        >
                            ✕
                        </button>
                    </div>
                    <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                        {QUICK_HOURS.map((h) => (
                            <button
                                key={h}
                                type="button"
                                disabled={isSavingHora}
                                onClick={() => void handleGuardarHoraCambio(c, h)}
                                style={{
                                    background:
                                        editingHoraValue === h
                                            ? 'rgba(59, 130, 246, 0.35)'
                                            : 'rgba(255,255,255,0.06)',
                                    color: '#e5e7eb',
                                    border: '1px solid rgba(255,255,255,0.12)',
                                    borderRadius: '6px',
                                    padding: '4px 8px',
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    cursor: 'pointer',
                                }}
                            >
                                {h}
                            </button>
                        ))}
                    </div>
                </div>
            );
        }

        return (
            <div
                onClick={(e) => e.stopPropagation()}
                style={{ display: 'inline-flex', alignItems: 'center' }}
            >
                <button
                    type="button"
                    onClick={() => {
                        setEditingHoraId(c.id);
                        setEditingHoraValue(c.hora);
                    }}
                    title="Tocar para cambiar la hora"
                    style={{
                        fontWeight: 700,
                        color: '#f9fafb',
                        padding: isTablet ? '7px 11px' : '5px 9px',
                        borderRadius: '8px',
                        background: 'rgba(255,255,255,0.06)',
                        border: '1px dashed rgba(255,255,255,0.22)',
                        cursor: 'pointer',
                        fontSize: isTablet ? '13px' : '12px',
                    }}
                >
                    🕒 {c.hora} hs
                </button>
                {c.horaEsDefault && <InfoSignal color="#60a5fa" text={c.motivoHora} />}
            </div>
        );
    };

    const renderArticuloRefBlock = (ref: CambioArticuloRef, c: CambioPlanillaItem) => {
        const needsAction = ref.estadoMatch !== 'OK';
        return (
            <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                    <span
                        style={{
                            fontWeight: 800,
                            fontSize: isTablet ? '14px' : '13px',
                            color: needsAction ? '#fbbf24' : '#f9fafb',
                        }}
                    >
                        {ref.codigoCatalogo || ref.codigoSusana}
                    </span>
                    {ref.talle && <Badge color="#6366f1">T.{ref.talle}</Badge>}
                    {needsAction && (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                abrirAccionDesdeRefCambio(ref, c.maquina, c.area);
                            }}
                            style={{
                                background:
                                    ref.estadoMatch === 'SIN_MATCH'
                                        ? 'rgba(239, 68, 68, 0.2)'
                                        : 'rgba(245, 158, 11, 0.2)',
                                color: ref.estadoMatch === 'SIN_MATCH' ? '#fca5a5' : '#fde68a',
                                border: '1px solid rgba(245, 158, 11, 0.45)',
                                borderRadius: '6px',
                                padding: isTablet ? '4px 9px' : '2px 7px',
                                fontSize: isTablet ? '11px' : '10px',
                                fontWeight: 700,
                                cursor: 'pointer',
                            }}
                        >
                            {ref.estadoMatch === 'SIN_MATCH' ? '🔗 Matchear' : '🧩 Estructura'}
                        </button>
                    )}
                </div>
                <div style={{ fontSize: '12px', color: '#9ca3af', marginTop: '2px' }}>
                    {ref.color || ref.descripcion}
                    {ref.codigoCatalogo && ref.codigoCatalogo !== ref.codigoSusana
                        ? ` (PDF: ${ref.codigoSusana})`
                        : ''}
                </div>
            </div>
        );
    };

    return (
        <div
            style={{
                padding: isMobile ? '10px' : isTablet ? '14px 16px' : '20px',
                maxWidth: '1480px',
                margin: '0 auto',
            }}
        >
            {/* Input oculto para subir carpeta entera */}
            <input
                ref={folderInputRef}
                type="file"
                multiple
                // @ts-expect-error webkitdirectory es estándar en navegadores modernos
                webkitdirectory="true"
                directory="true"
                style={{ display: 'none' }}
                onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                        handleSelectFilesList(e.target.files);
                        e.target.value = '';
                    }
                }}
            />
            {/* Input oculto para subir PDFs sueltos */}
            <input
                ref={filesInputRef}
                type="file"
                multiple
                accept=".pdf,application/pdf"
                style={{ display: 'none' }}
                onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                        handleSelectFilesList(e.target.files);
                        e.target.value = '';
                    }
                }}
            />

            {/* BARRA SUPERIOR COMPACTA (pensada para aprovechar pantalla en tablet) */}
            <div
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '12px',
                    marginBottom: '14px',
                    padding: isTablet ? '12px 14px' : '14px 18px',
                    borderRadius: '14px',
                    background: 'rgba(17, 24, 39, 0.85)',
                    border: '1px solid rgba(255,255,255,0.1)',
                }}
            >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                        <h1
                            style={{
                                margin: 0,
                                fontSize: isMobile ? '17px' : '20px',
                                fontWeight: 800,
                                color: '#f9fafb',
                            }}
                        >
                            Producción del Día
                        </h1>
                        {activePlanilla && (
                            <span
                                style={{
                                    padding: '4px 10px',
                                    borderRadius: '999px',
                                    background: 'rgba(59, 130, 246, 0.18)',
                                    border: '1px solid rgba(59, 130, 246, 0.35)',
                                    color: '#93c5fd',
                                    fontSize: '12px',
                                    fontWeight: 700,
                                }}
                            >
                                📅 {fechaDiaFormateada} · {activePlanilla.resumenAlertas.totalMaquinasAsignadas} máq.
                            </span>
                        )}
                    </div>
                    <div style={{ fontSize: '12px', color: '#9ca3af' }}>
                        Hilado requerido, stock en picking y cambios de máquina con composición por docena.
                    </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <select
                        value={plantaSeleccionada}
                        onChange={(e) => {
                            setPlantaSeleccionada(e.target.value);
                            setLocalPlanilla(null);
                        }}
                        aria-label="Planta"
                        style={{
                            background: '#1f2937',
                            color: '#f9fafb',
                            border: '1px solid rgba(255,255,255,0.15)',
                            borderRadius: '10px',
                            padding: '8px 12px',
                            minHeight: '40px',
                            fontSize: '13px',
                            fontWeight: 600,
                            cursor: 'pointer',
                        }}
                    >
                        {plantasOpciones.map((p) => (
                            <option key={p.id || p.nombre} value={p.nombre}>
                                {p.nombre}
                            </option>
                        ))}
                    </select>

                    <select
                        value={sectorSeleccionado}
                        onChange={(e) => {
                            setSectorSeleccionado(e.target.value);
                            setLocalPlanilla(null);
                        }}
                        aria-label="Sector"
                        style={{
                            background: '#1f2937',
                            color: '#f9fafb',
                            border: '1px solid rgba(255,255,255,0.15)',
                            borderRadius: '10px',
                            padding: '8px 12px',
                            minHeight: '40px',
                            fontSize: '13px',
                            fontWeight: 600,
                            cursor: 'pointer',
                        }}
                    >
                        {sectoresOpciones.map((sec) => (
                            <option key={sec} value={sec}>
                                {sec === 'TEJEDURIA' ? 'Tejeduría' : sec}
                            </option>
                        ))}
                    </select>

                    <Btn
                        variant={showUploadPanel || !activePlanilla ? 'primary' : 'secondary'}
                        onClick={() => setShowUploadPanel((prev) => !prev)}
                        disabled={isUploading}
                    >
                        {isUploading ? '⏳ Procesando...' : showUploadPanel ? '✕ Ocultar carga' : '📁 Cargar PDFs'}
                    </Btn>

                    {activePlanilla && (
                        <Btn
                            variant="secondary"
                            onClick={() => refetchPlanilla()}
                            disabled={fetchingPlanilla}
                        >
                            {fetchingPlanilla ? '⏳' : '🔄'}
                        </Btn>
                    )}
                </div>
            </div>

            {/* ZONA DE CARGA DE PDFs (visible si no hay planilla cargada o si se tocó "Cargar PDFs") */}
            {(showUploadPanel || !activePlanilla || datesInStagedFiles.length > 1) && (
                <div
                    onDragOver={(e) => {
                        e.preventDefault();
                        setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                        e.preventDefault();
                        setIsDragging(false);
                        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                            handleSelectFilesList(e.dataTransfer.files);
                        }
                    }}
                    style={{
                        marginBottom: '16px',
                        padding: '18px 20px',
                        borderRadius: '14px',
                        border: isDragging
                            ? '2px dashed #60a5fa'
                            : '1px dashed rgba(255, 255, 255, 0.22)',
                        background: isDragging ? 'rgba(59, 130, 246, 0.12)' : 'rgba(255, 255, 255, 0.03)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                        gap: '14px',
                    }}
                >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '24px' }}>📂</span>
                        <div>
                            <div style={{ fontSize: '14px', fontWeight: 700, color: '#f3f4f6' }}>
                                {activePlanilla
                                    ? `Planilla actual: ${fechaDiaFormateada} (${activePlanilla.archivosProcesados?.length || 0} PDFs)`
                                    : 'Subí la carpeta o los PDFs del día para analizar hilado y cambios'}
                            </div>
                            <div style={{ fontSize: '12px', color: '#9ca3af' }}>
                                Áreas 1 a 5 · Turnos Mañana (M) y Noche (N) — {plantaSeleccionada} (
                                {sectorSeleccionado === 'TEJEDURIA' ? 'Tejeduría' : sectorSeleccionado})
                            </div>
                        </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <Btn
                            variant="primary"
                            onClick={() => folderInputRef.current?.click()}
                            disabled={isUploading}
                        >
                            📁 Subir Carpeta
                        </Btn>
                        <Btn
                            variant="secondary"
                            onClick={() => filesInputRef.current?.click()}
                            disabled={isUploading}
                        >
                            📄 Elegir PDFs
                        </Btn>
                    </div>

                    {datesInStagedFiles.length > 1 && (
                        <div
                            style={{
                                width: '100%',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '8px',
                                flexWrap: 'wrap',
                                paddingTop: '10px',
                                borderTop: '1px solid rgba(255,255,255,0.08)',
                            }}
                        >
                            <span style={{ fontSize: '12px', color: '#fbbf24', fontWeight: 700 }}>
                                La carpeta tiene {datesInStagedFiles.length} fechas. Elegí el día:
                            </span>
                            {datesInStagedFiles.map((d) => (
                                <Btn
                                    key={d}
                                    variant={selectedDateFromFiles === d ? 'primary' : 'secondary'}
                                    onClick={() => {
                                        setSelectedDateFromFiles(d);
                                        void submitFilesToBackend(stagedFiles, d);
                                    }}
                                    disabled={isUploading}
                                >
                                    📅 {d.replace('-', '/')}/{new Date().getFullYear()}
                                </Btn>
                            ))}
                        </div>
                    )}
                </div>
            )}

            {uploadError && (
                <div
                    style={{
                        marginBottom: '14px',
                        padding: '12px 16px',
                        borderRadius: '10px',
                        background: 'rgba(239, 68, 68, 0.12)',
                        border: '1px solid rgba(239, 68, 68, 0.35)',
                        color: '#fca5a5',
                        fontSize: '13px',
                        fontWeight: 600,
                    }}
                >
                    ⚠️ {uploadError}
                </div>
            )}

            {(loadingPlanilla || isUploading) && !activePlanilla && (
                <Card style={{ padding: '48px', textAlign: 'center' }}>
                    <Spinner />
                    <div style={{ marginTop: '12px', color: '#9ca3af', fontSize: '14px' }}>
                        Analizando planilla diaria, calculando cambios de máquina y explosión de hilado...
                    </div>
                </Card>
            )}

            {activePlanilla && (
                <>
                    {/* TARJETAS KPI TÁCTILES (2x2 en tablet/móvil, 4x1 en escritorio) */}
                    <div
                        style={{
                            display: 'grid',
                            gridTemplateColumns: isTablet ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)',
                            gap: isMobile ? '8px' : '12px',
                            marginBottom: '14px',
                        }}
                    >
                        <Card
                            onClick={() => {
                                setIsHiladoMinimized(false);
                                setOnlyMissingPicking(false);
                                hiladoSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }}
                            style={{
                                padding: isMobile ? '12px' : '14px 16px',
                                borderLeft: '4px solid #10b981',
                                cursor: 'pointer',
                            }}
                        >
                            <div
                                style={{
                                    fontSize: '11px',
                                    color: '#9ca3af',
                                    textTransform: 'uppercase',
                                    fontWeight: 700,
                                    display: 'flex',
                                    alignItems: 'center',
                                }}
                            >
                                Hilado del Día
                                <InfoSignal
                                    color="#10b981"
                                    text="Calculado sobre las 24 hs del día (restando tiempos de cambio) a un ritmo base de 0,8 docenas/hora."
                                />
                            </div>
                            <div
                                style={{
                                    fontSize: isMobile ? '18px' : '22px',
                                    fontWeight: 800,
                                    color: '#34d399',
                                    marginTop: '3px',
                                }}
                            >
                                {totalConos.toLocaleString('es-AR')} conos
                            </div>
                            <div style={{ fontSize: '12px', color: '#cbd5e1', marginTop: '2px' }}>
                                {totalKilosHilado.toLocaleString('es-AR', {
                                    minimumFractionDigits: 1,
                                    maximumFractionDigits: 1,
                                })}{' '}
                                kg · {listadoHilado.length} hilados
                            </div>
                        </Card>

                        <Card
                            onClick={() => {
                                setIsHiladoMinimized(false);
                                setOnlyMissingPicking(true);
                                hiladoSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }}
                            style={{
                                padding: isMobile ? '12px' : '14px 16px',
                                borderLeft: `4px solid ${faltantesPickingCount > 0 ? '#f59e0b' : '#3b82f6'}`,
                                cursor: 'pointer',
                            }}
                        >
                            <div style={{ fontSize: '11px', color: '#9ca3af', textTransform: 'uppercase', fontWeight: 700 }}>
                                Reponer en Picking
                            </div>
                            <div
                                style={{
                                    fontSize: isMobile ? '18px' : '22px',
                                    fontWeight: 800,
                                    color: faltantesPickingCount > 0 ? '#fbbf24' : '#60a5fa',
                                    marginTop: '3px',
                                }}
                            >
                                {faltantesPickingCount} hilado{faltantesPickingCount === 1 ? '' : 's'}
                            </div>
                            <div style={{ fontSize: '12px', color: '#9ca3af', marginTop: '2px' }}>
                                {faltantesPickingCount > 0 ? 'Tocar para filtrar faltantes' : 'Picking cubierto'}
                            </div>
                        </Card>

                        <Card
                            onClick={() => {
                                setIsCambiosMinimized(false);
                                cambiosSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                            }}
                            style={{
                                padding: isMobile ? '12px' : '14px 16px',
                                borderLeft: '4px solid #60a5fa',
                                cursor: 'pointer',
                            }}
                        >
                            <div style={{ fontSize: '11px', color: '#9ca3af', textTransform: 'uppercase', fontWeight: 700 }}>
                                Cambios de Máquina
                            </div>
                            <div
                                style={{
                                    fontSize: isMobile ? '18px' : '22px',
                                    fontWeight: 800,
                                    color: '#60a5fa',
                                    marginTop: '3px',
                                }}
                            >
                                {listadoCambios.length} cambios
                            </div>
                            <div style={{ fontSize: '12px', color: '#9ca3af', marginTop: '2px' }}>
                                {cambiosHechosCount > 0
                                    ? `${cambiosHechosCount} de ${listadoCambios.length} marcados hechos`
                                    : 'Tocá uno para ver hilados/doc.'}
                            </div>
                        </Card>

                        <Card
                            onClick={() => {
                                if (pendientes.length > 0) setShowPendientesPanel((prev) => !prev);
                            }}
                            style={{
                                padding: isMobile ? '12px' : '14px 16px',
                                borderLeft: `4px solid ${pendientes.length > 0 ? '#ef4444' : '#10b981'}`,
                                cursor: pendientes.length > 0 ? 'pointer' : 'default',
                            }}
                        >
                            <div style={{ fontSize: '11px', color: '#9ca3af', textTransform: 'uppercase', fontWeight: 700 }}>
                                Cobertura Catálogo
                            </div>
                            <div
                                style={{
                                    fontSize: isMobile ? '18px' : '22px',
                                    fontWeight: 800,
                                    color: pendientes.length > 0 ? '#f87171' : '#34d399',
                                    marginTop: '3px',
                                }}
                            >
                                {pendientes.length === 0 ? '100% OK' : `${pendientes.length} pendientes`}
                            </div>
                            <div style={{ fontSize: '12px', color: '#9ca3af', marginTop: '2px' }}>
                                {pendientes.length > 0
                                    ? showPendientesPanel
                                        ? 'Tocar para ocultar'
                                        : 'Tocar para resolver'
                                    : 'Todos matcheados'}
                            </div>
                        </Card>
                    </div>

                    {/* BARRA COMPACTA DE PENDIENTES (desplegable para no robar pantalla en tablet) */}
                    {pendientes.length > 0 && (
                        <Card
                            style={{
                                marginBottom: '16px',
                                padding: '12px 16px',
                                background: 'rgba(245, 158, 11, 0.08)',
                                border: '1px solid rgba(245, 158, 11, 0.32)',
                            }}
                        >
                            <div
                                onClick={() => setShowPendientesPanel((prev) => !prev)}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '10px',
                                    flexWrap: 'wrap',
                                    cursor: 'pointer',
                                }}
                            >
                                <div>
                                    <div style={{ fontSize: '14px', fontWeight: 800, color: '#fbbf24' }}>
                                        ⚡ {pendientes.length} artículo{pendientes.length === 1 ? '' : 's'} pendiente
                                        {pendientes.length === 1 ? '' : 's'} de matcheo o estructura
                                    </div>
                                    <div style={{ fontSize: '12px', color: '#d1d5db' }}>
                                        {showPendientesPanel
                                            ? 'Tocá cualquier artículo para vincularlo o cargarle su estructura.'
                                            : 'Tocá acá para desplegar y completar los artículos faltantes.'}
                                    </div>
                                </div>
                                <Btn
                                    variant="secondary"
                                    onClick={(e: any) => {
                                        e?.stopPropagation?.();
                                        setShowPendientesPanel((prev) => !prev);
                                    }}
                                >
                                    {showPendientesPanel ? '▾ Ocultar' : `▸ Resolver (${pendientes.length})`}
                                </Btn>
                            </div>

                            {showPendientesPanel && (
                                <div
                                    style={{
                                        marginTop: '12px',
                                        display: 'grid',
                                        gridTemplateColumns: isMobile ? '1fr' : 'repeat(auto-fill, minmax(300px, 1fr))',
                                        gap: '10px',
                                    }}
                                >
                                    {pendientes.map((p) => {
                                        const isSinMatch = p.estado === 'SIN_MATCH';
                                        const isSinEst = p.estado === 'SIN_ESTRUCTURA';
                                        return (
                                            <div
                                                key={p.key}
                                                onClick={() => abrirAccionPendiente(p)}
                                                style={{
                                                    padding: '12px',
                                                    borderRadius: '10px',
                                                    background: 'rgba(17, 24, 39, 0.85)',
                                                    border: `1px solid ${
                                                        isSinMatch
                                                            ? 'rgba(239, 68, 68, 0.45)'
                                                            : 'rgba(245, 158, 11, 0.45)'
                                                    }`,
                                                    cursor: 'pointer',
                                                    display: 'flex',
                                                    flexDirection: 'column',
                                                    gap: '6px',
                                                }}
                                            >
                                                <div
                                                    style={{
                                                        display: 'flex',
                                                        justifyContent: 'space-between',
                                                        alignItems: 'flex-start',
                                                        gap: '8px',
                                                    }}
                                                >
                                                    <div>
                                                        <div style={{ fontSize: '14px', fontWeight: 800, color: '#f9fafb' }}>
                                                            {p.codigoSusana}
                                                        </div>
                                                        <div style={{ fontSize: '11px', color: '#9ca3af' }}>
                                                            {p.descripcionPdf || 'Sin descripción'}{' '}
                                                            {p.talle ? `· T.${p.talle}` : ''}{' '}
                                                            {p.color ? `· ${p.color}` : ''}
                                                        </div>
                                                    </div>
                                                    <Badge color={isSinMatch ? '#ef4444' : '#f59e0b'}>
                                                        {isSinMatch
                                                            ? 'SIN MATCH'
                                                            : isSinEst
                                                              ? 'SIN ESTRUCTURA'
                                                              : 'FALTA EQUIV.'}
                                                    </Badge>
                                                </div>
                                                <div
                                                    style={{
                                                        display: 'flex',
                                                        justifyContent: 'space-between',
                                                        alignItems: 'center',
                                                        fontSize: '12px',
                                                    }}
                                                >
                                                    <span style={{ color: '#9ca3af' }}>
                                                        Máq: {p.maquinas.map((m) => `M${m}`).join(', ')}
                                                    </span>
                                                    <span style={{ color: '#60a5fa', fontWeight: 700 }}>
                                                        {isSinMatch
                                                            ? '🔗 Matchear →'
                                                            : `🧩 Completar (${p.articuloMatcheado?.codigo}) →`}
                                                    </span>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </Card>
                    )}

                    {/* =====================================================================
                        LISTADO 1: HILADO DEL DÍA (Minimizable + Tarjetas en Tablet + Tabla en PC)
                       ===================================================================== */}
                    <div ref={hiladoSectionRef}>
                        <Card style={{ marginBottom: '20px', padding: isTablet ? '14px' : '18px' }}>
                            <div
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    flexWrap: 'wrap',
                                    gap: '10px',
                                    marginBottom: isHiladoMinimized ? '0' : '14px',
                                }}
                            >
                                <div
                                    onClick={() => setIsHiladoMinimized((prev) => !prev)}
                                    style={{ cursor: 'pointer', userSelect: 'none' }}
                                >
                                    <h2
                                        style={{
                                            margin: 0,
                                            fontSize: isTablet ? '17px' : '18px',
                                            fontWeight: 800,
                                            color: '#f9fafb',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '8px',
                                        }}
                                    >
                                        <span style={{ color: '#60a5fa', fontSize: '15px' }}>
                                            {isHiladoMinimized ? '▸' : '▾'}
                                        </span>
                                        1. Listado de Hilado del Día ({filteredHilado.length})
                                    </h2>
                                    <div style={{ fontSize: '12px', color: '#9ca3af', marginTop: '2px' }}>
                                        {isHiladoMinimized
                                            ? `Minimizado · ${totalConos.toLocaleString('es-AR')} conos (${totalKilosHilado.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} kg)`
                                            : 'Tocá un hilado para ver qué artículos y máquinas lo consumen. Stock excluye Pilar.'}
                                    </div>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                    {!isHiladoMinimized && (
                                        <Btn
                                            variant="secondary"
                                            onClick={() =>
                                                exportListadoHiladoDiaToExcel(
                                                    filteredHilado,
                                                    `hilado_dia_${activePlanilla.fechas?.[0] || 'planilla'}.xlsx`,
                                                )
                                            }
                                        >
                                            📥 Excel
                                        </Btn>
                                    )}
                                    <Btn
                                        variant="secondary"
                                        onClick={() => setIsHiladoMinimized((prev) => !prev)}
                                    >
                                        {isHiladoMinimized ? '▸ Expandir' : '▾ Minimizar'}
                                    </Btn>
                                </div>
                            </div>

                            {!isHiladoMinimized && (
                                <>
                                    {/* Barra táctil de chips de material + faltantes picking + búsqueda */}
                                    <div
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            flexWrap: 'wrap',
                                            gap: '10px',
                                            marginBottom: '14px',
                                        }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                            {MATERIAL_CHIPS.map((chip) => (
                                                <button
                                                    key={chip.value}
                                                    type="button"
                                                    onClick={() => setFilterTipoHilado(chip.value)}
                                                    style={chipStyle(filterTipoHilado === chip.value, '#3b82f6')}
                                                >
                                                    {chip.label}
                                                </button>
                                            ))}
                                            <button
                                                type="button"
                                                onClick={() => setOnlyMissingPicking((prev) => !prev)}
                                                style={chipStyle(onlyMissingPicking, '#f59e0b')}
                                            >
                                                ⚠️ Solo falta en picking ({faltantesPickingCount})
                                            </button>
                                        </div>

                                        <div style={{ width: isMobile ? '100%' : '250px' }}>
                                            <Input
                                                placeholder="Buscar hilado, posición o máquina..."
                                                value={searchHilado}
                                                onChange={(val) => setSearchHilado(val)}
                                            />
                                        </div>
                                    </div>

                                    {filteredHilado.length === 0 ? (
                                        <div
                                            style={{
                                                padding: '28px',
                                                textAlign: 'center',
                                                color: '#9ca3af',
                                                fontSize: '13px',
                                            }}
                                        >
                                            No hay hilados para mostrar con ese filtro.
                                        </div>
                                    ) : isTablet ? (
                                        /* VISTA TABLET / MÓVIL: Tarjetas táctiles sin scroll horizontal */
                                        <div
                                            style={{
                                                display: 'grid',
                                                gridTemplateColumns: isMobile ? '1fr' : 'repeat(2, 1fr)',
                                                gap: '10px',
                                            }}
                                        >
                                            {filteredHilado.map((h) => {
                                                const isExpanded = expandedHiladoId === h.id;
                                                const faltaEnPicking = h.stockPickingKg < h.kilosPedido;
                                                const faltaEnStockTotal = h.stockTotalKg < h.kilosPedido;
                                                const statusColor = faltaEnStockTotal
                                                    ? '#ef4444'
                                                    : faltaEnPicking
                                                      ? '#f59e0b'
                                                      : '#10b981';

                                                return (
                                                    <div
                                                        key={h.id}
                                                        onClick={() => setExpandedHiladoId(isExpanded ? null : h.id)}
                                                        style={{
                                                            borderRadius: '12px',
                                                            padding: '13px 14px',
                                                            background: isExpanded
                                                                ? 'rgba(59, 130, 246, 0.1)'
                                                                : 'rgba(15, 23, 42, 0.72)',
                                                            border: isExpanded
                                                                ? '1px solid rgba(96, 165, 250, 0.5)'
                                                                : '1px solid rgba(255,255,255,0.09)',
                                                            borderLeft: `4px solid ${statusColor}`,
                                                            cursor: 'pointer',
                                                            display: 'flex',
                                                            flexDirection: 'column',
                                                            gap: '10px',
                                                        }}
                                                    >
                                                        {/* Cabecera: Código + Conos destacados */}
                                                        <div
                                                            style={{
                                                                display: 'flex',
                                                                justifyContent: 'space-between',
                                                                alignItems: 'flex-start',
                                                                gap: '10px',
                                                            }}
                                                        >
                                                            <div style={{ minWidth: 0 }}>
                                                                <div
                                                                    style={{
                                                                        display: 'flex',
                                                                        alignItems: 'center',
                                                                        gap: '6px',
                                                                        flexWrap: 'wrap',
                                                                    }}
                                                                >
                                                                    <span
                                                                        style={{
                                                                            fontWeight: 800,
                                                                            fontSize: '15px',
                                                                            color: '#f9fafb',
                                                                        }}
                                                                    >
                                                                        {isExpanded ? '▾' : '▸'} {h.codigoHilado}
                                                                    </span>
                                                                    <Badge color="#3b82f6">{h.categoria}</Badge>
                                                                </div>
                                                                <div
                                                                    style={{
                                                                        fontSize: '12px',
                                                                        color: '#9ca3af',
                                                                        marginTop: '2px',
                                                                    }}
                                                                >
                                                                    {h.descripcionHilado} · {h.maquinasCount} máq.
                                                                </div>
                                                            </div>

                                                            <div style={{ textAlign: 'right', flexShrink: 0 }}>
                                                                <div
                                                                    style={{
                                                                        fontSize: '16px',
                                                                        fontWeight: 900,
                                                                        color: '#fbbf24',
                                                                        display: 'inline-flex',
                                                                        alignItems: 'center',
                                                                    }}
                                                                >
                                                                    {h.conos} conos
                                                                    {h.pesoConoEsEstimado && (
                                                                        <InfoSignal
                                                                            color="#f59e0b"
                                                                            text={h.motivoPesoCono}
                                                                        />
                                                                    )}
                                                                </div>
                                                                <div
                                                                    style={{
                                                                        fontSize: '12px',
                                                                        fontWeight: 700,
                                                                        color: '#e5e7eb',
                                                                    }}
                                                                >
                                                                    {h.kilosPedido.toLocaleString('es-AR', {
                                                                        minimumFractionDigits: 1,
                                                                        maximumFractionDigits: 2,
                                                                    })}{' '}
                                                                    kg
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* 3 cajas de stock y ubicación */}
                                                        <div
                                                            style={{
                                                                display: 'grid',
                                                                gridTemplateColumns: 'repeat(3, 1fr)',
                                                                gap: '6px',
                                                                padding: '8px',
                                                                borderRadius: '8px',
                                                                background: 'rgba(255,255,255,0.03)',
                                                            }}
                                                        >
                                                            <div>
                                                                <div style={{ fontSize: '10px', color: '#9ca3af' }}>
                                                                    STOCK DEP.
                                                                </div>
                                                                <div
                                                                    style={{
                                                                        fontSize: '13px',
                                                                        fontWeight: 800,
                                                                        color: faltaEnStockTotal
                                                                            ? '#f87171'
                                                                            : '#34d399',
                                                                    }}
                                                                >
                                                                    {h.stockTotalKg.toLocaleString('es-AR', {
                                                                        maximumFractionDigits: 1,
                                                                    })}{' '}
                                                                    kg
                                                                </div>
                                                            </div>
                                                            <div>
                                                                <div style={{ fontSize: '10px', color: '#9ca3af' }}>
                                                                    EN PICKING
                                                                </div>
                                                                <div
                                                                    style={{
                                                                        fontSize: '13px',
                                                                        fontWeight: 800,
                                                                        color: faltaEnPicking ? '#fbbf24' : '#60a5fa',
                                                                    }}
                                                                >
                                                                    {h.stockPickingKg.toLocaleString('es-AR', {
                                                                        maximumFractionDigits: 1,
                                                                    })}{' '}
                                                                    kg
                                                                </div>
                                                            </div>
                                                            <div>
                                                                <div style={{ fontSize: '10px', color: '#9ca3af' }}>
                                                                    POSICIÓN
                                                                </div>
                                                                <div
                                                                    style={{
                                                                        fontSize: '12px',
                                                                        fontWeight: 700,
                                                                        color: '#e5e7eb',
                                                                    }}
                                                                >
                                                                    {h.posicionesPicking.length > 0
                                                                        ? h.posicionesPicking.slice(0, 2).join(', ')
                                                                        : '—'}
                                                                </div>
                                                            </div>
                                                        </div>

                                                        {/* Desglose expandido por artículos */}
                                                        {isExpanded && (
                                                            <div
                                                                style={{
                                                                    paddingTop: '8px',
                                                                    borderTop: '1px solid rgba(255,255,255,0.08)',
                                                                }}
                                                            >
                                                                <div
                                                                    style={{
                                                                        fontSize: '11px',
                                                                        color: '#9ca3af',
                                                                        marginBottom: '6px',
                                                                        fontWeight: 700,
                                                                    }}
                                                                >
                                                                    Máquinas: {h.maquinas.map((m) => `M${m}`).join(', ')}
                                                                </div>
                                                                <div
                                                                    style={{
                                                                        display: 'flex',
                                                                        flexWrap: 'wrap',
                                                                        gap: '6px',
                                                                    }}
                                                                >
                                                                    {h.articulosDetalle.map((ad) => (
                                                                        <div
                                                                            key={ad.codigoArticulo}
                                                                            style={{
                                                                                padding: '5px 8px',
                                                                                borderRadius: '6px',
                                                                                background: 'rgba(255,255,255,0.05)',
                                                                                fontSize: '11px',
                                                                                color: '#d1d5db',
                                                                            }}
                                                                        >
                                                                            <strong style={{ color: '#f9fafb' }}>
                                                                                {ad.codigoArticulo}
                                                                            </strong>{' '}
                                                                            · {ad.kilos} kg ({ad.docenas} doc)
                                                                        </div>
                                                                    ))}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        /* VISTA ESCRITORIO: Tabla completa */
                                        <div style={{ overflowX: 'auto' }}>
                                            <table
                                                style={{
                                                    width: '100%',
                                                    borderCollapse: 'collapse',
                                                    fontSize: '13px',
                                                }}
                                            >
                                                <thead>
                                                    <tr
                                                        style={{
                                                            borderBottom: '1px solid rgba(255,255,255,0.12)',
                                                            textAlign: 'left',
                                                            color: '#9ca3af',
                                                            fontSize: '11px',
                                                            textTransform: 'uppercase',
                                                        }}
                                                    >
                                                        <th style={{ padding: '10px 12px' }}>Hilado</th>
                                                        <th style={{ padding: '10px 12px', textAlign: 'right' }}>
                                                            Kilos del Pedido
                                                        </th>
                                                        <th style={{ padding: '10px 12px', textAlign: 'right' }}>
                                                            Conos Correspondientes
                                                        </th>
                                                        <th style={{ padding: '10px 12px', textAlign: 'right' }}>
                                                            En Stock (Depósito)
                                                        </th>
                                                        <th style={{ padding: '10px 12px', textAlign: 'right' }}>
                                                            En Pasillo de Picking
                                                        </th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {filteredHilado.map((h) => {
                                                        const isExpanded = expandedHiladoId === h.id;
                                                        const faltaEnPicking = h.stockPickingKg < h.kilosPedido;
                                                        const faltaEnStockTotal = h.stockTotalKg < h.kilosPedido;

                                                        return (
                                                            <React.Fragment key={h.id}>
                                                                <tr
                                                                    onClick={() =>
                                                                        setExpandedHiladoId(isExpanded ? null : h.id)
                                                                    }
                                                                    style={{
                                                                        borderBottom:
                                                                            '1px solid rgba(255,255,255,0.06)',
                                                                        cursor: 'pointer',
                                                                        background: isExpanded
                                                                            ? 'rgba(59, 130, 246, 0.08)'
                                                                            : 'transparent',
                                                                    }}
                                                                >
                                                                    <td style={{ padding: '11px 12px' }}>
                                                                        <div
                                                                            style={{
                                                                                display: 'flex',
                                                                                alignItems: 'center',
                                                                                gap: '8px',
                                                                                flexWrap: 'wrap',
                                                                            }}
                                                                        >
                                                                            <span
                                                                                style={{
                                                                                    fontWeight: 700,
                                                                                    color: '#f9fafb',
                                                                                }}
                                                                            >
                                                                                {isExpanded ? '▾' : '▸'}{' '}
                                                                                {h.codigoHilado}
                                                                            </span>
                                                                            <Badge
                                                                                color={
                                                                                    h.tipoMaterialCono === 'ALGODON'
                                                                                        ? '#3b82f6'
                                                                                        : h.tipoMaterialCono === 'NYLON'
                                                                                          ? '#8b5cf6'
                                                                                          : h.tipoMaterialCono ===
                                                                                              'LYCRA'
                                                                                            ? '#ec4899'
                                                                                            : h.tipoMaterialCono ===
                                                                                                'GOMA'
                                                                                              ? '#10b981'
                                                                                              : '#6b7280'
                                                                                }
                                                                            >
                                                                                {h.categoria}
                                                                            </Badge>
                                                                            {h.sinEquivalenciaItem && (
                                                                                <Badge color="#f59e0b">
                                                                                    Sin ítem vinculado
                                                                                </Badge>
                                                                            )}
                                                                        </div>
                                                                        <div
                                                                            style={{
                                                                                fontSize: '11px',
                                                                                color: '#9ca3af',
                                                                                marginTop: '2px',
                                                                            }}
                                                                        >
                                                                            {h.descripcionHilado} · {h.maquinasCount}{' '}
                                                                            máq.
                                                                        </div>
                                                                    </td>

                                                                    <td
                                                                        style={{
                                                                            padding: '11px 12px',
                                                                            textAlign: 'right',
                                                                            fontWeight: 800,
                                                                            color: '#f9fafb',
                                                                        }}
                                                                    >
                                                                        {h.kilosPedido.toLocaleString('es-AR', {
                                                                            minimumFractionDigits: 2,
                                                                            maximumFractionDigits: 2,
                                                                        })}{' '}
                                                                        kg
                                                                    </td>

                                                                    <td
                                                                        style={{
                                                                            padding: '11px 12px',
                                                                            textAlign: 'right',
                                                                        }}
                                                                    >
                                                                        <div
                                                                            style={{
                                                                                display: 'inline-flex',
                                                                                alignItems: 'center',
                                                                                justifyContent: 'flex-end',
                                                                                fontWeight: 800,
                                                                                color: '#fbbf24',
                                                                            }}
                                                                        >
                                                                            {h.conos} conos
                                                                            {h.pesoConoEsEstimado && (
                                                                                <InfoSignal
                                                                                    color="#f59e0b"
                                                                                    text={h.motivoPesoCono}
                                                                                />
                                                                            )}
                                                                        </div>
                                                                        <div
                                                                            style={{
                                                                                fontSize: '10px',
                                                                                color: '#9ca3af',
                                                                            }}
                                                                        >
                                                                            ({h.pesoConoKg} kg/cono)
                                                                        </div>
                                                                    </td>

                                                                    <td
                                                                        style={{
                                                                            padding: '11px 12px',
                                                                            textAlign: 'right',
                                                                            fontWeight: 700,
                                                                            color: faltaEnStockTotal
                                                                                ? '#f87171'
                                                                                : '#34d399',
                                                                        }}
                                                                    >
                                                                        {h.stockTotalKg.toLocaleString('es-AR', {
                                                                            minimumFractionDigits: 1,
                                                                            maximumFractionDigits: 2,
                                                                        })}{' '}
                                                                        kg
                                                                    </td>

                                                                    <td
                                                                        style={{
                                                                            padding: '11px 12px',
                                                                            textAlign: 'right',
                                                                        }}
                                                                    >
                                                                        <div
                                                                            style={{
                                                                                fontWeight: 700,
                                                                                color: faltaEnPicking
                                                                                    ? '#fbbf24'
                                                                                    : '#60a5fa',
                                                                            }}
                                                                        >
                                                                            {h.stockPickingKg.toLocaleString('es-AR', {
                                                                                minimumFractionDigits: 1,
                                                                                maximumFractionDigits: 2,
                                                                            })}{' '}
                                                                            kg
                                                                        </div>
                                                                        {h.posicionesPicking.length > 0 && (
                                                                            <div
                                                                                style={{
                                                                                    fontSize: '10px',
                                                                                    color: '#9ca3af',
                                                                                }}
                                                                            >
                                                                                Pos:{' '}
                                                                                {h.posicionesPicking
                                                                                    .slice(0, 3)
                                                                                    .join(', ')}
                                                                            </div>
                                                                        )}
                                                                    </td>
                                                                </tr>

                                                                {isExpanded && (
                                                                    <tr
                                                                        style={{
                                                                            background: 'rgba(17, 24, 39, 0.65)',
                                                                        }}
                                                                    >
                                                                        <td
                                                                            colSpan={5}
                                                                            style={{ padding: '10px 16px' }}
                                                                        >
                                                                            <div
                                                                                style={{
                                                                                    fontSize: '11px',
                                                                                    color: '#9ca3af',
                                                                                    marginBottom: '6px',
                                                                                    fontWeight: 700,
                                                                                }}
                                                                            >
                                                                                Artículos en máquina que usan{' '}
                                                                                {h.codigoHilado} (Máquinas:{' '}
                                                                                {h.maquinas
                                                                                    .map((m) => `M${m}`)
                                                                                    .join(', ')}
                                                                                ):
                                                                            </div>
                                                                            <div
                                                                                style={{
                                                                                    display: 'flex',
                                                                                    flexWrap: 'wrap',
                                                                                    gap: '8px',
                                                                                }}
                                                                            >
                                                                                {h.articulosDetalle.map((ad) => (
                                                                                    <div
                                                                                        key={ad.codigoArticulo}
                                                                                        style={{
                                                                                            padding: '6px 10px',
                                                                                            borderRadius: '6px',
                                                                                            background:
                                                                                                'rgba(255,255,255,0.04)',
                                                                                            border: '1px solid rgba(255,255,255,0.08)',
                                                                                            fontSize: '11px',
                                                                                        }}
                                                                                    >
                                                                                        <strong
                                                                                            style={{
                                                                                                color: '#e5e7eb',
                                                                                            }}
                                                                                        >
                                                                                            {ad.codigoArticulo}
                                                                                        </strong>{' '}
                                                                                        · {ad.kilos} kg ({ad.docenas}{' '}
                                                                                        doc en {ad.horasTejido}h) ·
                                                                                        Máq:{' '}
                                                                                        {ad.maquinas
                                                                                            .map((m) => `M${m}`)
                                                                                            .join(', ')}
                                                                                    </div>
                                                                                ))}
                                                                            </div>
                                                                        </td>
                                                                    </tr>
                                                                )}
                                                            </React.Fragment>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}
                                </>
                            )}
                        </Card>
                    </div>

                    {/* =====================================================================
                        LISTADO 2: CAMBIOS DE MÁQUINA (Minimizable + Expandible + Tablet Cards)
                       ===================================================================== */}
                    <div ref={cambiosSectionRef}>
                        <Card style={{ marginBottom: '20px', padding: isTablet ? '14px' : '18px' }}>
                            <div
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    flexWrap: 'wrap',
                                    gap: '10px',
                                    marginBottom: isCambiosMinimized ? '0' : '14px',
                                }}
                            >
                                <div
                                    onClick={() => setIsCambiosMinimized((prev) => !prev)}
                                    style={{ cursor: 'pointer', userSelect: 'none' }}
                                >
                                    <h2
                                        style={{
                                            margin: 0,
                                            fontSize: isTablet ? '17px' : '18px',
                                            fontWeight: 800,
                                            color: '#f9fafb',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '8px',
                                        }}
                                    >
                                        <span style={{ color: '#60a5fa', fontSize: '15px' }}>
                                            {isCambiosMinimized ? '▸' : '▾'}
                                        </span>
                                        2. Listado de Cambios de Máquina ({filteredCambios.length})
                                    </h2>
                                    <div style={{ fontSize: '12px', color: '#9ca3af', marginTop: '2px' }}>
                                        {isCambiosMinimized
                                            ? `Minimizado · ${listadoCambios.length} cambios (${cambiosHechosCount} hechos)`
                                            : 'Tocá cualquier cambio para expandir y ver qué hilados salen, se mantienen o entran (composición por docena).'}
                                    </div>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                    {!isCambiosMinimized && (
                                        <Btn
                                            variant="secondary"
                                            onClick={() =>
                                                exportListadoCambiosDiaToExcel(
                                                    filteredCambios,
                                                    `cambios_dia_${activePlanilla.fechas?.[0] || 'planilla'}.xlsx`,
                                                )
                                            }
                                        >
                                            📥 Excel
                                        </Btn>
                                    )}
                                    <Btn
                                        variant="secondary"
                                        onClick={() => setIsCambiosMinimized((prev) => !prev)}
                                    >
                                        {isCambiosMinimized ? '▸ Expandir' : '▾ Minimizar'}
                                    </Btn>
                                </div>
                            </div>

                            {!isCambiosMinimized && (
                                <>
                                    {/* Chips táctiles de Área + Ordenamiento + Buscador */}
                                    <div
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            flexWrap: 'wrap',
                                            gap: '10px',
                                            marginBottom: '14px',
                                        }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                            <button
                                                type="button"
                                                onClick={() => handleChangeAreaFilter('TODAS')}
                                                style={chipStyle(filterAreaCambio === 'TODAS', '#3b82f6')}
                                            >
                                                Todas las áreas
                                            </button>
                                            {areasDisponibles.map((a) => (
                                                <button
                                                    key={a}
                                                    type="button"
                                                    onClick={() => handleChangeAreaFilter(a)}
                                                    style={chipStyle(filterAreaCambio === a, '#3b82f6')}
                                                >
                                                    Área {a}
                                                </button>
                                            ))}
                                        </div>

                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setSortCambiosBy((prev) =>
                                                        prev === 'MAQUINA' ? 'HORA' : 'MAQUINA',
                                                    )
                                                }
                                                style={chipStyle(sortCambiosBy === 'HORA', '#8b5cf6')}
                                            >
                                                ↕ Orden: {sortCambiosBy === 'HORA' ? 'Por Hora' : 'Por Máquina'}
                                            </button>
                                            <div style={{ width: isMobile ? '100%' : '230px' }}>
                                                <Input
                                                    placeholder="Buscar máquina o artículo..."
                                                    value={searchCambios}
                                                    onChange={(val) => setSearchCambios(val)}
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {filteredCambios.length === 0 ? (
                                        <div
                                            style={{
                                                padding: '28px',
                                                textAlign: 'center',
                                                color: '#9ca3af',
                                                fontSize: '13px',
                                            }}
                                        >
                                            No se detectaron cambios de artículo para ese filtro.
                                        </div>
                                    ) : isTablet ? (
                                        /* VISTA TABLET / MÓVIL: Tarjetas táctiles de cambio */
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                            {filteredCambios.map((c) => {
                                                const isExpanded = expandedCambioId === c.id;
                                                const isHecho = Boolean(cambiosHechos[c.id]);

                                                return (
                                                    <div
                                                        key={c.id}
                                                        onClick={() =>
                                                            setExpandedCambioId(isExpanded ? null : c.id)
                                                        }
                                                        style={{
                                                            borderRadius: '14px',
                                                            padding: '14px',
                                                            background: isExpanded
                                                                ? 'rgba(30, 58, 138, 0.22)'
                                                                : isHecho
                                                                  ? 'rgba(16, 185, 129, 0.06)'
                                                                  : 'rgba(15, 23, 42, 0.75)',
                                                            border: isExpanded
                                                                ? '1px solid rgba(96, 165, 250, 0.55)'
                                                                : isHecho
                                                                  ? '1px solid rgba(16, 185, 129, 0.35)'
                                                                  : '1px solid rgba(255,255,255,0.1)',
                                                            cursor: 'pointer',
                                                            display: 'flex',
                                                            flexDirection: 'column',
                                                            gap: '12px',
                                                        }}
                                                    >
                                                        {/* Fila superior: Máquina + Hora + Tipo + Estado hecho */}
                                                        <div
                                                            style={{
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'space-between',
                                                                gap: '10px',
                                                                flexWrap: 'wrap',
                                                            }}
                                                        >
                                                            <div
                                                                style={{
                                                                    display: 'flex',
                                                                    alignItems: 'center',
                                                                    gap: '10px',
                                                                    flexWrap: 'wrap',
                                                                }}
                                                            >
                                                                <span
                                                                    style={{
                                                                        fontSize: '16px',
                                                                        fontWeight: 900,
                                                                        color: '#60a5fa',
                                                                    }}
                                                                >
                                                                    {isExpanded ? '▾' : '▸'} Máq #{c.maquina}
                                                                </span>
                                                                <span style={{ fontSize: '12px', color: '#9ca3af' }}>
                                                                    Área {c.area || '-'} ·{' '}
                                                                    {c.turno === 'N' ? 'Noche' : 'Mañana'}
                                                                </span>
                                                                <Badge color={getTipoCambioColor(c.tipoCambio)}>
                                                                    {c.tipoCambio}
                                                                </Badge>
                                                                <span
                                                                    style={{
                                                                        fontSize: '12px',
                                                                        fontWeight: 800,
                                                                        color: '#fbbf24',
                                                                    }}
                                                                >
                                                                    ⏱ {c.duracionTexto}
                                                                </span>
                                                            </div>

                                                            <div
                                                                style={{
                                                                    display: 'flex',
                                                                    alignItems: 'center',
                                                                    gap: '8px',
                                                                    flexWrap: 'wrap',
                                                                }}
                                                            >
                                                                {renderHoraControl(c)}
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        toggleCambioHecho(c.id);
                                                                    }}
                                                                    style={{
                                                                        padding: '7px 12px',
                                                                        borderRadius: '8px',
                                                                        border: isHecho
                                                                            ? '1px solid rgba(16, 185, 129, 0.5)'
                                                                            : '1px solid rgba(255,255,255,0.16)',
                                                                        background: isHecho
                                                                            ? 'rgba(16, 185, 129, 0.22)'
                                                                            : 'rgba(255,255,255,0.05)',
                                                                        color: isHecho ? '#6ee7b7' : '#cbd5e1',
                                                                        fontSize: '12px',
                                                                        fontWeight: 700,
                                                                        cursor: 'pointer',
                                                                    }}
                                                                >
                                                                    {isHecho ? '✓ Hecho' : '○ Pendiente'}
                                                                </button>
                                                            </div>
                                                        </div>

                                                        {/* Flujo visual SALE → ENTRA */}
                                                        <div
                                                            style={{
                                                                display: 'grid',
                                                                gridTemplateColumns: isMobile ? '1fr' : '1fr auto 1fr',
                                                                alignItems: 'center',
                                                                gap: '10px',
                                                                padding: '10px 12px',
                                                                borderRadius: '10px',
                                                                background: 'rgba(2, 6, 23, 0.45)',
                                                            }}
                                                        >
                                                            <div>
                                                                <div
                                                                    style={{
                                                                        fontSize: '10px',
                                                                        fontWeight: 800,
                                                                        color: '#f87171',
                                                                        textTransform: 'uppercase',
                                                                        marginBottom: '2px',
                                                                    }}
                                                                >
                                                                    Sale (Estaba)
                                                                </div>
                                                                {renderArticuloRefBlock(c.articuloSaliente, c)}
                                                            </div>

                                                            <div
                                                                style={{
                                                                    fontSize: '18px',
                                                                    color: '#60a5fa',
                                                                    fontWeight: 800,
                                                                    textAlign: 'center',
                                                                }}
                                                            >
                                                                {isMobile ? '↓' : '→'}
                                                            </div>

                                                            <div>
                                                                <div
                                                                    style={{
                                                                        fontSize: '10px',
                                                                        fontWeight: 800,
                                                                        color: '#34d399',
                                                                        textTransform: 'uppercase',
                                                                        marginBottom: '2px',
                                                                    }}
                                                                >
                                                                    Entra (Nueva)
                                                                </div>
                                                                {renderArticuloRefBlock(c.articuloEntrante, c)}
                                                            </div>
                                                        </div>

                                                        {/* Pie sutil invitando a expandir */}
                                                        {!isExpanded && (
                                                            <div
                                                                style={{
                                                                    fontSize: '11px',
                                                                    color: '#93c5fd',
                                                                    fontWeight: 600,
                                                                    textAlign: 'right',
                                                                }}
                                                            >
                                                                Tocar para ver hilados por docena ▾
                                                            </div>
                                                        )}

                                                        {/* Detalle expandido */}
                                                        {isExpanded && (
                                                            <div
                                                                onClick={(e) => e.stopPropagation()}
                                                                style={{
                                                                    paddingTop: '10px',
                                                                    borderTop: '1px solid rgba(96, 165, 250, 0.25)',
                                                                }}
                                                            >
                                                                {renderExpandedCambioDetalle(c)}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    ) : (
                                        /* VISTA ESCRITORIO: Tabla completa con filas expandibles */
                                        <div style={{ overflowX: 'auto' }}>
                                            <table
                                                style={{
                                                    width: '100%',
                                                    borderCollapse: 'collapse',
                                                    fontSize: '13px',
                                                }}
                                            >
                                                <thead>
                                                    <tr
                                                        style={{
                                                            borderBottom: '1px solid rgba(255,255,255,0.12)',
                                                            textAlign: 'left',
                                                            color: '#9ca3af',
                                                            fontSize: '11px',
                                                            textTransform: 'uppercase',
                                                        }}
                                                    >
                                                        <th style={{ padding: '10px 12px' }}>Máquina</th>
                                                        <th style={{ padding: '10px 12px' }}>Sale (Saliente)</th>
                                                        <th style={{ padding: '10px 12px' }}>Entra (Entrante)</th>
                                                        <th style={{ padding: '10px 12px' }}>Hora del Cambio</th>
                                                        <th style={{ padding: '10px 12px' }}>Tipo de Cambio</th>
                                                        <th style={{ padding: '10px 12px', textAlign: 'right' }}>
                                                            Tiempo Esperado
                                                        </th>
                                                        <th style={{ padding: '10px 12px', textAlign: 'center' }}>
                                                            Estado
                                                        </th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {filteredCambios.map((c) => {
                                                        const isExpanded = expandedCambioId === c.id;
                                                        const isHecho = Boolean(cambiosHechos[c.id]);

                                                        return (
                                                            <React.Fragment key={c.id}>
                                                                <tr
                                                                    onClick={() =>
                                                                        setExpandedCambioId(isExpanded ? null : c.id)
                                                                    }
                                                                    style={{
                                                                        borderBottom:
                                                                            '1px solid rgba(255,255,255,0.06)',
                                                                        cursor: 'pointer',
                                                                        background: isExpanded
                                                                            ? 'rgba(59, 130, 246, 0.1)'
                                                                            : isHecho
                                                                              ? 'rgba(16, 185, 129, 0.05)'
                                                                              : 'transparent',
                                                                    }}
                                                                >
                                                                    <td
                                                                        style={{
                                                                            padding: '11px 12px',
                                                                            whiteSpace: 'nowrap',
                                                                        }}
                                                                    >
                                                                        <div
                                                                            style={{
                                                                                fontWeight: 800,
                                                                                color: '#60a5fa',
                                                                                fontSize: '14px',
                                                                                display: 'flex',
                                                                                alignItems: 'center',
                                                                                gap: '6px',
                                                                            }}
                                                                        >
                                                                            <span>{isExpanded ? '▾' : '▸'}</span>
                                                                            <span>Máq #{c.maquina}</span>
                                                                        </div>
                                                                        <div
                                                                            style={{
                                                                                fontSize: '11px',
                                                                                color: '#9ca3af',
                                                                            }}
                                                                        >
                                                                            Área {c.area || '-'} · Turno{' '}
                                                                            {c.turno === 'N' ? 'Noche' : 'Mañana'}
                                                                        </div>
                                                                    </td>

                                                                    <td style={{ padding: '11px 12px' }}>
                                                                        {renderArticuloRefBlock(c.articuloSaliente, c)}
                                                                    </td>

                                                                    <td style={{ padding: '11px 12px' }}>
                                                                        {renderArticuloRefBlock(c.articuloEntrante, c)}
                                                                    </td>

                                                                    <td
                                                                        style={{
                                                                            padding: '11px 12px',
                                                                            whiteSpace: 'nowrap',
                                                                        }}
                                                                    >
                                                                        {renderHoraControl(c)}
                                                                    </td>

                                                                    <td style={{ padding: '11px 12px' }}>
                                                                        <div
                                                                            style={{
                                                                                display: 'inline-flex',
                                                                                alignItems: 'center',
                                                                            }}
                                                                        >
                                                                            <Badge
                                                                                color={getTipoCambioColor(
                                                                                    c.tipoCambio,
                                                                                )}
                                                                            >
                                                                                {c.tipoCambio}
                                                                            </Badge>
                                                                            {c.tipoEsInferidoSinMatch && (
                                                                                <InfoSignal
                                                                                    color="#f59e0b"
                                                                                    text="Tipo de cambio deducido del PDF porque uno de los dos artículos aún no está matcheado."
                                                                                />
                                                                            )}
                                                                        </div>
                                                                    </td>

                                                                    <td
                                                                        style={{
                                                                            padding: '11px 12px',
                                                                            textAlign: 'right',
                                                                            whiteSpace: 'nowrap',
                                                                        }}
                                                                    >
                                                                        <div
                                                                            style={{
                                                                                display: 'inline-flex',
                                                                                alignItems: 'center',
                                                                                justifyContent: 'flex-end',
                                                                                fontWeight: 800,
                                                                                color: '#fbbf24',
                                                                            }}
                                                                        >
                                                                            {c.duracionTexto}
                                                                            <InfoSignal
                                                                                color="#f59e0b"
                                                                                text={`${c.motivoDuracion}. Se descuentan ${c.duracionEsperadaMin} min de las 24 hs (Saliente: ${c.horasTejidoSaliente}h · Entrante: ${c.horasTejidoEntranteDia}h).`}
                                                                            />
                                                                        </div>
                                                                    </td>

                                                                    <td
                                                                        onClick={(e) => e.stopPropagation()}
                                                                        style={{
                                                                            padding: '11px 12px',
                                                                            textAlign: 'center',
                                                                            whiteSpace: 'nowrap',
                                                                        }}
                                                                    >
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => toggleCambioHecho(c.id)}
                                                                            style={{
                                                                                padding: '5px 10px',
                                                                                borderRadius: '8px',
                                                                                border: isHecho
                                                                                    ? '1px solid rgba(16, 185, 129, 0.5)'
                                                                                    : '1px solid rgba(255,255,255,0.16)',
                                                                                background: isHecho
                                                                                    ? 'rgba(16, 185, 129, 0.2)'
                                                                                    : 'rgba(255,255,255,0.04)',
                                                                                color: isHecho
                                                                                    ? '#6ee7b7'
                                                                                    : '#9ca3af',
                                                                                fontSize: '11px',
                                                                                fontWeight: 700,
                                                                                cursor: 'pointer',
                                                                            }}
                                                                        >
                                                                            {isHecho ? '✓ Hecho' : '○ Pendiente'}
                                                                        </button>
                                                                    </td>
                                                                </tr>

                                                                {isExpanded && (
                                                                    <tr
                                                                        style={{
                                                                            background: 'rgba(17, 24, 39, 0.72)',
                                                                        }}
                                                                    >
                                                                        <td
                                                                            colSpan={7}
                                                                            style={{
                                                                                padding: '14px 16px',
                                                                                borderBottom:
                                                                                    '1px solid rgba(59, 130, 246, 0.25)',
                                                                            }}
                                                                        >
                                                                            {renderExpandedCambioDetalle(c)}
                                                                        </td>
                                                                    </tr>
                                                                )}
                                                            </React.Fragment>
                                                        );
                                                    })}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}
                                </>
                            )}
                        </Card>
                    </div>

                    {/* =====================================================================
                        LISTADO 3: QUÉ SACAR Y QUÉ METER POR MÁQUINA (Minimizable + Tablet & PC)
                       ===================================================================== */}
                    <div ref={movMaquinaSectionRef}>
                        <Card style={{ padding: isTablet ? '14px' : '18px' }}>
                            <div
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    flexWrap: 'wrap',
                                    gap: '10px',
                                    marginBottom: isMovMaquinaMinimized ? '0' : '14px',
                                }}
                            >
                                <div
                                    onClick={() => setIsMovMaquinaMinimized((prev) => !prev)}
                                    style={{ cursor: 'pointer', userSelect: 'none' }}
                                >
                                    <h2
                                        style={{
                                            margin: 0,
                                            fontSize: isTablet ? '17px' : '18px',
                                            fontWeight: 800,
                                            color: '#f9fafb',
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '8px',
                                        }}
                                    >
                                        <span style={{ color: '#34d399', fontSize: '15px' }}>
                                            {isMovMaquinaMinimized ? '▸' : '▾'}
                                        </span>
                                        3. Qué Sacar y Qué Meter por Máquina ({filteredMovimientos.length})
                                    </h2>
                                    <div style={{ fontSize: '12px', color: '#9ca3af', marginTop: '2px' }}>
                                        {isMovMaquinaMinimized
                                            ? `Minimizado · ${filteredMovimientos.length} máquinas con movimiento de hilado`
                                            : 'Hoja directa por máquina: qué hilados retirar de la fileta y cuántos conos/kg nuevos subir para el día (con posición de picking y g/docena).'}
                                    </div>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                    <Btn
                                        variant="primary"
                                        onClick={handlePrintMovimientosMaquina}
                                        disabled={filteredMovimientos.length === 0}
                                    >
                                        🖨️ Imprimir
                                    </Btn>
                                    <Btn
                                        variant="secondary"
                                        onClick={() => setIsMovMaquinaMinimized((prev) => !prev)}
                                    >
                                        {isMovMaquinaMinimized ? '▸ Expandir' : '▾ Minimizar'}
                                    </Btn>
                                </div>
                            </div>

                            {!isMovMaquinaMinimized && (
                                <>
                                    {/* Chips táctiles de Área + Filtro solo con cambio de hilado + Orden + Buscador */}
                                    <div
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            justifyContent: 'space-between',
                                            flexWrap: 'wrap',
                                            gap: '10px',
                                            marginBottom: '14px',
                                        }}
                                    >
                                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                            <button
                                                type="button"
                                                onClick={() => setFilterAreaMov('TODAS')}
                                                style={chipStyle(filterAreaMov === 'TODAS', '#10b981')}
                                            >
                                                Todas las áreas
                                            </button>
                                            {areasDisponibles.map((a) => (
                                                <button
                                                    key={a}
                                                    type="button"
                                                    onClick={() => setFilterAreaMov(a)}
                                                    style={chipStyle(filterAreaMov === a, '#10b981')}
                                                >
                                                    Área {a}
                                                </button>
                                            ))}
                                            <button
                                                type="button"
                                                onClick={() => setOnlyConMovimientoHilado((prev) => !prev)}
                                                style={chipStyle(onlyConMovimientoHilado, '#f59e0b')}
                                            >
                                                🧵 Solo si cambia hilado
                                            </button>
                                        </div>

                                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setSortMovBy((prev) => (prev === 'MAQUINA' ? 'HORA' : 'MAQUINA'))
                                                }
                                                style={chipStyle(sortMovBy === 'HORA', '#8b5cf6')}
                                            >
                                                ↕ Orden: {sortMovBy === 'HORA' ? 'Por Hora' : 'Por Máquina'}
                                            </button>
                                            <div style={{ width: isMobile ? '100%' : '230px' }}>
                                                <Input
                                                    placeholder="Buscar máquina, hilado o picking..."
                                                    value={searchMov}
                                                    onChange={(val) => setSearchMov(val)}
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    {filteredMovimientos.length === 0 ? (
                                        <div
                                            style={{
                                                padding: '28px',
                                                textAlign: 'center',
                                                color: '#9ca3af',
                                                fontSize: '13px',
                                            }}
                                        >
                                            No hay máquinas con movimientos de hilado para ese filtro.
                                        </div>
                                    ) : (
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                                            {filteredMovimientos.map((m) => {
                                                const c = m.cambio;
                                                const isHecho = Boolean(cambiosHechos[c.id]);

                                                return (
                                                    <div
                                                        key={c.id}
                                                        style={{
                                                            borderRadius: '14px',
                                                            padding: isTablet ? '14px' : '14px 16px',
                                                            background: isHecho
                                                                ? 'rgba(16, 185, 129, 0.06)'
                                                                : 'rgba(15, 23, 42, 0.78)',
                                                            border: isHecho
                                                                ? '1px solid rgba(16, 185, 129, 0.35)'
                                                                : '1px solid rgba(255,255,255,0.1)',
                                                            display: 'flex',
                                                            flexDirection: 'column',
                                                            gap: '12px',
                                                        }}
                                                    >
                                                        {/* Cabecera de la máquina */}
                                                        <div
                                                            style={{
                                                                display: 'flex',
                                                                alignItems: 'center',
                                                                justifyContent: 'space-between',
                                                                flexWrap: 'wrap',
                                                                gap: '10px',
                                                            }}
                                                        >
                                                            <div
                                                                style={{
                                                                    display: 'flex',
                                                                    alignItems: 'center',
                                                                    gap: '10px',
                                                                    flexWrap: 'wrap',
                                                                }}
                                                            >
                                                                <span
                                                                    style={{
                                                                        fontSize: '16px',
                                                                        fontWeight: 900,
                                                                        color: '#60a5fa',
                                                                    }}
                                                                >
                                                                    Máq #{c.maquina}
                                                                </span>
                                                                <span style={{ fontSize: '12px', color: '#9ca3af' }}>
                                                                    Área {c.area || '-'} · 🕒 {c.hora} hs ·{' '}
                                                                    {c.turno === 'N' ? 'Noche' : 'Mañana'}
                                                                </span>
                                                                <span
                                                                    style={{
                                                                        fontSize: '12px',
                                                                        color: '#cbd5e1',
                                                                        fontWeight: 700,
                                                                    }}
                                                                >
                                                                    {c.articuloSaliente.codigoCatalogo ||
                                                                        c.articuloSaliente.codigoSusana}{' '}
                                                                    →{' '}
                                                                    {c.articuloEntrante.codigoCatalogo ||
                                                                        c.articuloEntrante.codigoSusana}
                                                                </span>
                                                            </div>

                                                            <div
                                                                style={{
                                                                    display: 'flex',
                                                                    alignItems: 'center',
                                                                    gap: '6px',
                                                                    flexWrap: 'wrap',
                                                                }}
                                                            >
                                                                <Badge color="#ef4444">
                                                                    Sacar: {m.sacar.length}
                                                                </Badge>
                                                                <Badge color="#10b981">
                                                                    Meter: {m.meter.length} ({m.totalConosMeter} conos)
                                                                </Badge>
                                                                <Badge color="#3b82f6">
                                                                    Quedan: {m.mantener.length}
                                                                </Badge>
                                                                <button
                                                                    type="button"
                                                                    onClick={() => toggleCambioHecho(c.id)}
                                                                    style={{
                                                                        padding: '6px 11px',
                                                                        borderRadius: '8px',
                                                                        border: isHecho
                                                                            ? '1px solid rgba(16, 185, 129, 0.5)'
                                                                            : '1px solid rgba(255,255,255,0.16)',
                                                                        background: isHecho
                                                                            ? 'rgba(16, 185, 129, 0.22)'
                                                                            : 'rgba(255,255,255,0.05)',
                                                                        color: isHecho ? '#6ee7b7' : '#cbd5e1',
                                                                        fontSize: '12px',
                                                                        fontWeight: 700,
                                                                        cursor: 'pointer',
                                                                    }}
                                                                >
                                                                    {isHecho ? '✓ Listo' : '○ Pendiente'}
                                                                </button>
                                                            </div>
                                                        </div>

                                                        {m.faltaEstructura ? (
                                                            <div
                                                                style={{
                                                                    padding: '10px 12px',
                                                                    borderRadius: '10px',
                                                                    background: 'rgba(245, 158, 11, 0.1)',
                                                                    border: '1px dashed rgba(245, 158, 11, 0.4)',
                                                                    color: '#fde68a',
                                                                    fontSize: '12px',
                                                                    display: 'flex',
                                                                    alignItems: 'center',
                                                                    justifyContent: 'space-between',
                                                                    flexWrap: 'wrap',
                                                                    gap: '8px',
                                                                }}
                                                            >
                                                                <span>
                                                                    ⚠️ Falta matchear o cargar estructura en al menos
                                                                    una de las dos medias para calcular qué sacar y qué
                                                                    meter.
                                                                </span>
                                                                <div style={{ display: 'flex', gap: '6px' }}>
                                                                    {(c.articuloSaliente.hiladosPorDocena || [])
                                                                        .length === 0 && (
                                                                        <Btn
                                                                            variant="secondary"
                                                                            small
                                                                            onClick={() =>
                                                                                abrirAccionDesdeRefCambio(
                                                                                    c.articuloSaliente,
                                                                                    c.maquina,
                                                                                    c.area,
                                                                                )
                                                                            }
                                                                        >
                                                                            Completar Saliente
                                                                        </Btn>
                                                                    )}
                                                                    {(c.articuloEntrante.hiladosPorDocena || [])
                                                                        .length === 0 && (
                                                                        <Btn
                                                                            variant="secondary"
                                                                            small
                                                                            onClick={() =>
                                                                                abrirAccionDesdeRefCambio(
                                                                                    c.articuloEntrante,
                                                                                    c.maquina,
                                                                                    c.area,
                                                                                )
                                                                            }
                                                                        >
                                                                            Completar Entrante
                                                                        </Btn>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            /* Dos columnas: SACAR vs METER */
                                                            <div
                                                                style={{
                                                                    display: 'grid',
                                                                    gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
                                                                    gap: '12px',
                                                                }}
                                                            >
                                                                {/* Columna izquierda: QUÉ SACAR */}
                                                                <div
                                                                    style={{
                                                                        borderRadius: '10px',
                                                                        padding: '12px',
                                                                        background: 'rgba(239, 68, 68, 0.07)',
                                                                        border: '1px solid rgba(239, 68, 68, 0.28)',
                                                                    }}
                                                                >
                                                                    <div
                                                                        style={{
                                                                            fontSize: '12px',
                                                                            fontWeight: 800,
                                                                            color: '#fca5a5',
                                                                            textTransform: 'uppercase',
                                                                            marginBottom: '8px',
                                                                            display: 'flex',
                                                                            justifyContent: 'space-between',
                                                                            alignItems: 'center',
                                                                        }}
                                                                    >
                                                                        <span>🔴 Sacar de Máquina ({m.sacar.length})</span>
                                                                        <span style={{ fontSize: '10px', color: '#9ca3af' }}>
                                                                            Composición por docena
                                                                        </span>
                                                                    </div>

                                                                    {m.sacar.length === 0 ? (
                                                                        <div style={{ fontSize: '12px', color: '#9ca3af' }}>
                                                                            No hay hilados para retirar (se mantienen los
                                                                            mismos).
                                                                        </div>
                                                                    ) : (
                                                                        <div
                                                                            style={{
                                                                                display: 'flex',
                                                                                flexDirection: 'column',
                                                                                gap: '6px',
                                                                            }}
                                                                        >
                                                                            {m.sacar.map((h) => (
                                                                                <div
                                                                                    key={h.codigoHilado}
                                                                                    style={{
                                                                                        display: 'flex',
                                                                                        justifyContent: 'space-between',
                                                                                        alignItems: 'center',
                                                                                        gap: '8px',
                                                                                        padding: '8px 10px',
                                                                                        borderRadius: '8px',
                                                                                        background: 'rgba(15, 23, 42, 0.7)',
                                                                                        border: '1px solid rgba(239, 68, 68, 0.2)',
                                                                                    }}
                                                                                >
                                                                                    <div style={{ minWidth: 0 }}>
                                                                                        <div
                                                                                            style={{
                                                                                                fontWeight: 800,
                                                                                                fontSize: '13px',
                                                                                                color: '#fecaca',
                                                                                            }}
                                                                                        >
                                                                                            {h.codigoHilado}
                                                                                        </div>
                                                                                        <div
                                                                                            style={{
                                                                                                fontSize: '11px',
                                                                                                color: '#9ca3af',
                                                                                            }}
                                                                                        >
                                                                                            {h.descripcion}
                                                                                        </div>
                                                                                    </div>
                                                                                    <div
                                                                                        style={{
                                                                                            textAlign: 'right',
                                                                                            flexShrink: 0,
                                                                                        }}
                                                                                    >
                                                                                        <div
                                                                                            style={{
                                                                                                fontSize: '12px',
                                                                                                fontWeight: 700,
                                                                                                color: '#fca5a5',
                                                                                            }}
                                                                                        >
                                                                                            Retirar
                                                                                        </div>
                                                                                        <div
                                                                                            style={{
                                                                                                fontSize: '11px',
                                                                                                color: '#9ca3af',
                                                                                            }}
                                                                                        >
                                                                                            {h.gramosPorDocena.toLocaleString(
                                                                                                'es-AR',
                                                                                                { maximumFractionDigits: 1 },
                                                                                            )}{' '}
                                                                                            g/doc.
                                                                                        </div>
                                                                                    </div>
                                                                                </div>
                                                                            ))}
                                                                        </div>
                                                                    )}
                                                                </div>

                                                                {/* Columna derecha: QUÉ METER Y CUÁNTO */}
                                                                <div
                                                                    style={{
                                                                        borderRadius: '10px',
                                                                        padding: '12px',
                                                                        background: 'rgba(16, 185, 129, 0.07)',
                                                                        border: '1px solid rgba(16, 185, 129, 0.28)',
                                                                    }}
                                                                >
                                                                    <div
                                                                        style={{
                                                                            fontSize: '12px',
                                                                            fontWeight: 800,
                                                                            color: '#6ee7b7',
                                                                            textTransform: 'uppercase',
                                                                            marginBottom: '8px',
                                                                            display: 'flex',
                                                                            justifyContent: 'space-between',
                                                                            alignItems: 'center',
                                                                            gap: '8px',
                                                                            flexWrap: 'wrap',
                                                                        }}
                                                                    >
                                                                        <span>🟢 Meter en Máquina ({m.meter.length})</span>
                                                                        <span style={{ fontSize: '10px', color: '#9ca3af' }}>
                                                                            Estimado p/ {c.horasTejidoEntranteDia}h del día
                                                                        </span>
                                                                    </div>

                                                                    {m.meter.length === 0 ? (
                                                                        <div style={{ fontSize: '12px', color: '#9ca3af' }}>
                                                                            No hay hilados nuevos para subir.
                                                                        </div>
                                                                    ) : (
                                                                        <div
                                                                            style={{
                                                                                display: 'flex',
                                                                                flexDirection: 'column',
                                                                                gap: '6px',
                                                                            }}
                                                                        >
                                                                            {m.meter.map((h) => (
                                                                                <div
                                                                                    key={h.codigoHilado}
                                                                                    style={{
                                                                                        display: 'flex',
                                                                                        justifyContent: 'space-between',
                                                                                        alignItems: 'center',
                                                                                        gap: '8px',
                                                                                        padding: '8px 10px',
                                                                                        borderRadius: '8px',
                                                                                        background: 'rgba(15, 23, 42, 0.7)',
                                                                                        border: '1px solid rgba(16, 185, 129, 0.22)',
                                                                                    }}
                                                                                >
                                                                                    <div style={{ minWidth: 0 }}>
                                                                                        <div
                                                                                            style={{
                                                                                                fontWeight: 800,
                                                                                                fontSize: '13px',
                                                                                                color: '#d1fae5',
                                                                                            }}
                                                                                        >
                                                                                            {h.codigoHilado}
                                                                                        </div>
                                                                                        <div
                                                                                            style={{
                                                                                                fontSize: '11px',
                                                                                                color: '#9ca3af',
                                                                                            }}
                                                                                        >
                                                                                            {h.descripcion}
                                                                                        </div>
                                                                                        {h.posicionesPicking &&
                                                                                            h.posicionesPicking.length >
                                                                                                0 && (
                                                                                                <div
                                                                                                    style={{
                                                                                                        fontSize: '11px',
                                                                                                        color: '#60a5fa',
                                                                                                        fontWeight: 700,
                                                                                                        marginTop: '2px',
                                                                                                    }}
                                                                                                >
                                                                                                    📍 Picking:{' '}
                                                                                                    {h.posicionesPicking
                                                                                                        .slice(0, 3)
                                                                                                        .join(', ')}
                                                                                                </div>
                                                                                            )}
                                                                                    </div>
                                                                                    <div
                                                                                        style={{
                                                                                            textAlign: 'right',
                                                                                            flexShrink: 0,
                                                                                        }}
                                                                                    >
                                                                                        <div
                                                                                            style={{
                                                                                                fontSize: '14px',
                                                                                                fontWeight: 900,
                                                                                                color: '#fbbf24',
                                                                                            }}
                                                                                        >
                                                                                            {h.conosEstimados} cono
                                                                                            {h.conosEstimados === 1
                                                                                                ? ''
                                                                                                : 's'}
                                                                                        </div>
                                                                                        <div
                                                                                            style={{
                                                                                                fontSize: '11px',
                                                                                                color: '#e5e7eb',
                                                                                                fontWeight: 700,
                                                                                            }}
                                                                                        >
                                                                                            {h.kgDiaEstimado.toLocaleString(
                                                                                                'es-AR',
                                                                                                {
                                                                                                    minimumFractionDigits: 1,
                                                                                                    maximumFractionDigits: 2,
                                                                                                },
                                                                                            )}{' '}
                                                                                            kg
                                                                                        </div>
                                                                                        <div
                                                                                            style={{
                                                                                                fontSize: '10px',
                                                                                                color: '#9ca3af',
                                                                                            }}
                                                                                        >
                                                                                            ({h.gramosPorDocena.toLocaleString(
                                                                                                'es-AR',
                                                                                                { maximumFractionDigits: 1 },
                                                                                            )}{' '}
                                                                                            g/doc.)
                                                                                        </div>
                                                                                    </div>
                                                                                </div>
                                                                            ))}
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </>
                            )}
                        </Card>
                    </div>
                </>
            )}

            {/* MODAL DINÁMICO PARA MATCHEAR CÓDIGO DE SUSANA O IR A CARGAR ESTRUCTURA */}
            {modalPendiente && (
                <Modal
                    onClose={() => setModalPendiente(null)}
                    title={
                        modalPendiente.estado === 'SIN_MATCH'
                            ? `🔗 Matchear código de Susana: ${modalPendiente.codigoSusana}`
                            : `🧩 Completar estructura de: ${modalPendiente.articuloMatcheado?.codigo || modalPendiente.codigoSusana}`
                    }
                    wide
                >
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                        <div
                            style={{
                                padding: '12px 14px',
                                borderRadius: '10px',
                                background: 'rgba(245, 158, 11, 0.1)',
                                border: '1px solid rgba(245, 158, 11, 0.35)',
                            }}
                        >
                            <div style={{ fontSize: '15px', fontWeight: 800, color: '#f9fafb' }}>
                                Código en PDF:{' '}
                                <span style={{ color: '#fbbf24' }}>{modalPendiente.codigoSusana}</span>
                            </div>
                            <div style={{ fontSize: '12px', color: '#d1d5db', marginTop: '4px' }}>
                                Descripción: {modalPendiente.descripcionPdf || 'Sin descripción'} · Talle:{' '}
                                <strong>{modalPendiente.talle || '-'}</strong> · Color:{' '}
                                <strong>{modalPendiente.color || '-'}</strong> · Máquinas:{' '}
                                {modalPendiente.maquinas.map((m) => `M${m}`).join(', ')}
                            </div>
                            <div style={{ fontSize: '12px', color: '#fde68a', marginTop: '6px' }}>
                                {modalPendiente.mensajeEstado}
                            </div>
                        </div>

                        {modalPendiente.articuloMatcheado && (
                            <div
                                style={{
                                    padding: '12px 14px',
                                    borderRadius: '10px',
                                    background: 'rgba(59, 130, 246, 0.12)',
                                    border: '1px solid rgba(59, 130, 246, 0.35)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: '12px',
                                    flexWrap: 'wrap',
                                }}
                            >
                                <div>
                                    <div style={{ fontSize: '13px', fontWeight: 700, color: '#93c5fd' }}>
                                        Artículo vinculado actualmente: {modalPendiente.articuloMatcheado.codigo}
                                    </div>
                                    <div style={{ fontSize: '11px', color: '#d1d5db' }}>
                                        Podés ir directo a cargarle los hilados de su estructura o elegir otro código del
                                        catálogo abajo.
                                    </div>
                                </div>
                                <Btn
                                    variant="primary"
                                    onClick={() =>
                                        handleIrACargarEstructura(
                                            modalPendiente.articuloMatcheado!.codigo,
                                            modalPendiente.articuloMatcheado!.etapa || 'TEJIDO',
                                        )
                                    }
                                >
                                    🧩 Ir a Cargar Estructura de {modalPendiente.articuloMatcheado.codigo} →
                                </Btn>
                            </div>
                        )}

                        {modalPendiente.candidatosSugeridos && modalPendiente.candidatosSugeridos.length > 0 && (
                            <div>
                                <div
                                    style={{
                                        fontSize: '12px',
                                        fontWeight: 700,
                                        color: '#9ca3af',
                                        marginBottom: '6px',
                                    }}
                                >
                                    Sugerencias del catálogo para este modelo:
                                </div>
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                                    {modalPendiente.candidatosSugeridos.map((cand) => {
                                        const isSel = selectedCatalogoArtId === cand.id;
                                        return (
                                            <button
                                                key={cand.id}
                                                type="button"
                                                onClick={() => setSelectedCatalogoArtId(cand.id)}
                                                style={{
                                                    padding: '8px 12px',
                                                    borderRadius: '8px',
                                                    border: isSel
                                                        ? '2px solid #60a5fa'
                                                        : '1px solid rgba(255,255,255,0.15)',
                                                    background: isSel
                                                        ? 'rgba(59, 130, 246, 0.22)'
                                                        : 'rgba(255,255,255,0.04)',
                                                    color: '#f9fafb',
                                                    fontSize: '12px',
                                                    cursor: 'pointer',
                                                    textAlign: 'left',
                                                }}
                                            >
                                                <div style={{ fontWeight: 700 }}>{cand.codigo}</div>
                                                <div
                                                    style={{
                                                        fontSize: '10px',
                                                        color: cand.tieneEstructura ? '#34d399' : '#fbbf24',
                                                    }}
                                                >
                                                    {cand.tieneEstructura ? '✓ Con estructura' : '⚠ Sin estructura'}
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        <div>
                            <label
                                style={{
                                    display: 'block',
                                    fontSize: '12px',
                                    fontWeight: 700,
                                    color: '#d1d5db',
                                    marginBottom: '6px',
                                }}
                            >
                                🔍 Buscar entre todos los códigos de artículos existentes en la Base de Datos:
                            </label>
                            <Input
                                placeholder="Escribí código, modelo, talle o descripción..."
                                value={searchCatalogo}
                                onChange={(val) => setSearchCatalogo(val)}
                            />
                        </div>

                        <div
                            style={{
                                maxHeight: '250px',
                                overflowY: 'auto',
                                borderRadius: '8px',
                                border: '1px solid rgba(255,255,255,0.1)',
                                background: 'rgba(0,0,0,0.25)',
                            }}
                        >
                            {loadingCatalogo ? (
                                <div style={{ padding: '20px', textAlign: 'center', color: '#9ca3af' }}>
                                    <Spinner /> Buscando códigos en la base de datos...
                                </div>
                            ) : catalogoOpciones.length === 0 ? (
                                <div
                                    style={{
                                        padding: '20px',
                                        textAlign: 'center',
                                        color: '#9ca3af',
                                        fontSize: '12px',
                                    }}
                                >
                                    No se encontraron artículos con ese filtro.
                                </div>
                            ) : (
                                catalogoOpciones.map((art) => {
                                    const isSelected = selectedCatalogoArtId === art.id;
                                    return (
                                        <div
                                            key={art.id}
                                            onClick={() => setSelectedCatalogoArtId(art.id)}
                                            style={{
                                                padding: '10px 14px',
                                                borderBottom: '1px solid rgba(255,255,255,0.06)',
                                                cursor: 'pointer',
                                                background: isSelected ? 'rgba(59, 130, 246, 0.22)' : 'transparent',
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'space-between',
                                                gap: '10px',
                                            }}
                                        >
                                            <div>
                                                <div style={{ fontWeight: 700, color: '#f9fafb', fontSize: '13px' }}>
                                                    {art.codigo}{' '}
                                                    <span
                                                        style={{ fontSize: '11px', color: '#9ca3af', fontWeight: 400 }}
                                                    >
                                                        ({art.etapa || 'TEJIDO'})
                                                    </span>
                                                </div>
                                                <div style={{ fontSize: '11px', color: '#9ca3af' }}>
                                                    {art.descripcion} · Talle: {art.talle || '-'} · Var:{' '}
                                                    {art.variante || '-'}
                                                </div>
                                            </div>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                                <Badge color={art.tieneEstructura ? '#10b981' : '#f59e0b'}>
                                                    {art.tieneEstructura
                                                        ? `✓ Estructura (${art.componentesCount})`
                                                        : '⚠ Sin estructura'}
                                                </Badge>
                                                {!art.tieneEstructura && (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            handleIrACargarEstructura(
                                                                art.codigo,
                                                                art.etapa || 'TEJIDO',
                                                            );
                                                        }}
                                                        style={{
                                                            background: 'rgba(59, 130, 246, 0.2)',
                                                            color: '#93c5fd',
                                                            border: '1px solid rgba(59, 130, 246, 0.4)',
                                                            borderRadius: '6px',
                                                            padding: '4px 9px',
                                                            fontSize: '11px',
                                                            cursor: 'pointer',
                                                        }}
                                                    >
                                                        Cargar estructura →
                                                    </button>
                                                )}
                                                <input
                                                    type="radio"
                                                    checked={isSelected}
                                                    onChange={() => setSelectedCatalogoArtId(art.id)}
                                                />
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>

                        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                            <Btn variant="secondary" onClick={() => setModalPendiente(null)}>
                                Cerrar
                            </Btn>
                            <Btn
                                variant="primary"
                                disabled={!selectedCatalogoArtId || isLinking}
                                onClick={() => void handleConfirmarMatcheo()}
                            >
                                {isLinking ? 'Guardando vínculo...' : '✓ Vincular Código y Actualizar Lista'}
                            </Btn>
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
}
