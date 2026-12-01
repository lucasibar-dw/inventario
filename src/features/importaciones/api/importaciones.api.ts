import { api } from '../../../shared/api';

export type EstadoPartidaImportacion = 'EN_STOCK' | 'EN_CONSUMO' | 'CONSUMIDA';
export type EstadoRemitoImportacion = 'EN_STOCK' | 'EN_CONSUMO' | 'CONSUMIDO';

export interface PosicionPartida {
    posicionId: string;
    posicionCodigo: string;
    posicionCategoria: string | null;
    depositoId: string;
    depositoNombre: string;
    kilos: number;
    unidades: number;
    excluida: boolean;
}

export interface PartidaImportacion {
    key: string;
    itemId: string;
    codigoInterno: string;
    descripcion: string;
    categoria: string | null;
    unidadPrincipal: string;
    lotId: string | null;
    lotNumber: string;
    kilosRemito: number;
    kilosActuales: number;
    kilosVisibles: number;
    kilosExcluidos: number;
    kilosConsumidos: number;
    porcentajeConsumido: number;
    estado: EstadoPartidaImportacion;
    posiciones: PosicionPartida[];
}

export interface PosicionDistribucion {
    posicionId: string;
    posicionCodigo: string;
    posicionCategoria: string | null;
    depositoId: string;
    depositoNombre: string;
    kilos: number;
    unidades: number;
    excluida: boolean;
    excluidaAt: string | null;
    motivo: string | null;
    partidasCount: number;
    partidas: {
        lotId: string | null;
        lotNumber: string;
        itemId: string;
        codigoInterno: string;
        descripcion: string;
        kilos: number;
    }[];
}

export interface RemitoImportacionResumen {
    id: string;
    numero: string;
    fecha: string;
    observaciones: string | null;
    createdAt: string;
    partner: {
        id: string;
        name: string;
        taxId: string | null;
        origen: 'NACIONAL' | 'TEMPORAL';
    } | null;
    deposito: {
        id: string;
        nombre: string;
    } | null;
    estado: EstadoRemitoImportacion;
    vigente: boolean;
    kilosRemito: number;
    kilosActuales: number;
    kilosVisibles: number;
    kilosExcluidos: number;
    kilosConsumidos: number;
    porcentajeConsumido: number;
    partidasTotal: number;
    partidasEnStock: number;
    partidasEnConsumo: number;
    partidasConsumidas: number;
    posicionesTotal: number;
    posicionesVisibles: number;
    posicionesExcluidas: number;
    materialesResumen: string[];
}

export interface RemitoImportacionDetalle extends RemitoImportacionResumen {
    partidas: PartidaImportacion[];
    posiciones: PosicionDistribucion[];
}

export interface ImportacionesRemitosResponse {
    remitos: RemitoImportacionResumen[];
    resumen: {
        totalRemitos: number;
        vigentes: number;
        enStock: number;
        enConsumo: number;
        consumidos: number;
        kilosRemitoVigentes: number;
        kilosActualesVigentes: number;
        kilosVisiblesVigentes: number;
        kilosExcluidosVigentes: number;
    };
}

export interface ProveedorImportacion {
    id: string;
    name: string;
    taxId: string | null;
    type: string;
    origen: 'NACIONAL' | 'TEMPORAL';
    email: string | null;
    phone: string | null;
    remitosCount: number;
}

export const importacionesApi = api.injectEndpoints({
    endpoints: (builder) => ({
        getImportacionesRemitos: builder.query<
            ImportacionesRemitosResponse,
            {
                partnerId?: string;
                estado?: string;
                fechaDesde?: string;
                fechaHasta?: string;
                q?: string;
            } | void
        >({
            query: (params) => {
                const sp = new URLSearchParams();
                if (params?.partnerId) sp.set('partnerId', params.partnerId);
                if (params?.estado) sp.set('estado', params.estado);
                if (params?.fechaDesde) sp.set('fechaDesde', params.fechaDesde);
                if (params?.fechaHasta) sp.set('fechaHasta', params.fechaHasta);
                if (params?.q) sp.set('q', params.q);
                const qs = sp.toString();
                return `importaciones/remitos${qs ? `?${qs}` : ''}`;
            },
            providesTags: ['Importaciones'],
        }),

        getImportacionRemitoDetalle: builder.query<RemitoImportacionDetalle, string>({
            query: (id) => `importaciones/remitos/${id}`,
            providesTags: (_res, _err, id) => [{ type: 'Importaciones', id }, 'Importaciones'],
        }),

        togglePosicionExcluida: builder.mutation<
            RemitoImportacionDetalle,
            { documentoId: string; posicionId: string; excluir: boolean; motivo?: string }
        >({
            query: ({ documentoId, posicionId, excluir, motivo }) => ({
                url: `importaciones/remitos/${documentoId}/posiciones/${posicionId}/exclusion`,
                method: 'PATCH',
                body: { excluir, motivo },
            }),
            invalidatesTags: (_res, _err, { documentoId }) => [
                { type: 'Importaciones', id: documentoId },
                'Importaciones',
            ],
        }),

        getImportacionesProveedores: builder.query<ProveedorImportacion[], void>({
            query: () => 'importaciones/proveedores',
            providesTags: ['Importaciones', 'Partners'],
        }),
    }),
});

export const {
    useGetImportacionesRemitosQuery,
    useGetImportacionRemitoDetalleQuery,
    useTogglePosicionExcluidaMutation,
    useGetImportacionesProveedoresQuery,
} = importacionesApi;
