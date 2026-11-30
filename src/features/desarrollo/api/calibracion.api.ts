import { api } from '../../../shared/api';

export interface TiempoResumenItem {
    timeSource: string;
    status: string;
    cantidad_asignaciones: number;
    articulos_distintos: number;
    promedio_seg: string | number | null;
}

export interface ArticuloSinSusiItem {
    id: string;
    codigo: string;
    descripcion: string;
    modelo: string | null;
    talle: string | null;
    variante: string | null;
    marca: string | null;
    estado: string;
    codigoSusiSugerido: string;
}

export interface ComponenteSinEquivItem {
    codigoComponente: string;
    descripcionBom: string | null;
    articulosAfectados: number;
}

export interface OutlierBomItem {
    id: string;
    codigo: string;
    codigoSusi: string | null;
    descripcion: string;
    cantComponentes: number;
    sumaKgDocena: string | number;
}

export interface PesoConoCategoriaItem {
    categoria: string;
    totalItems: number;
    conPesoCono: number;
    sinPesoCono: number;
    promPesoConoKg: string | number | null;
    pesoSugeridoKg: number | null;
}

export interface SubtipoMaquinaDerWill {
    id: string;
    name: string;
    marca: string;
    modelo: string;
    cantAgujas: number | null;
    cilindro: string | null;
    puntera: string | null;
    cantMaquinas: number;
    maqMin: number;
    maqMax: number;
}

export interface CalibracionResumenResponse {
    tiempos: TiempoResumenItem[];
    susi: {
        total_tejido: number;
        con_susi: number;
        sin_susi: number;
        con_familia: number;
        pendientes: ArticuloSinSusiItem[];
    };
    bom: {
        total_tejido: number;
        con_estructura: number;
        sin_estructura: number;
        prom_kg_docena: string | number;
        sinEstructura: Array<{
            id: string;
            codigo: string;
            codigoSusi: string | null;
            descripcion: string;
            marca: string | null;
            talle: string | null;
            estado: string;
        }>;
        componentesSinEquivalencia: ComponenteSinEquivItem[];
        outliers: OutlierBomItem[];
    };
    pesosCono: PesoConoCategoriaItem[];
    subtiposDerWill: SubtipoMaquinaDerWill[];
}

export interface CsvPropuestaTiempo {
    articuloId: string;
    codigo: string;
    descripcion: string;
    codigoSusi: string | null;
    machineTypeId: string;
    machineTypeName: string;
    actualSeg: number | null;
    actualStatus: string | null;
    actualSource: string | null;
    nuevoSeg: number;
    tiempoTeoricoCsv: number | null;
    minSeg: number;
    maxSeg: number;
    muestras: number;
    eficienciaProm: number | null;
    alimentacionDoble: boolean;
    tricolor: boolean;
    deltaPct: number | null;
    esNuevoRegistro: boolean;
    maquinasEjemplo: number[];
}

export interface CsvPropuestaSusi {
    articuloId: string;
    codigo: string;
    descripcion: string;
    codigoSusiSugerido: string;
    filasEnCsv: number;
}

export interface CsvPreviewResponse {
    resumen: {
        filasTejeduria: number;
        filasConTiempoValido: number;
        paresDetectados: number;
        articulosMatcheados: number;
        codigosCsvSinMatch: number;
        susiNuevosSugeridos: number;
        promedioActualSeg: number | null;
        promedioRealCsvSeg: number | null;
    };
    propuestasTiempos: CsvPropuestaTiempo[];
    propuestasSusi: CsvPropuestaSusi[];
    noMatcheadosTop: Array<{
        codigoCsv: string;
        filasEnCsv: number;
        tiempoMedianaSeg: number;
        subtiposMaquina: string[];
    }>;
}

export interface CsvResumenGrupoPayload {
    a: string;
    m: number;
    med: number;
    std: number | null;
    min: number;
    max: number;
    n: number;
    ef: number | null;
    da: boolean;
    tri: boolean;
}

export interface CsvResumenPayload {
    filasTejeduria: number;
    filasConTiempoValido: number;
    grupos: CsvResumenGrupoPayload[];
}

export const calibracionApi = api.injectEndpoints({
    endpoints: (builder) => ({
        getCalibracionResumen: builder.query<CalibracionResumenResponse, void>({
            query: () => 'articulos/calibracion/resumen',
        }),
        aplicarCodigosSusi: builder.mutation<
            { actualizados: number },
            { matches: Array<{ articuloId: string; codigoSusi: string }> }
        >({
            query: (body) => ({
                url: 'articulos/calibracion/susi/aplicar',
                method: 'POST',
                body,
            }),
        }),
        aplicarPesosConoEstandar: builder.mutation<
            { actualizados: number; detalle: Array<{ categoria: string; pesoConoKg: number; actualizados: number }> },
            { reglas: Array<{ categoria: string; pesoConoKg: number; soloSiVacio?: boolean }> }
        >({
            query: (body) => ({
                url: 'articulos/calibracion/pesos-cono/aplicar-estandar',
                method: 'POST',
                body,
            }),
        }),
        previsualizarCsvControlGestion: builder.mutation<CsvPreviewResponse, FormData>({
            query: (formData) => ({
                url: 'articulos/calibracion/csv-control-gestion/previsualizar',
                method: 'POST',
                body: formData,
            }),
        }),
        previsualizarResumenCsvControlGestion: builder.mutation<CsvPreviewResponse, CsvResumenPayload>({
            query: (body) => ({
                url: 'articulos/calibracion/csv-control-gestion/previsualizar-resumen',
                method: 'POST',
                body,
            }),
        }),
        aplicarCalibracionCsv: builder.mutation<
            { tiemposProcesados: number; susiActualizados: number },
            {
                tiempos: Array<{
                    articuloId: string;
                    machineTypeId: string;
                    cycleTimeSeconds: number;
                    preferida?: boolean;
                }>;
                susiMatches?: Array<{ articuloId: string; codigoSusi: string }>;
            }
        >({
            query: (body) => ({
                url: 'articulos/calibracion/csv-control-gestion/aplicar',
                method: 'POST',
                body,
            }),
        }),
    }),
});

export const {
    useGetCalibracionResumenQuery,
    useAplicarCodigosSusiMutation,
    useAplicarPesosConoEstandarMutation,
    usePrevisualizarCsvControlGestionMutation,
    usePrevisualizarResumenCsvControlGestionMutation,
    useAplicarCalibracionCsvMutation,
} = calibracionApi;
