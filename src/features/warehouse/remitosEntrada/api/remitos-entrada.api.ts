import { api } from '../../../../shared/api';

export interface RemitoEntradaDeleteParams {
    id: string;
    fromCurrentPositions?: boolean;
    keepConsumptions?: boolean;
}

export interface SplitLotAllocationInput {
    lotNumber: string;
    qtyPrincipal: number;
    qtySecundaria?: number | null;
    posicionId?: string;
    expirationDate?: string | null;
    productionDate?: string | null;
}

export interface SplitRemitoLineLotPayload {
    remitoId: string;
    movementId: string;
    allocations: SplitLotAllocationInput[];
    reassignConsumptions?: { movementId: string; lotNumber: string }[];
    observaciones?: string;
}

export const remitosEntradaApi = api.injectEndpoints({
    endpoints: (builder) => ({
        getRemitosEntrada: builder.query<any[], void>({
            query: () => 'remitos-entrada',
            providesTags: ['RemitosEntrada'],
        }),
        getRemitoEntrada: builder.query<any, string>({
            query: (id) => `remitos-entrada/${id}`,
            providesTags: ['RemitosEntrada'],
        }),
        getRemitoEntradaImpact: builder.query<any, string>({
            query: (id) => `remitos-entrada/${id}/impact`,
            providesTags: ['RemitosEntrada', 'Stock'],
        }),
        createRemitoEntrada: builder.mutation<any, any>({
            query: (body) => ({ url: 'remitos-entrada', method: 'POST', body }),
            invalidatesTags: ['RemitosEntrada', 'Stock', 'Importaciones'],
        }),
        updateRemitoEntrada: builder.mutation<any, { id: string; body: any }>({
            query: ({ id, body }) => ({ url: `remitos-entrada/${id}`, method: 'PATCH', body }),
            invalidatesTags: ['RemitosEntrada', 'Stock', 'Importaciones'],
        }),
        splitRemitoEntradaLineLot: builder.mutation<any, SplitRemitoLineLotPayload>({
            query: ({ remitoId, movementId, ...body }) => ({
                url: `remitos-entrada/${remitoId}/lines/${movementId}/split-lot`,
                method: 'POST',
                body,
            }),
            invalidatesTags: ['RemitosEntrada', 'Stock', 'Importaciones', 'RemitosSalida'],
        }),
        deleteRemitoEntrada: builder.mutation<void, string | RemitoEntradaDeleteParams>({
            query: (arg) => {
                if (typeof arg === 'string') {
                    return { url: `remitos-entrada/${arg}`, method: 'DELETE' };
                }
                const params = new URLSearchParams();
                if (arg.fromCurrentPositions) params.set('fromCurrentPositions', 'true');
                if (arg.keepConsumptions) params.set('keepConsumptions', 'true');
                const qs = params.toString();
                return { url: `remitos-entrada/${arg.id}${qs ? `?${qs}` : ''}`, method: 'DELETE' };
            },
            invalidatesTags: ['RemitosEntrada', 'Stock', 'Importaciones'],
        }),
        deleteRemitoEntradaLine: builder.mutation<void, string>({
            query: (movementId) => ({ url: `remitos-entrada/line/${movementId}`, method: 'DELETE' }),
            invalidatesTags: ['RemitosEntrada', 'Stock', 'Importaciones'],
        }),
    }),
});

export const {
    useGetRemitosEntradaQuery,
    useGetRemitoEntradaQuery,
    useLazyGetRemitoEntradaQuery,
    useGetRemitoEntradaImpactQuery,
    useLazyGetRemitoEntradaImpactQuery,
    useCreateRemitoEntradaMutation,
    useUpdateRemitoEntradaMutation,
    useSplitRemitoEntradaLineLotMutation,
    useDeleteRemitoEntradaMutation,
    useDeleteRemitoEntradaLineMutation,
} = remitosEntradaApi;
